-- ════════════════════════════════════════════════════════════════════════════
-- 33 · Alta de terapeutas (desde Dafne y desde el emparejador)
-- ════════════════════════════════════════════════════════════════════════════
--
-- Migración. Hasta aquí un terapeuta solo existía si alguien insertaba a mano su
-- fila y su cuenta. Ahora:
--
--   · La Edge Function `alta-terapeuta` crea la cuenta (Auth), registra la fila
--     con `registrar_terapeuta` y manda por correo el enlace para elegir contraseña.
--     La llaman (a) un admin desde Dafne y (b) el emparejador, con un secreto
--     compartido que vive en la bóveda (`altas_secreto`).
--   · El terapeuta recién invitado elige contraseña, activa su código de 6 dígitos
--     y FIRMA LA CONFIDENCIALIDAD (`firmar_confidencialidad`). Sin esa firma la base
--     ya le impedía crear pacientes (db/00, `crear_paciente`); lo que faltaba era
--     la manera de firmar.
--   · Un admin ve el equipo y activa/desactiva terapeutas (`listar_equipo`,
--     `cambiar_activo_terapeuta`).
--
-- Además se CIERRA un hueco: `authenticated` tenía INSERT/UPDATE/DELETE sobre
-- `terapeutas` y la política `terapeutas_admin` dejaba a un admin cambiar rol o
-- marcar como firmada la confidencialidad de otra persona. Desde aquí nadie
-- escribe esa tabla sino estas funciones.
-- ════════════════════════════════════════════════════════════════════════════

alter table terapeutas
  add column invitado_en                  timestamptz,
  add column origen_alta                  text not null default 'dafne'
    check (origen_alta in ('dafne', 'emparejador')),
  add column firma_confidencialidad_nombre text;

comment on column terapeutas.firma_confidencialidad_nombre is
  'Nombre que la persona escribió al firmar la confidencialidad (constancia de la firma).';

-- ── Cierre de escritura directa ─────────────────────────────────────────────
drop policy terapeutas_admin on terapeutas;
revoke insert, update, delete, truncate, references, trigger on terapeutas from authenticated;
-- Los colegas de la organización siguen leyendo (política terapeutas_colegas).

create trigger auditar after insert or update or delete on terapeutas
  for each row execute function app.auditar();


-- ── Firmar la confidencialidad ──────────────────────────────────────────────
create function public.firmar_confidencialidad(p_nombre text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'La firma se hace con la sesión completa (con código de 6 dígitos)' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_nombre, ''))) < 3 then
    raise exception 'Escribe tu nombre completo para firmar' using errcode = '22023';
  end if;
  update public.terapeutas
     set confidencialidad_firmada_en  = coalesce(confidencialidad_firmada_en, now()),
         firma_confidencialidad_nombre = coalesce(firma_confidencialidad_nombre, btrim(p_nombre))
   where id = auth.uid() and activo;
  if not found then
    raise exception 'Cuenta de terapeuta no activa' using errcode = '42501';
  end if;
end $$;


-- ── Equipo (solo admin) ─────────────────────────────────────────────────────
create function public.listar_equipo()
returns table (id uuid, nombre text, correo text, rol public.rol_equipo, activo boolean,
               confidencialidad_firmada boolean, invitado_en timestamptz, origen_alta text,
               pacientes bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' or not app.soy_admin() then
    raise exception 'Solo un administrador con la sesión completa puede ver el equipo' using errcode = '42501';
  end if;
  return query
    select t.id, t.nombre, t.correo, t.rol, t.activo,
           (t.confidencialidad_firmada_en is not null), t.invitado_en, t.origen_alta,
           (select count(*) from public.terapeuta_paciente tp where tp.terapeuta_id = t.id)
      from public.terapeutas t
     where t.organizacion_id = app.mi_organizacion()
     order by t.activo desc, t.nombre;
end $$;

create function public.cambiar_activo_terapeuta(p_id uuid, p_activo boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' or not app.soy_admin() then
    raise exception 'Solo un administrador con la sesión completa puede hacer esto' using errcode = '42501';
  end if;
  if p_id = auth.uid() then
    raise exception 'No puedes desactivar tu propia cuenta' using errcode = '22023';
  end if;
  update public.terapeutas set activo = p_activo
   where id = p_id and organizacion_id = app.mi_organizacion();
  if not found then
    raise exception 'Terapeuta no encontrado en tu organización' using errcode = 'P0002';
  end if;
end $$;


-- ── Alta (la usa la Edge Function con la clave de servicio) ─────────────────
-- Devuelve 'creado' | 'reactivado' | 'existente'. Nunca cambia el rol de quien ya existe.
create function public.registrar_terapeuta(
  p_id uuid, p_correo text, p_nombre text, p_rol public.rol_equipo,
  p_origen text, p_org uuid default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare v_org uuid := p_org; v_activo boolean;
begin
  if exists (select 1 from public.pacientes where usuario_id = p_id) then
    raise exception 'Ese correo es de un paciente' using errcode = '22023';
  end if;
  if v_org is null then
    if (select count(*) from public.organizaciones) <> 1 then
      raise exception 'Hay más de una organización: indica cuál' using errcode = '22023';
    end if;
    select id into v_org from public.organizaciones;
  end if;

  select activo into v_activo from public.terapeutas where id = p_id;
  if not found then
    insert into public.terapeutas (id, organizacion_id, nombre, correo, rol, origen_alta, invitado_en)
    values (p_id, v_org, btrim(p_nombre), lower(btrim(p_correo)), p_rol, p_origen, now());
    return 'creado';
  end if;
  update public.terapeutas
     set activo = true, invitado_en = now(),
         nombre = coalesce(nullif(btrim(p_nombre), ''), nombre)
   where id = p_id;
  return case when v_activo then 'existente' else 'reactivado' end;
end $$;


-- ── Secreto compartido con el emparejador (bóveda) ──────────────────────────
-- Se genera aquí, al azar; nadie lo escribe. Se lee en el panel de Supabase
-- (Vault) para copiarlo a las variables del emparejador. Para rotarlo: actualizar
-- el secreto `altas_secreto` en Vault y pegar el nuevo en el emparejador.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'altas_secreto') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'altas_secreto',
      'Secreto con el que el emparejador pide dar de alta terapeutas en Dafne');
  end if;
end $$;

create function public.verificar_secreto_altas(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select decrypted_secret = p from vault.decrypted_secrets where name = 'altas_secreto'), false);
$$;


-- ── Permisos ────────────────────────────────────────────────────────────────
revoke execute on function public.firmar_confidencialidad(text)                 from public, anon;
revoke execute on function public.listar_equipo()                               from public, anon;
revoke execute on function public.cambiar_activo_terapeuta(uuid, boolean)       from public, anon;
revoke execute on function public.registrar_terapeuta(uuid, text, text, public.rol_equipo, text, uuid) from public, anon, authenticated;
revoke execute on function public.verificar_secreto_altas(text)                 from public, anon, authenticated;
grant  execute on function public.firmar_confidencialidad(text)                 to authenticated;
grant  execute on function public.listar_equipo()                               to authenticated;
grant  execute on function public.cambiar_activo_terapeuta(uuid, boolean)       to authenticated;
grant  execute on function public.registrar_terapeuta(uuid, text, text, public.rol_equipo, text, uuid) to service_role;
grant  execute on function public.verificar_secreto_altas(text)                 to service_role;

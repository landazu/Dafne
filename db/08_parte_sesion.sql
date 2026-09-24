-- ════════════════════════════════════════════════════════════════════════════
-- 08 · Parte de sesión y GPS del paciente   (app del paciente, Fase B)
-- ════════════════════════════════════════════════════════════════════════════
--
-- Migración. No edita archivos ya aplicados. Diseño en paciente/DISENO.md;
-- contrato en PLAN_DAFNE_SUPABASE.md, puntos 5 y 6.
--
-- EL PARTE DE SESIÓN es lo que el paciente recibe después de cada sesión:
-- resumen y acuerdos. La IA de Dafne-terapeuta lo redacta, el terapeuta lo
-- corrige y lo FIRMA. Solo lo firmado llega al paciente.
--
--   · Lo escribe el terapeuta (sesión de Dafne: pantalla para redactar y
--     firmar). La regla de acceso es la misma de las tablas del caso: el parte
--     es visible si su sesión lo es.
--   · Un parte firmado no se edita. Si hay un error, se corrige en sesión. El
--     paciente ya lo leyó y lo guarda: cambiarlo en silencio sería reescribirle
--     la historia.
--   · El paciente NO lee la tabla. Lee con mis_partes(), que devuelve solo lo
--     firmado y solo lo suyo. Así el borrador del terapeuta nunca se le filtra.
--
-- EL GPS lo responde el paciente (decisión de David, 18 sep). Vive en las
-- columnas gps_* de `sesiones`, que guardar_caso ya no toca (06). El paciente
-- no tiene ningún permiso sobre `sesiones`: escribe solo esas columnas, con
-- responder_gps(), que comprueba que la sesión es suya.
--
-- Las funciones del paciente son `security definer`: `sesiones` tiene RLS
-- forzado, y el dueño (postgres) tiene BYPASSRLS en Supabase, así que pueden
-- leer la sesión sin abrirle al paciente políticas sobre el caso clínico.
-- ════════════════════════════════════════════════════════════════════════════

create type estado_parte as enum ('borrador', 'firmado');

create table partes_sesion (
  id              uuid primary key default gen_random_uuid(),
  sesion_id       uuid not null unique references sesiones(id) on delete cascade,
  resumen         text,
  acuerdos        text[] not null default '{}',
  estado          estado_parte not null default 'borrador',
  creado_por      uuid references terapeutas(id),
  firmado_por     uuid references terapeutas(id),
  firmado_en      timestamptz,
  visto_en        timestamptz,          -- primera vez que el paciente lo abrió
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz,
  check (estado = 'borrador'
         or (firmado_por is not null and firmado_en is not null
             and coalesce(btrim(resumen), '') <> ''))
);

create index on partes_sesion (creado_por);
create index on partes_sesion (firmado_por);

-- La firma la pone la base, no el cliente: quién firmó y cuándo no se puede
-- declarar desde fuera. Y lo firmado queda congelado.
create function app.custodiar_parte() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.estado = 'firmado' then
    if new.resumen is distinct from old.resumen
       or new.acuerdos is distinct from old.acuerdos
       or new.sesion_id is distinct from old.sesion_id
       or new.estado <> 'firmado'
       or new.firmado_por is distinct from old.firmado_por
       or new.firmado_en is distinct from old.firmado_en then
      raise exception 'Un parte firmado no se edita: el paciente ya lo recibió';
    end if;
    return new;
  end if;

  if new.estado = 'firmado' then
    new.firmado_por := auth.uid();
    new.firmado_en  := now();
  else
    new.firmado_por := null;
    new.firmado_en  := null;
  end if;
  if tg_op = 'INSERT' then
    new.creado_por := auth.uid();
    new.visto_en   := null;
  else
    new.actualizado_en := now();
  end if;
  return new;
end $$;

create trigger custodiar_parte before insert or update on partes_sesion
  for each row execute function app.custodiar_parte();

alter table partes_sesion enable row level security;
revoke all on partes_sesion from anon;

-- Terapeuta: el parte es visible y editable si su sesión lo es (RLS de
-- `sesiones` → `casos` → terapeuta asignado). El admin, por ser admin, no.
create policy partes_por_sesion on partes_sesion for all to authenticated
  using      (exists (select 1 from public.sesiones s where s.id = partes_sesion.sesion_id))
  with check (exists (select 1 from public.sesiones s where s.id = partes_sesion.sesion_id));


-- ── Funciones del paciente ─────────────────────────────────────────────────

-- Los partes firmados del paciente, del más reciente al más antiguo, con su
-- propio GPS si ya lo respondió (siempre devuelve algo suyo).
create function public.mis_partes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id',          p.id,
           'numero',      s.orden + 1,
           'fecha',       s.fecha,
           'firmado_en',  p.firmado_en,
           'terapeuta',   t.nombre,
           'resumen',     p.resumen,
           'acuerdos',    to_jsonb(p.acuerdos),
           'visto',       p.visto_en is not null,
           'gps', case when s.gps_escuchado is null then null else jsonb_build_object(
                    'escuchado',  s.gps_escuchado,
                    'importante', s.gps_importante,
                    'relacion',   s.gps_relacion,
                    'avance',     s.gps_avance,
                    'llevo',      s.gps_llevo,
                    'semana',     s.gps_semana) end)
         order by s.fecha desc nulls last, s.orden desc), '[]'::jsonb)
  from public.partes_sesion p
  join public.sesiones s   on s.id = p.sesion_id
  join public.casos c      on c.id = s.caso_id
  left join public.terapeutas t on t.id = p.firmado_por
  where p.estado = 'firmado'
    and c.paciente_id = app.mi_paciente_id();
$$;

-- Sesión del parte, si el parte es del paciente que llama y está firmado.
create function app.sesion_de_mi_parte(p_parte uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.id
  from public.partes_sesion p
  join public.sesiones s on s.id = p.sesion_id
  join public.casos c    on c.id = s.caso_id
  where p.id = p_parte
    and p.estado = 'firmado'
    and c.paciente_id = app.mi_paciente_id();
$$;

create function public.marcar_parte_visto(p_parte uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if app.sesion_de_mi_parte(p_parte) is null then
    raise exception 'Parte inexistente o no es tuyo';
  end if;
  -- visto_en no está congelado: la custodia deja pasar este cambio.
  update public.partes_sesion set visto_en = coalesce(visto_en, now())
   where id = p_parte;
end $$;

-- El GPS se responde una vez por sesión. Escalas 0–100 como en el cuaderno.
-- Es una evaluación: requiere el consentimiento del módulo `evaluaciones`.
create function public.responder_gps(
  p_parte uuid,
  p_escuchado smallint, p_importante smallint, p_relacion smallint, p_avance smallint,
  p_llevo text default null, p_semana text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_p uuid := app.mi_paciente_id(); v_sesion uuid;
begin
  if v_p is null then raise exception 'Solo el paciente responde su GPS'; end if;
  if not exists (select 1 from public.consentimientos
                  where paciente_id = v_p and modulo = 'evaluaciones' and revocado_en is null) then
    raise exception 'Para responder el GPS activa Evaluaciones en Mi privacidad';
  end if;
  v_sesion := app.sesion_de_mi_parte(p_parte);
  if v_sesion is null then raise exception 'Parte inexistente o no es tuyo'; end if;
  if exists (select 1 from public.sesiones where id = v_sesion and gps_escuchado is not null) then
    raise exception 'Ya respondiste el GPS de esta sesión';
  end if;
  if least(p_escuchado, p_importante, p_relacion, p_avance) < 0
     or greatest(p_escuchado, p_importante, p_relacion, p_avance) > 100
     or p_escuchado is null or p_importante is null or p_relacion is null or p_avance is null then
    raise exception 'Las respuestas del GPS van de 0 a 100';
  end if;

  update public.sesiones set
    gps_escuchado  = p_escuchado,
    gps_importante = p_importante,
    gps_relacion   = p_relacion,
    gps_avance     = p_avance,
    gps_llevo      = nullif(btrim(p_llevo), ''),
    gps_semana     = nullif(btrim(p_semana), '')
  where id = v_sesion;

  insert into public.registro_accesos (actor, accion, tabla, fila_id, paciente_id)
  values (auth.uid(), 'rpc:responder_gps', 'sesiones', v_sesion::text, v_p);
end $$;

revoke execute on function public.mis_partes(), public.marcar_parte_visto(uuid),
  public.responder_gps(uuid, smallint, smallint, smallint, smallint, text, text)
  from public, anon;
grant execute on function public.mis_partes(), public.marcar_parte_visto(uuid),
  public.responder_gps(uuid, smallint, smallint, smallint, smallint, text, text)
  to authenticated;

revoke execute on function app.custodiar_parte(), app.sesion_de_mi_parte(uuid) from public, anon;
grant  execute on function app.sesion_de_mi_parte(uuid) to authenticated;

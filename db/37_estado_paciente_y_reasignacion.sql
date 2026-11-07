-- ════════════════════════════════════════════════════════════════════════════
-- 37 · Estado del paciente (activo, en pausa, alta, baja) y reasignación
-- ════════════════════════════════════════════════════════════════════════════
--
-- Decisión de David (7 nov 2026): no se "elimina" a un paciente. Se le da de
--   · ALTA   ya no necesita Dafne (terminó el proceso),
--   · BAJA   ya no ha ido,
--   · PAUSA  se detiene por un tiempo.
-- Nada se borra (los derechos de eliminación y exportación se resuelven aparte).
--
-- Qué cambia con cada estado:
--   · activo / pausa: todo sigue igual para el paciente. La pausa solo marca.
--   · alta / baja:    el terapeuta ya no puede asignarle tareas y se le dejan de
--                     mandar correos de aviso. Conserva sus recursos y su diario.
--   · Las ALERTAS DE RIESGO siguen llegando al terapeuta en cualquier estado
--     (seguridad clínica: no se apaga por un cambio administrativo).
--
-- Reasignar un paciente es del ADMIN, de paciente en paciente: pasa a otro
-- terapeuta activo que firmó la confidencialidad; el anterior se cierra (queda
-- el historial en terapeuta_paciente.desde/hasta) o, si se pide, se queda como
-- coterapeuta. El admin cambia quién lleva al paciente, no gana acceso al caso.
-- ════════════════════════════════════════════════════════════════════════════

create type estado_paciente as enum ('activo', 'pausa', 'alta', 'baja');

alter table pacientes
  add column estado       estado_paciente not null default 'activo',
  add column estado_desde timestamptz     not null default now(),
  add column estado_nota  text check (estado_nota is null or length(estado_nota) <= 500);

comment on column pacientes.estado_nota is
  'Motivo breve del cambio de estado, escrito por el terapeuta. Sin datos clínicos.';

alter table terapeuta_paciente
  add column motivo_cierre text check (motivo_cierre is null or length(motivo_cierre) <= 500);


-- ── Cambiar el estado ───────────────────────────────────────────────────────
-- Lo hace su terapeuta o un admin de la organización.
create function public.cambiar_estado_paciente(
  p_paciente uuid, p_estado public.estado_paciente, p_nota text default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (app.soy_terapeuta_de(p_paciente) or (app.soy_admin() and app.paciente_de_mi_org(p_paciente))) then
    raise exception 'Solo su terapeuta o un administrador puede cambiar el estado' using errcode = '42501';
  end if;
  update public.pacientes
     set estado = p_estado, estado_desde = now(),
         estado_nota = nullif(left(btrim(coalesce(p_nota, '')), 500), '')
   where id = p_paciente and activo;
  if not found then
    raise exception 'Paciente no encontrado' using errcode = 'P0002';
  end if;
  insert into public.registro_accesos (actor, accion, tabla, fila_id, paciente_id)
  values (auth.uid(), 'rpc:estado_paciente:' || p_estado::text, 'pacientes', p_paciente::text, p_paciente);
end $$;


-- ── Con alta o baja no se asignan tareas ni se mandan avisos ────────────────
create function app.no_tareas_si_cerrado() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.pacientes where id = new.paciente_id and estado in ('alta', 'baja')) then
    raise exception 'Este paciente está dado de alta o de baja: vuelve a ponerlo en activo para enviarle tareas'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger no_tareas_si_cerrado before insert on tareas
  for each row execute function app.no_tareas_si_cerrado();

create or replace function app.anotar_aviso(p_paciente uuid, p_tipo public.tipo_aviso) returns void
language sql security definer set search_path = '' as $$
  insert into public.avisos (paciente_id, tipo)
  select p_paciente, p_tipo
  where exists (select 1 from public.pacientes where id = p_paciente and estado in ('activo', 'pausa'))
    and not exists (select 1 from public.avisos
                     where paciente_id = p_paciente and tipo = p_tipo and estado = 'pendiente');
$$;


-- ── Reasignar (solo admin) ──────────────────────────────────────────────────
create function public.reasignar_paciente(
  p_paciente uuid, p_nuevo uuid, p_conservar_anterior boolean default false, p_motivo text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_ant uuid;
begin
  if not (app.soy_admin() and app.paciente_de_mi_org(p_paciente)) then
    raise exception 'Solo un administrador de la organización puede reasignar' using errcode = '42501';
  end if;
  select organizacion_id into v_org from public.pacientes where id = p_paciente and activo;
  if v_org is null then
    raise exception 'Paciente no encontrado' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.terapeutas
                  where id = p_nuevo and activo and organizacion_id = v_org
                    and confidencialidad_firmada_en is not null) then
    raise exception 'El terapeuta elegido no está activo, no es de la organización o no firmó la confidencialidad'
      using errcode = '22023';
  end if;

  select terapeuta_id into v_ant from public.terapeuta_paciente
   where paciente_id = p_paciente and principal and hasta is null limit 1;
  if v_ant = p_nuevo then
    raise exception 'Esa persona ya es su terapeuta principal' using errcode = '22023';
  end if;

  if v_ant is not null then
    if p_conservar_anterior then
      update public.terapeuta_paciente set principal = false
       where terapeuta_id = v_ant and paciente_id = p_paciente;
    else
      update public.terapeuta_paciente
         set hasta = now(), principal = false,
             motivo_cierre = nullif(left(btrim(coalesce(p_motivo, '')), 500), '')
       where terapeuta_id = v_ant and paciente_id = p_paciente;
    end if;
  end if;

  insert into public.terapeuta_paciente (terapeuta_id, paciente_id, principal, desde, hasta)
  values (p_nuevo, p_paciente, true, now(), null)
  on conflict (terapeuta_id, paciente_id) do update
    set principal = true, hasta = null, motivo_cierre = null,
        desde = case when public.terapeuta_paciente.hasta is null then public.terapeuta_paciente.desde else now() end;

  insert into public.registro_accesos (actor, accion, tabla, fila_id, paciente_id)
  values (auth.uid(), 'rpc:reasignar_paciente', 'terapeuta_paciente', p_nuevo::text, p_paciente);
end $$;


-- ── Pacientes de la organización con su terapeuta (solo admin) ──────────────
-- Solo lo necesario para reasignar: nombre, estado y quién lo lleva. Ningún dato clínico.
create function public.listar_pacientes_equipo()
returns table (id uuid, nombre_visible text, estado public.estado_paciente,
               principal_id uuid, principal_nombre text, coterapeutas bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.soy_admin() then
    raise exception 'Solo un administrador puede ver esta lista' using errcode = '42501';
  end if;
  return query
    select p.id, p.nombre_visible, p.estado, tp.terapeuta_id, t.nombre,
           (select count(*) from public.terapeuta_paciente x
             where x.paciente_id = p.id and x.hasta is null and not x.principal)
      from public.pacientes p
      left join public.terapeuta_paciente tp on tp.paciente_id = p.id and tp.principal and tp.hasta is null
      left join public.terapeutas t on t.id = tp.terapeuta_id
     where p.organizacion_id = app.mi_organizacion() and p.activo
     order by (p.estado in ('activo', 'pausa')) desc, p.nombre_visible;
end $$;


-- ── Permisos ────────────────────────────────────────────────────────────────
revoke execute on function public.cambiar_estado_paciente(uuid, public.estado_paciente, text) from public, anon;
revoke execute on function public.reasignar_paciente(uuid, uuid, boolean, text)               from public, anon;
revoke execute on function public.listar_pacientes_equipo()                                   from public, anon;
revoke execute on function app.no_tareas_si_cerrado()                                         from public, anon, authenticated;
grant  execute on function public.cambiar_estado_paciente(uuid, public.estado_paciente, text) to authenticated;
grant  execute on function public.reasignar_paciente(uuid, uuid, boolean, text)               to authenticated;
grant  execute on function public.listar_pacientes_equipo()                                   to authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- 10 · Próxima sesión del paciente   (app del paciente)
-- ════════════════════════════════════════════════════════════════════════════
--
-- La pantalla de inicio del paciente muestra cuándo es su próxima sesión.
-- Hoy sale de las sesiones del caso con estado 'programada' y fecha desde hoy
-- (hora de Ecuador). Más adelante podrá alimentarse de la agenda de eholo; la
-- app del paciente no cambia, porque solo llama a esta función.
--
-- El paciente no tiene permisos sobre `sesiones`: esta función devuelve
-- únicamente la fecha, nada del contenido clínico de la sesión.
-- ════════════════════════════════════════════════════════════════════════════

create function public.mi_proxima_sesion() returns date
language sql stable security definer set search_path = '' as $$
  select min(s.fecha)
  from public.sesiones s
  join public.casos c on c.id = s.caso_id
  where c.paciente_id = app.mi_paciente_id()
    and s.estado = 'programada'
    and s.fecha >= (now() at time zone 'America/Guayaquil')::date;
$$;

revoke execute on function public.mi_proxima_sesion() from public, anon;
grant  execute on function public.mi_proxima_sesion() to authenticated;

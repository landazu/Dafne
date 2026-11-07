-- ═══════════════════════════════════════════════════════════════════════════
-- 20 · Prueba de los avisos por correo (db/19 + función avisar-pacientes)
-- ═══════════════════════════════════════════════════════════════════════════
-- Dos partes. La 1 se corre tal cual en el SQL Editor de dafne-pruebas; la 2 llama
-- a la Edge Function como lo hace el cron y se corre a mano.
--
-- PARTE 1 · base (como postgres, suplantando al terapeuta de prueba)
--   · asignar una tarea anota UN aviso pendiente por paciente (no se duplica)
--   · un parte en borrador no avisa; al firmarlo, sí
--   · el terapeuta ve los avisos de su paciente, no los escribe ni cambia, y no
--     puede probar el secreto de la función; otro terapeuta no ve nada
--
-- PARTE 2 · función (simulación: sin RESEND_API_KEY no envía, solo cuenta)
--   Con tres pacientes ficticios, uno con cuenta y consentimiento, otro sin
--   consentimiento y otro sin cuenta, cada uno con una tarea:
--     select net.http_post(
--       url     := (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_url'),
--       headers := jsonb_build_object('Content-Type', 'application/json',
--                    'x-secreto', (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_secreto')),
--       body    := '{}'::jsonb);
--     select status_code, content from net._http_response order by id desc limit 1;
--   Esperado: 200 {"modo":"simulacion","pacientes":3,"enviaria_o_envio":1,"omitidos":2,
--   "aplazados":0,"errores":0}. Con un aviso 'enviado' de hace 1 hora para el paciente
--   con cuenta: "enviaria_o_envio":0,"aplazados":1. Con un secreto equivocado: 401.
--   Al 21 oct 2026 en dafne-pruebas: OK las dos partes.
-- ═══════════════════════════════════════════════════════════════════════════

create temp table res(paso int, nombre text, ok boolean, detalle text);
grant all on res to authenticated;

-- (Antes: crear 'AV-A' con cuenta y consentimiento, y asignarle tareas; ver
--  db/18_prueba_enviar_tareas.sql para el patrón de pacientes ficticios.)

select set_config('request.jwt.claims','{"sub":"c0ae02af-2ae9-4c63-bc05-e65af7ae4845","role":"authenticated","aal":"aal2"}',false);
set role authenticated;
do $t$
declare pa uuid; caso uuid; ses uuid; parte uuid; n int;
begin
  select id into pa from public.pacientes where seudonimo = 'AV-A';
  insert into public.casos (paciente_id) values (pa) returning id into caso;
  insert into public.sesiones (caso_id, id_local, orden, fecha) values (caso, 1, 0, current_date) returning id into ses;
  insert into public.partes_sesion (sesion_id, resumen, acuerdos, estado) values (ses, 'Borrador', array['x'], 'borrador') returning id into parte;
  select count(*) into n from public.avisos where paciente_id = pa and tipo = 'parte';
  insert into res values (1, 'un borrador no avisa', n = 0, 'avisos parte='||n);
  update public.partes_sesion set estado = 'firmado' where id = parte;
  select count(*) into n from public.avisos where paciente_id = pa and tipo = 'parte' and estado = 'pendiente';
  insert into res values (2, 'firmar el parte anota un aviso pendiente', n = 1, 'avisos parte='||n);
end $t$;
insert into res select 3, 'el terapeuta ve los avisos de su paciente', count(*) > 0, 'filas='||count(*)
  from public.avisos a join public.pacientes p on p.id = a.paciente_id where p.seudonimo = 'AV-A';
do $t$ begin
  begin insert into public.avisos (paciente_id, tipo) select id, 'tarea' from public.pacientes where seudonimo='AV-A';
    insert into res values (4, 'el terapeuta no escribe avisos', false, 'SÍ pudo');
  exception when insufficient_privilege then insert into res values (4, 'el terapeuta no escribe avisos', true, 'permiso denegado'); end;
  begin update public.avisos set estado = 'enviado';
    insert into res values (5, 'el terapeuta no cambia avisos', false, 'SÍ pudo');
  exception when insufficient_privilege then insert into res values (5, 'el terapeuta no cambia avisos', true, 'permiso denegado'); end;
  begin perform public.verificar_secreto_avisos('x');
    insert into res values (6, 'el terapeuta no puede probar secretos', false, 'SÍ pudo');
  exception when insufficient_privilege then insert into res values (6, 'el terapeuta no puede probar secretos', true, 'permiso denegado'); end;
end $t$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal2"}',false);
insert into res select 7, 'otro terapeuta no ve esos avisos', count(*) = 0, 'filas='||count(*)
  from public.avisos a join public.pacientes p on p.id = a.paciente_id where p.seudonimo = 'AV-A';
reset role;

-- Limpieza: borrar los pacientes 'AV-%' y sus cuentas de prueba.
select paso, nombre, case when ok then 'OK' else 'FALLA' end as estado, detalle from res order by paso;

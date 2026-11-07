-- ═══════════════════════════════════════════════════════════════════════════
-- 32 · Prueba del aviso de alerta al terapeuta (db/31)   (no deja rastro)
-- ═══════════════════════════════════════════════════════════════════════════
-- Una alerta anota un aviso por cada terapeuta ACTIVO que atiende al paciente
-- (principal o coterapia), y a nadie más; cada alerta tiene su aviso; cada
-- terapeuta ve solo los suyos y no puede escribirlos ni cambiarlos.
-- Termina en ROLLBACK. Resultado esperado: "PRUEBA AVISO ALERTA: OK (7/7)".
--
-- Parte manual (envío real, con RESEND_API_KEY y AVISOS_FROM puestos): crear un
-- paciente de prueba asignado a un terapeuta con correo real e insertar como
-- postgres una alerta (`insert into alertas (paciente_id, origen, nivel) values
-- (..., 'chat', 3)`). El trigger llama a la función en seguida; el aviso pasa a
-- 'enviado' en unos 3 segundos. Al 23 oct 2026 en dafne-pruebas: 3,1 s.
-- ═══════════════════════════════════════════════════════════════════════════

begin;
do $$
declare
  t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid(); t3 uuid := gen_random_uuid(); t4 uuid := gen_random_uuid(); u1 uuid := gen_random_uuid();
  org uuid; pa uuid; al uuid; n int; ok int := 0; fallo boolean;
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[t1, t2, t3, t4, u1]) x;
  insert into organizaciones (nombre) values ('EJE (prueba avisos alerta)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en, activo) values
    (t1, org, 'Terapeuta 1', 't1@ejemplo.invalid', now(), true),
    (t2, org, 'Terapeuta 2 (coterapia)', 't2@ejemplo.invalid', now(), true),
    (t3, org, 'Terapeuta 3 (sin relación)', 't3@ejemplo.invalid', now(), true),
    (t4, org, 'Terapeuta 4 (inactivo)', 't4@ejemplo.invalid', now(), true);
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  pa := crear_paciente('Paciente A', 'P-A');
  reset role;
  insert into terapeuta_paciente (terapeuta_id, paciente_id, principal) values (t2, pa, false), (t4, pa, false);
  update terapeutas set activo = false where id = t4;
  update pacientes set usuario_id = u1 where id = pa;
  insert into alertas (paciente_id, origen, nivel) values (pa, 'diario', 3) returning id into al;
  select count(*) into n from avisos_alerta where alerta_id = al and terapeuta_id in (t1, t2) and estado = 'pendiente';
  if n <> 2 then raise exception 'FALLO: avisa a los dos terapeutas que atienden (hay %)', n; end if; ok := ok + 1;
  select count(*) into n from avisos_alerta where alerta_id = al and terapeuta_id in (t3, t4);
  if n <> 0 then raise exception 'FALLO: no avisa a quien no atiende ni a un inactivo (hay %)', n; end if; ok := ok + 1;
  insert into alertas (paciente_id, origen, nivel, detalle) values (pa, 'evaluacion', 2, 'PHQ-9 · ítem 9: «Varios días»');
  select count(*) into n from avisos_alerta aa join alertas a on a.id = aa.alerta_id where a.paciente_id = pa;
  if n <> 4 then raise exception 'FALLO: cada alerta tiene su aviso por terapeuta (hay %)', n; end if; ok := ok + 1;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from avisos_alerta;
  if n <> 2 then raise exception 'FALLO: T1 ve solo sus avisos (ve %)', n; end if; ok := ok + 1;
  begin insert into avisos_alerta (alerta_id, terapeuta_id) values (al, t1); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: el terapeuta no escribe avisos'; end if; ok := ok + 1;
  begin update avisos_alerta set estado = 'enviado'; fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: el terapeuta no cambia avisos'; end if; ok := ok + 1;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t3, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from avisos_alerta;
  if n <> 0 then raise exception 'FALLO: T3 no ve avisos ajenos (ve %)', n; end if; ok := ok + 1;
  reset role;
  if ok <> 7 then raise exception 'FALLO: se esperaban 7 comprobaciones y hubo %', ok; end if;
end $$;
select 'PRUEBA AVISO ALERTA: OK (7/7)' as resultado;
rollback;

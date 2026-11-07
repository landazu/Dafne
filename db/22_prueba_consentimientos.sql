-- ════════════════════════════════════════════════════════════════════════════
-- 22 · Prueba de humo de 21_consentimiento_terapia_grabacion   (no deja rastro)
-- ════════════════════════════════════════════════════════════════════════════
-- Terapia, grabación y app son consentimientos separados: aceptar uno no da
-- otro y retirar uno no toca otro. Termina en ROLLBACK.
-- Resultado esperado: "PRUEBA 21: OK (5/5)".
-- ════════════════════════════════════════════════════════════════════════════

begin;
do $$
declare
  t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid(); u1 uuid := gen_random_uuid();
  org uuid; pa uuid; n int; ok int := 0;
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[t1, t2, u1]) x;
  insert into organizaciones (nombre) values ('EJE (prueba 21)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en) values
    (t1, org, 'T1', 't1@ejemplo.invalid', now()), (t2, org, 'T2', 't2@ejemplo.invalid', now());
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  pa := crear_paciente('Paciente A', 'P-A');
  reset role;
  update pacientes set usuario_id = u1 where id = pa;

  -- El paciente acepta la terapia y la grabación, pero no la app.
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  perform otorgar_consentimiento('terapia', 'terapia-v1', repeat('a', 64), 'titular');
  perform otorgar_consentimiento('grabacion', 'grabacion-v1', repeat('b', 64), 'titular');
  if app.consiento('evaluaciones') then raise exception 'FALLO: la terapia no da el consentimiento de la app'; end if; ok := ok + 1;
  if not app.consiento('grabacion') then raise exception 'FALLO: la grabación quedó autorizada'; end if; ok := ok + 1;
  -- Retira la grabación: la terapia sigue.
  perform revocar_consentimiento('grabacion');
  if app.consiento('grabacion') or not app.consiento('terapia') then raise exception 'FALLO: retirar la grabación no toca la terapia'; end if; ok := ok + 1;

  -- Su terapeuta lo ve; un colega no.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from consentimientos where paciente_id = pa and modulo in ('terapia', 'grabacion');
  if n <> 2 then raise exception 'FALLO: el terapeuta ve terapia y grabación (vigente y retirada): %', n; end if; ok := ok + 1;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t2, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from consentimientos where paciente_id = pa;
  if n <> 0 then raise exception 'FALLO: un colega no ve los consentimientos'; end if; ok := ok + 1;
  reset role;
  raise notice 'PRUEBA 21: OK (% comprobaciones)', ok;
end $$;
select 'PRUEBA 21: OK (5/5)' as resultado;
rollback;

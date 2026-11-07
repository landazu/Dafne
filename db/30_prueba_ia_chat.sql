-- ════════════════════════════════════════════════════════════════════════════
-- 30 · Prueba de humo de 29_ia_chat   (no deja rastro)
-- ════════════════════════════════════════════════════════════════════════════
-- Sin consentimiento del chat no hay turno; con él, sí, hasta el límite del
-- día; el paciente ve sus conteos y no los escribe; el terapeuta no los ve;
-- un terapeuta no es paciente; el anónimo no pide turno.
-- Resultado esperado: "PRUEBA IA CHAT: OK (8/8)".
-- ════════════════════════════════════════════════════════════════════════════

begin;
do $$
declare
  t1 uuid := gen_random_uuid(); u1 uuid := gen_random_uuid();
  org uuid; pa uuid; n int; ok int := 0; fallo boolean; r text;
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[t1, u1]) x;
  insert into organizaciones (nombre) values ('EJE (prueba IA)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en) values
    (t1, org, 'Terapeuta Uno', 't1@ejemplo.invalid', now());
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  pa := crear_paciente('Paciente A', 'P-A');
  reset role;
  update pacientes set usuario_id = u1 where id = pa;

  -- Sin consentimiento del chat, no hay turno.
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  if pedir_turno_ia(3) <> 'sin_consentimiento' then raise exception 'FALLO: sin consentimiento no hay IA'; end if; ok := ok + 1;

  reset role;
  insert into consentimientos (paciente_id, modulo, version_texto, texto_sha256, otorgado_por)
  values (pa, 'chat', 'app-prueba', 'x', 'titular');

  -- Con consentimiento: tres turnos y el cuarto no.
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  if pedir_turno_ia(3) <> 'ok' or pedir_turno_ia(3) <> 'ok' or pedir_turno_ia(3) <> 'ok' then
    raise exception 'FALLO: con consentimiento hay turno'; end if; ok := ok + 1;
  if pedir_turno_ia(3) <> 'limite' then raise exception 'FALLO: el límite del día se respeta'; end if; ok := ok + 1;

  -- El paciente ve su conteo, sin texto, y no lo puede cambiar.
  select uso_ia.n into n from uso_ia where paciente_id = pa;
  if n <> 3 then raise exception 'FALLO: el paciente ve su conteo (%)', n; end if; ok := ok + 1;
  begin
    update uso_ia set n = 0 where paciente_id = pa; fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: el paciente no cambia su conteo'; end if; ok := ok + 1;

  -- El terapeuta no ve los conteos y no es paciente.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from uso_ia;
  if n <> 0 then raise exception 'FALLO: el terapeuta no ve el uso de la IA'; end if; ok := ok + 1;
  if pedir_turno_ia() <> 'sin_paciente' then raise exception 'FALLO: un terapeuta no pide turno'; end if; ok := ok + 1;

  -- El anónimo no puede pedir turno.
  reset role;
  set local role anon;
  begin
    r := pedir_turno_ia(); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: el anónimo no pide turno'; end if; ok := ok + 1;

  reset role;
  raise notice 'PRUEBA IA CHAT: OK (%/8)', ok;
end $$;
rollback;

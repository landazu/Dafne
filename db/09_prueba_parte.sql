-- ════════════════════════════════════════════════════════════════════════════
-- 09 · Prueba de humo del parte de sesión y el GPS   (no deja rastro)
-- ════════════════════════════════════════════════════════════════════════════
-- Se hace pasar por cada rol y comprueba 08_parte_sesion.sql. Termina en
-- ROLLBACK. Resultado esperado: una fila "PRUEBA PARTE: OK".
--
--   T1  terapeuta de PA          T2  colega, sin acceso a PA
--   U1  paciente PA              U2  otro paciente de T1 (PB)
-- ════════════════════════════════════════════════════════════════════════════

begin;

do $$
declare
  t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid();
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  org uuid; pa uuid; pb uuid; caso uuid; ses uuid; parte uuid; j jsonb; n int; ok int := 0;
  fallo boolean;
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated'
    from unnest(array[t1, t2, u1, u2]) x;
  insert into organizaciones (nombre) values ('EJE (prueba parte)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en) values
    (t1, org, 'Terapeuta Uno', 't1@ejemplo.invalid', now()),
    (t2, org, 'Terapeuta Dos', 't2@ejemplo.invalid', now());

  -- ── T1: pacientes, caso, sesión y parte en borrador ─────────────────────
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  pa := crear_paciente('Paciente A', 'P-A');
  pb := crear_paciente('Paciente B', 'P-B');
  reset role;
  update pacientes set usuario_id = u1 where id = pa;   -- atajo de la prueba: canje ya probado en 04
  update pacientes set usuario_id = u2 where id = pb;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  insert into casos (paciente_id) values (pa) returning id into caso;
  insert into sesiones (caso_id, id_local, orden, fecha) values (caso, 1, 0, current_date) returning id into ses;
  insert into partes_sesion (sesion_id, resumen, acuerdos)
    values (ses, 'Borrador de la IA', array['Acuerdo en borrador']) returning id into parte;

  -- ── U1 no ve el borrador ────────────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  perform otorgar_consentimiento('evaluaciones', 'v1', repeat('0', 64), 'titular');
  if jsonb_array_length(mis_partes()) <> 0 then raise exception 'FALLO: el borrador no debe llegar al paciente'; end if; ok := ok + 1;
  select count(*) into n from partes_sesion;
  if n <> 0 then raise exception 'FALLO: el paciente no debe leer la tabla de partes'; end if; ok := ok + 1;

  -- ── T1 firma; lo firmado queda congelado ────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  update partes_sesion set estado = 'firmado', resumen = 'Hablamos de la urgencia de escribirle.',
         acuerdos = array['Cuando venga la urgencia, esperar diez minutos y anotar qué pasó.']
   where id = parte;
  select count(*) into n from partes_sesion where id = parte and firmado_por = t1 and firmado_en is not null;
  if n <> 1 then raise exception 'FALLO: la firma la debe poner la base, con el terapeuta que firmó'; end if; ok := ok + 1;
  begin
    update partes_sesion set resumen = 'Otra cosa' where id = parte;
    fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: un parte firmado no se edita'; end if; ok := ok + 1;

  -- ── T2, colega, no lo ve ────────────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t2, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from partes_sesion;
  if n <> 0 then raise exception 'FALLO: T2 no debe ver partes de pacientes ajenos'; end if; ok := ok + 1;

  -- ── U1 lee su parte y responde el GPS ───────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  j := mis_partes();
  if jsonb_array_length(j) <> 1 or j->0->>'terapeuta' <> 'Terapeuta Uno' or j->0->'gps' <> 'null'::jsonb then
    raise exception 'FALLO: el paciente debe ver su parte firmado, sin GPS aún: %', j;
  end if; ok := ok + 1;

  perform revocar_consentimiento('evaluaciones');
  begin
    perform responder_gps(parte, 75::smallint, 75::smallint, 75::smallint, 50::smallint);
    fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: sin consentimiento de evaluaciones no se responde el GPS'; end if; ok := ok + 1;
  perform otorgar_consentimiento('evaluaciones', 'v1', repeat('0', 64), 'titular');

  begin
    perform responder_gps(parte, 150::smallint, 75::smallint, 75::smallint, 50::smallint);
    fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: el GPS va de 0 a 100'; end if; ok := ok + 1;

  perform responder_gps(parte, 75::smallint, 100::smallint, 75::smallint, 50::smallint,
                        'Que no tengo que escribirle en ese momento', 'Esperar diez minutos');
  perform marcar_parte_visto(parte);
  j := mis_partes();
  if (j->0->'gps'->>'importante')::int <> 100 or (j->0->>'visto')::boolean is not true then
    raise exception 'FALLO: el paciente debe ver su propio GPS y el parte como visto: %', j;
  end if; ok := ok + 1;

  begin
    perform responder_gps(parte, 0::smallint, 0::smallint, 0::smallint, 0::smallint);
    fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: el GPS se responde una sola vez'; end if; ok := ok + 1;

  -- ── U2, otro paciente del mismo terapeuta ───────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  if jsonb_array_length(mis_partes()) <> 0 then raise exception 'FALLO: U2 no debe ver partes de U1'; end if; ok := ok + 1;
  begin
    perform marcar_parte_visto(parte);
    fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: U2 no debe tocar el parte de U1'; end if; ok := ok + 1;

  -- ── T1 ve el GPS en la sesión ───────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from sesiones where id = ses and gps_importante = 100 and gps_semana = 'Esperar diez minutos';
  if n <> 1 then raise exception 'FALLO: el terapeuta debe ver el GPS en la sesión'; end if; ok := ok + 1;

  -- ── Anónimo ─────────────────────────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', '{}', true);
  set local role anon;
  begin
    perform mis_partes();
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: el anónimo no ejecuta mis_partes'; end if; ok := ok + 1;

  reset role;
  raise notice 'PRUEBA PARTE: OK (% comprobaciones)', ok;
end $$;

select 'PRUEBA PARTE: OK' as resultado;

rollback;

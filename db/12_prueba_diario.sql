-- ════════════════════════════════════════════════════════════════════════════
-- 12 · Prueba de humo del diario   (no deja rastro)
-- ════════════════════════════════════════════════════════════════════════════
-- Comprueba 11_diario.sql haciéndose pasar por cada rol. Termina en ROLLBACK.
-- Resultado esperado: una fila "PRUEBA DIARIO: OK".
--
--   T1  terapeuta de PA y PB     U1  paciente PA     U2  paciente PB
-- ════════════════════════════════════════════════════════════════════════════

begin;

do $$
declare
  t1 uuid := gen_random_uuid(); u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  org uuid; pa uuid; pb uuid; n int; ok int := 0; fallo boolean;
  cif text := repeat('x', 40);   -- el servidor solo ve texto opaco
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated'
    from unnest(array[t1, u1, u2]) x;
  insert into organizaciones (nombre) values ('EJE (prueba diario)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en)
    values (t1, org, 'T1', 't1@ejemplo.invalid', now());
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  pa := crear_paciente('Paciente A', 'P-A');
  pb := crear_paciente('Paciente B', 'P-B');
  reset role;
  update pacientes set usuario_id = u1 where id = pa;
  update pacientes set usuario_id = u2 where id = pb;

  -- ── U1 sin consentimiento no escribe ────────────────────────────────────
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  begin
    insert into diario_entradas (paciente_id, tipo, cifrado, iv) values (pa, 'abierto', cif, 'iv-12345678');
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: sin consentimiento no se escribe en el diario'; end if; ok := ok + 1;

  -- ── U1 con consentimiento escribe y lee lo suyo ─────────────────────────
  perform otorgar_consentimiento('diario', 'v1', repeat('0', 64), 'titular');
  insert into diario_claves (paciente_id, verificador, iv) values (pa, cif, 'iv-12345678');
  insert into diario_entradas (paciente_id, tipo, cifrado, iv) values (pa, 'cft', cif, 'iv-12345678');
  select count(*) into n from diario_entradas;
  if n <> 1 then raise exception 'FALLO: U1 debe ver su entrada'; end if; ok := ok + 1;
  begin
    update diario_entradas set cifrado = repeat('y', 40);
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: las entradas no se editan'; end if; ok := ok + 1;
  begin
    insert into diario_entradas (paciente_id, tipo, cifrado, iv) values (pb, 'abierto', cif, 'iv-12345678');
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: U1 no escribe en el diario de otro'; end if; ok := ok + 1;

  -- ── Tras retirar el consentimiento: lee y borra, no escribe ─────────────
  perform revocar_consentimiento('diario');
  select count(*) into n from diario_entradas;
  if n <> 1 then raise exception 'FALLO: retirado el consentimiento, U1 sigue pudiendo leer lo suyo'; end if; ok := ok + 1;
  begin
    insert into diario_entradas (paciente_id, tipo, cifrado, iv) values (pa, 'abierto', cif, 'iv-12345678');
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: retirado el consentimiento no se escribe'; end if; ok := ok + 1;

  -- ── U2, otra paciente del mismo terapeuta ───────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  select count(*) into n from diario_entradas;
  if n <> 0 then raise exception 'FALLO: U2 no ve el diario de U1'; end if; ok := ok + 1;
  delete from diario_entradas;
  reset role;
  select count(*) into n from diario_entradas where paciente_id = pa;
  if n <> 1 then raise exception 'FALLO: U2 no puede borrar el diario de U1'; end if; ok := ok + 1;

  -- ── T1, su terapeuta, no ve nada ────────────────────────────────────────
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from diario_entradas;
  if n <> 0 then raise exception 'FALLO: el terapeuta NO lee el diario'; end if; ok := ok + 1;
  select count(*) into n from diario_claves;
  if n <> 0 then raise exception 'FALLO: el terapeuta NO ve el verificador'; end if; ok := ok + 1;

  -- ── U1 borra su entrada ─────────────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  delete from diario_entradas;
  select count(*) into n from diario_entradas;
  if n <> 0 then raise exception 'FALLO: U1 debe poder borrar lo suyo'; end if; ok := ok + 1;

  -- ── Anónimo ─────────────────────────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', '{}', true);
  set local role anon;
  begin
    select count(*) into n from diario_entradas;
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: el anónimo no lee el diario'; end if; ok := ok + 1;

  reset role;
  raise notice 'PRUEBA DIARIO: OK (% comprobaciones)', ok;
end $$;

select 'PRUEBA DIARIO: OK' as resultado;

rollback;

-- ════════════════════════════════════════════════════════════════════════════
-- Dafne 2.0 · Prueba de humo del aislamiento   (no deja rastro)
-- ════════════════════════════════════════════════════════════════════════════
-- Pega TODO el archivo en el SQL Editor de Supabase y ejecútalo de una vez.
-- Crea usuarios ficticios, se hace pasar por cada uno y comprueba que solo ve
-- lo que debe. Termina en ROLLBACK: no queda nada en la base.
--
-- Resultado esperado: una fila "PRUEBA DE HUMO: OK".
-- Cualquier fallo se detiene con "FALLO: <qué se esperaba>".
--
-- Personajes (todos inventados):
--   T1  terapeuta con contrato de confidencialidad   → crea a la paciente PA
--   T2  colega de la misma organización              → NO debe ver a PA
--   T3  terapeuta sin contrato firmado               → no puede crear pacientes
--   U1  usuaria que canjea la invitación de PA
--   U2  otra usuaria sin invitación
-- ════════════════════════════════════════════════════════════════════════════

begin;

do $$
declare
  t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid(); t3 uuid := gen_random_uuid();
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  org uuid; pa uuid; caso uuid; token text; alerta uuid; n int; ok int := 0;
  fallo boolean;
begin
  -- ── Escenario (como postgres) ────────────────────────────────────────────
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated'
    from unnest(array[t1, t2, t3, u1, u2]) x;
  insert into organizaciones (nombre) values ('EJE (prueba)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en) values
    (t1, org, 'T1', 't1@ejemplo.invalid', now()),
    (t2, org, 'T2', 't2@ejemplo.invalid', now()),
    (t3, org, 'T3', 't3@ejemplo.invalid', null);

  -- ── T1 crea a su paciente y la invita ────────────────────────────────────
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  pa := crear_paciente('Paciente A', 'P-0001');
  token := crear_invitacion(pa);
  select count(*) into n from pacientes where id = pa;
  if n <> 1 then raise exception 'FALLO: T1 debería ver a su paciente'; end if; ok := ok + 1;
  insert into casos (paciente_id, creado_por) values (pa, t1) returning id into caso;
  insert into nodos (caso_id, id_local, etiqueta) values (caso, 1, 'Nodo de prueba');
  ok := ok + 1;

  begin
    update pacientes set usuario_id = t1 where id = pa;
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: T1 no debería poder tocar usuario_id'; end if; ok := ok + 1;

  -- ── T2, colega: no ve nada de PA ─────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t2, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from pacientes where id = pa;
  if n <> 0 then raise exception 'FALLO: T2 no debería ver la paciente de T1'; end if; ok := ok + 1;
  select count(*) into n from casos where id = caso;
  if n <> 0 then raise exception 'FALLO: T2 no debería ver el caso de T1'; end if; ok := ok + 1;
  select count(*) into n from nodos where caso_id = caso;
  if n <> 0 then raise exception 'FALLO: T2 no debería ver nodos del caso de T1'; end if; ok := ok + 1;
  begin
    insert into casos (paciente_id) values (pa);
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: T2 no debería crear casos para PA'; end if; ok := ok + 1;
  begin
    perform crear_invitacion(pa);
    fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: T2 no debería invitar a PA'; end if; ok := ok + 1;

  -- ── T3, sin contrato de confidencialidad ─────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t3, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  begin
    perform crear_paciente('X', 'P-X');
    fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: T3 sin contrato no debería crear pacientes'; end if; ok := ok + 1;

  -- ── U1 canjea la invitación y usa la app ─────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  if canjear_invitacion(token) <> pa then raise exception 'FALLO: canje devolvió otra paciente'; end if; ok := ok + 1;
  select count(*) into n from pacientes;
  if n <> 1 then raise exception 'FALLO: U1 debería ver solo su ficha'; end if; ok := ok + 1;
  select count(*) into n from casos;
  if n <> 0 then raise exception 'FALLO: la paciente NO debe ver su caso clínico'; end if; ok := ok + 1;
  select count(*) into n from nodos;
  if n <> 0 then raise exception 'FALLO: la paciente NO debe ver el ARF'; end if; ok := ok + 1;
  perform otorgar_consentimiento('chat', 'v1', repeat('0', 64), 'titular');
  perform registrar_alerta_privada('chat', 3::smallint);
  perform sumar_uso('chat', 1, 12);
  select count(*) into n from alertas;
  if n <> 0 then raise exception 'FALLO: la paciente no lee alertas'; end if; ok := ok + 1;
  select count(*) into n from consentimientos where revocado_en is null;
  if n <> 1 then raise exception 'FALLO: consentimiento no registrado'; end if; ok := ok + 1;
  perform revocar_consentimiento('chat');
  select count(*) into n from consentimientos where revocado_en is null;
  if n <> 0 then raise exception 'FALLO: la revocación no surtió efecto'; end if; ok := ok + 1;

  -- ── U2 intenta reutilizar el mismo enlace ────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  begin
    perform canjear_invitacion(token);
    fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: un enlace usado no debe servir dos veces'; end if; ok := ok + 1;
  select count(*) into n from pacientes;
  if n <> 0 then raise exception 'FALLO: U2 no debería ver pacientes'; end if; ok := ok + 1;

  -- ── T1 ve la alerta SIN contenido y la atiende ───────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select id into alerta from alertas where paciente_id = pa and origen = 'chat' and detalle is null;
  if alerta is null then raise exception 'FALLO: T1 debería ver la alerta sin contenido'; end if; ok := ok + 1;
  perform atender_alerta(alerta, 'atendida');
  select count(*) into n from uso_diario where paciente_id = pa and minutos = 12;
  if n <> 1 then raise exception 'FALLO: T1 debería ver las estadísticas de uso'; end if; ok := ok + 1;
  begin
    perform crear_invitacion(pa);
    fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: no se invita a quien ya activó su cuenta'; end if; ok := ok + 1;

  -- ── Anónimo ──────────────────────────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', '{}', true);
  set local role anon;
  begin
    select count(*) into n from pacientes;
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: el rol anónimo no debe leer pacientes'; end if; ok := ok + 1;

  -- ── Auditoría ────────────────────────────────────────────────────────────
  reset role;
  select count(*) into n from registro_accesos where paciente_id = pa;
  if n < 4 then raise exception 'FALLO: la auditoría debería registrar las acciones (hay %)', n; end if; ok := ok + 1;

  raise notice 'PRUEBA DE HUMO: OK (% comprobaciones)', ok;
end $$;

-- Si llegas a ver esta fila, todo pasó. (Si algo falló, verás el error arriba.)
select 'PRUEBA DE HUMO: OK' as resultado;

rollback;

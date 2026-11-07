-- ════════════════════════════════════════════════════════════════════════════
-- 26 · Prueba de humo de 25_mapa_compartido   (no deja rastro)
-- ════════════════════════════════════════════════════════════════════════════
-- El terapeuta comparte; la base firma; no se edita; el paciente lee solo lo
-- suyo con mis_mapas() y marca visto; un colega y el anónimo no ven nada.
-- Resultado esperado: "PRUEBA MAPA: OK (9/9)".
-- ════════════════════════════════════════════════════════════════════════════

begin;
do $$
declare
  t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid();
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  org uuid; pa uuid; pb uuid; m1 uuid; n int; ok int := 0; fallo boolean; j jsonb;
  mapa jsonb := '{"ciclo":[{"nombre":"Me quedo sin respuesta"},{"nombre":"Pienso que me van a dejar"},{"nombre":"Escribo muchos mensajes"}],"protege":[{"nombre":"Caminar"}],"rumbo":[{"nombre":"Relaciones tranquilas"}]}';
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[t1, t2, u1, u2]) x;
  insert into organizaciones (nombre) values ('EJE (prueba mapa)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en) values
    (t1, org, 'Terapeuta Uno', 't1@ejemplo.invalid', now()), (t2, org, 'Terapeuta Dos', 't2@ejemplo.invalid', now());
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  pa := crear_paciente('Paciente A', 'P-A');
  pb := crear_paciente('Paciente B', 'P-B');
  reset role;
  update pacientes set usuario_id = u1 where id = pa;
  update pacientes set usuario_id = u2 where id = pb;

  -- T1 comparte; la base pone quién y cuándo.
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  insert into mapas_compartidos (paciente_id, contenido, nota) values (pa, mapa, 'Lo que vimos hoy') returning id into m1;
  select count(*) into n from mapas_compartidos where id = m1 and compartido_por = t1;
  if n <> 1 then raise exception 'FALLO: la base firma quién compartió'; end if; ok := ok + 1;
  begin
    update mapas_compartidos set nota = 'otra' where id = m1; fallo := false;
    get diagnostics n = row_count; if n = 0 then fallo := true; end if;
  exception when insufficient_privilege or raise_exception then fallo := true; end;
  if not fallo then raise exception 'FALLO: lo compartido no se edita'; end if; ok := ok + 1;
  begin
    insert into mapas_compartidos (paciente_id, contenido) values (pa, '{"ciclo":[]}'); fallo := false;
  exception when raise_exception then fallo := true; end;
  if not fallo then raise exception 'FALLO: un mapa sin ciclo no se comparte'; end if; ok := ok + 1;

  -- T2, colega, ni ve ni comparte.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t2, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from mapas_compartidos;
  if n <> 0 then raise exception 'FALLO: un colega no ve el mapa'; end if; ok := ok + 1;
  begin
    insert into mapas_compartidos (paciente_id, contenido) values (pa, mapa); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: un colega no comparte mapas a PA'; end if; ok := ok + 1;

  -- U1 lee el suyo y marca visto; no lee la tabla.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  j := mis_mapas();
  if jsonb_array_length(j) <> 1 or j->0->>'terapeuta' <> 'Terapeuta Uno' or (j->0->>'visto')::boolean then
    raise exception 'FALLO: U1 ve su mapa sin ver: %', j; end if; ok := ok + 1;
  perform marcar_mapa_visto(m1);
  if not (mis_mapas()->0->>'visto')::boolean then raise exception 'FALLO: queda visto'; end if; ok := ok + 1;
  select count(*) into n from mapas_compartidos;
  if n <> 0 then raise exception 'FALLO: el paciente no lee la tabla'; end if; ok := ok + 1;

  -- U2 no ve el de U1.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  if jsonb_array_length(mis_mapas()) <> 0 then raise exception 'FALLO: U2 no ve el mapa de U1'; end if; ok := ok + 1;
  reset role;
  if ok <> 9 then raise exception 'FALLO: % de 9', ok; end if;
end $$;
select 'PRUEBA MAPA: OK (9/9)' as resultado;
rollback;

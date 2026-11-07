-- ════════════════════════════════════════════════════════════════════════════
-- 14 · Prueba de humo de tareas y acuerdos hechos   (no deja rastro)
-- ════════════════════════════════════════════════════════════════════════════
-- Se hace pasar por cada rol y comprueba 13_tareas.sql. Termina en ROLLBACK.
-- Resultado esperado: una fila "PRUEBA TAREAS: OK".
--
--   T1  terapeuta de PA y PB     T2  colega, sin acceso a PA
--   U1  paciente PA              U2  paciente PB
-- ════════════════════════════════════════════════════════════════════════════

begin;

do $$
declare
  t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid();
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  org uuid; pa uuid; pb uuid; caso_a uuid; caso_b uuid; ses uuid;
  parte_a uuid; parte_b uuid; tarea uuid; tarea2 uuid; mat uuid;
  j jsonb; n int; ok int := 0; fallo boolean;
begin
  select id into mat from materiales where clave = 'plan_crisis';
  if mat is null then raise exception 'FALLO: falta el material plan_crisis del catálogo'; end if;

  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated'
    from unnest(array[t1, t2, u1, u2]) x;
  insert into organizaciones (nombre) values ('EJE (prueba tareas)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en) values
    (t1, org, 'Terapeuta Uno', 't1@ejemplo.invalid', now()),
    (t2, org, 'Terapeuta Dos', 't2@ejemplo.invalid', now());

  -- ── T1: pacientes, casos y un parte firmado para cada uno ───────────────
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  pa := crear_paciente('Paciente A', 'P-A');
  pb := crear_paciente('Paciente B', 'P-B');
  reset role;
  update pacientes set usuario_id = u1 where id = pa;
  update pacientes set usuario_id = u2 where id = pb;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  insert into casos (paciente_id) values (pa) returning id into caso_a;
  insert into sesiones (caso_id, id_local, orden, fecha) values (caso_a, 1, 0, current_date) returning id into ses;
  insert into partes_sesion (sesion_id, resumen, acuerdos, estado)
    values (ses, 'Resumen A', array['Acuerdo uno', 'Acuerdo dos'], 'firmado') returning id into parte_a;
  insert into casos (paciente_id) values (pb) returning id into caso_b;
  insert into sesiones (caso_id, id_local, orden, fecha) values (caso_b, 1, 0, current_date) returning id into ses;
  insert into partes_sesion (sesion_id, resumen, acuerdos, estado)
    values (ses, 'Resumen B', array['Acuerdo B'], 'firmado') returning id into parte_b;

  -- ── T1 asigna; la base pone quién y cuándo ──────────────────────────────
  insert into tareas (paciente_id, material_id, parte_id, instrucciones, vence, estado)
    values (pa, mat, parte_a, 'Llénala tranquila, la revisamos juntos.', current_date + 5, 'revisada')
    returning id into tarea;
  select count(*) into n from tareas where id = tarea and asignada_por = t1 and estado = 'pendiente';
  if n <> 1 then raise exception 'FALLO: la asignación la firma la base y nace pendiente'; end if; ok := ok + 1;

  begin
    insert into tareas (paciente_id, material_id, parte_id) values (pb, mat, parte_a);
    fallo := false;
  exception when raise_exception then fallo := true; end;
  if not fallo then raise exception 'FALLO: una tarea no se liga al parte de otro paciente'; end if; ok := ok + 1;

  begin
    update tareas set estado = 'entregada' where id = tarea;
    fallo := false;
  exception when raise_exception then fallo := true; end;
  if not fallo then raise exception 'FALLO: el terapeuta no puede declarar entregada una tarea'; end if; ok := ok + 1;

  -- ── T2, colega sin acceso ───────────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t2, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from tareas;
  if n <> 0 then raise exception 'FALLO: T2 no ve tareas de pacientes que no atiende'; end if; ok := ok + 1;
  begin
    insert into tareas (paciente_id, material_id) values (pa, mat);
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: T2 no asigna tareas a PA'; end if; ok := ok + 1;
  select count(*) into n from materiales where clave = 'plan_crisis';
  if n <> 1 then raise exception 'FALLO: todo terapeuta lee el catálogo'; end if; ok := ok + 1;

  -- ── U1: sin consentimiento de tareas no guarda ──────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  begin
    perform guardar_tarea(tarea, '{"senales": "no duermo"}'::jsonb, false);
    fallo := false;
  exception when raise_exception then fallo := true; end;
  if not fallo then raise exception 'FALLO: sin consentimiento de tareas no se guarda'; end if; ok := ok + 1;

  -- ── U1 con consentimiento: ve su tarea, guarda borrador ─────────────────
  perform otorgar_consentimiento('tareas', 'v1', repeat('0', 64), 'titular');
  j := mis_tareas();
  if jsonb_array_length(j) <> 1 or j->0->'material'->>'titulo' <> 'Mi plan de crisis'
     or jsonb_array_length(j->0->'material'->'campos') <> 5 then
    raise exception 'FALLO: U1 ve su tarea con el material y sus preguntas: %', j;
  end if; ok := ok + 1;
  select count(*) into n from materiales;
  if n <> 0 then raise exception 'FALLO: el paciente no lee el catálogo directamente'; end if; ok := ok + 1;
  perform guardar_tarea(tarea, '{"senales": "no duermo"}'::jsonb, false);
  begin
    insert into tarea_respuestas (tarea_id, paciente_id, respuestas) values (tarea, pa, '{}');
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: las respuestas se escriben solo con guardar_tarea()'; end if; ok := ok + 1;

  -- ── T1 no ve el borrador ────────────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from tarea_respuestas;
  if n <> 0 then raise exception 'FALLO: el terapeuta no ve el borrador'; end if; ok := ok + 1;
  select count(*) into n from tareas where id = tarea and estado = 'pendiente';
  if n <> 1 then raise exception 'FALLO: con borrador la tarea sigue pendiente para el terapeuta'; end if; ok := ok + 1;

  -- ── U2 no toca la tarea de U1 ───────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  perform otorgar_consentimiento('tareas', 'v1', repeat('0', 64), 'titular');
  if jsonb_array_length(mis_tareas()) <> 0 then raise exception 'FALLO: U2 no ve tareas de U1'; end if; ok := ok + 1;
  begin
    perform guardar_tarea(tarea, '{"senales": "otra cosa"}'::jsonb, true);
    fallo := false;
  exception when raise_exception then fallo := true; end;
  if not fallo then raise exception 'FALLO: U2 no guarda ni entrega la tarea de U1'; end if; ok := ok + 1;
  begin
    insert into acuerdos_hechos (parte_id, indice, paciente_id) values (parte_a, 0, pb);
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: U2 no marca acuerdos del parte de U1'; end if; ok := ok + 1;

  -- ── U1 entrega; queda congelada ─────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  perform guardar_tarea(tarea, '{"senales": "no duermo", "personas": "Ana"}'::jsonb, true);
  j := mis_tareas();
  if j->0->>'estado' <> 'entregada' or j->0->>'entregada_en' is null then
    raise exception 'FALLO: la tarea queda entregada'; end if; ok := ok + 1;
  begin
    perform guardar_tarea(tarea, '{"senales": "cambio"}'::jsonb, false);
    fallo := false;
  exception when raise_exception then fallo := true; end;
  if not fallo then raise exception 'FALLO: lo entregado no se edita'; end if; ok := ok + 1;

  -- ── U1 marca un acuerdo; solo él lo ve ──────────────────────────────────
  insert into acuerdos_hechos (parte_id, indice, paciente_id) values (parte_a, 1, pa);
  select count(*) into n from acuerdos_hechos;
  if n <> 1 then raise exception 'FALLO: U1 ve su acuerdo marcado'; end if; ok := ok + 1;

  -- ── T1 lee lo entregado, no borra, revisa; no ve los acuerdos ───────────
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from tarea_respuestas where tarea_id = tarea and respuestas->>'personas' = 'Ana';
  if n <> 1 then raise exception 'FALLO: el terapeuta lee lo entregado'; end if; ok := ok + 1;
  delete from tareas where id = tarea;
  select count(*) into n from tareas where id = tarea;
  if n <> 1 then raise exception 'FALLO: lo entregado no se borra'; end if; ok := ok + 1;
  update tareas set estado = 'revisada' where id = tarea;
  select count(*) into n from tareas where id = tarea and revisada_en is not null;
  if n <> 1 then raise exception 'FALLO: al revisar se anota cuándo'; end if; ok := ok + 1;
  select count(*) into n from acuerdos_hechos;
  if n <> 0 then raise exception 'FALLO: el terapeuta no ve los acuerdos marcados (decisión de David)'; end if; ok := ok + 1;

  -- ── Retirada: no llega al paciente ──────────────────────────────────────
  insert into tareas (paciente_id, material_id) values (pa, mat) returning id into tarea2;
  update tareas set estado = 'omitida' where id = tarea2;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  if jsonb_array_length(mis_tareas()) <> 1 then raise exception 'FALLO: una tarea retirada no se muestra'; end if; ok := ok + 1;

  -- ── Anónimo ─────────────────────────────────────────────────────────────
  reset role;
  perform set_config('request.jwt.claims', '{}', true);
  set local role anon;
  begin
    select count(*) into n from tareas;
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: el anónimo no lee tareas'; end if; ok := ok + 1;
  begin
    perform mis_tareas();
    fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: el anónimo no ejecuta mis_tareas()'; end if; ok := ok + 1;

  reset role;
  raise notice 'PRUEBA TAREAS: OK (% comprobaciones)', ok;
  if ok <> 25 then raise exception 'FALLO: se esperaban 25 comprobaciones y hubo %', ok; end if;
end $$;

select 'PRUEBA TAREAS: OK (25/25)' as resultado;

rollback;

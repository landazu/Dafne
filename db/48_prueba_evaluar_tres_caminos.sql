-- ════════════════════════════════════════════════════════════════════════════
-- 48 · Prueba de 47_evaluar_tres_caminos   (no deja rastro: todo se deshace)
-- ════════════════════════════════════════════════════════════════════════════
-- Paciente ficticio. Comprueba:
--   enlace: solo el terapeuta del paciente y con código lo crea; sin correo de
--   tarea; la página sin cuenta pide consentimiento, puntúa y alerta como la
--   app; un solo uso; vence; token falso no sirve; anon no lee la tabla.
--   consulta: sin consentimiento; GPS a la sesión.
--   guardado: hipótesis, ficha ampliada, primera sesión y RUMBO sobreviven al
--   guardar y volver a abrir; el GPS respondido no se borra al guardar.
-- Resultado esperado: "PRUEBA 47: OK (20/20)".
-- ════════════════════════════════════════════════════════════════════════════

begin;
do $$
declare
  t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid();
  org uuid; pa uuid; caso uuid; r jsonb; tok text; tok2 text; enl uuid;
  n int; ok int := 0; fallo boolean; v_txt text; v_niv int; ver int;
  rumbo jsonb; phq jsonb;
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[t1, t2]) x;
  insert into organizaciones (nombre) values ('EJE (prueba 47)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en)
  values (t1, org, 'Terapeuta Uno', 't1@ejemplo.invalid', now()), (t2, org, 'Terapeuta Dos', 't2@ejemplo.invalid', now());

  select jsonb_object_agg(i->>'clave', 50) into rumbo
    from materiales m, jsonb_array_elements(m.campos->0->'items') i where m.clave = 'rumbo';
  phq := '{"i1":1,"i2":2,"i3":0,"i4":3,"i5":1,"i6":2,"i7":0,"i8":0,"i9":2,"dificultad":"Muy difícil"}';

  -- Terapeuta 1 con código: paciente y caso ficticios con una sesión
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  pa := crear_paciente('Paciente Ficticio', 'P-F', false, null);
  caso := importar_caso(pa, '{"version":"1.0","patient":{"name":"Paciente Ficticio"},"nodes":[{"id":1,"label":"A"},{"id":2,"label":"B"}],"edges":[],"sessions":[{"id":1,"date":"2026-12-14","status":"realizada","notes":"x"}]}'::jsonb);

  r := crear_enlace_evaluacion(pa, array['phq9', 'rumbo']);
  tok := r->>'token'; enl := (r->>'id')::uuid;
  if length(tok) <> 32 or jsonb_array_length(r->'tareas') <> 2 then raise exception 'FALLO 1: enlace con dos tareas: %', r; end if; ok := ok + 1;
  reset role;

  select count(*) into n from avisos where paciente_id = pa;
  if n <> 0 then raise exception 'FALLO 2: el enlace no debe mandar el correo de tarea (% avisos)', n; end if; ok := ok + 1;
  select count(*) into n from enlaces_evaluacion where id = enl and token_sha256 = app.huella(tok);
  if n <> 1 then raise exception 'FALLO 3: se guarda la huella, no el enlace'; end if; ok := ok + 1;

  -- Otro terapeuta, y el mismo sin código, no pueden
  perform set_config('request.jwt.claims', json_build_object('sub', t2, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  begin perform crear_enlace_evaluacion(pa, array['phq9']); fallo := false; exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO 4: otro terapeuta creó un enlace'; end if; ok := ok + 1;
  select count(*) into n from enlaces_evaluacion where paciente_id = pa;
  if n <> 0 then raise exception 'FALLO 5: otro terapeuta ve los enlaces'; end if; ok := ok + 1;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  begin perform crear_enlace_evaluacion(pa, array['phq9']); fallo := false; exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO 6: sin código no se crea un enlace'; end if; ok := ok + 1;
  reset role;

  -- La página del enlace, sin cuenta
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;
  r := leer_enlace(tok);
  if r->>'estado' <> 'vigente' or not (r->>'requiere_consentimiento')::boolean
     or jsonb_array_length(r->'instrumentos') <> 2 or r->'instrumentos'->0->>'clave' <> 'phq9'
     or r::text like '%Paciente Ficticio%' then
    raise exception 'FALLO 7: lectura del enlace: %', r;
  end if; ok := ok + 1;
  if (leer_enlace('falso-' || tok))->>'estado' <> 'invalido' then raise exception 'FALLO 8: un enlace falso no sirve'; end if; ok := ok + 1;
  begin perform 1 from enlaces_evaluacion; fallo := false; exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO 9: anon no lee la tabla de enlaces'; end if; ok := ok + 1;
  begin perform responder_enlace(tok, 'phq9', phq); fallo := false; exception when raise_exception then fallo := true; end;
  if not fallo then raise exception 'FALLO 10: sin aceptar no se responde'; end if; ok := ok + 1;
  perform aceptar_enlace(tok, 'enlace-v1');
  begin perform responder_enlace(tok, 'phq9', '{"i1":1}'::jsonb); fallo := false; exception when raise_exception then fallo := true; end;
  if not fallo then raise exception 'FALLO 11: incompleto no se entrega'; end if; ok := ok + 1;
  r := responder_enlace(tok, 'phq9', phq);
  if (r->>'terminado')::boolean then raise exception 'FALLO 12: aún falta RUMBO'; end if; ok := ok + 1;
  r := responder_enlace(tok, 'rumbo', rumbo);
  if not (r->>'terminado')::boolean or leer_enlace(tok)->>'estado' <> 'terminado' then raise exception 'FALLO 13: terminado tras las dos'; end if; ok := ok + 1;
  begin perform responder_enlace(tok, 'phq9', phq); fallo := false; exception when raise_exception then fallo := true; end;
  if not fallo then raise exception 'FALLO 14: un solo uso'; end if; ok := ok + 1;
  reset role;

  -- Mismo puntaje y alerta que en la app; el terapeuta lo ve como tarea entregada
  select tr.puntaje into n from tarea_respuestas tr join tareas t on t.id = tr.tarea_id
    join materiales m on m.id = t.material_id where t.paciente_id = pa and m.clave = 'phq9' and t.estado = 'entregada';
  select count(*), max(nivel) into ver, v_niv from alertas where paciente_id = pa;
  if n <> 11 or ver <> 1 or v_niv <> 3 then raise exception 'FALLO 15: PHQ-9 suma 11 (%) y una alerta nivel 3 (% / %)', n, ver, v_niv; end if; ok := ok + 1;

  -- Vence
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  tok2 := crear_enlace_evaluacion(pa, array['gad7'])->>'token';
  reset role;
  update enlaces_evaluacion set expira_en = now() - interval '1 minute' where token_sha256 = app.huella(tok2);
  if leer_enlace(tok2)->>'estado' <> 'vencido' then raise exception 'FALLO 16: vencido'; end if; ok := ok + 1;

  -- En consulta: GPS sin consentimiento, va a la sesión
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  tok2 := crear_enlace_evaluacion(pa, array['gps'], caso, 1, 'consulta')->>'token';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;
  if (leer_enlace(tok2)->>'requiere_consentimiento')::boolean then raise exception 'FALLO 17: en consulta no se pide consentimiento'; end if; ok := ok + 1;
  r := responder_enlace(tok2, 'gps', '{"escuchado":80,"importante":70,"relacion":90,"avance":60,"llevo":"respirar","semana":"caminar"}');
  reset role;
  select gps_relacion into n from sesiones where caso_id = caso and id_local = 1;
  if n <> 90 or not (r->>'terminado')::boolean then raise exception 'FALLO 18: GPS en la sesión'; end if; ok := ok + 1;

  -- Guardar y volver a abrir: no se pierde nada
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select version into ver from casos where id = caso;
  perform guardar_caso(caso, jsonb_build_object(
    'version', '1.0',
    'patient', jsonb_build_object('name', 'Paciente Ficticio', 'cedula', '0000000000', 'telefono', '0990000000', 'emergenciaNombre', 'Contacto Ficticio'),
    'nodes', '[{"id":1,"label":"A"},{"id":2,"label":"B"}]'::jsonb,
    'edges', '[{"s":1,"t":2,"w":2,"type":"inhibe","hipotesis":true}]'::jsonb,
    'sessions', '[{"id":1,"date":"2026-12-14","status":"realizada","notes":"x","gps":{"escuchado":null,"importante":null,"relacion":null,"avance":null,"llevo":"","semana":""}}]'::jsonb,
    'primeraSesion', '{"hechos":{"bebidas":true}}'::jsonb,
    'pbat', jsonb_build_array(jsonb_build_object('id', 1, 'session', 1, 'date', '2026-12-14', 'items', rumbo))), ver);
  r := (cargar_caso(caso))->'caso';
  reset role;
  if r->'edges'->0->>'hipotesis' <> 'true' or r->'patient'->>'cedula' <> '0000000000'
     or r->'patient'->>'emergenciaNombre' <> 'Contacto Ficticio' or r->'patient'->>'name' <> 'Paciente Ficticio'
     or r->'primeraSesion'->'hechos'->>'bebidas' <> 'true' then
    raise exception 'FALLO 19: hipótesis, ficha y primera sesión vuelven: %', r;
  end if; ok := ok + 1;
  if jsonb_array_length(r->'pbat') <> 1 or (r->'sessions'->0->'gps'->>'relacion')::int <> 90 then
    raise exception 'FALLO 20: RUMBO se guarda y el GPS respondido no se borra: % / %', r->'pbat', r->'sessions'->0->'gps';
  end if; ok := ok + 1;

  raise notice 'PRUEBA 47: OK (%/20)', ok;
end $$;
select 'PRUEBA 47: OK (20/20)' as resultado;
rollback;

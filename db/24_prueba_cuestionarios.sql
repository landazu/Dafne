-- ════════════════════════════════════════════════════════════════════════════
-- 24 · Prueba de humo de 23_cuestionarios   (no deja rastro)
-- ════════════════════════════════════════════════════════════════════════════
-- Incompleto no se entrega; el puntaje lo calcula la base; el ítem 9 del
-- PHQ-9 crea UNA alerta con la respuesta; el terapeuta ve los puntajes.
-- Resultado esperado: "PRUEBA 23: OK (6/6)".
-- ════════════════════════════════════════════════════════════════════════════

begin;
do $$
declare
  t1 uuid := gen_random_uuid(); u1 uuid := gen_random_uuid();
  org uuid; pa uuid; tp uuid; tg uuid; n int; ok int := 0; fallo boolean; v_det text; v_niv int;
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[t1, u1]) x;
  insert into organizaciones (nombre) values ('EJE (prueba 23)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en) values (t1, org, 'T1', 't1@ejemplo.invalid', now());
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  pa := crear_paciente('Paciente A', 'P-A');
  insert into tareas (paciente_id, material_id) select pa, id from materiales where clave = 'phq9' returning id into tp;
  insert into tareas (paciente_id, material_id) select pa, id from materiales where clave = 'gad7' returning id into tg;
  reset role;
  update pacientes set usuario_id = u1 where id = pa;

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  perform otorgar_consentimiento('tareas', 'v', repeat('0', 64), 'titular');
  begin
    perform guardar_tarea(tp, '{"i1":1,"i2":1}'::jsonb, true); fallo := false;
  exception when raise_exception then fallo := true; end;
  if not fallo then raise exception 'FALLO: un cuestionario incompleto no se entrega'; end if; ok := ok + 1;
  perform guardar_tarea(tp, '{"i1":1}'::jsonb, false); ok := ok + 1;
  perform guardar_tarea(tp, '{"i1":1,"i2":2,"i3":0,"i4":3,"i5":1,"i6":2,"i7":0,"i8":0,"i9":1,"dificultad":"Muy difícil"}'::jsonb, true);
  perform guardar_tarea(tg, '{"i1":0,"i2":0,"i3":1,"i4":0,"i5":0,"i6":0,"i7":0}'::jsonb, true);
  reset role;

  select puntaje into n from tarea_respuestas where tarea_id = tp;
  if n <> 10 then raise exception 'FALLO: PHQ-9 debía sumar 10 y sumó %', n; end if; ok := ok + 1;
  select puntaje into n from tarea_respuestas where tarea_id = tg;
  if n <> 1 then raise exception 'FALLO: GAD-7 debía sumar 1 y sumó %', n; end if; ok := ok + 1;
  select count(*), max(detalle), max(nivel) into n, v_det, v_niv from alertas where paciente_id = pa;
  if n <> 1 or v_niv <> 2 or v_det not like '%Varios días%' then raise exception 'FALLO: una alerta nivel 2 con la respuesta: % % %', n, v_niv, v_det; end if; ok := ok + 1;

  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from tarea_respuestas where tarea_id in (tp, tg) and puntaje is not null;
  if n <> 2 then raise exception 'FALLO: el terapeuta ve los dos puntajes'; end if; ok := ok + 1;
  reset role;
end $$;
select 'PRUEBA 23: OK (6/6)' as resultado;
rollback;

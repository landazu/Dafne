-- ═══════════════════════════════════════════════════════════════════════════
-- 18 · Prueba de lo que hace la pestaña "Enviar al paciente" (tareas)  (no deja rastro)
-- ═══════════════════════════════════════════════════════════════════════════
-- Complementa a 14_prueba_tareas.sql (que prueba la base de las tareas). Aquí se
-- prueba lo que usa dafne-enviar.js: material propio (una guía hecha desde un
-- kernel), ligar la tarea a un nodo del ARF, retirar / reactivar / eliminar y
-- que cada terapeuta solo use sus materiales. Termina en ROLLBACK.
-- Resultado esperado: una fila "PRUEBA ENVIAR TAREAS: OK (13/13)". Al 21 oct 2026 en dafne-pruebas: OK.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

do $$
declare
  t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid(); u1 uuid := gen_random_uuid();
  org uuid; pa uuid; caso uuid; nodo uuid; cat uuid; mat uuid; mat2 uuid; tarea uuid; tarea2 uuid;
  n int; ok int := 0; fallo boolean; j jsonb;
begin
  select id into cat from materiales where clave = 'plan_crisis';
  if cat is null then raise exception 'FALLO: falta el catálogo (plan_crisis)'; end if;

  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[t1, t2, u1]) x;
  insert into organizaciones (nombre) values ('EJE (prueba enviar)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en) values
    (t1, org, 'Terapeuta Uno', 't1@ejemplo.invalid', now()), (t2, org, 'Terapeuta Dos', 't2@ejemplo.invalid', now());

  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  pa := crear_paciente('Paciente A', 'P-A');
  reset role;
  update pacientes set usuario_id = u1 where id = pa;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  insert into casos (paciente_id) values (pa) returning id into caso;
  insert into nodos (caso_id, id_local, etiqueta) values (caso, 7, 'Nodo siete') returning id into nodo;

  -- 1 · T1 crea una guía propia (lectura) desde un kernel, con su pregunta de reflexión
  insert into materiales (creado_por, tipo, titulo, enfoque, intro, campos) values
    (t1, 'lectura', 'Defusión cognitiva', 'Kernel: Defusión cognitiva',
     E'Para qué sirve\nTomar distancia de los pensamientos.\n\nCómo se practica\n1. Nota el pensamiento.',
     '[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste?","filas":4}]'::jsonb)
    returning id into mat;
  select count(*) into n from materiales where id = mat and tipo = 'lectura' and creado_por = t1;
  if n <> 1 then raise exception 'FALLO: T1 crea su propia guía'; end if; ok := ok + 1;

  -- 2 · la asigna ligada a un nodo del ARF (el id sale de buscar por id_local)
  select id into nodo from nodos where caso_id = caso and id_local = 7;
  insert into tareas (paciente_id, material_id, nodo_id, instrucciones, vence)
    values (pa, mat, nodo, E'Léela con calma.\n\nCuéntame qué notas.', current_date + 3) returning id into tarea;
  select count(*) into n from tareas where id = tarea and nodo_id = nodo and estado = 'pendiente' and asignada_por = t1;
  if n <> 1 then raise exception 'FALLO: la tarea queda pendiente, ligada al nodo y firmada por T1'; end if; ok := ok + 1;

  -- 3 · retirar y reactivar; eliminar lo no entregado
  update tareas set estado = 'omitida' where id = tarea;
  select count(*) into n from tareas where id = tarea and estado = 'omitida';
  if n <> 1 then raise exception 'FALLO: retirar (pendiente → omitida)'; end if; ok := ok + 1;
  update tareas set estado = 'pendiente' where id = tarea;
  select count(*) into n from tareas where id = tarea and estado = 'pendiente';
  if n <> 1 then raise exception 'FALLO: reactivar (omitida → pendiente)'; end if; ok := ok + 1;
  insert into tareas (paciente_id, material_id) values (pa, cat) returning id into tarea2;
  delete from tareas where id = tarea2;
  select count(*) into n from tareas where id = tarea2;
  if n <> 0 then raise exception 'FALLO: eliminar una tarea no entregada'; end if; ok := ok + 1;

  -- 4 · T2 (colega, sin acceso al paciente) no ve la guía de T1 ni puede usarla
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t2, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from materiales where id = mat;
  if n <> 0 then raise exception 'FALLO: T2 no ve materiales de T1'; end if; ok := ok + 1;
  begin insert into tareas (paciente_id, material_id) values (pa, mat); fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: T2 no asigna a un paciente que no atiende'; end if; ok := ok + 1;
  begin insert into materiales (creado_por, tipo, titulo) values (t1, 'hoja', 'Suplantada'); fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: T2 no crea materiales a nombre de T1'; end if; ok := ok + 1;

  -- 5 · T1 no usa el material de T2
  insert into materiales (creado_por, tipo, titulo) values (t2, 'hoja', 'Hoja de T2') returning id into mat2;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  begin insert into tareas (paciente_id, material_id) values (pa, mat2); fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: T1 no asigna un material de T2'; end if; ok := ok + 1;

  -- 6 · el paciente ve la guía con sus párrafos y su pregunta; entrega; T1 lee y revisa
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  perform otorgar_consentimiento('tareas', 'v1', repeat('0', 64), 'titular');
  j := mis_tareas();
  if j->0->'material'->>'tipo' <> 'lectura' or (j->0->'material'->>'intro') not like E'%\n\nCómo se practica%'
     or j->0->>'instrucciones' not like E'%\n\n%' or jsonb_array_length(j->0->'material'->'campos') <> 1 then
    raise exception 'FALLO: el paciente recibe la guía completa: %', j;
  end if; ok := ok + 1;
  perform guardar_tarea(tarea, '{"reflexion": "Me ayudó a soltar el pensamiento"}'::jsonb, true);

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from tarea_respuestas where tarea_id = tarea and respuestas->>'reflexion' like 'Me ayudó%';
  if n <> 1 then raise exception 'FALLO: T1 lee lo entregado'; end if; ok := ok + 1;
  update tareas set estado = 'revisada' where id = tarea;
  select count(*) into n from tareas where id = tarea and estado = 'revisada' and revisada_en is not null;
  if n <> 1 then raise exception 'FALLO: marcar revisada'; end if; ok := ok + 1;
  delete from tareas where id = tarea;
  select count(*) into n from tareas where id = tarea;
  if n <> 1 then raise exception 'FALLO: lo entregado no se elimina'; end if; ok := ok + 1;

  reset role;
  if ok <> 13 then raise exception 'FALLO: se esperaban 13 comprobaciones y hubo %', ok; end if;
end $$;

select 'PRUEBA ENVIAR TAREAS: OK (13/13)' as resultado;

rollback;

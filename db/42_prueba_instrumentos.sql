-- ═══════════════════════════════════════════════════════════════════════════
-- 42 · Prueba de las tareas de recurso (db/39) y los instrumentos (db/41)   (no deja rastro)
-- ═══════════════════════════════════════════════════════════════════════════
-- Recurso: el catálogo trae las 24 claves y exige la clave solo en tipo recurso;
-- el paciente recibe `material.recurso` en mis_tareas().
-- Instrumentos: RUMBO y MAPA (cuatro partes) existen (el GPS NO: tiene su propio camino) con sus ítems y su
-- rango; al entregar se valida el rango y la falta de respuestas, no se calcula
-- puntaje; un borrador parcial no se valida; PHQ-9 y GAD-7 puntúan igual que
-- antes (rango 0 a 3, suma, alerta de riesgo del ítem 9).
-- Termina en ROLLBACK. Resultado esperado: "PRUEBA INSTRUMENTOS: OK (16/16)".
-- ═══════════════════════════════════════════════════════════════════════════

begin;
do $$
declare
  t1 uuid := gen_random_uuid(); u1 uuid := gen_random_uuid();
  org uuid; pa uuid; n int; ok int := 0; fallo boolean; v_pt smallint;
  m_rumbo uuid; m_mpfi uuid; m_phq uuid; m_gad uuid; m_rec uuid; ta_rumbo uuid; ta_mpfi uuid; ta_phq uuid; ta_gad uuid; ta_rec uuid;
  c_t1 text; c_pa text; mt jsonb;
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[t1, u1]) x;
  insert into organizaciones (nombre) values ('EJE (prueba instrumentos)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en) values (t1, org, 'T1', 't1@ejemplo.invalid', now());
  insert into pacientes (organizacion_id, usuario_id, seudonimo, nombre_visible) values (org, u1, 'P-I', 'Paciente I') returning id into pa;
  insert into terapeuta_paciente (terapeuta_id, paciente_id, principal) values (t1, pa, true);
  c_t1 := json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text;
  c_pa := json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text;

  select id into m_rumbo from materiales where clave = 'rumbo';
  select id into m_mpfi  from materiales where clave = 'mapa_mpfi24';
  select id into m_phq   from materiales where clave = 'phq9';
  select id into m_gad   from materiales where clave = 'gad7';
  select id into m_rec   from materiales where clave = 'recurso_brujula';

  -- 1-3 · tareas de recurso
  select count(*) into n from materiales where tipo = 'recurso' and recurso is not null and activo;
  if n < 24 then raise exception 'FALLO: el catálogo trae las 24 claves de recurso (hay %)', n; end if; ok := ok + 1;
  begin insert into materiales (clave, tipo, titulo) values ('x_hoja_con_recurso', 'hoja', 'x'); update materiales set recurso = 'tip' where clave = 'x_hoja_con_recurso'; fallo := false;
  exception when check_violation then fallo := true; end;
  if not fallo then raise exception 'FALLO: solo el tipo recurso lleva clave de recurso'; end if;
  begin insert into materiales (clave, tipo, titulo) values ('x_recurso_sin_clave', 'recurso', 'x'); fallo := false;
  exception when check_violation then fallo := true; end;
  if not fallo then raise exception 'FALLO: el tipo recurso exige su clave'; end if; ok := ok + 1;
  insert into tareas (paciente_id, material_id, asignada_por) values (pa, m_rec, t1) returning id into ta_rec;
  perform set_config('request.jwt.claims', c_pa, true); set local role authenticated;
  select x into mt from jsonb_array_elements(mis_tareas()) x where x->>'id' = ta_rec::text;
  reset role;
  perform set_config('request.jwt.claims', c_t1, true);   -- un disparador de tareas fija asignada_por con la sesión activa
  if mt->'material'->>'tipo' <> 'recurso' or mt->'material'->>'recurso' <> 'brujula' or jsonb_array_length(mt->'material'->'campos') <> 1
    then raise exception 'FALLO: mis_tareas trae material.recurso y los campos de reflexión (%)', mt; end if; ok := ok + 1;

  -- 4 · los cinco instrumentos con sus ítems y su rango
  select count(*) into n from materiales m where m.tipo = 'cuestionario' and (
       (clave = 'rumbo'       and jsonb_array_length(campos->0->'items') = 18 and (campos->0->'rango'->>'max')::int = 100)
    or (clave = 'mapa_mpfi24' and jsonb_array_length(campos->0->'items') = 24 and (campos->0->'rango'->>'min')::int = 1 and (campos->0->'rango'->>'max')::int = 6)
    or (clave = 'mapa_cfq7'   and jsonb_array_length(campos->0->'items') = 7  and (campos->0->'rango'->>'max')::int = 7)
    or (clave = 'mapa_vq'     and jsonb_array_length(campos->0->'items') = 10 and (campos->0->'rango'->>'max')::int = 6)
    or (clave = 'mapa_who5'   and jsonb_array_length(campos->0->'items') = 5  and jsonb_array_length(campos->0->'opciones') = 6));   -- con etiqueta por cada punto desde db/45
  if n <> 5 or exists (select 1 from materiales where clave = 'gps') then raise exception 'FALLO: los cinco instrumentos con sus ítems y su rango, y sin material gps (%)', n; end if; ok := ok + 1;

  -- 5-8 · RUMBO: sin puntaje, rango validado, borrador libre
  insert into tareas (paciente_id, material_id, asignada_por) values (pa, m_rumbo, t1) returning id into ta_rumbo;
  insert into tarea_respuestas (tarea_id, paciente_id, respuestas) values (ta_rumbo, pa, '{"pbat1": 40}'::jsonb);
  ok := ok + 1;   -- el borrador parcial se guarda sin validar
  begin update tarea_respuestas set respuestas = (select jsonb_object_agg('pbat' || g, case when g = 7 then 101 else 50 end) from generate_series(1, 18) g), entregada_en = now() where tarea_id = ta_rumbo; fallo := false;
  exception when others then fallo := sqlerrm like 'Falta responder:%'; end;
  if not fallo then raise exception 'FALLO: un valor fuera de rango (101) no se entrega'; end if; ok := ok + 1;
  begin update tarea_respuestas set respuestas = (select jsonb_object_agg('pbat' || g, 50) from generate_series(1, 17) g), entregada_en = now() where tarea_id = ta_rumbo; fallo := false;
  exception when others then fallo := sqlerrm like 'Falta responder:%'; end;
  if not fallo then raise exception 'FALLO: faltando un ítem no se entrega'; end if; ok := ok + 1;
  update tarea_respuestas set respuestas = (select jsonb_object_agg('pbat' || g, (g * 5) % 101) from generate_series(1, 18) g), entregada_en = now() where tarea_id = ta_rumbo;
  select puntaje into v_pt from tarea_respuestas where tarea_id = ta_rumbo;
  if v_pt is not null then raise exception 'FALLO: RUMBO no se resume en una suma (puntaje %)', v_pt; end if; ok := ok + 1;

  -- 9-10 · MPFI-24: el mínimo es 1
  insert into tareas (paciente_id, material_id, asignada_por) values (pa, m_mpfi, t1) returning id into ta_mpfi;
  insert into tarea_respuestas (tarea_id, paciente_id, respuestas) values (ta_mpfi, pa, '{}'::jsonb);
  begin update tarea_respuestas set respuestas = (select jsonb_object_agg('mpfi' || g, case when g = 3 then 0 else 4 end) from generate_series(1, 24) g), entregada_en = now() where tarea_id = ta_mpfi; fallo := false;
  exception when others then fallo := sqlerrm like 'Falta responder:%'; end;
  if not fallo then raise exception 'FALLO: en MPFI-24 el 0 queda fuera de rango (1 a 6)'; end if; ok := ok + 1;
  update tarea_respuestas set respuestas = (select jsonb_object_agg('mpfi' || g, 1 + (g % 6)) from generate_series(1, 24) g), entregada_en = now() where tarea_id = ta_mpfi;
  if (select entregada_en from tarea_respuestas where tarea_id = ta_mpfi) is null then raise exception 'FALLO: MPFI-24 completo se entrega'; end if; ok := ok + 1;

  -- 11-14 · PHQ-9 y GAD-7 como siempre
  insert into tareas (paciente_id, material_id, asignada_por) values (pa, m_phq, t1) returning id into ta_phq;
  insert into tarea_respuestas (tarea_id, paciente_id, respuestas) values (ta_phq, pa, '{}'::jsonb);
  begin update tarea_respuestas set respuestas = (select jsonb_object_agg('i' || g, case when g = 2 then 4 else 1 end) from generate_series(1, 9) g), entregada_en = now() where tarea_id = ta_phq; fallo := false;
  exception when others then fallo := sqlerrm like 'Falta responder:%'; end;
  if not fallo then raise exception 'FALLO: PHQ-9 sigue rechazando un 4'; end if; ok := ok + 1;
  update tarea_respuestas set respuestas = (select jsonb_object_agg('i' || g, case when g = 9 then 2 else 1 end) from generate_series(1, 9) g), entregada_en = now() where tarea_id = ta_phq;
  select puntaje into v_pt from tarea_respuestas where tarea_id = ta_phq;
  if v_pt <> 10 then raise exception 'FALLO: PHQ-9 suma 8 ítems en 1 y el 9 en 2 = 10 (dio %)', v_pt; end if; ok := ok + 1;
  select count(*) into n from alertas where paciente_id = pa and origen = 'evaluacion' and nivel = 3;
  if n <> 1 then raise exception 'FALLO: el ítem 9 del PHQ-9 sigue generando su alerta (%)', n; end if; ok := ok + 1;
  insert into tareas (paciente_id, material_id, asignada_por) values (pa, m_gad, t1) returning id into ta_gad;
  insert into tarea_respuestas (tarea_id, paciente_id, respuestas, entregada_en)
  values (ta_gad, pa, (select jsonb_object_agg('i' || g, 2) from generate_series(1, 7) g), now());
  select puntaje into v_pt from tarea_respuestas where tarea_id = ta_gad;
  if v_pt <> 14 then raise exception 'FALLO: GAD-7 suma 7 ítems en 2 = 14 (dio %)', v_pt; end if; ok := ok + 1;

  -- 15 · el terapeuta lee el catálogo y las entregas de su paciente
  perform set_config('request.jwt.claims', c_t1, true); set local role authenticated;
  select count(*) into n from materiales where clave in ('rumbo', 'mapa_mpfi24', 'mapa_cfq7', 'mapa_vq', 'mapa_who5', 'recurso_tip');
  reset role;
  if n <> 6 then raise exception 'FALLO: el terapeuta ve los instrumentos y los recursos del catálogo (%)', n; end if; ok := ok + 1;

  -- 16 · la solicitud con 'puntaje' ausente sigue sumando (compatibilidad)
  if (select campos->0 ? 'puntaje' from materiales where clave = 'phq9') then raise exception 'FALLO: PHQ-9 no declara puntaje y suma por omisión'; end if; ok := ok + 1;

  if ok <> 16 then raise exception 'FALLO: se esperaban 16 comprobaciones y hubo %', ok; end if;
end $$;
select 'PRUEBA INSTRUMENTOS: OK (16/16)' as resultado;
rollback;

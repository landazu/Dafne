-- ═══════════════════════════════════════════════════════════════════════════
-- 44 · Prueba de los tests de libre acceso (db/43)   (no deja rastro)
-- ═══════════════════════════════════════════════════════════════════════════
-- Los seis existen con sus ítems (89); el rango válido sale de `opciones` cuando no
-- hay `rango` (AAQ-II 1-7, SWLS 1-7, DASS-21 0-3, PCL-5 0-4, Rosenberg 1-4) o de
-- `rango` (SCS 1-5); suman AAQ-II, SWLS y PCL-5; DASS-21, Rosenberg y SCS no calculan
-- puntaje en la base (puntaje = ninguno); un borrador parcial no se valida; el
-- paciente no recibe el puntaje en mis_tareas() (condición de uso del DASS-21);
-- `fuente` y `aviso` quedan en el material. Termina en ROLLBACK.
-- Resultado esperado: "PRUEBA TESTS LIBRES: OK (14/14)".
-- ═══════════════════════════════════════════════════════════════════════════

begin;
do $$
declare
  t1 uuid := gen_random_uuid(); u1 uuid := gen_random_uuid();
  org uuid; pa uuid; n int; ok int := 0; fallo boolean; v_pt smallint;
  c_t1 text; c_pa text; mt jsonb; ta uuid; m uuid;
  -- recorre un test: crea la tarea, intenta entregar con un valor fuera de rango y luego completo
  claves text[] := array['aaq2', 'swls', 'dass21', 'pcl5', 'rosenberg', 'scs'];
  pre    text[] := array['aaq', 'swls', 'dass', 'pcl', 'ros', 'scs'];
  nit    int[]  := array[7, 5, 21, 20, 10, 26];
  mn     int[]  := array[1, 1, 0, 0, 1, 1];
  mx     int[]  := array[7, 7, 3, 4, 4, 5];
  i int;
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[t1, u1]) x;
  insert into organizaciones (nombre) values ('EJE (prueba tests libres)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en) values (t1, org, 'T1', 't1@ejemplo.invalid', now());
  insert into pacientes (organizacion_id, usuario_id, seudonimo, nombre_visible) values (org, u1, 'P-T', 'Paciente T') returning id into pa;
  insert into terapeuta_paciente (terapeuta_id, paciente_id, principal) values (t1, pa, true);
  c_t1 := json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text;
  c_pa := json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text;
  perform set_config('request.jwt.claims', c_t1, true);

  -- 1 · existen, con sus ítems
  select count(*) into n from materiales where tipo = 'cuestionario' and activo and clave = any (claves);
  if n <> 6 then raise exception 'FALLO: los seis tests existen (hay %)', n; end if;
  select sum(jsonb_array_length(campos->0->'items')) into n from materiales where clave = any (claves);
  if n <> 89 then raise exception 'FALLO: 89 ítems en total (hay %)', n; end if; ok := ok + 1;

  for i in 1..6 loop
    select id into m from materiales where clave = claves[i];
    insert into tareas (paciente_id, material_id, asignada_por) values (pa, m, t1) returning id into ta;
    insert into tarea_respuestas (tarea_id, paciente_id, respuestas) values (ta, pa, '{}'::jsonb);   -- borrador: no se valida
    -- fuera de rango por arriba
    begin
      update tarea_respuestas set respuestas = (select jsonb_object_agg(pre[i] || g, case when g = 1 then mx[i] + 1 else mn[i] end) from generate_series(1, nit[i]) g),
             entregada_en = now() where tarea_id = ta;
      fallo := false;
    exception when others then fallo := sqlerrm like 'Falta responder:%'; end;
    if not fallo then raise exception 'FALLO: % rechaza un valor fuera de rango (%)', claves[i], mx[i] + 1; end if;
    -- completo: todo en el mínimo + el máximo en el ítem 1
    update tarea_respuestas set respuestas = (select jsonb_object_agg(pre[i] || g, case when g = 1 then mx[i] else mn[i] end) from generate_series(1, nit[i]) g),
           entregada_en = now() where tarea_id = ta;
    select puntaje into v_pt from tarea_respuestas where tarea_id = ta;
    if claves[i] in ('aaq2', 'swls', 'pcl5') then
      if v_pt is distinct from (mx[i] + mn[i] * (nit[i] - 1))::smallint then
        raise exception 'FALLO: % suma % (dio %)', claves[i], mx[i] + mn[i] * (nit[i] - 1), v_pt; end if;
    else
      if v_pt is not null then raise exception 'FALLO: % no calcula puntaje en la base (dio %)', claves[i], v_pt; end if;
    end if;
    ok := ok + 1;   -- 2 a 7: uno por test
  end loop;

  -- 8 · el 0 queda fuera de rango en AAQ-II (1 a 7) y el 5 en Rosenberg (1 a 4)
  select id into m from materiales where clave = 'aaq2';
  insert into tareas (paciente_id, material_id, asignada_por) values (pa, m, t1) returning id into ta;
  insert into tarea_respuestas (tarea_id, paciente_id, respuestas) values (ta, pa, '{}'::jsonb);
  begin update tarea_respuestas set respuestas = (select jsonb_object_agg('aaq' || g, case when g = 4 then 0 else 4 end) from generate_series(1, 7) g), entregada_en = now() where tarea_id = ta; fallo := false;
  exception when others then fallo := sqlerrm like 'Falta responder:%'; end;
  if not fallo then raise exception 'FALLO: AAQ-II no acepta el 0'; end if; ok := ok + 1;

  -- 9 · lo guardado como borrador no pierde las respuestas parciales
  update tarea_respuestas set respuestas = '{"aaq1": 3}'::jsonb where tarea_id = ta;
  if (select respuestas->>'aaq1' from tarea_respuestas where tarea_id = ta) <> '3' or (select entregada_en from tarea_respuestas where tarea_id = ta) is not null
    then raise exception 'FALLO: el borrador parcial se guarda sin entregar'; end if; ok := ok + 1;

  -- 10-11 · el paciente ve el material pero no el puntaje (condición de uso del DASS-21)
  perform set_config('request.jwt.claims', c_pa, true); set local role authenticated;
  select x into mt from jsonb_array_elements(mis_tareas()) x where x->'material'->>'clave' = 'pcl5' limit 1;
  reset role;
  perform set_config('request.jwt.claims', c_t1, true);
  if mt is null or mt ? 'puntaje' or (mt->'material') ? 'puntaje' or mt::text ~ '"puntaje"\s*:\s*[0-9]'
    then raise exception 'FALLO: mis_tareas no entrega el puntaje al paciente'; end if; ok := ok + 1;
  if jsonb_array_length(mt->'material'->'campos'->0->'opciones') <> 5 then raise exception 'FALLO: el PCL-5 llega con sus cinco opciones'; end if; ok := ok + 1;

  -- 12-13 · fuente y aviso quedan en el material para el terapeuta
  if (select campos->0->>'aviso' from materiales where clave = 'pcl5') not like '%no ha sido validada%'
    then raise exception 'FALLO: el aviso de traducción no validada del PCL-5'; end if; ok := ok + 1;
  select count(*) into n from materiales where clave = any (claves) and length(campos->0->>'fuente') > 40;
  if n <> 6 then raise exception 'FALLO: los seis llevan su fuente (%)', n; end if; ok := ok + 1;

  -- 14 · PHQ-9 y GAD-7 siguen con su rango 0-3 por omisión
  select count(*) into n from materiales where clave in ('phq9', 'gad7') and not (campos->0 ? 'rango') and (campos->0 ? 'opciones');
  if n <> 2 then raise exception 'FALLO: PHQ-9 y GAD-7 conservan sus opciones (%)', n; end if; ok := ok + 1;

  if ok <> 14 then raise exception 'FALLO: se esperaban 14 comprobaciones y hubo %', ok; end if;
end $$;
select 'PRUEBA TESTS LIBRES: OK (14/14)' as resultado;
rollback;

-- ════════════════════════════════════════════════════════════════════════════
-- 47 · Evaluar por tres caminos  (14 dic 2026, pedido y aprobado por David)
-- ════════════════════════════════════════════════════════════════════════════
-- El paciente responde RUMBO, MAPA, GPS y los tests de tres formas, y todas
-- alimentan la misma información:
--   1. En consulta, en el dispositivo del terapeuta.
--   2. Por un enlace instantáneo (WhatsApp): de un solo uso, vence a los 30
--      minutos, sirve también para pacientes sin cuenta en la app.
--   3. Desde su app (como hasta hoy: guardar_tarea).
--
-- Los cuestionarios del enlace terminan en el mismo lugar que los de la app:
-- una tarea entregada (tareas + tarea_respuestas). Así comparten el puntaje,
-- la alerta de riesgo (db/23) y el historial. El GPS va a su sesión.
--
-- Además, este archivo corrige datos que el guardado desde Dafne descartaba
-- en silencio:
--   · la identificación ampliada de Datos (cédula, teléfono, correo, dirección,
--     representante, contacto de emergencia…)     → caso_paciente_datos.datos_ampliados
--   · la marca de hipótesis de cada relación       → aristas.hipotesis
--   · el avance de la guía de primera sesión       → casos.primera_sesion
--   · RUMBO, MAPA y GPS del caso: guardar_caso ahora los escribe. El GPS nunca
--     se borra desde Dafne: lo que llega vacío no pisa lo que respondió el
--     paciente (por la app o por el enlace).
--
-- Revierte la decisión del 18 sep ("Dafne nunca escribe RUMBO, MAPA ni GPS"):
-- David la cambió el 12 dic porque aplica MAPA en consulta y por enlace.
-- Prueba: 48_prueba_evaluar_tres_caminos.sql
-- ════════════════════════════════════════════════════════════════════════════


-- ── 1. Lugares para lo que se perdía ────────────────────────────────────────

alter table public.aristas
  add column if not exists hipotesis boolean not null default false;

alter table public.caso_paciente_datos
  add column if not exists datos_ampliados jsonb not null default '{}'::jsonb;
alter table public.caso_paciente_datos
  add constraint caso_paciente_datos_ampliados_check
  check (jsonb_typeof(datos_ampliados) = 'object' and octet_length(datos_ampliados::text) <= 50000);

alter table public.casos
  add column if not exists primera_sesion jsonb;
alter table public.casos
  add constraint casos_primera_sesion_check
  check (primera_sesion is null
         or (jsonb_typeof(primera_sesion) = 'object' and octet_length(primera_sesion::text) <= 20000));


-- ── 2. Escribir el caso: ahora con todo ─────────────────────────────────────

create or replace function app.escribir_caso(
  p_caso uuid, p_json jsonb, p_incluir_evaluaciones boolean
) returns void
language plpgsql security invoker set search_path = '' as $$
declare v_sesion uuid; v_reg uuid; v_el jsonb; v_i integer;
begin
  -- Datos del paciente: los seis de siempre en columnas; el resto de la ficha
  -- (cédula, teléfono, contacto de emergencia…) en datos_ampliados.
  insert into public.caso_paciente_datos (caso_id, nombre, edad, modalidad, terapeuta, motivo, notas, datos_ampliados)
  select p_caso,
         p_json->'patient'->>'name',     p_json->'patient'->>'age',
         p_json->'patient'->>'modality', p_json->'patient'->>'therapist',
         p_json->'patient'->>'reason',   p_json->'patient'->>'notes',
         case when jsonb_typeof(p_json->'patient') = 'object'
              then (p_json->'patient') - array['name','age','modality','therapist','reason','notes']
              else '{}'::jsonb end
  on conflict (caso_id) do update set
    nombre = excluded.nombre, edad = excluded.edad, modalidad = excluded.modalidad,
    terapeuta = excluded.terapeuta, motivo = excluded.motivo, notas = excluded.notas,
    datos_ampliados = excluded.datos_ampliados,
    actualizado_en = now();

  delete from public.nodos where caso_id = p_caso;

  insert into public.nodos (caso_id, id_local, etiqueta, dim, proceso, tipo, rol, xp, yp,
                            descripcion, funcion, central, evidencia, medidas,
                            impacto, accesibilidad, confianza, riesgo)
  select p_caso, (n->>'id')::integer, coalesce(n->>'label',''),
         nullif(n->>'dim','')::public.dim_eemm,
         nullif(n->>'process','')::public.proceso_eemm,
         nullif(n->>'type','')::public.tipo_nodo,
         nullif(n->>'role','')::public.rol_nodo,
         (n->>'xp')::numeric, (n->>'yp')::numeric,
         n->>'desc', n->>'fn', coalesce((n->>'central')::boolean, false),
         n->>'evidence', n->>'measures',
         (n->>'impact')::smallint, (n->>'accessibility')::smallint,
         (n->>'confidence')::smallint, (n->>'risk')::smallint
  from jsonb_array_elements(coalesce(p_json->'nodes','[]'::jsonb)) as n;

  insert into public.nodo_kernels (nodo_id, nombre_kernel)
  select d.id, k.valor
  from jsonb_array_elements(coalesce(p_json->'nodes','[]'::jsonb)) as n
  join public.nodos d on d.caso_id = p_caso and d.id_local = (n->>'id')::integer
  cross join lateral (
    select distinct jsonb_array_elements_text(coalesce(n->'kernels','[]'::jsonb)) as valor
  ) k
  where k.valor is not null and k.valor <> '';

  insert into public.aristas (caso_id, origen_local, destino_local, peso, bidireccional,
                              tipo, confianza, evidencia, hipotesis)
  select p_caso, (e->>'s')::integer, (e->>'t')::integer,
         least(3, greatest(1, coalesce((e->>'w')::numeric, 1)::integer))::smallint,
         coalesce((e->>'bidir')::boolean, false),
         nullif(e->>'type','')::public.tipo_arista,
         (e->>'confidence')::smallint, e->>'evidence',
         coalesce((e->>'hipotesis')::boolean, false)
  from jsonb_array_elements(coalesce(p_json->'edges','[]'::jsonb)) as e;

  insert into public.ciclo_principal (caso_id, nodo_local, orden)
  select p_caso, valor::integer, (orden - 1)::smallint
  from jsonb_array_elements_text(coalesce(p_json->'mainCycle','[]'::jsonb))
       with ordinality as t(valor, orden);

  insert into public.medida_vinculos (caso_id, nombre_medida, nodo_local)
  select distinct p_caso, m->>'measureName', (m->>'nodeId')::integer
  from jsonb_array_elements(coalesce(p_json->'measureLinks','[]'::jsonb)) as m
  where m->>'measureName' is not null;

  delete from public.eemm_notas where caso_id = p_caso;
  insert into public.eemm_notas (caso_id, clave, contenido)
  select p_caso, clave, valor
  from jsonb_each_text(coalesce(p_json->'eemm','{}'::jsonb)) as t(clave, valor)
  where coalesce(valor,'') <> '';

  insert into public.formulacion (caso_id, plantilla_modelo, modelo, desarrollo,
                                  mantenimiento, fortalezas, metas, preguntas)
  select p_caso,
         nullif(p_json->'formulation'->>'modelTemplate','')::public.plantilla_modelo,
         p_json->'formulation'->>'model',       p_json->'formulation'->>'development',
         p_json->'formulation'->>'maintenance', p_json->'formulation'->>'strengths',
         p_json->'formulation'->>'goals',       p_json->'formulation'->>'questions'
  on conflict (caso_id) do update set
    plantilla_modelo = excluded.plantilla_modelo, modelo = excluded.modelo,
    desarrollo = excluded.desarrollo, mantenimiento = excluded.mantenimiento,
    fortalezas = excluded.fortalezas, metas = excluded.metas,
    preguntas = excluded.preguntas, actualizado_en = now();

  delete from public.formulacion_objetivos where caso_id = p_caso;
  insert into public.formulacion_objetivos (caso_id, id_local, nodo_local, texto,
                                            indicador, estado, orden)
  select p_caso, o->>'id', (o->>'nodeId')::integer, o->>'text',
         o->>'indicator', o->>'status', (orden - 1)::smallint
  from jsonb_array_elements(coalesce(p_json->'formulation'->'objectives','[]'::jsonb))
       with ordinality as t(o, orden)
  where o->>'id' is not null;

  delete from public.historia_campos where caso_id = p_caso;
  insert into public.historia_campos (caso_id, clave, valor, valor_lista)
  select p_caso, clave,
         case when jsonb_typeof(valor) = 'array' then null else valor #>> '{}' end,
         case when jsonb_typeof(valor) = 'array'
              then array(select jsonb_array_elements_text(valor)) end
  from jsonb_each(coalesce(p_json->'historia','{}'::jsonb)) as t(clave, valor)
  where jsonb_typeof(valor) = 'array' or coalesce(valor #>> '{}','') <> '';

  insert into public.protocolos_caso (caso_id, contenido)
  values (p_caso, coalesce(p_json->'caseProtocols','{}'::jsonb))
  on conflict (caso_id) do update set
    contenido = excluded.contenido, actualizado_en = now();

  for v_el, v_i in
    select s, orden from jsonb_array_elements(coalesce(p_json->'sessions','[]'::jsonb))
         with ordinality as t(s, orden)
  loop
    insert into public.sesiones (caso_id, id_local, orden, fecha, tipo, estado, notas,
                                 adherencia_tareas, valoracion, resumen_ia, asesoria_ia)
    values (p_caso, (v_el->>'id')::integer, (v_i - 1)::smallint,
            nullif(v_el->>'date','')::date, nullif(v_el->>'tipo',''),
            coalesce(nullif(v_el->>'status','')::public.estado_sesion, 'realizada'),
            v_el->>'notes',
            (v_el->>'taskCompliance')::smallint, (v_el->>'sessionRating')::smallint,
            nullif(v_el->'aiSummary','null'::jsonb), nullif(v_el->'advice','null'::jsonb))
    on conflict (caso_id, id_local) do update set
      orden = excluded.orden, fecha = excluded.fecha, tipo = excluded.tipo,
      estado = excluded.estado, notas = excluded.notas,
      adherencia_tareas = excluded.adherencia_tareas, valoracion = excluded.valoracion,
      resumen_ia = excluded.resumen_ia, asesoria_ia = excluded.asesoria_ia,
      actualizado_en = now()
    returning id into v_sesion;

    delete from public.sesion_medidas where sesion_id = v_sesion;
    insert into public.sesion_medidas (sesion_id, nombre, valor)
    select v_sesion, m->>'name', (m->>'value')::numeric
    from jsonb_array_elements(coalesce(v_el->'measures','[]'::jsonb)) as m
    where m->>'name' is not null;

    delete from public.sesion_marcadores where sesion_id = v_sesion;
    insert into public.sesion_marcadores (sesion_id, marcador)
    select distinct v_sesion, f::public.marcador_sesion
    from jsonb_array_elements_text(coalesce(v_el->'flags','[]'::jsonb)) as f
    where f <> '';

    delete from public.sesion_supervision where sesion_id = v_sesion;
    if v_el->'supervisionNotes' is not null and v_el->>'supervisionNotes' <> 'null' then
      insert into public.sesion_supervision (sesion_id, fecha, oportunidades,
                                             para_supervision, riesgos_clinicos, notas_terapeuta)
      values (v_sesion,
              nullif(v_el->'supervisionNotes'->>'date','')::timestamptz,
              v_el->'supervisionNotes'->>'oportunidades',
              v_el->'supervisionNotes'->>'para_supervision',
              v_el->'supervisionNotes'->>'riesgos_clinicos',
              v_el->'supervisionNotes'->>'therapistNotes');
    end if;

    -- GPS: lo que llega vacío no borra lo que ya está (lo pudo responder el
    -- paciente por su app o por un enlace mientras el caso estaba abierto).
    if p_incluir_evaluaciones and jsonb_typeof(v_el->'gps') = 'object' then
      update public.sesiones set
        gps_escuchado  = coalesce(round(nullif(v_el->'gps'->>'escuchado','')::numeric)::smallint,  gps_escuchado),
        gps_importante = coalesce(round(nullif(v_el->'gps'->>'importante','')::numeric)::smallint, gps_importante),
        gps_relacion   = coalesce(round(nullif(v_el->'gps'->>'relacion','')::numeric)::smallint,   gps_relacion),
        gps_avance     = coalesce(round(nullif(v_el->'gps'->>'avance','')::numeric)::smallint,     gps_avance),
        gps_llevo      = coalesce(nullif(v_el->'gps'->>'llevo',''),  gps_llevo),
        gps_semana     = coalesce(nullif(v_el->'gps'->>'semana',''), gps_semana)
      where id = v_sesion;
    end if;
  end loop;

  delete from public.sesiones
   where caso_id = p_caso
     and id_local not in (
       select (s->>'id')::integer
       from jsonb_array_elements(coalesce(p_json->'sessions','[]'::jsonb)) as s);

  delete from public.compuertas where caso_id = p_caso;
  for v_el in select c from jsonb_array_elements(coalesce(p_json->'compuertas','[]'::jsonb)) as t(c)
  loop
    insert into public.compuertas (caso_id, id_local, sesion_num, fecha, fila, decision,
                                   divergencia, paciente_explica, proximo_mapa, que_cambia)
    values (p_caso, (v_el->>'id')::integer, (v_el->>'session')::integer,
            nullif(v_el->>'date','')::date, (v_el->>'fila')::smallint, v_el->>'decision',
            (v_el->>'divergencia')::boolean, (v_el->>'pacienteExplica')::boolean,
            (v_el->>'proximoMapa')::integer, v_el->>'queCambia')
    returning id into v_reg;

    insert into public.compuerta_evidencia (compuerta_id, indice)
    select distinct v_reg, valor::smallint
    from jsonb_array_elements_text(coalesce(v_el->'evidencia','[]'::jsonb)) as valor;

    insert into public.compuerta_preguntas (compuerta_id, indice)
    select distinct v_reg, valor::smallint
    from jsonb_array_elements_text(coalesce(v_el->'preguntas','[]'::jsonb)) as valor;
  end loop;

  delete from public.arf_versiones where caso_id = p_caso;
  insert into public.arf_versiones (caso_id, id_local, etiqueta, fecha, snapshot)
  select p_caso, (v->>'id')::integer, v->>'label', nullif(v->>'date','')::date,
         jsonb_build_object('nodes', v->'nodes', 'edges', v->'edges',
                            'mainCycle', v->'mainCycle', 'formulation', v->'formulation')
  from jsonb_array_elements(coalesce(p_json->'arfVersions','[]'::jsonb)) as v;

  if p_incluir_evaluaciones then
    delete from public.rumbo_registros where caso_id = p_caso;
    for v_el in select r from jsonb_array_elements(coalesce(p_json->'pbat','[]'::jsonb)) as t(r)
    loop
      insert into public.rumbo_registros (caso_id, id_local, sesion_num, fecha)
      values (p_caso, (v_el->>'id')::integer, (v_el->>'session')::integer,
              nullif(v_el->>'date','')::date)
      returning id into v_reg;
      insert into public.rumbo_items (registro_id, item_clave, valor)
      select v_reg, clave, valor::numeric
      from jsonb_each_text(coalesce(v_el->'items','{}'::jsonb)) as t(clave, valor);
    end loop;

    delete from public.mapa_registros where caso_id = p_caso;
    for v_el in select m from jsonb_array_elements(coalesce(p_json->'mapa','[]'::jsonb)) as t(m)
    loop
      insert into public.mapa_registros (caso_id, id_local, sesion_num, fecha, tipo,
                                         registro, origen, flex_global, inflex_global,
                                         cfq, vq_progreso, vq_obstruccion, who5)
      values (p_caso, (v_el->>'id')::integer, (v_el->>'session')::integer,
              nullif(v_el->>'date','')::date, v_el->>'tipo', v_el->>'registro', v_el->>'source',
              (v_el->'scores'->>'flexGlobal')::numeric, (v_el->'scores'->>'inflexGlobal')::numeric,
              (v_el->'scores'->>'cfq')::numeric, (v_el->'scores'->>'vqProgreso')::numeric,
              (v_el->'scores'->>'vqObstruccion')::numeric, (v_el->'scores'->>'who5')::numeric)
      returning id into v_reg;
      insert into public.mapa_hexaflex (registro_id, polo, valor)
      select v_reg, clave, valor::numeric
      from jsonb_each_text(coalesce(v_el->'scores'->'hexaflex','{}'::jsonb)) as t(clave, valor);
    end loop;
  end if;

  update public.casos set
    version_esquema    = coalesce(p_json->>'version', version_esquema),
    app_origen         = coalesce(p_json->>'app', app_origen),
    exportado_en       = coalesce(nullif(p_json->>'exported_at','')::timestamptz, now()),
    nombre_caso        = coalesce(nullif(p_json->'patient'->>'name',''), nombre_caso),
    biblioteca_kernels = p_json->'kernelLibrary',
    primera_sesion     = case when jsonb_typeof(p_json->'primeraSesion') = 'object'
                              then p_json->'primeraSesion' else primera_sesion end
  where id = p_caso;
end $$;


-- guardar_caso escribe ahora también RUMBO, MAPA y GPS (antes: false).
create or replace function public.guardar_caso(p_caso uuid, p_json jsonb, p_version integer)
returns integer
language plpgsql security invoker set search_path = '' as $$
declare v_actual integer; v_paciente uuid;
begin
  select version, paciente_id into v_actual, v_paciente
    from public.casos where id = p_caso for update;
  if v_actual is null then
    raise exception 'Caso no encontrado o sin permiso para escribirlo';
  end if;
  if v_actual <> p_version then
    raise exception 'El caso cambió desde que lo abriste (versión % en la base, % enviada)',
      v_actual, p_version using errcode = 'P0409';
  end if;
  perform app.escribir_caso(p_caso, p_json, true);
  perform app.registrar_acceso('rpc:guardar_caso', 'casos', p_caso::text, v_paciente);
  select version into v_actual from public.casos where id = p_caso;
  return v_actual;
end $$;


-- ── 3. Leer el caso: devuelve también lo nuevo ──────────────────────────────

create or replace function public.exportar_caso(p_caso uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'version', c.version_esquema,
    'app', coalesce(c.app_origen, 'DAFNE'),
    'exported_at', to_char(c.exportado_en at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'patient', coalesce(d.datos_ampliados, '{}'::jsonb) || jsonb_build_object(
      'name', coalesce(d.nombre,''), 'age', coalesce(d.edad,''),
      'modality', coalesce(d.modalidad,''), 'therapist', coalesce(d.terapeuta,''),
      'reason', coalesce(d.motivo,''), 'notes', coalesce(d.notas,'')),
    'nodes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id_local, 'label', n.etiqueta, 'dim', coalesce(n.dim::text,''),
        'process', coalesce(n.proceso::text,''), 'type', coalesce(n.tipo::text,''),
        'role', coalesce(n.rol::text,''), 'xp', n.xp, 'yp', n.yp,
        'desc', coalesce(n.descripcion,''), 'fn', coalesce(n.funcion,''),
        'central', n.central, 'evidence', coalesce(n.evidencia,''),
        'measures', coalesce(n.medidas,''),
        'kernels', coalesce((select jsonb_agg(k.nombre_kernel order by k.nombre_kernel)
                               from public.nodo_kernels k where k.nodo_id = n.id), '[]'::jsonb),
        'impact', n.impacto, 'accessibility', n.accesibilidad,
        'confidence', n.confianza, 'risk', n.riesgo) order by n.id_local)
      from public.nodos n where n.caso_id = c.id), '[]'::jsonb),
    'edges', coalesce((
      select jsonb_agg(jsonb_build_object(
        's', a.origen_local, 't', a.destino_local, 'w', a.peso,
        'bidir', a.bidireccional, 'type', coalesce(a.tipo::text,''),
        'confidence', a.confianza, 'evidence', coalesce(a.evidencia,''),
        'hipotesis', a.hipotesis)
        order by a.origen_local, a.destino_local)
      from public.aristas a where a.caso_id = c.id), '[]'::jsonb),
    'mainCycle', coalesce((
      select jsonb_agg(cp.nodo_local order by cp.orden)
      from public.ciclo_principal cp where cp.caso_id = c.id), '[]'::jsonb),
    'eemm', coalesce((
      select jsonb_object_agg(e.clave, e.contenido)
      from public.eemm_notas e where e.caso_id = c.id), '{}'::jsonb),
    'caseProtocols', coalesce(pr.contenido, '{}'::jsonb),
    'formulation', jsonb_build_object(
      'modelTemplate', coalesce(f.plantilla_modelo::text,''),
      'model', coalesce(f.modelo,''), 'development', coalesce(f.desarrollo,''),
      'maintenance', coalesce(f.mantenimiento,''), 'strengths', coalesce(f.fortalezas,''),
      'goals', coalesce(f.metas,''), 'questions', coalesce(f.preguntas,''),
      'objectives', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', o.id_local, 'nodeId', o.nodo_local, 'text', o.texto,
          'indicator', o.indicador, 'status', o.estado) order by o.orden)
        from public.formulacion_objetivos o where o.caso_id = c.id), '[]'::jsonb)),
    'historia', coalesce((
      select jsonb_object_agg(h.clave,
               case when h.valor_lista is not null
                    then to_jsonb(h.valor_lista) else to_jsonb(h.valor) end)
      from public.historia_campos h where h.caso_id = c.id), '{}'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id_local, 'date', coalesce(s.fecha::text,''), 'tipo', coalesce(s.tipo,''),
        'status', s.estado::text, 'notes', coalesce(s.notas,''),
        'taskCompliance', s.adherencia_tareas, 'sessionRating', s.valoracion,
        'measures', coalesce((select jsonb_agg(jsonb_build_object('name', m.nombre, 'value', m.valor)
                                order by m.nombre)
                                from public.sesion_medidas m where m.sesion_id = s.id), '[]'::jsonb),
        'flags', coalesce((select jsonb_agg(mk.marcador::text order by mk.marcador)
                             from public.sesion_marcadores mk where mk.sesion_id = s.id), '[]'::jsonb),
        'aiSummary', s.resumen_ia, 'advice', s.asesoria_ia,
        'supervisionNotes', (
          select jsonb_build_object(
            'date', to_char(sv.fecha at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            'oportunidades', coalesce(sv.oportunidades,''),
            'para_supervision', coalesce(sv.para_supervision,''),
            'riesgos_clinicos', coalesce(sv.riesgos_clinicos,''),
            'therapistNotes', coalesce(sv.notas_terapeuta,''))
          from public.sesion_supervision sv where sv.sesion_id = s.id),
        'gps', jsonb_build_object(
          'escuchado', s.gps_escuchado, 'importante', s.gps_importante,
          'relacion', s.gps_relacion, 'avance', s.gps_avance,
          'llevo', coalesce(s.gps_llevo,''), 'semana', coalesce(s.gps_semana,'')))
        order by s.orden)
      from public.sesiones s where s.caso_id = c.id), '[]'::jsonb),
    'sessionNotes', coalesce((
      select jsonb_agg(coalesce(s.notas,'') order by s.orden)
      from public.sesiones s where s.caso_id = c.id), '[]'::jsonb),
    'measureLinks', coalesce((
      select jsonb_agg(jsonb_build_object('measureName', v.nombre_medida, 'nodeId', v.nodo_local)
             order by v.nombre_medida)
      from public.medida_vinculos v where v.caso_id = c.id), '[]'::jsonb),
    'pbat', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id_local, 'session', r.sesion_num, 'date', coalesce(r.fecha::text,''),
        'items', coalesce((select jsonb_object_agg(i.item_clave, i.valor)
                             from public.rumbo_items i where i.registro_id = r.id), '{}'::jsonb))
        order by r.id_local)
      from public.rumbo_registros r where r.caso_id = c.id), '[]'::jsonb),
    'mapa', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id_local, 'session', m.sesion_num, 'date', coalesce(m.fecha::text,''),
        'tipo', coalesce(m.tipo,''), 'registro', coalesce(m.registro,''),
        'source', coalesce(m.origen,''),
        'scores', jsonb_build_object(
          'flexGlobal', m.flex_global, 'inflexGlobal', m.inflex_global,
          'hexaflex', coalesce((select jsonb_object_agg(hx.polo, hx.valor)
                                  from public.mapa_hexaflex hx where hx.registro_id = m.id), '{}'::jsonb),
          'cfq', m.cfq, 'vqProgreso', m.vq_progreso,
          'vqObstruccion', m.vq_obstruccion, 'who5', m.who5))
        order by m.id_local)
      from public.mapa_registros m where m.caso_id = c.id), '[]'::jsonb),
    'compuertas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id_local, 'session', g.sesion_num, 'date', coalesce(g.fecha::text,''),
        'fila', g.fila, 'decision', coalesce(g.decision,''), 'divergencia', g.divergencia,
        'pacienteExplica', g.paciente_explica, 'proximoMapa', g.proximo_mapa,
        'queCambia', coalesce(g.que_cambia,''),
        'evidencia', coalesce((select jsonb_agg(ev.indice order by ev.indice)
                                 from public.compuerta_evidencia ev where ev.compuerta_id = g.id), '[]'::jsonb),
        'preguntas', coalesce((select jsonb_agg(pg.indice order by pg.indice)
                                 from public.compuerta_preguntas pg where pg.compuerta_id = g.id), '[]'::jsonb))
        order by g.id_local)
      from public.compuertas g where g.caso_id = c.id), '[]'::jsonb),
    'arfVersions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', av.id_local, 'label', coalesce(av.etiqueta,''), 'date', coalesce(av.fecha::text,''),
        'nodes', av.snapshot->'nodes', 'edges', av.snapshot->'edges',
        'mainCycle', av.snapshot->'mainCycle', 'formulation', av.snapshot->'formulation')
        order by av.id_local)
      from public.arf_versiones av where av.caso_id = c.id), '[]'::jsonb)
  )
  || case when c.biblioteca_kernels is null then '{}'::jsonb
          else jsonb_build_object('kernelLibrary', c.biblioteca_kernels) end
  || case when c.primera_sesion is null then '{}'::jsonb
          else jsonb_build_object('primeraSesion', c.primera_sesion) end
  from public.casos c
  left join public.caso_paciente_datos d on d.caso_id = c.id
  left join public.formulacion        f on f.caso_id = c.id
  left join public.protocolos_caso   pr on pr.caso_id = c.id
  where c.id = p_caso;
$$;


-- ── 4. Enlaces de evaluación ────────────────────────────────────────────────
-- Se guarda la huella del enlace (sha256), nunca el enlace. Un enlace lleva
-- uno o varios cuestionarios (cada uno es una tarea del paciente) y, si se
-- pide, el GPS de una sesión. canal 'consulta' = se abre en el dispositivo del
-- terapeuta: no pide consentimiento (lo cubre el consentimiento informado
-- firmado) y dura 90 minutos en vez de 30.

create table public.enlaces_evaluacion (
  id                     uuid primary key default gen_random_uuid(),
  token_sha256           text not null unique check (token_sha256 ~ '^[0-9a-f]{64}$'),
  paciente_id            uuid not null references public.pacientes(id) on delete cascade,
  creado_por             uuid not null references public.terapeutas(id),
  tareas                 uuid[] not null default '{}',
  sesion_id              uuid references public.sesiones(id) on delete set null,
  canal                  text not null default 'enlace' check (canal in ('enlace', 'consulta')),
  creado_en              timestamptz not null default now(),
  expira_en              timestamptz not null,
  consentido_en          timestamptz,
  consentimiento_version text check (length(consentimiento_version) <= 40),
  terminado_en           timestamptz,
  cancelado_en           timestamptz,
  check (cardinality(tareas) > 0 or sesion_id is not null)
);
create index enlaces_evaluacion_paciente on public.enlaces_evaluacion (paciente_id, creado_en desc);

alter table public.enlaces_evaluacion enable row level security;
alter table public.enlaces_evaluacion force row level security;
create policy enlaces_terapeuta_leer on public.enlaces_evaluacion
  for select to authenticated using (app.soy_terapeuta_de(paciente_id));
revoke all on public.enlaces_evaluacion from public, anon, authenticated;
grant select on public.enlaces_evaluacion to authenticated;

comment on table public.enlaces_evaluacion is
  'Enlaces de un solo uso para responder evaluaciones sin cuenta (WhatsApp) o en consulta. Solo la huella del enlace; el consentimiento del enlace queda en consentido_en.';


create function app.huella(p_token text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256'), 'hex');
$$;
revoke execute on function app.huella(text) from public, anon, authenticated;


-- Al crear tareas por enlace no se manda el correo de "tienes una tarea".
create or replace function app.avisar_tarea() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('app.sin_aviso', true), '') = 'si' then return new; end if;
  perform app.anotar_aviso(new.paciente_id, 'tarea');
  return new;
end $$;
revoke execute on function app.avisar_tarea() from public, anon, authenticated;


-- Custodia de la tarea: igual que antes, más una puerta: responder_enlace
-- puede entregar la tarea exacta que marca (y solo esa, de pendiente a
-- entregada).
create or replace function app.custodiar_tarea() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_paciente_de uuid;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.materiales m
                    where m.id = new.material_id and m.activo
                      and (m.creado_por is null or m.creado_por = auth.uid())) then
      raise exception 'Material inexistente, inactivo o de otro terapeuta';
    end if;
    new.asignada_por := auth.uid();
    new.asignada_en  := now();
    new.estado       := 'pendiente';
    new.entregada_en := null;
    new.revisada_en  := null;
  else
    if new.paciente_id  is distinct from old.paciente_id
       or new.material_id  is distinct from old.material_id
       or new.asignada_por is distinct from old.asignada_por
       or new.asignada_en  is distinct from old.asignada_en then
      raise exception 'La asignación no cambia de paciente ni de material: crea otra tarea';
    end if;
    if coalesce(current_setting('app.entrega_enlace', true), '') = new.id::text then
      if not (old.estado = 'pendiente' and new.estado = 'entregada') then
        raise exception 'Por enlace solo se entrega una tarea pendiente';
      end if;
      new.entregada_en := now();
    elsif app.mi_paciente_id() is not null then
      if not (old.estado = 'pendiente' and new.estado = 'entregada') then
        raise exception 'Solo puedes entregar una tarea pendiente';
      end if;
      new.entregada_en := now();
    else
      if new.estado is distinct from old.estado and not (
           (old.estado = 'pendiente' and new.estado = 'omitida')
        or (old.estado = 'omitida'   and new.estado = 'pendiente')
        or (old.estado = 'entregada' and new.estado = 'revisada')) then
        raise exception 'Cambio de estado no permitido: % → %', old.estado, new.estado;
      end if;
      new.entregada_en := old.entregada_en;
      new.revisada_en  := case when new.estado = 'revisada' then coalesce(old.revisada_en, now()) end;
    end if;
    new.actualizado_en := now();
  end if;

  if new.parte_id is not null then
    select c.paciente_id into v_paciente_de
      from public.partes_sesion p join public.sesiones s on s.id = p.sesion_id
      join public.casos c on c.id = s.caso_id where p.id = new.parte_id;
    if v_paciente_de is distinct from new.paciente_id then
      raise exception 'El parte de sesión no es de este paciente';
    end if;
  end if;
  if new.nodo_id is not null then
    select c.paciente_id into v_paciente_de
      from public.nodos n join public.casos c on c.id = n.caso_id where n.id = new.nodo_id;
    if v_paciente_de is distinct from new.paciente_id then
      raise exception 'El nodo no es del caso de este paciente';
    end if;
  end if;
  return new;
end $$;
revoke execute on function app.custodiar_tarea() from public, anon;


-- ── 4a. El terapeuta crea el enlace ─────────────────────────────────────────
-- p_claves: claves de materiales tipo cuestionario del catálogo ('rumbo',
-- 'mapa_mpfi24', 'phq9'…) y/o 'gps'. Para el GPS hace falta el caso y el
-- número local de la sesión (ya guardada). Devuelve el enlace una sola vez.

create function public.crear_enlace_evaluacion(
  p_paciente uuid, p_claves text[],
  p_caso uuid default null, p_sesion_local integer default null,
  p_canal text default 'enlace'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_clave text; v_tarea uuid; v_tareas uuid[] := '{}'; v_sesion uuid;
  v_token text; v_id uuid; v_exp timestamptz;
begin
  if not app.soy_terapeuta_de(p_paciente) then
    raise exception 'No autorizado: no es tu paciente o falta tu código de 6 dígitos' using errcode = '42501';
  end if;
  if p_canal is null or p_canal not in ('enlace', 'consulta') then
    raise exception 'Canal inválido';
  end if;
  if p_claves is null or cardinality(p_claves) = 0 or cardinality(p_claves) > 10 then
    raise exception 'Elige entre 1 y 10 evaluaciones';
  end if;

  perform set_config('app.sin_aviso', 'si', true);
  for v_clave in
    select x from unnest(p_claves) with ordinality as u(x, o) group by x order by min(o)
  loop
    if v_clave = 'gps' then
      select s.id into v_sesion
        from public.sesiones s join public.casos c on c.id = s.caso_id
       where s.caso_id = p_caso and c.paciente_id = p_paciente and s.id_local = p_sesion_local;
      if v_sesion is null then
        raise exception 'Para el GPS, la sesión tiene que estar guardada en el caso';
      end if;
      if exists (select 1 from public.sesiones where id = v_sesion and gps_escuchado is not null) then
        raise exception 'Esta sesión ya tiene su GPS';
      end if;
    else
      v_tarea := null;
      insert into public.tareas (paciente_id, material_id)
      select p_paciente, m.id from public.materiales m
       where m.clave = v_clave and m.tipo = 'cuestionario' and m.activo and m.creado_por is null
      returning id into v_tarea;
      if v_tarea is null then raise exception 'Evaluación desconocida: %', v_clave; end if;
      v_tareas := v_tareas || v_tarea;
    end if;
  end loop;
  perform set_config('app.sin_aviso', '', true);

  v_token := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_');
  v_exp := now() + case when p_canal = 'consulta' then interval '90 minutes' else interval '30 minutes' end;
  insert into public.enlaces_evaluacion (token_sha256, paciente_id, creado_por, tareas, sesion_id, canal, expira_en)
  values (app.huella(v_token), p_paciente, auth.uid(), v_tareas, v_sesion, p_canal, v_exp)
  returning id into v_id;

  insert into public.registro_accesos (actor, accion, tabla, fila_id, paciente_id)
  values (auth.uid(), 'rpc:crear_enlace_evaluacion', 'enlaces_evaluacion', v_id::text, p_paciente);

  return jsonb_build_object('id', v_id, 'token', v_token, 'expira_en', v_exp,
                            'tareas', to_jsonb(v_tareas), 'canal', p_canal);
end $$;


-- El terapeuta cancela un enlace: se cierra y lo que quedó sin responder se retira.
create function public.cancelar_enlace_evaluacion(p_enlace uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.enlaces_evaluacion;
begin
  select * into v from public.enlaces_evaluacion where id = p_enlace;
  if v.id is null or not app.soy_terapeuta_de(v.paciente_id) then
    raise exception 'Enlace inexistente o no autorizado' using errcode = '42501';
  end if;
  update public.enlaces_evaluacion set cancelado_en = now()
   where id = p_enlace and cancelado_en is null and terminado_en is null;
  update public.tareas set estado = 'omitida' where id = any (v.tareas) and estado = 'pendiente';
end $$;


-- ── 4b. La página del enlace (sin cuenta) ───────────────────────────────────

create function app.enlace_vigente(p_token text) returns public.enlaces_evaluacion
language sql stable security definer set search_path = '' as $$
  select * from public.enlaces_evaluacion
   where token_sha256 = app.huella(p_token)
     and cancelado_en is null and terminado_en is null and expira_en > now();
$$;
revoke execute on function app.enlace_vigente(text) from public, anon, authenticated;


-- Qué hay que responder. No devuelve el nombre del paciente: si el enlace se
-- reenvía por error, no dice de quién es.
create function public.leer_enlace(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v public.enlaces_evaluacion; v_ter text; v_inst jsonb;
begin
  select * into v from public.enlaces_evaluacion where token_sha256 = app.huella(p_token);
  if v.id is null then return jsonb_build_object('estado', 'invalido'); end if;
  if v.cancelado_en is not null then return jsonb_build_object('estado', 'cancelado'); end if;
  if v.terminado_en is not null then return jsonb_build_object('estado', 'terminado'); end if;
  if v.expira_en <= now() then return jsonb_build_object('estado', 'vencido'); end if;

  select nombre into v_ter from public.terapeutas where id = v.creado_por;
  select jsonb_agg(jsonb_build_object(
           'clave', m.clave, 'titulo', m.titulo, 'intro', m.intro,
           'def', m.campos->0, 'pendiente', t.estado = 'pendiente') order by u.o)
    into v_inst
    from unnest(v.tareas) with ordinality as u(id, o)
    join public.tareas t on t.id = u.id
    join public.materiales m on m.id = t.material_id;

  return jsonb_build_object(
    'estado', 'vigente', 'terapeuta', v_ter, 'canal', v.canal,
    'requiere_consentimiento', v.canal = 'enlace' and v.consentido_en is null,
    'expira_en', v.expira_en,
    'instrumentos', coalesce(v_inst, '[]'::jsonb),
    'gps', case when v.sesion_id is null then null
                else jsonb_build_object('pendiente', not exists (
                  select 1 from public.sesiones where id = v.sesion_id and gps_escuchado is not null)) end);
end $$;


-- El paciente acepta cómo se guardan sus respuestas. Desde ahí tiene una hora.
create function public.aceptar_enlace(p_token text, p_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.enlaces_evaluacion;
begin
  v := app.enlace_vigente(p_token);
  if v.id is null then
    raise exception 'Este enlace venció o ya se usó. Pide uno nuevo a tu terapeuta.';
  end if;
  update public.enlaces_evaluacion set
    consentido_en          = coalesce(consentido_en, now()),
    consentimiento_version = coalesce(consentimiento_version, left(p_version, 40)),
    expira_en              = greatest(expira_en, now() + interval '60 minutes')
  where id = v.id;
  insert into public.registro_accesos (actor, accion, tabla, fila_id, paciente_id)
  values (null, 'rpc:aceptar_enlace', 'enlaces_evaluacion', v.id::text, v.paciente_id);
end $$;


-- Entrega un cuestionario (p_clave = clave del material) o el GPS (p_clave =
-- 'gps', respuestas {escuchado, importante, relacion, avance, llevo, semana}).
-- El puntaje y la alerta de riesgo los calcula la base, como en la app.
create function public.responder_enlace(p_token text, p_clave text, p_respuestas jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.enlaces_evaluacion; v_tarea uuid; v_n smallint[]; v_k text; v_x text; v_fin boolean;
begin
  v := app.enlace_vigente(p_token);
  if v.id is null then
    raise exception 'Este enlace venció o ya se usó. Pide uno nuevo a tu terapeuta.';
  end if;
  if v.canal = 'enlace' and v.consentido_en is null then
    raise exception 'Antes de responder, acepta cómo se guardan tus respuestas';
  end if;
  if p_respuestas is null or jsonb_typeof(p_respuestas) <> 'object'
     or octet_length(p_respuestas::text) > 20000 then
    raise exception 'Respuestas con formato inválido';
  end if;

  if p_clave = 'gps' then
    if v.sesion_id is null then raise exception 'Este enlace no incluye el GPS'; end if;
    foreach v_k in array array['escuchado', 'importante', 'relacion', 'avance'] loop
      v_x := p_respuestas->>v_k;
      if v_x is null or v_x !~ '^[0-9]{1,3}$' or v_x::int > 100 then
        raise exception 'Las respuestas del GPS van de 0 a 100';
      end if;
      v_n := v_n || v_x::smallint;
    end loop;
    update public.sesiones set
      gps_escuchado = v_n[1], gps_importante = v_n[2], gps_relacion = v_n[3], gps_avance = v_n[4],
      gps_llevo  = nullif(btrim(left(p_respuestas->>'llevo', 2000)), ''),
      gps_semana = nullif(btrim(left(p_respuestas->>'semana', 2000)), '')
    where id = v.sesion_id and gps_escuchado is null;
    if not found then raise exception 'El GPS de esta sesión ya está respondido'; end if;
    insert into public.registro_accesos (actor, accion, tabla, fila_id, paciente_id)
    values (null, 'rpc:responder_enlace', 'sesiones', v.sesion_id::text, v.paciente_id);
  else
    select t.id into v_tarea
      from public.tareas t join public.materiales m on m.id = t.material_id
     where t.id = any (v.tareas) and m.clave = p_clave and t.estado = 'pendiente'
     for update of t;
    if v_tarea is null then
      raise exception 'Este cuestionario ya se respondió o no está en el enlace';
    end if;
    insert into public.tarea_respuestas (tarea_id, paciente_id, respuestas, actualizado_en, entregada_en)
    values (v_tarea, v.paciente_id, p_respuestas, now(), now())
    on conflict (tarea_id) do update
      set respuestas = excluded.respuestas, actualizado_en = now(), entregada_en = now();
    perform set_config('app.entrega_enlace', v_tarea::text, true);
    update public.tareas set estado = 'entregada' where id = v_tarea;
    perform set_config('app.entrega_enlace', '', true);
    insert into public.registro_accesos (actor, accion, tabla, fila_id, paciente_id)
    values (null, 'rpc:responder_enlace', 'tareas', v_tarea::text, v.paciente_id);
  end if;

  v_fin := not exists (select 1 from public.tareas where id = any (v.tareas) and estado = 'pendiente')
           and (v.sesion_id is null
                or exists (select 1 from public.sesiones where id = v.sesion_id and gps_escuchado is not null));
  if v_fin then
    update public.enlaces_evaluacion set terminado_en = now() where id = v.id;
  end if;
  return jsonb_build_object('terminado', v_fin);
end $$;


-- ── 5. Permisos ─────────────────────────────────────────────────────────────
-- Supabase da EXECUTE a anon por defecto: se quita y se da solo donde va.

revoke execute on function public.crear_enlace_evaluacion(uuid, text[], uuid, integer, text) from public, anon;
grant  execute on function public.crear_enlace_evaluacion(uuid, text[], uuid, integer, text) to authenticated;
revoke execute on function public.cancelar_enlace_evaluacion(uuid) from public, anon;
grant  execute on function public.cancelar_enlace_evaluacion(uuid) to authenticated;

revoke execute on function public.leer_enlace(text)                  from public;
revoke execute on function public.aceptar_enlace(text, text)         from public;
revoke execute on function public.responder_enlace(text, text, jsonb) from public;
grant  execute on function public.leer_enlace(text)                  to anon, authenticated;
grant  execute on function public.aceptar_enlace(text, text)         to anon, authenticated;
grant  execute on function public.responder_enlace(text, text, jsonb) to anon, authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- 06 · Guardar y cargar el caso entero
-- ════════════════════════════════════════════════════════════════════════════
--
-- La app sigue trabajando con el mismo JSON v1.0 en memoria. Estas funciones
-- son el único puente hacia las tablas:
--
--   cargar_caso(caso)              → { version, caso }   para abrir
--   exportar_caso(caso)            → JSON v1.0 puro      para exportar a archivo
--   guardar_caso(caso, json, ver)  → versión nueva       para guardar
--   importar_caso(paciente, json)  → id del caso         una vez, al migrar
--
-- Por qué una función y no escribir tabla por tabla desde el navegador:
--   · Atómico: un caso nunca queda guardado a medias.
--   · Un viaje de red en vez de decenas.
--   · `security invoker`: corren con los permisos de quien llama, así que el
--     RLS es la única regla de acceso. La función no puede hacer nada que el
--     terapeuta no pudiera hacer escribiendo directamente.
--
-- QUÉ NO ESCRIBE `guardar_caso` (decisión de David, 18 sep 2026)
--   Las evaluaciones son del paciente: las responde en su app. Esta función
--   NO toca rumbo_registros, rumbo_items, mapa_registros, mapa_hexaflex ni las
--   columnas gps_* de sesiones. Así el terapeuta no puede pisar lo que el
--   paciente respondió, aunque tenga el caso abierto desde antes.
--   `importar_caso` sí las escribe: es la única puerta, y solo una vez, para
--   traer lo que ya estaba registrado a mano en los casos locales.
--
-- El formato de entrada es la salida de `buildCaseJSON()`. Los campos raíz
-- `session_summary` y `supervision` que traen los archivos de la skill NO se
-- manejan aquí: la app ya los pliega dentro de la sesión al cargar el archivo,
-- y lo que llega a estas funciones viene ya plegado.
-- ════════════════════════════════════════════════════════════════════════════


-- ── Escritor interno ────────────────────────────────────────────────────────
-- Vive en `app` para que no se exponga por REST. Asume que quien llama ya
-- comprobó permiso y versión.

create function app.escribir_caso(
  p_caso uuid, p_json jsonb, p_incluir_evaluaciones boolean
) returns void
language plpgsql security invoker set search_path = '' as $$
declare v_sesion uuid; v_reg uuid; v_el jsonb; v_i integer;
begin
  -- ── datos del paciente en el caso (fila única) ──
  insert into public.caso_paciente_datos (caso_id, nombre, edad, modalidad, terapeuta, motivo, notas)
  select p_caso,
         p_json->'patient'->>'name',     p_json->'patient'->>'age',
         p_json->'patient'->>'modality', p_json->'patient'->>'therapist',
         p_json->'patient'->>'reason',   p_json->'patient'->>'notes'
  on conflict (caso_id) do update set
    nombre = excluded.nombre, edad = excluded.edad, modalidad = excluded.modalidad,
    terapeuta = excluded.terapeuta, motivo = excluded.motivo, notas = excluded.notas,
    actualizado_en = now();

  -- ── red funcional ──
  -- Se rehace entera: es del terapeuta y nadie más la escribe. Borrar los nodos
  -- arrastra aristas, ciclo, vínculos de medida y kernels por cascada, así que
  -- el orden importa: primero nodos, después lo que los referencia.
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
                              tipo, confianza, evidencia)
  select p_caso, (e->>'s')::integer, (e->>'t')::integer,
         least(3, greatest(1, coalesce((e->>'w')::numeric, 1)::integer))::smallint,
         coalesce((e->>'bidir')::boolean, false),
         nullif(e->>'type','')::public.tipo_arista,
         (e->>'confidence')::smallint, e->>'evidence'
  from jsonb_array_elements(coalesce(p_json->'edges','[]'::jsonb)) as e;

  insert into public.ciclo_principal (caso_id, nodo_local, orden)
  select p_caso, valor::integer, (orden - 1)::smallint
  from jsonb_array_elements_text(coalesce(p_json->'mainCycle','[]'::jsonb))
       with ordinality as t(valor, orden);

  insert into public.medida_vinculos (caso_id, nombre_medida, nodo_local)
  select distinct p_caso, m->>'measureName', (m->>'nodeId')::integer
  from jsonb_array_elements(coalesce(p_json->'measureLinks','[]'::jsonb)) as m
  where m->>'measureName' is not null;

  -- ── EEMM: 32 celdas posibles, clave/valor ──
  delete from public.eemm_notas where caso_id = p_caso;
  insert into public.eemm_notas (caso_id, clave, contenido)
  select p_caso, clave, valor
  from jsonb_each_text(coalesce(p_json->'eemm','{}'::jsonb)) as t(clave, valor)
  where coalesce(valor,'') <> '';

  -- ── formulación ──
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

  -- ── historia clínica: 99 campos de texto y 9 listas ──
  delete from public.historia_campos where caso_id = p_caso;
  insert into public.historia_campos (caso_id, clave, valor, valor_lista)
  select p_caso, clave,
         case when jsonb_typeof(valor) = 'array' then null else valor #>> '{}' end,
         case when jsonb_typeof(valor) = 'array'
              then array(select jsonb_array_elements_text(valor)) end
  from jsonb_each(coalesce(p_json->'historia','{}'::jsonb)) as t(clave, valor)
  where jsonb_typeof(valor) = 'array' or coalesce(valor #>> '{}','') <> '';

  -- ── protocolos: estructura aún abierta en el esquema v1.0 ──
  insert into public.protocolos_caso (caso_id, contenido)
  values (p_caso, coalesce(p_json->'caseProtocols','{}'::jsonb))
  on conflict (caso_id) do update set
    contenido = excluded.contenido, actualizado_en = now();

  -- ── sesiones ──
  -- Aquí NO se borra y reinserta: las columnas gps_* las escribe el paciente
  -- desde su app y no viajan en este JSON. Se actualiza solo lo del terapeuta.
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

    -- El GPS solo entra al importar: después es del paciente.
    if p_incluir_evaluaciones and v_el->'gps' is not null then
      update public.sesiones set
        gps_escuchado  = (v_el->'gps'->>'escuchado')::smallint,
        gps_importante = (v_el->'gps'->>'importante')::smallint,
        gps_relacion   = (v_el->'gps'->>'relacion')::smallint,
        gps_avance     = (v_el->'gps'->>'avance')::smallint,
        gps_llevo      = v_el->'gps'->>'llevo',
        gps_semana     = v_el->'gps'->>'semana'
      where id = v_sesion;
    end if;
  end loop;

  delete from public.sesiones
   where caso_id = p_caso
     and id_local not in (
       select (s->>'id')::integer
       from jsonb_array_elements(coalesce(p_json->'sessions','[]'::jsonb)) as s);

  -- ── compuertas: decisión del terapeuta ──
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

  -- ── versiones del ARF: instantáneas inmutables ──
  delete from public.arf_versiones where caso_id = p_caso;
  insert into public.arf_versiones (caso_id, id_local, etiqueta, fecha, snapshot)
  select p_caso, (v->>'id')::integer, v->>'label', nullif(v->>'date','')::date,
         jsonb_build_object('nodes', v->'nodes', 'edges', v->'edges',
                            'mainCycle', v->'mainCycle', 'formulation', v->'formulation')
  from jsonb_array_elements(coalesce(p_json->'arfVersions','[]'::jsonb)) as v;

  -- ── evaluaciones: SOLO al importar ──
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

  -- ── cabecera del caso. Único UPDATE sobre `casos`, así la versión sube una
  --    sola vez (lo hace el trigger de la migración 05). ──
  update public.casos set
    version_esquema    = coalesce(p_json->>'version', version_esquema),
    app_origen         = coalesce(p_json->>'app', app_origen),
    exportado_en       = coalesce(nullif(p_json->>'exported_at','')::timestamptz, now()),
    nombre_caso        = coalesce(nullif(p_json->'patient'->>'name',''), nombre_caso),
    biblioteca_kernels = p_json->'kernelLibrary'
  where id = p_caso;
end $$;


-- ── Leer ────────────────────────────────────────────────────────────────────
-- `exportar_caso` devuelve el JSON v1.0 tal como lo escribiría la app. Es a la
-- vez el exportador a archivo y la mitad de la prueba de ida y vuelta.

create function public.exportar_caso(p_caso uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'version', c.version_esquema,
    'app', coalesce(c.app_origen, 'DAFNE'),
    'exported_at', to_char(c.exportado_en at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'patient', jsonb_build_object(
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
        'confidence', a.confianza, 'evidence', coalesce(a.evidencia,''))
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
  from public.casos c
  left join public.caso_paciente_datos d on d.caso_id = c.id
  left join public.formulacion        f on f.caso_id = c.id
  left join public.protocolos_caso   pr on pr.caso_id = c.id
  where c.id = p_caso;
$$;

comment on function public.exportar_caso(uuid) is
  'JSON v1.0 del caso, tal como lo escribiría buildCaseJSON(). Exportador y mitad de la prueba de ida y vuelta.';


-- `cargar_caso` devuelve además la versión, en la MISMA lectura. Si la versión
-- se leyera aparte, entre las dos consultas podría entrar una escritura y el
-- bloqueo optimista dejaría pasar un guardado basado en datos viejos.

create function public.cargar_caso(p_caso uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v_version integer; v_paciente uuid; v_caso jsonb;
begin
  select version, paciente_id into v_version, v_paciente
    from public.casos where id = p_caso;
  if v_version is null then
    raise exception 'Caso no encontrado o sin permiso para verlo';
  end if;

  v_caso := public.exportar_caso(p_caso);
  perform app.registrar_acceso('rpc:cargar_caso', 'casos', p_caso::text, v_paciente);
  return jsonb_build_object('version', v_version, 'caso', v_caso);
end $$;


-- ── Guardar ─────────────────────────────────────────────────────────────────

create function public.guardar_caso(p_caso uuid, p_json jsonb, p_version integer)
returns integer
language plpgsql security invoker set search_path = '' as $$
declare v_actual integer; v_paciente uuid;
begin
  -- `for update` serializa los guardados del mismo caso hasta el commit.
  select version, paciente_id into v_actual, v_paciente
    from public.casos where id = p_caso for update;
  if v_actual is null then
    raise exception 'Caso no encontrado o sin permiso para escribirlo';
  end if;

  -- Conflicto: otra pestaña, el iPad o la app del paciente escribieron primero.
  -- Código propio para que la app pueda ofrecer recargar en vez de mostrar un
  -- error genérico. Nunca se pisa en silencio.
  if v_actual <> p_version then
    raise exception 'El caso cambió desde que lo abriste (versión % en la base, % enviada)',
      v_actual, p_version using errcode = 'P0409';
  end if;

  perform app.escribir_caso(p_caso, p_json, false);
  perform app.registrar_acceso('rpc:guardar_caso', 'casos', p_caso::text, v_paciente);

  select version into v_actual from public.casos where id = p_caso;
  return v_actual;
end $$;

comment on function public.guardar_caso(uuid, jsonb, integer) is
  'Guarda el caso entero en una transacción. Rechaza con errcode P0409 si la versión no coincide. No escribe evaluaciones ni GPS: son del paciente.';


-- ── Importar (una vez por caso) ─────────────────────────────────────────────
-- Única puerta por la que entran evaluaciones escritas por el terapeuta: lo que
-- ya estaba registrado a mano en los casos locales antes de la migración.

create function public.importar_caso(p_paciente uuid, p_json jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_caso uuid;
begin
  if not app.soy_terapeuta_de(p_paciente) then
    raise exception 'No eres el terapeuta de ese paciente';
  end if;

  insert into public.casos (paciente_id, version_esquema, app_origen, nombre_caso, creado_por)
  values (p_paciente, coalesce(p_json->>'version','1.0'), coalesce(p_json->>'app','DAFNE'),
          nullif(p_json->'patient'->>'name',''), auth.uid())
  returning id into v_caso;

  perform app.escribir_caso(v_caso, p_json, true);
  perform app.registrar_acceso('rpc:importar_caso', 'casos', v_caso::text, p_paciente);
  return v_caso;
end $$;

comment on function public.importar_caso(uuid, jsonb) is
  'Crea el caso de un paciente desde un JSON v1.0, incluidas las evaluaciones históricas. Para traer los casos que viven en el localStorage de cada equipo.';

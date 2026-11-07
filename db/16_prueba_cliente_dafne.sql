-- ═══════════════════════════════════════════════════════════════════════════
-- 16 · Prueba de lo que Dafne (terapeuta) manda de verdad a la base
-- ═══════════════════════════════════════════════════════════════════════════
--
-- No es una migración: es una prueba. La 07 usa un caso sintético "máximo"; esta
-- usa las formas que produce el cliente de dafne-nube.js:
--   1  caso EN BLANCO (paciente nuevo): importar_caso + cargar_caso, y que el
--      resultado tenga la forma que exige loadCaseFromJSON (patient objeto, nodes lista)
--   2  guardar sobre ese caso lo que emite buildCaseJSON() de un caso recién
--      abierto (una sesión vacía, eemm con todas las celdas vacías)
--   3  caso de una versión anterior de Dafne (sin historia/RUMBO/MAPA…, solo
--      sessionNotes): se importa y el recuento de piezas coincide
--   4  limpieza
--
-- Se hace pasar por el terapeuta de prueba (regla 3 de db/README.md).
-- Uso: SQL Editor de dafne-pruebas. Crea y borra sus propios casos.
-- ═══════════════════════════════════════════════════════════════════════════

create temp table res(paso int, nombre text, ok boolean, detalle text);
grant all on res to authenticated;

select set_config('request.jwt.claims','{"sub":"c0ae02af-2ae9-4c63-bc05-e65af7ae4845","role":"authenticated","aal":"aal2"}',false);
set role authenticated;

do $t$
declare
  v_pac uuid := '00000000-0000-4000-8000-0000000000b2';   -- Landa Prueba
  v_blanco jsonb := $j${"version":"1.0","app":"DAFNE","exported_at":"2026-09-28T10:00:00.000Z",
    "patient":{"name":"Paciente en blanco","age":"","modality":"","therapist":"","reason":"","notes":""},
    "nodes":[],"edges":[],"mainCycle":[],"eemm":{},
    "formulation":{"modelTemplate":"","model":"","development":"","maintenance":"","strengths":"","goals":"","questions":"","objectives":[]},
    "caseProtocols":{},"sessions":[],"measureLinks":[],"historia":{},"pbat":[],"mapa":[],"compuertas":[],"arfVersions":[],"sessionNotes":[]}$j$::jsonb;
  -- Lo que buildCaseJSON() emite justo después de abrir ese caso en blanco:
  -- una sesión vacía creada por la app y todas las celdas del EEMM como ''.
  v_emitido jsonb := $j${"version":"1.0","app":"DAFNE","exported_at":"2026-09-28T10:01:00.000Z",
    "patient":{"name":"Paciente en blanco","age":"","modality":"","therapist":"","reason":"motivo escrito","notes":""},
    "nodes":[],"edges":[],"mainCycle":[],
    "eemm":{"self_retencion":"","self_variacion":"","conducta_seleccion":"nota real"},
    "formulation":{"modelTemplate":"","model":"","development":"","maintenance":"","strengths":"","goals":"","questions":"","objectives":[]},
    "caseProtocols":{},
    "sessions":[{"id":1,"date":"","tipo":"","status":"realizada","notes":"","taskCompliance":null,"sessionRating":null,
      "measures":[],"flags":[],"aiSummary":null,"supervisionNotes":null,"advice":null,
      "gps":{"escuchado":null,"importante":null,"relacion":null,"avance":null,"llevo":"","semana":""}}],
    "measureLinks":[],"historia":{},"pbat":[],"mapa":[],"compuertas":[],"arfVersions":[],"sessionNotes":[""]}$j$::jsonb;
  -- Caso de una versión anterior: sin historia, RUMBO, MAPA, compuertas ni sessions.
  -- `process` vacío = lo que deja normalizeProcessKey() con un valor no reconocido.
  v_viejo jsonb := $j${"version":"1.0","app":"DAFNE","exported_at":"2025-11-01T10:00:00.000Z",
    "patient":{"name":"Caso antiguo","age":"30"},
    "nodes":[{"id":1,"label":"A","process":"","type":"pensamiento","xp":0.2,"yp":0.2},
             {"id":2,"label":"B","process":"retencion","type":"emocion","xp":0.6,"yp":0.6}],
    "edges":[{"s":1,"t":2,"w":2,"type":"aumenta"}],
    "mainCycle":[1,2],"formulation":{"objectives":[]},"sessionNotes":["primera","segunda"]}$j$::jsonb;
  v_caso uuid; v_caso2 uuid; v_ver integer; v_carg jsonb; v_c jsonb; v_n integer; v_nuevo integer;
begin
  -- 1 · caso en blanco
  begin
    v_caso := public.importar_caso(v_pac, v_blanco);
    v_carg := public.cargar_caso(v_caso);
    v_c := v_carg->'caso';
    insert into res values (1,'blanco: importa y carga con la forma que exige el cliente',
      jsonb_typeof(v_c->'patient') = 'object' and jsonb_typeof(v_c->'nodes') = 'array'
      and jsonb_array_length(v_c->'nodes') = 0,
      'patient='||jsonb_typeof(v_c->'patient')||' nodes='||jsonb_typeof(v_c->'nodes'));
    v_ver := (v_carg->>'version')::integer;
  exception when others then
    insert into res values (1,'blanco: importa y carga', false, sqlstate||' '||sqlerrm);
    return;
  end;

  -- 2 · guardar lo que emite el cliente de un caso recién abierto
  begin
    v_nuevo := public.guardar_caso(v_caso, v_emitido, v_ver);
    select count(*) into v_n from public.sesiones where caso_id = v_caso;
    insert into res values (2,'guardar lo que emite buildCaseJSON() de un caso nuevo',
      v_nuevo = v_ver + 1 and v_n = 1
      and (public.exportar_caso(v_caso)->'patient'->>'reason') = 'motivo escrito',
      'version '||v_ver||' -> '||v_nuevo||' · sesiones='||v_n);
  exception when others then
    insert into res values (2,'guardar lo que emite buildCaseJSON() de un caso nuevo', false, sqlstate||' '||sqlerrm);
  end;

  -- 3 · caso de versión anterior
  begin
    v_caso2 := public.importar_caso(v_pac, v_viejo);
    v_c := public.cargar_caso(v_caso2)->'caso';
    insert into res values (3,'caso antiguo: se importa y las piezas coinciden',
      jsonb_array_length(v_c->'nodes') = 2 and jsonb_array_length(v_c->'edges') = 1
      and jsonb_array_length(v_c->'mainCycle') = 2,
      'nodos='||jsonb_array_length(v_c->'nodes')||' aristas='||jsonb_array_length(v_c->'edges')
      ||' sessions='||coalesce(jsonb_array_length(v_c->'sessions')::text,'null'));
  exception when others then
    insert into res values (3,'caso antiguo: se importa', false, sqlstate||' '||sqlerrm);
  end;

  -- 4 · limpieza
  delete from public.casos where id in (v_caso, v_caso2);
  select count(*) into v_n from public.casos where id in (v_caso, v_caso2);
  insert into res values (4,'limpieza: los casos de prueba se borraron', v_n = 0, 'quedan='||v_n);
end $t$;

reset role;
select paso, nombre, case when ok then 'OK' else 'FALLA' end as estado, detalle
from res order by paso;

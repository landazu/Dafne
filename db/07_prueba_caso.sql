-- ════════════════════════════════════════════════════════════════════════════
-- 07 · Prueba de guardar / cargar el caso
-- ════════════════════════════════════════════════════════════════════════════
--
-- Se hace pasar por los dos terapeutas de prueba, como 04_prueba_humo.sql: una
-- prueba que corre como `postgres` no prueba nada, porque postgres se salta el
-- RLS (regla 3 de db/README.md).
--
-- Comprueba:
--   1  importar_caso crea el caso
--   2  ida y vuelta: exportar_caso devuelve un JSON equivalente al que entró
--   3  cargar_caso devuelve la versión y el caso en la misma lectura
--   4  guardar con una versión vieja se rechaza con errcode P0409
--   5  guardar sube la versión exactamente 1
--   6-8 guardar NO borra RUMBO, MAPA ni el GPS: son del paciente
--   9-11 el otro terapeuta no puede exportar, cargar ni guardar el caso
--   12 (desde db/35) el mismo terapeuta con solo la contraseña no guarda
--   13 limpieza: el caso de prueba se borra y la base queda como estaba
--
-- Al 18 sep 2026 en dafne-pruebas: 12/12 OK. Al 6 nov 2026 (con db/35): 13/13 OK.
--
-- Uso: pegar en el SQL Editor de dafne-pruebas. Crea y borra su propio caso
-- sobre el paciente de prueba "Landa Prueba"; no toca nada más.
-- ════════════════════════════════════════════════════════════════════════════

create temp table res(paso int, nombre text, ok boolean, detalle text);
grant all on res to authenticated;   -- la crea postgres; escribe authenticated

select set_config('request.jwt.claims','{"sub":"c0ae02af-2ae9-4c63-bc05-e65af7ae4845","role":"authenticated","aal":"aal2"}',false);
set role authenticated;

do $t$
declare
  v_pac uuid := '00000000-0000-4000-8000-0000000000b2';   -- Landa Prueba
  v_otro uuid := '00000000-0000-4000-8000-0000000000a1';  -- Terapeuta de prueba
  v_caso uuid; v_ver integer; v_out jsonb; v_carg jsonb; v_dif text; v_n integer; v_nueva integer;
  -- JSON en forma canónica: lo que emite buildCaseJSON(). Ejercita las 24
  -- tablas, incluidas las listas de historia, los marcadores y el hexaflex.
  v_json jsonb := $j${
    "version":"1.0","app":"DAFNE","exported_at":"2026-09-18T10:00:00.000Z",
    "patient":{"name":"Caso de prueba RPC","age":"41","modality":"Individual","therapist":"Landa","reason":"probar el puente","notes":"contexto"},
    "nodes":[
      {"id":1,"label":"Nodo uno","dim":"self","process":"retencion","type":"moderador","role":"predisponente","xp":0.2,"yp":0.15,"desc":"d1","fn":"f1","central":false,"evidence":"e1","measures":"m1","kernels":["Defusión cognitiva"],"impact":3,"accessibility":2,"confidence":4,"risk":2},
      {"id":2,"label":"Nodo dos","dim":"conducta","process":"seleccion","type":"conducta","role":"mantenedor","xp":0.55,"yp":0.5,"desc":"d2","fn":"f2","central":true,"evidence":"","measures":"","kernels":[],"impact":5,"accessibility":4,"confidence":4,"risk":1}],
    "edges":[{"s":1,"t":2,"w":2,"bidir":false,"type":"aumenta","confidence":3,"evidence":"ev"}],
    "mainCycle":[1,2],
    "eemm":{"self_retencion":"nota A","conducta_seleccion":"nota B"},
    "caseProtocols":{},
    "formulation":{"modelTemplate":"act","model":"m","development":"d","maintenance":"mt","strengths":"f","goals":"g","questions":"p",
      "objectives":[{"id":"o1","nodeId":1,"text":"obj","indicator":"ind","status":"activo"}]},
    "historia":{"fechaApertura":"2026-09-18","areasAfectadas":["Laboral","Social"]},
    "sessions":[
      {"id":1,"date":"2026-09-04","tipo":"Presencial","status":"realizada","notes":"sesion uno","taskCompliance":1,"sessionRating":4,
       "measures":[{"name":"Horas de sueño","value":6.5}],"flags":["mejoria"],
       "aiSummary":{"date":"2026-09-04T12:00:00.000Z","nodesCount":2,"edgesCount":1,"sessionSummary":"resumen"},
       "advice":null,
       "supervisionNotes":{"date":"2026-09-04T12:00:00.000Z","oportunidades":"op","para_supervision":"ps","riesgos_clinicos":"rc","therapistNotes":""},
       "gps":{"escuchado":80,"importante":75,"relacion":70,"avance":40,"llevo":"algo","semana":"otra"}},
      {"id":2,"date":"2026-09-11","tipo":"Virtual","status":"no_show","notes":"","taskCompliance":null,"sessionRating":null,
       "measures":[],"flags":[],"aiSummary":null,"advice":null,"supervisionNotes":null,
       "gps":{"escuchado":null,"importante":null,"relacion":null,"avance":null,"llevo":"","semana":""}}],
    "sessionNotes":["sesion uno",""],
    "measureLinks":[{"measureName":"Horas de sueño","nodeId":2}],
    "pbat":[{"id":1,"session":1,"date":"2026-09-04","items":{"pbat1":50,"pbat2":60}}],
    "mapa":[{"id":1,"session":1,"date":"2026-09-04","tipo":"basal","registro":"MAPA-BASAL","source":"remoto",
      "scores":{"flexGlobal":3.1,"inflexGlobal":3.9,"hexaflex":{"aceptacion":3,"evitacion":4},"cfq":4.2,"vqProgreso":3.3,"vqObstruccion":3.7,"who5":44}}],
    "compuertas":[{"id":1,"session":1,"date":"2026-09-04","fila":1,"decision":"mantener","divergencia":true,
      "evidencia":[0,1],"preguntas":[2],"pacienteExplica":false,"proximoMapa":8,"queCambia":"qc"}],
    "arfVersions":[{"id":1,"label":"basal","date":"2026-09-04","nodes":[{"id":1}],"edges":[],"mainCycle":[1],"formulation":{"modelTemplate":"act"}}],
    "kernelLibrary":[{"name":"Kernel propio","desc":"x","process":"contexto"}]
  }$j$::jsonb;
begin
  begin
    v_caso := public.importar_caso(v_pac, v_json);
    insert into res values (1,'importar_caso crea el caso', v_caso is not null, coalesce(v_caso::text,'null'));
  exception when others then
    insert into res values (1,'importar_caso crea el caso', false, sqlstate||' '||sqlerrm); return;
  end;

  -- Comparación estructural: jsonb ignora el orden de claves y el formato de
  -- los números, así que compara el contenido, no el texto.
  v_out := public.exportar_caso(v_caso);
  select string_agg(k, ', ') into v_dif
  from (select jsonb_object_keys(v_json) as k) t
  where v_json->k is distinct from v_out->k;
  insert into res values (2,'ida y vuelta: JSON equivalente', v_dif is null, coalesce('difieren: '||v_dif,'todas las claves coinciden'));

  v_carg := public.cargar_caso(v_caso);
  v_ver := (v_carg->>'version')::integer;
  insert into res values (3,'cargar_caso devuelve version y caso',
    v_ver is not null and v_carg->'caso' = v_out, 'version='||v_ver);

  begin
    perform public.guardar_caso(v_caso, v_json, v_ver - 1);
    insert into res values (4,'guardar con version vieja se rechaza', false, 'NO se rechazo');
  exception when sqlstate 'P0409' then
    insert into res values (4,'guardar con version vieja se rechaza', true, 'P0409 como se esperaba');
  end;

  v_nueva := public.guardar_caso(v_caso, v_json, v_ver);
  insert into res values (5,'guardar sube la version exactamente 1', v_nueva = v_ver + 1,
    'antes='||v_ver||' despues='||v_nueva);

  -- Lo que protege la decisión 5: el terapeuta no pisa al paciente.
  select count(*) into v_n from public.rumbo_registros where caso_id = v_caso;
  insert into res values (6,'guardar conserva RUMBO', v_n = 1, 'registros='||v_n);
  select count(*) into v_n from public.mapa_registros where caso_id = v_caso;
  insert into res values (7,'guardar conserva MAPA', v_n = 1, 'registros='||v_n);
  select count(*) into v_n from public.sesiones where caso_id = v_caso and gps_escuchado = 80;
  insert into res values (8,'guardar conserva el GPS del paciente', v_n = 1, 'sesiones con gps='||v_n);

  perform set_config('request.jwt.claims','{"sub":"'||v_otro||'","role":"authenticated","aal":"aal2"}',false);
  insert into res values (9,'otro terapeuta no exporta el caso',
    public.exportar_caso(v_caso) is null, 'exportar_caso devolvio null');
  begin
    perform public.cargar_caso(v_caso);
    insert into res values (10,'otro terapeuta no carga el caso', false, 'SI pudo cargarlo');
  exception when others then
    insert into res values (10,'otro terapeuta no carga el caso', true, 'rechazado');
  end;
  begin
    perform public.guardar_caso(v_caso, v_json, 1);
    insert into res values (11,'otro terapeuta no guarda el caso', false, 'SI pudo guardarlo');
  exception when others then
    insert into res values (11,'otro terapeuta no guarda el caso', true, 'rechazado');
  end;

  -- Desde db/35: el MISMO terapeuta, con solo la contraseña (aal1), no guarda.
  perform set_config('request.jwt.claims','{"sub":"c0ae02af-2ae9-4c63-bc05-e65af7ae4845","role":"authenticated","aal":"aal1"}',false);
  begin
    perform public.guardar_caso(v_caso, v_json, v_nueva);
    insert into res values (12,'con solo la contraseña no se guarda el caso', false, 'SI pudo guardarlo');
  exception when others then
    insert into res values (12,'con solo la contraseña no se guarda el caso', true, 'rechazado');
  end;

  perform set_config('request.jwt.claims','{"sub":"c0ae02af-2ae9-4c63-bc05-e65af7ae4845","role":"authenticated","aal":"aal2"}',false);
  delete from public.casos where id = v_caso;
  select count(*) into v_n from public.casos where id = v_caso;
  insert into res values (13,'limpieza: el caso de prueba se borro', v_n = 0, 'quedan='||v_n);
end $t$;

reset role;
select paso, nombre, case when ok then 'OK' else 'FALLA' end as estado, detalle
from res order by paso;

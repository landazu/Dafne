-- ════════════════════════════════════════════════════════════════════════════
-- Dafne 2.0 · Esquema del caso clínico  (corrige el §5.2 del PRD v1.1)
-- ════════════════════════════════════════════════════════════════════════════
--
-- DERIVADO DE LOS DATOS, NO DEL PRD. Cada tabla y columna de este archivo
-- corresponde a un campo que buildCaseJSON() realmente emite, verificado
-- contra ejemplo_sebastian_sesion30.json. La correspondencia está declarada de
-- forma legible por máquina en db/mapeo.json y se comprueba con
-- db/verificar_correspondencia.js — no es una afirmación, es una prueba.
--
-- QUÉ CORRIGE RESPECTO AL §5.2 DEL PRD
--   El PRD mapeaba notas_sesion ← sessionNotes, que es el array legacy de
--   strings que la app emite solo por compatibilidad. El campo real es
--   `sessions`, con objetos completos. Además faltaban por completo:
--   historia, pbat (RUMBO), mapa, compuertas, arfVersions y measureLinks.
--   En conjunto, el 59% de cada caso.
--
-- Convenciones del PRD que se respetan: snake_case, id uuid por defecto,
-- creado_en / actualizado_en, RLS activo desde la creación (§7 S1).
-- ════════════════════════════════════════════════════════════════════════════

-- ── Enums · valores extraídos del código, no inventados ────────────────────
-- Fuente: constantes DIMS, LEVELS, NODE_TYPES, NODE_ROLES, EDGE_TYPES,
-- SESSION_STATUS, SESSION_FLAGS, MODEL_TEMPLATES de index.html.

create type dim_eemm as enum (
  'afecto','cognicion','atencion','self','motivacion','conducta',
  'biofisio','sociocultural');

create type proceso_eemm as enum (
  'variacion','seleccion','retencion','contexto');

create type tipo_nodo as enum (
  'pensamiento','emocion','sensacion','conducta','contexto','consecuencia',
  'valor','fortaleza','moderador','medida','intervencion');

-- OJO: el PRD omitía 'predisponente'. Está en el código (NODE_ROLES) y un
-- nodo que lo use rompería la restricción.
create type rol_nodo as enum (
  'predisponente','disparador','mantenedor','amplificador','protector',
  'objetivo','resultado');

create type tipo_arista as enum (
  'aumenta','mantiene','refuerza','evita','inhibe','protege','modera');

create type plantilla_modelo as enum (
  'pbt','act','dbt','cft','cbt','fap','ibct','eft','psychodynamic',
  'systemic_brief');

create type estado_sesion as enum (
  'realizada','programada','no_show','cancelada_paciente','cancelada_terapeuta');

-- SESSION_FLAGS ya distingue cuáles son de riesgo (risk: true). Esa marca es
-- la que debe alimentar eventos_riesgo (§5.6 y S10 del PRD).
create type marcador_sesion as enum (
  'ideacion','crisis','retroceso','mejoria','ruptura');

create type origen_nota as enum ('manual','transcripcion','eholo');


-- ════════════════════════════════════════════════════════════════════════════
-- 1 · CASO
-- ════════════════════════════════════════════════════════════════════════════

create table casos (
  id              uuid primary key default gen_random_uuid(),
  paciente_id     uuid not null references pacientes(id) on delete cascade,
  version_esquema text not null default '1.0',   -- ← json.version
  app_origen      text,                          -- ← json.app ('DAFNE')
  exportado_en    timestamptz,                   -- ← json.exported_at
  nombre_caso     text,
  activo          boolean not null default true,
  creado_por      uuid references terapeutas(id),
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz
);

-- ← objeto `patient`
create table caso_paciente_datos (
  id         uuid primary key default gen_random_uuid(),
  caso_id    uuid not null unique references casos(id) on delete cascade,
  nombre     text,
  edad       text,   -- text a propósito: el esquema v1.0 lo emite como string
  modalidad  text,   -- texto libre en la práctica ("Individual, presencial")
  terapeuta  text,
  motivo     text,
  notas      text,
  creado_en  timestamptz not null default now(),
  actualizado_en timestamptz
);


-- ════════════════════════════════════════════════════════════════════════════
-- 2 · RED FUNCIONAL (ARF)
-- ════════════════════════════════════════════════════════════════════════════

-- ← array `nodes`.  Nombres cortos del JSON: desc → descripcion, fn → funcion.
create table nodos (
  id            uuid primary key default gen_random_uuid(),
  caso_id       uuid not null references casos(id) on delete cascade,
  id_local      integer not null,          -- ← node.id (referencia interna del caso)
  etiqueta      text not null,             -- ← label (admite \n)
  dim           dim_eemm,
  proceso       proceso_eemm,              -- null = sin nivel asignado
  tipo          tipo_nodo,
  rol           rol_nodo,
  xp            numeric,                   -- posición normalizada 0..1
  yp            numeric,
  descripcion   text,                      -- ← desc
  funcion       text,                      -- ← fn
  central       boolean not null default false,
  evidencia     text,
  medidas       text,
  impacto       smallint check (impacto between 1 and 5),
  accesibilidad smallint check (accesibilidad between 1 and 5),
  confianza     smallint check (confianza between 1 and 5),
  riesgo        smallint check (riesgo between 1 and 5),
  creado_en     timestamptz not null default now(),
  actualizado_en timestamptz,
  unique (caso_id, id_local)
);

-- ← array `kernels` dentro de cada nodo
create table nodo_kernels (
  id            uuid primary key default gen_random_uuid(),
  nodo_id       uuid not null references nodos(id) on delete cascade,
  kernel_id     uuid references kernels(id),
  nombre_kernel text not null,   -- respaldo: el JSON guarda el nombre, no un id
  creado_en     timestamptz not null default now(),
  unique (nodo_id, nombre_kernel)
);

-- ← array `edges`.  s/t/w son los nombres cortos del JSON.
create table aristas (
  id             uuid primary key default gen_random_uuid(),
  caso_id        uuid not null references casos(id) on delete cascade,
  origen_local   integer not null,   -- ← s
  destino_local  integer not null,   -- ← t
  peso           smallint check (peso between 1 and 3),  -- ← w
  bidireccional  boolean not null default false,         -- ← bidir
  tipo           tipo_arista,
  confianza      smallint check (confianza between 1 and 5),
  evidencia      text,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz,
  foreign key (caso_id, origen_local)  references nodos(caso_id, id_local) on delete cascade,
  foreign key (caso_id, destino_local) references nodos(caso_id, id_local) on delete cascade
);

-- ← array `mainCycle` (orden significativo: es la secuencia del bucle)
create table ciclo_principal (
  id          uuid primary key default gen_random_uuid(),
  caso_id     uuid not null references casos(id) on delete cascade,
  nodo_local  integer not null,
  orden       smallint not null,
  unique (caso_id, orden),
  foreign key (caso_id, nodo_local) references nodos(caso_id, id_local) on delete cascade
);

-- ← array `arfVersions`  ◄ FALTABA EN EL PRD
-- Instantáneas inmutables del ARF completo (nodes + edges + mainCycle +
-- formulation) tomadas en cada compuerta. Se guardan como jsonb a propósito:
-- son copias históricas que solo se leen y comparan, nunca se editan.
-- Normalizarlas triplicaría el esquema sin ganar ninguna consulta útil.
create table arf_versiones (
  id         uuid primary key default gen_random_uuid(),
  caso_id    uuid not null references casos(id) on delete cascade,
  id_local   integer not null,
  etiqueta   text,          -- ← label ("Basal (MAPA 2026-01-14)")
  fecha      date,
  snapshot   jsonb not null,  -- { nodes, edges, mainCycle, formulation }
  creado_en  timestamptz not null default now(),
  unique (caso_id, id_local)
);


-- ════════════════════════════════════════════════════════════════════════════
-- 3 · EEMM, FORMULACIÓN E HISTORIA
-- ════════════════════════════════════════════════════════════════════════════

-- ← objeto plano `eemm`, claves con formato dim_proceso (32 celdas posibles)
create table eemm_notas (
  id         uuid primary key default gen_random_uuid(),
  caso_id    uuid not null references casos(id) on delete cascade,
  clave      text not null,   -- p. ej. 'afecto_seleccion'
  contenido  text,
  creado_en  timestamptz not null default now(),
  actualizado_en timestamptz,
  unique (caso_id, clave)
);

-- ← objeto `formulation` (sin objectives, que va aparte por ser array)
create table formulacion (
  id                uuid primary key default gen_random_uuid(),
  caso_id           uuid not null unique references casos(id) on delete cascade,
  plantilla_modelo  plantilla_modelo,
  modelo            text,
  desarrollo        text,   -- ← development
  mantenimiento     text,   -- ← maintenance
  fortalezas        text,   -- ← strengths
  metas             text,   -- ← goals
  preguntas         text,   -- ← questions
  creado_en         timestamptz not null default now(),
  actualizado_en    timestamptz
);

-- ← formulation.objectives  ◄ el PRD lo modelaba como columna de texto,
--   pero es un array de objetos con id propio.
create table formulacion_objetivos (
  id          uuid primary key default gen_random_uuid(),
  caso_id     uuid not null references casos(id) on delete cascade,
  id_local    text not null,        -- ← 'o1', 'o2', ...
  nodo_local  integer,              -- ← nodeId
  texto       text,
  indicador   text,                 -- ← indicator
  estado      text,                 -- ← status
  orden       smallint,
  creado_en   timestamptz not null default now(),
  actualizado_en timestamptz,
  unique (caso_id, id_local)
);

-- ← objeto `historia`  ◄ FALTABA EN EL PRD (108 campos en el caso real)
-- Clave/valor en vez de 108 columnas: el formulario de historia clínica va a
-- seguir creciendo, y añadir un campo no debe requerir una migración. Mismo
-- patrón que eemm_notas, que el PRD ya adoptó.
-- 99 campos son texto y 9 son listas de texto; nunca hay objetos anidados.
create table historia_campos (
  id           uuid primary key default gen_random_uuid(),
  caso_id      uuid not null references casos(id) on delete cascade,
  clave        text not null,     -- p. ej. 'motivoDerivacion', 'areasAfectadas'
  valor        text,              -- para los 99 campos de texto
  valor_lista  text[],            -- para los 9 campos de lista
  creado_en    timestamptz not null default now(),
  actualizado_en timestamptz,
  unique (caso_id, clave),
  -- exactamente uno de los dos, nunca ambos ni ninguno
  constraint historia_un_solo_valor check (
    (valor is not null and valor_lista is null) or
    (valor is null and valor_lista is not null)
  )
);

-- ← objeto `caseProtocols`. Estructura aún abierta en el esquema v1.0
-- (vacío en el caso real). Se conserva como jsonb hasta que se defina.
create table protocolos_caso (
  id         uuid primary key default gen_random_uuid(),
  caso_id    uuid not null unique references casos(id) on delete cascade,
  contenido  jsonb not null default '{}'::jsonb,
  creado_en  timestamptz not null default now(),
  actualizado_en timestamptz
);


-- ════════════════════════════════════════════════════════════════════════════
-- 4 · SESIONES  ◄ AQUÍ ESTABA LA PÉRDIDA MÁS GRANDE
-- ════════════════════════════════════════════════════════════════════════════
-- El PRD mapeaba `notas_sesion ← sessionNotes` (array legacy de strings). El
-- campo real es `sessions`: 30 objetos con fecha, tipo, estado, adherencia,
-- valoración, medidas, marcadores, resumen IA, asesoría y GPS.
-- `sessionNotes` NO se modela: es una proyección derivada de sessions[].notes
-- que la app emite solo por compatibilidad hacia atrás.

create table sesiones (
  id               uuid primary key default gen_random_uuid(),
  caso_id          uuid not null references casos(id) on delete cascade,
  id_local         integer not null,
  orden            smallint not null,          -- posición en el tratamiento
  fecha            date,                       -- ← date
  tipo             text,                       -- ← tipo ('Presencial'|'Virtual')
  estado           estado_sesion not null default 'realizada',
  notas            text,                       -- ← notes
  origen_notas     origen_nota not null default 'manual',
  adherencia_tareas smallint check (adherencia_tareas between 0 and 2), -- ← taskCompliance
  valoracion       smallint check (valoracion between 1 and 5),         -- ← sessionRating
  -- ← objeto gps (pulso de sesión del Método EJE). Columnas y no jsonb:
  --   la gracia del GPS es graficar su tendencia sesión a sesión.
  gps_escuchado    smallint,
  gps_importante   smallint,
  gps_relacion     smallint,
  gps_avance       smallint,
  gps_llevo        text,
  gps_semana       text,
  -- salidas de IA: forma variable, se guardan tal cual
  resumen_ia       jsonb,   -- ← aiSummary { text, nodesCount, edgesCount, date }
  asesoria_ia      jsonb,   -- ← advice   { date, secciones{...} }
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz,
  unique (caso_id, id_local),
  unique (caso_id, orden)
);

-- ← sessions[].measures  (medidas breves numéricas)
create table sesion_medidas (
  id         uuid primary key default gen_random_uuid(),
  sesion_id  uuid not null references sesiones(id) on delete cascade,
  nombre     text not null,
  valor      numeric,
  creado_en  timestamptz not null default now()
);

-- ← sessions[].flags  (marcadores clínicos)
-- Los marcadores con risk:true en SESSION_FLAGS deben disparar eventos_riesgo.
create table sesion_marcadores (
  id         uuid primary key default gen_random_uuid(),
  sesion_id  uuid not null references sesiones(id) on delete cascade,
  marcador   marcador_sesion not null,
  creado_en  timestamptz not null default now(),
  unique (sesion_id, marcador)
);

-- ← sessions[].supervisionNotes
-- Notas de supervisión de UNA sesión. La primera versión de este esquema las
-- puso a nivel de caso (`caso_supervision`), que era el nivel equivocado: el
-- archivo las trae como campos raíz (`session_summary`, `supervision`) pero eso
-- es solo el formato de ENTRADA — la app las pliega en la sesión analizada,
-- porque comentan la conducción de esa sesión concreta.
-- `notas_terapeuta` es lo que escribe el clínico a mano; el resto lo propone la
-- IA. Se guardan separados a propósito: no deben pisarse entre sí.
create table sesion_supervision (
  id                uuid primary key default gen_random_uuid(),
  sesion_id         uuid not null unique references sesiones(id) on delete cascade,
  fecha             timestamptz,   -- ← supervisionNotes.date
  oportunidades     text,          -- ← supervisionNotes.oportunidades
  para_supervision  text,          -- ← supervisionNotes.para_supervision
  riesgos_clinicos  text,          -- ← supervisionNotes.riesgos_clinicos
  notas_terapeuta   text,          -- ← supervisionNotes.therapistNotes
  creado_en         timestamptz not null default now(),
  actualizado_en    timestamptz
);


-- ════════════════════════════════════════════════════════════════════════════
-- 5 · MÉTODO EJE  ◄ FALTABA ENTERO EN EL PRD
-- ════════════════════════════════════════════════════════════════════════════
-- RUMBO (pbat), MAPA y compuertas son la aportación metodológica propia de
-- EJE. Sin estas tablas la migración perdería el método completo.

-- ← array `pbat`  (RUMBO)
create table rumbo_registros (
  id          uuid primary key default gen_random_uuid(),
  caso_id     uuid not null references casos(id) on delete cascade,
  id_local    integer not null,
  sesion_num  integer,          -- ← session
  fecha       date,
  creado_en   timestamptz not null default now(),
  unique (caso_id, id_local)
);

-- ← pbat[].items  { pbat1: 35, pbat2: 70, ... }
create table rumbo_items (
  id           uuid primary key default gen_random_uuid(),
  registro_id  uuid not null references rumbo_registros(id) on delete cascade,
  item_clave   text not null,    -- 'pbat1' ... 'pbat18'
  valor        numeric,
  unique (registro_id, item_clave)
);

-- ← array `mapa`
create table mapa_registros (
  id               uuid primary key default gen_random_uuid(),
  caso_id          uuid not null references casos(id) on delete cascade,
  id_local         integer not null,
  sesion_num       integer,        -- ← session
  fecha            date,
  tipo             text,           -- ← tipo ('basal', ...)
  registro         text,           -- ← registro ('MAPA-BASAL', ...)
  origen           text,           -- ← source ('en consulta' | 'remoto')
  -- ← scores: escalares
  flex_global      numeric,
  inflex_global    numeric,
  cfq              numeric,
  vq_progreso      numeric,
  vq_obstruccion   numeric,
  who5             numeric,
  creado_en        timestamptz not null default now(),
  unique (caso_id, id_local)
);

-- ← mapa[].scores.hexaflex  (12 polos; columnas no, porque se grafican por polo)
create table mapa_hexaflex (
  id           uuid primary key default gen_random_uuid(),
  registro_id  uuid not null references mapa_registros(id) on delete cascade,
  polo         text not null,   -- aceptacion, evitacion, presente, desconexion,
                                -- yoContexto, yoContenido, defusion, fusion,
                                -- claridadValores, derivaValores, accion, inaccion
  valor        numeric,
  unique (registro_id, polo)
);

-- ← array `compuertas`
create table compuertas (
  id                uuid primary key default gen_random_uuid(),
  caso_id           uuid not null references casos(id) on delete cascade,
  id_local          integer not null,
  sesion_num        integer,        -- ← session
  fecha             date,
  fila              smallint,
  decision          text,           -- ← decision ('ciclo', ...)
  divergencia       boolean,
  paciente_explica  boolean,        -- ← pacienteExplica
  proximo_mapa      integer,        -- ← proximoMapa (nº de sesión)
  que_cambia        text,           -- ← queCambia
  creado_en         timestamptz not null default now(),
  unique (caso_id, id_local)
);

-- ← compuertas[].evidencia y compuertas[].preguntas (arrays de índices)
create table compuerta_evidencia (
  id            uuid primary key default gen_random_uuid(),
  compuerta_id  uuid not null references compuertas(id) on delete cascade,
  indice        smallint not null,
  unique (compuerta_id, indice)
);

create table compuerta_preguntas (
  id            uuid primary key default gen_random_uuid(),
  compuerta_id  uuid not null references compuertas(id) on delete cascade,
  indice        smallint not null,
  unique (compuerta_id, indice)
);

-- ← array `measureLinks`  ◄ FALTABA EN EL PRD
create table medida_vinculos (
  id             uuid primary key default gen_random_uuid(),
  caso_id        uuid not null references casos(id) on delete cascade,
  nombre_medida  text not null,   -- ← measureName
  nodo_local     integer,         -- ← nodeId
  creado_en      timestamptz not null default now(),
  unique (caso_id, nombre_medida, nodo_local),
  foreign key (caso_id, nodo_local) references nodos(caso_id, id_local) on delete cascade
);


-- ════════════════════════════════════════════════════════════════════════════
-- 6 · ÍNDICES
-- ════════════════════════════════════════════════════════════════════════════

create index on casos (paciente_id);
create index on nodos (caso_id);
create index on aristas (caso_id);
create index on eemm_notas (caso_id);
create index on historia_campos (caso_id);
create index on historia_campos (clave);
create index on sesiones (caso_id, orden);
create index on sesion_marcadores (marcador);   -- para el barrido de riesgo
create index on rumbo_registros (caso_id);
create index on mapa_registros (caso_id);
create index on compuertas (caso_id);
create index on arf_versiones (caso_id);
create index on casos (creado_por);
create index on nodo_kernels (kernel_id);
create index on sesion_medidas (sesion_id);
create index on aristas (caso_id, origen_local);
create index on aristas (caso_id, destino_local);
create index on ciclo_principal (caso_id, nodo_local);
create index on medida_vinculos (caso_id, nodo_local);


-- ════════════════════════════════════════════════════════════════════════════
-- 7 · RLS · §7 S1 del PRD — activo desde la creación, sin excepciones
-- ════════════════════════════════════════════════════════════════════════════
-- Se activa en TODAS las tablas aquí definidas. Las políticas concretas
-- (terapeuta ve solo sus pacientes) van en 02_politicas_rls.sql; una tabla con
-- RLS activo y sin políticas queda cerrada por defecto, que es el estado
-- seguro mientras se desarrolla.

do $$
declare t text;
begin
  foreach t in array array[
    'casos','caso_paciente_datos','nodos','nodo_kernels','aristas',
    'ciclo_principal','arf_versiones','eemm_notas','formulacion',
    'formulacion_objetivos','historia_campos','protocolos_caso','sesiones',
    'sesion_medidas','sesion_marcadores','sesion_supervision','rumbo_registros',
    'rumbo_items','mapa_registros','mapa_hexaflex','compuertas',
    'compuerta_evidencia','compuerta_preguntas','medida_vinculos'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
  end loop;
end $$;

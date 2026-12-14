---
name: dafne
description: >
  Genera un archivo JSON listo para cargar en DAFNE v1.0 (se guarda como .json)
  (aplicación de formulación clínica basada en procesos · EJE Procesos de Cambio Humano)
  a partir de transcripciones, notas de sesión, historias clínicas o descripciones
  de caso. La app contiene el Diagrama ARF (Análisis de Red Funcional) como su
  componente central de mapeo clínico, junto con tabla EEMM, pestaña de formulación,
  biblioteca de kernels y plan de tratamiento.
  USAR SIEMPRE que Landa (u otro clínico de EJE) diga "hazme el DAFNE",
  "genera el JSON", "genera el .dafne", "convierte esta transcripción a DAFNE", "formula este caso",
  o cuando proporcione material clínico crudo y pida procesarlo en formato DAFNE.
  También genera la HISTORIA CLÍNICA estructurada (campo `historia`) cuando se pida
  («genera la historia clínica», «con la historia»).
---

# DAFNE v1.0 — Generador de casos clínicos · EJE Procesos de Cambio Humano

**DAFNE** es el nombre propio de la aplicación de formulación clínica de
**EJE — Procesos de Cambio Humano**. Dentro de la app, el grafo de nodos se llama **Diagrama ARF**
(Análisis de Red Funcional) y vive en la pestaña "Diagrama ARF". El archivo que
genera esta skill es un `.json` con versión `"1.0"`. La app también abre archivos `.dafne` de versiones anteriores.

## ⚠ REGLA #1 — Esquema técnico estricto

DAFNE parsea el JSON con un esquema rígido. Si usas claves en español o inventas
estructura propia (`paciente`, `formulacion_eemm`, `dimension_X`,
`ciclo_mantenedor_central`, `plan_de_tratamiento`...) la app responde:

```
Error al abrir: Formato no reconocido (falta patient/nodes).
```

El archivo **DEBE** tener exactamente estas claves de primer nivel:

| Clave | Tipo | Requerida |
|-------|------|-----------|
| `version` | string `"1.0"` | ✓ |
| `app` | string `"DAFNE"` | ✓ |
| `exported_at` | ISO timestamp | ✓ |
| `patient` | objeto | ✓ |
| `nodes` | array | ✓ |
| `edges` | array | ✓ |
| `mainCycle` | array de ints | ✓ |
| `eemm` | objeto plano | ✓ |
| `caseProtocols` | objeto (`{}`) | ✓ |
| `formulation` | objeto | ✓ |
| `sessions` | array de objetos | ✓ — **usar esta, no `sessionNotes`** |
| `session_summary` | string | ✓ si el material es de una sesión |
| `supervision` | objeto de 3 strings | ✓ si el material es de una sesión |
| `kernelLibrary` | array | solo si hay biblioteca personalizada |

> ⚠ **`sessionNotes` está obsoleta.** Es un array de strings que la app solo
> conserva para abrir archivos viejos: al cargarlo, cada string se convierte en
> una sesión en blanco y **se pierden la fecha, el tipo y el estado** de cada
> sesión. Emitir siempre `sessions` (ver §Esquema de sesión más abajo).

---

## Esquema completo

```json
{
  "version": "1.0",
  "app": "DAFNE",
  "exported_at": "2026-05-15T12:00:00.000Z",

  "patient": {
    "name": "string",
    "age": "string",
    "modality": "Individual | Pareja | Familiar | Grupal",
    "therapist": "string",
    "reason": "Motivo de consulta resumido (2-4 líneas)",
    "notes": "Historia clínica relevante, contexto biográfico, antecedentes"
  },

  "nodes": [ /* ver esquema de nodo abajo */ ],
  "edges": [ /* ver esquema de relación abajo */ ],
  "mainCycle": [1, 3, 5, 2],
  "eemm": { "afecto_seleccion": "texto", "cognicion_contexto": "texto" },
  "caseProtocols": {},

  "formulation": {
    "modelTemplate": "pbt | act | dbt | cft | cbt | fap | ibct | eft | psychodynamic | systemic_brief | ''",
    "model": "texto",
    "development": "texto",
    "maintenance": "texto",
    "strengths": "texto",
    "goals": "texto",
    "questions": "texto"
  },

  "sessions": [ /* ver esquema de sesión abajo */ ]
}
```

---

## Esquema de nodo (cada objeto en `nodes`)

```json
{
  "id": 1,
  "label": "Etiqueta corta\\ncorte opcional",
  "dim": "afecto | cognicion | atencion | self | motivacion | conducta | biofisio | sociocultural",
  "process": "variacion | seleccion | retencion | contexto | ''",
  "type": "pensamiento | emocion | sensacion | conducta | contexto | consecuencia | valor | fortaleza | moderador | medida | intervencion",
  "role": "predisponente | disparador | mantenedor | amplificador | protector | objetivo | resultado | ''",
  "xp": 0.50,
  "yp": 0.30,
  "desc": "Descripción clínica (2-5 oraciones concretas del caso)",
  "fn": "Función en la red (1-2 oraciones: qué activa, mantiene, protege)",
  "central": true,
  "evidence": "Qué del reporte del paciente o medidas sostiene este nodo",
  "measures": "Escala, frecuencia, registro diario, SUDS... (puede ser vacío)",
  "kernels": ["Nombre exacto del kernel"],
  "impact": 4,
  "accessibility": 3,
  "confidence": 4,
  "risk": 2
}
```

### Tipos de nodo — convención visual FACCD

| key | Descripción | Forma en canvas |
|-----|-------------|-----------------|
| `pensamiento` | Cognición específica | Rectángulo esquinas rectas |
| `emocion` | Afecto específico | Rectángulo esquinas rectas |
| `sensacion` | Sensación física/interoceptiva | Rectángulo esquinas rectas |
| `conducta` | Conducta abierta | Rectángulo esquinas rectas |
| `contexto` | Variable contextual/situacional | **Rectángulo esquinas redondeadas** |
| `consecuencia` | Refuerzo, castigo, resultado | Rectángulo esquinas rectas |
| `valor` | Valor o meta valorada | Rectángulo esquinas rectas |
| `fortaleza` | Recurso, repertorio adaptativo | Rectángulo esquinas rectas |
| `moderador` | Factor histórico/inmutable | **Rectángulo esquinas redondeadas** |
| `medida` | Escala, indicador | Rectángulo esquinas rectas |
| `intervencion` | Kernel o técnica aplicada | Rectángulo esquinas rectas |

> **Nota FACCD**: `moderador` y `contexto` se renderizan con esquinas redondeadas
> y borde punteado — convención del libro: representan factores que no se
> intervienen directamente pero modulan la red.

### Roles funcionales

`predisponente` · `disparador` · `mantenedor` · `amplificador` · `protector` · `objetivo` · `resultado` · `''`

> `predisponente` es para vulnerabilidades previas que preparan el terreno sin
> disparar el episodio (apego temprano, aprendizaje histórico, rasgo). Se
> distingue de `disparador`, que es lo que enciende la secuencia aquí y ahora.

Los nodos con `role: "protector"` o `type: "fortaleza"` o `type: "valor"` aparecen
en la columna **"Procesos adaptativos / protectores"** de la pestaña Formulación.
Los demás aparecen como **candidatos de perturbación**.

### Scores (1–5)

| Campo | Significado clínico |
|-------|---------------------|
| `impact` | Si lo perturbaras con un kernel efectivo, ¿cuánto cambiaría la red global? |
| `accessibility` | ¿Qué tan accesible es para intervenir ahora con este paciente? |
| `confidence` | ¿Qué tan confirmado está este nodo por evidencia clínica? |
| `risk` | ¿Qué riesgo o costo tendría intervenir sobre este nodo? |

**Fórmula de perturbación** (usada internamente para rankear candidatos):
```
score = impact × 2 + accessibility + confidence + (central ? 2 : 0) + (en_bucle ? 2 : 0) − risk
```

**Defaults razonables**: `impact` 3-4, `accessibility` 3, `confidence` 3-4, `risk` 1-2.
Casos especiales: nodos suicidogénicos o autolesivos → `risk` 4-5. Nodos conductuales
observables → `accessibility` 4-5. Nodos centrales del bucle → `impact` 4-5.

### Posición en canvas (xp, yp)

- Rango: 0.04–0.96 (x) y 0.06–0.94 (y)
- Separar al menos 0.12 entre nodos para evitar superposición
- Nodos centrales/bucle: zona media (xp 0.35-0.65, yp 0.30-0.70)
- Moderadores históricos: bordes superior o lateral
- Protectores: esquinas inferiores (xp >0.70, yp >0.65)
- Contextos socioculturales: borde inferior

---

## Esquema de relación (cada objeto en `edges`)

```json
{
  "s": 1,
  "t": 3,
  "w": 2,
  "bidir": false,
  "hipotesis": false,
  "type": "aumenta | mantiene | refuerza | evita | inhibe | protege | modera",
  "confidence": 3,
  "evidence": "texto breve opcional"
}
```

### Tipos de relación y cómo se dibujan (notación EJE, 12 dic 2026)

| key | Naturaleza | Trazo en el mapa |
|-----|-----------|-----------------|
| `aumenta` | Excitatorio — incrementa | Línea sólida, punta llena → |
| `mantiene` | Excitatorio — sostiene | Línea sólida, punta llena → |
| `refuerza` | Excitatorio — amplifica | Línea sólida, punta llena → |
| `evita` | Excitatorio — produce evitación | Línea sólida, punta llena → |
| `inhibe` | **Freno** — disminuye | **Línea de guiones, final en barra ⊣** |
| `protege` | **Freno** — amortigua | **Línea de guiones, final en barra ⊣** |
| `modera` | Moderador | Línea sólida |

> Lo que frena (`inhibe`, `protege`) va con guiones **aunque lo haya dicho el
> paciente**.

**`hipotesis`**: `true` cuando el vínculo es una inferencia, algo que el paciente
**no dijo** pero tiene sentido clínico. Se dibuja con **línea de puntos y punta
hueca**. `false` (o ausente) cuando el paciente lo dijo o se observó. Un freno
inferido lleva `type: inhibe|protege` y además `hipotesis: true`.

**`w`**: 1=débil/indirecta, 2=moderada, 3=fuerte/mantenedor

**`bidir`**: `true` solo si la relación es genuinamente bidireccional (bucle de
retroalimentación directa). Usar con moderación: 1-3 por caso típico.

---

## Esquema de sesión (cada objeto en `sessions`)

```json
{
  "id": 1,
  "date": "2026-01-12",
  "tipo": "Presencial",
  "status": "realizada",
  "notes": "Texto de la transcripción o notas de esa sesión.",
  "taskCompliance": 2,
  "sessionRating": 4,
  "measures": [{ "name": "Horas de sueño", "value": 6 }],
  "flags": ["mejoria"],
  "gps": { "escuchado": 80, "importante": 70, "relacion": 65, "avance": 55, "llevo": "", "semana": "" }
}
```

| Campo | Valores | Nota |
|---|---|---|
| `id` | int, empieza en 1 | correlativo |
| `date` | `yyyy-mm-dd` | **extraer del material si aparece**; `""` si no |
| `tipo` | `Presencial` \| `Virtual` \| `""` | |
| `status` | `realizada` · `programada` · `no_show` · `cancelada_paciente` · `cancelada_terapeuta` | por defecto `realizada` |
| `notes` | texto | aquí va la transcripción de esa sesión |
| `taskCompliance` | `2` completa · `1` parcial · `0` no la hizo · `null` | adherencia a tareas entre sesiones |
| `sessionRating` | 1–5 o `null` | valoración de la sesión / alianza |
| `measures` | `[{name, value}]` | medidas breves numéricas mencionadas |
| `flags` | `ideacion` · `crisis` · `retroceso` · `mejoria` · `ruptura` | marcadores clínicos |
| `gps` | 4 números 0–100 + 2 textos | pulso de sesión del Método EJE |

**Regla de oro**: una entrada de `sessions` por cada sesión identificable en el
material. Si el material es una sola transcripción sin fechas, genera **una**
sesión con `date: ""`. No inventes fechas.

**`flags` de riesgo**: `ideacion`, `crisis`, `retroceso` y `ruptura` están
marcados como riesgo en la app y activan avisos. Usarlos solo con evidencia
explícita en el material — nunca por inferencia.

**`gps`**: son cuatro deslizadores 0–100 que el paciente responde al cerrar la
sesión (¿te sentiste escuchado?, ¿trabajamos lo importante?, ¿cómo va la
relación?, ¿cuánto avanzaste?) más dos textos libres (`llevo`, `semana`). Si el
material no los reporta, dejar los números en `null` y los textos en `""`.

---

## Dimensiones EEMM y procesos

### 6 dimensiones psicológicas nucleares
`afecto` · `cognicion` · `atencion` · `self` · `motivacion` · `conducta`

### 2 niveles de encajamiento
`biofisio` · `sociocultural`

> Biofisiológico y Sociocultural son niveles de análisis, no dimensiones del mismo
> tipo que las seis psicológicas. Tienen un estatus diferente en el EEMM canónico.

### 4 procesos meta-evolutivos (columnas)
| key | Pregunta guía |
|-----|---------------|
| `variacion` | ¿Hay diversidad de respuestas o es rígido? |
| `seleccion` | ¿Bajo qué criterio se elige esta respuesta? |
| `retencion` | ¿Qué persiste en el tiempo y se generaliza? |
| `contexto` | ¿Qué condiciones lo regulan? |

El proceso asignado a un nodo determina en qué **columna** aparece en la tabla EEMM.

### Notas EEMM (campo `eemm`)

Clave: `"<dim>_<proceso>"` → ej. `"afecto_seleccion"`, `"sociocultural_contexto"`.
Son las 8 dimensiones × 4 procesos = 32 celdas posibles. Los nombres van **sin
tilde y en minúscula** (`seleccion`, no `selección`) — lo mismo aplica al campo
`process` de cada nodo.
No es obligatorio llenar las 32 celdas. Priorizar:
- **Contexto** de cada dimensión relevante (la más diagnóstica y subutilizada)
- **Selección** y **Retención** de las dimensiones con nodos centrales

---

## Modelos terapéuticos válidos (`modelTemplate`)

| key | Modelo |
|-----|--------|
| `pbt` | Process-Based Therapy |
| `act` | Acceptance and Commitment Therapy |
| `dbt` | Dialectical Behavior Therapy |
| `cft` | Compassion Focused Therapy |
| `cbt` | Cognitive Behavioral Therapy |
| `fap` | Functional Analytic Psychotherapy |
| `ibct` | Integrative Behavioral Couple Therapy |
| `eft` | Emotionally Focused Therapy |
| `psychodynamic` | Psicoterapia psicodinámica |
| `systemic_brief` | Terapia breve sistémica |
| `''` | Sin modelo asignado |

---

## Formulación clínica (`formulation`)

Sigue los **10 pasos del Análisis Funcional Basado en Procesos** (PBT):

| Campo | Paso PBT | Contenido esperado |
|-------|----------|--------------------|
| `modelTemplate` + `model` | Paso 1 | Marco teórico elegido y justificación (4-8 líneas) |
| `development` | Paso 5 | Hipótesis de desarrollo histórico (5-12 líneas) |
| `maintenance` | Paso 5 | Ciclos y procesos que mantienen el problema HOY (5-12 líneas) |
| `strengths` | Paso 5 | Fortalezas, protectores, valores disponibles (3-8 líneas) |
| `goals` | Paso 6 | Objetivos clínicos a nivel de procesos, no síntomas (4-10 líneas) |
| `questions` | Paso 4 | Preguntas clínicas pendientes, qué medir (3-6 líneas) |

**Nota**: la app permite arrastrar nodos directamente a cada campo de formulación.
El output de la skill es el **borrador inicial** que el terapeuta refinará.

---

## Biblioteca completa de kernels (nombres EXACTOS)

### afecto
Aceptación experiencial · Exposición emocional · Regulación autonómica ·
Mindfulness afectivo · Tolerancia al malestar · Autocompasión (CFT) ·
Defusión somática · Etiquetado emocional · Validación emocional (DBT) ·
Apertura afectiva · Reapreciación cognitiva · Activación conductual afectiva

### cognicion
Defusión cognitiva · Reevaluación funcional · Mindfulness de pensamientos ·
Análisis funcional del pensamiento · Distancia cognitiva ·
Flexibilidad de perspectivas · Diálogo socrático · Metáfora terapéutica ·
Reestructuración cognitiva

### atencion
Atención flexible · Mindfulness aplicado · Anclaje sensorial (5-4-3-2-1) ·
Contacto con el momento presente · Defusión atencional · Disrupción de rumiación ·
Atención focalizada / abierta · Ejercicios sensoriales · Body scan ·
Conciencia metacognitiva

### self
Self como contexto (ACT) · Defusión del yo evaluador · Yo observador ·
Narrativa de fortaleza · Reestructuración narrativa · Identidad de valores ·
Autocompasión narrativa · Continuidad temporal del self

### motivacion
Trabajo de valores (ACT) · Activación de propósito · Análisis costo-beneficio ·
Vinculación valores-acción · Refuerzo de aproximaciones · Entrevista motivacional ·
Compromiso conductual · Activación por valores · Sentido vital

### conducta
Activación conductual · Exposición funcional · Exposición gradual ·
Entrenamiento en asertividad · Análisis funcional de conducta ·
Habilidades sociales · Resolución de problemas ·
Habilidades DBT (efectividad interpersonal) · Inversión de hábitos ·
Roleplay terapéutico · Programación de actividades

### biofisio
Exposición interoceptiva · Respiración diafragmática · Relajación muscular progresiva ·
Higiene del sueño · Ejercicio físico estructurado · Nutrición funcional ·
Manejo del dolor crónico · Psicoeducación somática · Biofeedback · Coordinación médica

### sociocultural
Trabajo con red de apoyo · Reestructuración del rol social · Análisis sistémico familiar ·
Validación cultural · Integración espiritual · Identidad cultural · Apoyo comunitario ·
Análisis de género/sexualidad · Contexto socioeconómico · Trabajo con migración

---

## Proceso de generación (checklist interno)

1. **Leer todo el material clínico** antes de generar.

2. **`patient`**: nombre/pseudónimo, edad, modalidad, terapeuta, motivo (2-4 líneas), notas/historia (párrafo rico en contexto).

3. **8-15 nodos clínicos** — variables funcionales, NO síntomas DSM. Para cada nodo:
   - `dim` + `process` + `type` + `role`
   - `xp/yp` sin superposición
   - `desc` 2-5 oraciones concretas
   - `fn` 1-2 oraciones de función en la red
   - `evidence` si hay datos explícitos
   - `measures` si se mencionan o son inferibles
   - `central: true` en 3-6 nodos clave
   - 2-5 `kernels` (nombres exactos de la biblioteca)
   - `impact/accessibility/confidence/risk` con defaults razonables

4. **Relaciones** — solo las funcionalmente plausibles (no conectar todo con todo):
   - `type` apropiado (excitatoria vs inhibitoria)
   - `w` (fuerza 1-3)
   - `bidir: true` solo si es genuinamente circular
   - `hipotesis: true` si el paciente no lo dijo y es inferencia clínica
   - `confidence` y `evidence` cuando corresponda

5. **`mainCycle`**: array de ids del bucle mantenedor principal (3-7 nodos). Si no hay ciclo claro, `[]`.

6. **`eemm`**: notas en celdas relevantes. No llenar las 32 — priorizar contexto, selección, retención de dimensiones con nodos centrales.

7. **`formulation`**: borrador completo de los 6 campos. El terapeuta lo refinará arrastrando nodos.

8. **`sessions`**: una entrada por cada sesión identificable en el material, con
   `date`/`tipo`/`status` si el material lo dice y la transcripción en `notes`.
   Nunca usar `sessionNotes`.

9. **`session_summary` + `supervision`**: si el material es de una sesión, ambos
   campos raíz (ver §Resumen de sesión y notas de supervisión). Omitirlos solo
   cuando el material no sea de una sesión.

10. **Inferencia agresiva**: proponer conexiones, kernels y hipótesis aunque no estén explícitos. El terapeuta revisa y cambia lo que haga falta; si no cambia nada, lo aprueba. Los vínculos que el paciente no dijo van con `hipotesis: true` (línea de puntos); los frenos, con `type: inhibe|protege` (guiones).

11. **Casos con riesgo suicida**: nodo específico con `risk: 4-5`, kernel "Coordinación médica", objetivo explícito de seguridad en `formulation.goals`.

---

## Lo que esta skill NO genera (y no es un olvido)

El esquema v1.0 tiene más claves de primer nivel de las que esta skill produce.
Las siguientes se dejan fuera **a propósito**, porque no se pueden derivar de una
transcripción. No inventarlas ni emitirlas vacías:

| Clave | Por qué no, y de dónde sale |
|---|---|
| `historia` | Historia clínica estructurada (99 campos + matriz EEMM). **No va dentro del JSON del caso**: es un segundo producto, con su propio bloque (ver «Historia clínica» más abajo). |
| `pbat` | RUMBO. Se aplica en consulta o por enlace; son puntajes por ítem, no material narrativo. |
| `mapa` | Batería MAPA. Igual: se aplica en consulta o por enlace (sección Evaluar). |
| `compuertas` | Decisiones de compuerta. Las registra el clínico en la app comparando MAPAs. |
| `arfVersions` | Instantáneas históricas del ARF. Las crea la app en cada compuerta. |
| `measureLinks` | Vínculos medida↔nodo. Se arrastran en la app. |
| `primeraSesion` | Avance de la guía de la primera sesión. Lo marca el terapeuta en la portada. |

**Qué poner en `patient.notes`**: el contexto biográfico y los antecedentes en
prosa.

---

## Historia clínica (segundo producto)

Si Landa pide la historia clínica («genera también la historia», «hazme la historia
clínica», «todo, incluida la historia»), se entrega como **un segundo bloque JSON**
con una sola clave:

```json
{ "historia": { "motivoPaciente": "...", "riesgoNivel": "...", "eemm_afecto_estado": "Mixto", "...": "..." } }
```

No se mete dentro del JSON del caso: así cada archivo se puede revisar y cargar por
separado, y un caso largo no se corta por tamaño. Si piden las dos cosas, primero el
caso y después la historia, cada uno en su bloque.

**Esquema**: leer `references/historia-esquema.md` (se genera desde la app; contiene
las 99 claves, sus etiquetas y las opciones válidas, más las 16 claves EEMM
`eemm_<dim>_estado` / `eemm_<dim>_nota`). Usar SOLO esas claves.

**Reglas** (las mismas que usa la app):
- **No inventar.** Omitir la clave si el material no permite inferirla. Nunca inventar
  datos administrativos (expediente, firma, fechas de cierre). `fechaApertura`,
  `terapeutaResp` y `duracionSesion` solo si Landa los dio o se deducen con certeza
  (p. ej. del nombre del archivo).
- Claves «una de»: copiar EXACTAMENTE una opción de la lista (con tildes y mayúsculas
  tal cual). Claves «varias de»: array JSON con opciones exactas.
- **Riesgo (sección 9):** lo que la sesión no exploró se marca «No explorado» cuando
  esa opción existe. **Nunca asumir «No» sin evidencia.** Empezar `obsRiesgo` con
  «REVISAR.» y decir qué se exploró y qué no, para que el terapeuta lo confirme.
- Texto en español clínico, conciso y fiel a lo dicho; en la voz del terapeuta, no del
  paciente (salvo `motivoPaciente`, que va en palabras del paciente).
- Matriz EEMM: un estado y una nota breve por dimensión (afecto, cognicion, atencion,
  self, motivacion, conducta, biofisio, sociocultural), coherentes con las notas EEMM
  del caso.
- Después del bloque, una nota corta: cuántos campos quedaron vacíos y por qué, y qué
  revisar sí o sí (riesgo).

**Cómo se carga en Dafne**: con el paciente abierto → **Abrir archivo** → elegir el
`.json` → **«Combinar con este paciente»**. La historia solo rellena los campos que
estén vacíos; no pisa lo que ya escribiste ni los datos personales.

---

## Resumen de sesión y notas de supervisión

Cuando el material sea una **transcripción o notas de una sesión concreta**,
emitir estos dos campos raíz. La app los pliega dentro de la última sesión y los
muestra en Progreso → Notas de sesión, en el panel **🔍 Notas de supervisión**.

```json
{
  "session_summary": "Qué se trabajó en esta sesión: temas, estado emocional del paciente, intervenciones aplicadas, momentos clave, tareas asignadas. 3-5 oraciones. NO es la formulación — es lo que ocurrió.",

  "supervision": {
    "oportunidades": "Qué podría hacer distinto el terapeuta. 1-2 oraciones.",
    "para_supervision": "Dilemas, puntos ciegos o decisiones que conviene llevar a supervisión. 1-2 oraciones.",
    "riesgos": "Señales de riesgo a monitorear. 1 oración."
  }
}
```

Reglas:

- Son **campos raíz**, hermanos de `nodes` y `formulation`, no van dentro de
  `sessions[]`. La app se encarga de moverlos a la sesión correspondiente.
- Los tres textos de `supervision` van **sin saltos de línea internos**.
- Escribirlos **para el terapeuta, no para el paciente**: es la mirada sobre la
  conducción de la sesión, no sobre el caso.
- `oportunidades` es formativo y concreto ("volvió a la agenda antes de validar
  el afecto que apareció en el minuto 20"), no una evaluación general.
- `riesgos` solo con evidencia en el material. Si no hay señales, decirlo así
  ("sin señales de riesgo en esta sesión") en vez de inventar.
- Si el material **no es de una sesión** (una historia clínica, una descripción
  de caso, notas sueltas), omitir ambos campos: no hay sesión que resumir ni
  conducción que comentar.
- El panel de supervisión también tiene un espacio propio para lo que escriba el
  terapeuta a mano; lo que genera la skill no lo pisa.

---

## Entrega

Responder ÚNICAMENTE con un bloque de código JSON. Sin texto antes ni después:

```json
{ ... }
```

Si faltan datos (edad, etc.), generar con campos vacíos y añadir una nota DESPUÉS del bloque JSON indicando qué faltó.

Si además pidieron la historia clínica, un segundo bloque con `{ "historia": {...} }` (ver «Historia clínica»).

---

## Notas críticas

- **`version`** siempre `"1.0"` en esta skill.
- **Claves en inglés** — nunca inventar claves en español. Excepciones que sí van
  en español porque así las define el esquema: `tipo` y `flags` dentro de
  `sessions`, y los valores de `dim`, `process`, `type` y `role` de los nodos.
- **Sin tildes en los valores de enum** — `seleccion`, `variacion`, `retencion`,
  `emocion`, `sensacion`, `cognicion`, `atencion`, `motivacion`, `intervencion`.
  Una tilde en `process` hacía fallar el dibujo del ARF; hoy la app la tolera
  normalizándola, pero sigue siendo incorrecto emitirla.
- **`sessions`, no `sessionNotes`** — `sessionNotes` pierde fecha, tipo y estado.
- **Nombres exactos de kernels** — un error de tipeo hace que no aparezcan en la app.
- **No incluir comentarios dentro del JSON** — rompe el parser.
- **Moderadores con esquinas redondeadas**: la app los renderiza diferente. Usar `type: "moderador"` para factores históricos inmutables (trauma, identidad, condición médica crónica).
- **Flechas inhibitorias con punta hueca**: la app las renderiza diferente. Usar `type: "inhibe"` o `"protege"` cuando corresponda clínicamente.

# Plan · Dafne-terapeuta conectada a Supabase

18 sep 2026 · Aprobado por David en sus líneas generales. Complementa la nota de
traspaso de `db/README.md`. **Las secciones "Propiedad de los datos" y "Contrato
con la app del paciente" afectan a la otra sesión: léelas antes de escribir
código en tablas compartidas.**

---

## La idea

La app sigue trabajando igual con el caso en memoria. Lo que cambia es dónde lo
guarda: en vez de `localStorage`, llama a funciones de la base —`guardar_caso`,
`cargar_caso`— que escriben y leen todas las tablas del caso en una sola
transacción. Quién ve qué lo decide la base (RLS), no la app.

- **Atómico**: un caso nunca queda guardado a medias.
- **La regla de acceso ya existe**: `casos` solo es visible para el terapeuta
  asignado al paciente, y todas las tablas hijas cuelgan de esa regla.
- **Exportar sale gratis**: `cargar_caso` devuelve el JSON v1.0 (PRD F1.4 y F1.5).
- **Las 322 funciones no cambian** (PRD F1.1): solo las ~12 de persistencia.

## Decisiones tomadas

| # | Decisión |
|---|---|
| 1 | Conexión **completa**, no híbrida: los casos viven en la base. |
| 2 | **Sin conexión, nada clínico en disco.** Los cambios pendientes viven solo en memoria; la app reintenta sola, avisa si intentas cerrar con cambios sin guardar y muestra siempre el estado (*Guardado · Guardando · Sin conexión · Conflicto*). Riesgo aceptado: cerrar la pestaña sin conexión pierde lo no guardado. |
| 3 | La biblioteca personal de kernels es **por terapeuta**. |
| 4 | Inicio de sesión con **correo + contraseña + segundo factor (TOTP)**. Cuentas creadas por el admin; sin registro abierto. |
| 5 | **Las evaluaciones las responde el paciente en su app** (RUMBO, MAPA, GPS, PHQ-9, GAD-7). Dafne las lee; no las escribe. |
| 6 | **Tareas**: el terapeuta las asigna desde la pestaña Paciente de Dafne (worksheets, lecturas/handouts, registros); el paciente las hace y las entrega en su app; el terapeuta ve lo **entregado**. Así lo dice ya el consentimiento de `paciente/textos.js`. |

## Propiedad de los datos

Cada dato tiene **un solo dueño que escribe**. Es lo que evita que una app pise
lo que escribió la otra.

| Dato | Escribe | Lee |
|---|---|---|
| Caso clínico: ARF, EEMM, formulación, historia, notas de sesión, compuertas, versiones del ARF | Terapeuta (Dafne) | Terapeuta |
| Evaluaciones y GPS | Paciente (su app) | Paciente y terapeuta |
| Catálogo de materiales | Admin (catálogo EJE) y cada terapeuta (propios) | Terapeutas; el paciente solo los que le asignaron |
| Tareas asignadas | Terapeuta | Terapeuta y paciente |
| Respuestas a tareas | Paciente | Paciente; el terapeuta solo cuando están **entregadas** |
| Diario y chat | Paciente | Solo el paciente (terapeuta: uso y alertas, sin contenido) |

Consecuencia: **`guardar_caso` nunca escribe evaluaciones ni tareas.**

## Etapas

**1 · Base** — migración `05_…sql`, en `dafne-pruebas`. Sin cambios visibles en la app.
- `casos.version` para detectar conflictos: guardar sobre una versión vieja se rechaza.
- `guardar_caso`: solo tablas del terapeuta, con sus permisos (RLS aplica).
- `cargar_caso`: todo el caso, incluidas evaluaciones y tareas en lectura.
- `importar_caso`: una sola vez por caso, para traer los locales; incluye las
  evaluaciones históricas marcadas como `migrado`.
- Auditoría por operación (abrir / guardar), no por fila. Hoy abrir un caso no deja rastro.
- Sitio para la biblioteca de kernels del caso (la tabla `kernels` desplegada no
  tiene `caso_id`) y `terapeuta_preferencias` (datos del terapeuta + biblioteca personal).
- GPS a su propia tabla (ver contrato).
- **Prueba**: subir y recuperar el caso de Sebastián y `caso_maximo.json` → JSON
  equivalente. Hacerse pasar por otro terapeuta (no puede cargarlos), por el admin
  (tampoco) y por un anónimo (nada). Criterios de aceptación #2, #6 y #8.

**2 · Inicio de sesión** — contraseña + TOTP; una cuenta sin fila en `terapeutas`
no entra; cierre por inactividad; el segundo factor se exige **desde la base**
(`aal2` en `app.soy_terapeuta_de`) antes de producción.

**3 · Casos en la base** — la bienvenida pasa a ser *Mis pacientes*; autoguardado
cada ~5 s, uno a la vez, solo si hubo cambios; conflicto → aviso y recarga, nunca
se pisa en silencio. Se retiran las claves clínicas de `localStorage`; exportar a
`.json` se mantiene. Las evaluaciones se muestran en **solo lectura**: se retiran
el formulario manual de RUMBO, el pegado de MAPA desde hoja y los deslizadores de GPS.

**4 · Traer los casos locales** (PRD F1.3) — la versión nueva no borra nada local:
detecta los casos y ofrece subirlos uno por uno → elegir o crear paciente → subir →
recargar y comparar con el original → solo entonces ofrecer borrar la copia local.
En **cada** computadora y en el iPad.

**5 · Pacientes, invitaciones y alertas** — las funciones ya existen
(`crear_paciente`, `crear_invitacion`, `atender_alerta`); falta la pantalla.

**6 · Tareas** — migración `06_…sql` + sección *Tareas* en la pestaña Paciente.
- Tablas: `materiales` (tipo: worksheet · lectura · registro; campos del
  formulario en `jsonb`; PDF en Storage), `material_kernels` (N:M),
  `tareas` (asignación: paciente, material, instrucciones propias, vencimiento,
  nodo o kernel del plan al que apunta, estado) y `tarea_respuestas`.
- En Dafne: asignar desde el catálogo, con sugerencias según los kernels del plan;
  ver el estado; leer lo entregado. La tarea puede apuntar a un nodo del ARF, para
  ver qué trabajo entre sesiones sostiene cada proceso.
- Estados: `pendiente → en_curso → entregada → revisada` (u `omitida`).
  **Ya escrito (25 sep) como `db/13_tareas.sql`**, por la sesión del paciente y
  sin `en_curso`: ver *Abierto*.
- Contenido: *Vida en proceso* → catálogo. Es trabajo de contenido de David; se
  puede empezar con pocas fichas para probar el circuito completo.

**7 · Proxy de IA y producción** — el proxy exige un terapeuta con sesión activa
(lo pendiente de la F0.4). Producción (`Dafne`) se despliega a mano, por David,
cuando apruebe lo probado: la IA no se conecta ahí.

## Estado de las etapas 2 y 3 (28 sep 2026)

Escritas y probadas en `dafne-pruebas` con un cliente de Supabase simulado (no se
crearon cuentas de prueba en el Auth real). Archivos: `dafne-config.js`,
`dafne-nube.js`, `dafne-nube.css`, `vendor/supabase-js-2.116.0.umd.js`; cambios en
`index.html` y `sw.js` (`dafne-v1.2.0`).

- **Acceso**: correo + contraseña + TOTP. `mi_perfil()` decide si la cuenta es de
  terapeuta *antes* de pedir el segundo factor; una cuenta de paciente o inactiva
  se cierra sin inscribirla. Recuperar contraseña por enlace. La sesión persiste
  en el navegador (decisión de David, 28 sep) y se cierra tras **2 horas sin usar
  Dafne**, aunque se cierre y reabra el navegador (`inactividadMin` en
  `dafne-config.js`). Si un guardado pendiente no llegó, la pantalla queda tapada
  pero el caso sigue en memoria y se guarda al volver a entrar.
- **Casos**: *Mis pacientes* (solo los propios), paciente nuevo = `crear_paciente`
  + `importar_caso` en blanco, autoguardado a los 5 s, un guardado a la vez,
  reintento con espera creciente si no hay red, conflicto (`P0409`) → diálogo que
  ofrece recargar o descargar la propia versión; nunca se pisa. Indicador de
  estado en el encabezado. Nada clínico en `localStorage`.
- **Evaluaciones** (GPS, RUMBO, MAPA) en solo lectura: botones ocultos y guardas
  en las funciones que las escribían.
- **Etapa 4 incluida**: los casos que dejaron versiones anteriores en el navegador
  se suben uno a uno, se vuelven a leer de la base, se comparan por recuento de
  piezas y solo entonces se ofrece borrar la copia local. Un archivo `.json`
  abierto queda desvinculado de la base hasta que se elige a qué paciente sube.
- **Preferencias** (datos del terapeuta y biblioteca de kernels) en
  `terapeuta_preferencias`; lo que hubiera en el navegador se sube una vez.
- **Etapa 5, hecha (21 oct)**: en *Mis pacientes*, estado de cada uno (sin invitar,
  invitación pendiente o vencida, app activada, consentimiento vigente, última
  vez que usó la app), botón **Invitar a la app** que muestra el enlace una sola
  vez (`urlPaciente` en `dafne-config.js`), y **alertas de riesgo**: contador en
  el encabezado, lista, marcar vista o atendida. Las alertas no llevan contenido
  y no son un aviso inmediato; la pantalla lo dice. Prueba en la base:
  `db/17_prueba_invitaciones_alertas.sql` (11/11).
- **Etapa 6, tareas (21 oct)**: pestaña **Paciente → Enviar al paciente**
  (`dafne-enviar.js`). El terapeuta asigna una tarea del catálogo EJE, de sus
  materiales o de una **guía hecha desde un kernel** (el texto del kernel es para
  clínicos: se entrega como borrador editable y se guarda como material propio,
  con una pregunta de reflexión para poder entregarla), con mensaje, fecha y,
  si quiere, el nodo del ARF que apoya. Ve el estado de cada una, lee lo
  entregado (solo cuando está entregado) y la marca revisada; retira, reactiva o
  elimina lo que no se entregó. La app del paciente ahora respeta párrafos y
  saltos de línea en la guía y en el mensaje. Prueba:
  `db/18_prueba_enviar_tareas.sql` (13/13). **Siguen en la misma pestaña, por
  hacer:** resumen de sesión con acuerdos (transcribir → redactar con IA →
  firmar) y envío de evaluaciones (requiere construir RUMBO, MAPA, PHQ-9, GAD-7
  en la app del paciente).
- **Avisos por correo (21 oct, en simulación)**: al asignar una tarea o firmar un
  parte, la base anota un aviso sin contenido (`avisos`); cada 10 min `pg_cron`
  llama a la Edge Function `avisar-pacientes` (`supabase/functions/`), que manda
  UN correo discreto —"Tienes algo nuevo en Dafne" + enlace, sin contenido
  clínico— como máximo cada 6 h por paciente, y solo a quien tiene cuenta,
  consentimiento vigente y no pidió no recibirlos (`pacientes.avisos_correo`).
  Probada en `dafne-pruebas`: la base y la función en **simulación**. **Para
  enviar de verdad falta** la cuenta de Resend, un dominio verificado, y los
  secretos `RESEND_API_KEY`, `AVISOS_FROM` y `APP_URL_PACIENTE` en la función
  (Edge Functions → Secrets). En producción hay que crear el secreto `avisos_url`
  del proyecto `Dafne` (ver el encabezado de `db/19`). Pendiente: que el paciente
  elija no recibirlos desde su app, y avisar también cuando se asigne una evaluación.
- **Resumen de sesión (21 oct)**: en *Enviar al paciente* se elige la sesión, se
  redacta el resumen y los acuerdos con IA a partir de la transcripción, se
  revisa, se guarda como borrador y se **firma**; al firmar, el paciente lo recibe
  y le llega el aviso por correo. Un resumen firmado no se edita (lo impone la
  base). "Eliminar sesión" ya no deja borrar una sesión con resumen firmado.
  Respaldo en la base (que `guardar_caso` conserve esas sesiones) sigue pendiente.
- **Seudónimo hacia la IA (21 oct)**: `callClaudeAPI` ahora cambia el nombre del
  paciente por su código antes de salir (también cada nombre extra que se
  registre, como `[PERSONA_n]`) y lo restituye al volver. Vale para TODAS las
  llamadas de IA de Dafne. El diálogo del resumen muestra lo que sale y deja
  agregar nombres. Límite: nombres no registrados, apodos o descripciones que
  identifiquen. Pendiente: que el proxy rechace un envío que aún contenga el
  nombre real, y guardar la lista de nombres a ocultar con el caso.
- **Pendiente (decisión de David, 21 oct): correo de acceso del paciente por
  Resend.** Con el dominio `ejehumano.com` ya verificado en Resend, falta
  configurar *Authentication → SMTP* en Supabase (remitente, plantillas con
  código). Hoy sale por el servicio gratuito, que solo llega a miembros de la
  organización. Bloquea pasar a producción.
- **Mapa compartido y cuestionarios, lado del terapeuta (22 oct)**: en *Enviar al
  paciente* hay una sección **Mi mapa**: se arma desde el ARF (ciclo principal en
  orden, protectores, valores y objetivos), se pasa a palabras sencillas del
  paciente (con IA si se quiere, con los nombres ocultos), se ve una vista previa
  y se comparte como foto fija (`mapas_compartidos`, db/25). Al compartir, el
  paciente recibe el aviso por correo (`db/27_aviso_mapa.sql`). Se puede retirar.
  Prueba: `db/28_prueba_aviso_mapa.sql` (6/6). Además, los **cuestionarios PHQ-9
  y GAD-7** (db/23) se asignan desde el catálogo y al leerlos se ve el puntaje, su
  severidad, cada respuesta, el ítem de riesgo y la evolución; y la etiqueta
  "usa la app" cuenta solo los cuatro módulos de la app (no terapia ni
  grabación), con una marca de si autoriza grabar y transcribir. **Pendiente:**
  guardar el nombre en palabras del paciente por nodo (`nodos.nombre_paciente`)
  para no escribirlo cada vez; hoy se escribe al compartir.
- **Falta**: aplicar `aal2` en la base (coordinar con la sesión del paciente y con
  las pruebas que usan claims sin `aal`), pantalla de invitaciones y alertas
  sección *Tareas* (etapa 6), pantalla del parte de sesión, proxy con
  sesión (etapa 7), y una prueba real de primer ingreso con cuenta de David.

## Mapa para después (decisiones de David, 28 sep 2026)

- **Segundo factor exigido por la base (`aal2`)**. ✅ Hecho el 6 nov 2026 en
  `dafne-pruebas` (`db/35`, ver al final).
- **Seudónimo hacia la IA**. A la IA solo debe viajar el código del paciente
  (`pacientes.seudonimo`); la relación código ↔ nombre real ya vive en la base
  (`pacientes.nombre_visible`, solo el terapeuta la ve). Falta: (1) sustituir
  `patient.name` por el seudónimo en lo que sale al proxy; (2) enmascarar en el
  texto de las notas el nombre del paciente y los nombres que el terapeuta
  registre para el caso (familia, pareja, escuela, lugar de trabajo), y
  devolverlos al mostrar la respuesta; (3) el proxy rechaza un envío que aún
  contenga el nombre real. Límite honesto: un nombre no registrado o una
  descripción identificadora pueden escapar; por eso la lista de nombres del
  caso y una vista previa "esto es lo que sale" antes de enviar.
- **Más pruebas psicométricas** (además de PHQ-9 y GAD-7): catálogo de
  instrumentos con sus ítems, puntaje y punto de corte; el paciente los responde
  en su app y Dafne los grafica en solo lectura. Hoy PHQ-9/GAD-7 pueden
  escribirse como "medidas breves" de la sesión (las edita el terapeuta): al
  existir el catálogo se retira esa vía para que cada dato tenga un solo escritor.
  Candidatos con uso libre: PHQ-9, GAD-7, PCL-5, AAQ-II, ISI, CORE-10, DASS-21,
  PSS-10; revisar licencia de cada uno antes (p. ej. OQ-45 es de pago).
- **Proteger el parte firmado**. Eliminar una sesión en Dafne borra en cascada su
  parte ya firmado (`partes_sesion.sesion_id … on delete cascade`), aunque el
  paciente ya lo recibió. Solución prevista: que Dafne sepa qué sesiones tienen
  parte firmado y no deje eliminarlas (ofrecer "anular"), y que la base también
  lo impida.
- **Camino a producción** (nada sube sin que David lo decida): 1) `aal2` en la
  base (✅ 6 nov, en pruebas); 2) SMTP propio y plantillas; 3) rotar claves (F0.5) y activar la
  protección de contraseñas filtradas; 4) dispositivo de respaldo de TOTP para
  cada terapeuta; 5) seudónimo hacia la IA; 6) ensayo en `Dafne` con un paciente
  ficticio y solo la cuenta de David, sin borrar nada de pruebas; 7) subir los
  casos reales de a uno, con la verificación de recuento, empezando por el de
  menor riesgo. Hasta entonces se sigue en `dafne-pruebas`.

## Contrato con la app del paciente

1. **Evaluaciones**: las escribe la app del paciente, vía funciones, en
   `rumbo_registros`, `mapa_registros` y la tabla de GPS, marcadas con su origen.
   Dafne no escribe esas tablas.
2. **GPS**: hoy son columnas de `sesiones`, fila que edita el terapeuta. Si ambos
   escriben la misma fila, uno pisa al otro. Sale a una tabla propia vinculada a
   la sesión. La define la migración `05` — **acordar la forma antes de escribirla**.
3. **Tareas**: la migración `06` (sesión Dafne) crea las tablas y las políticas
   del terapeuta. Las funciones del paciente (listar, guardar borrador, entregar)
   son de la sesión de la app del paciente. El borrador es invisible para el
   terapeuta hasta que se entrega.
4. Cualquier cambio a este contrato se anota aquí antes de escribir código.

### Propuestas de la app del paciente — pendientes de acordar (23 sep 2026)

Salen del diseño de `paciente/DISENO.md`, acordado con David. Ninguna está
escrita todavía; la sesión de Dafne tiene que aceptarlas o ajustarlas aquí.

5. **Parte de sesión.** Cosa nueva, no estaba en este plan. Después de cada
   sesión el terapeuta prepara en Dafne una entrega para el paciente: la IA
   redacta resumen y acuerdos desde las notas o la transcripción, el terapeuta
   los corrige y los **firma**; solo lo firmado llega al paciente. Propuesta:
   tabla `partes_sesion` (sesión, resumen, acuerdos, estado
   `borrador → firmado`, firmado_por, firmado_en), la escribe el terapeuta y el
   paciente solo lee los firmados, vía función. Las tareas de la semana se
   ligan al parte.
6. **GPS conversado.** Encaja con el punto 2: la app del paciente escribe la
   tabla propia de GPS, una fila por sesión, a partir de preguntas de una en
   una. Los campos del cuaderno: escuchado, importante, relación, avance (0–100)
   y dos textos, qué me llevo y qué haré esta semana. Pide que la forma de esa
   tabla se acuerde antes de la migración `05`.
7. **Catálogo de hojas.** Las 21 hojas del Cuaderno EJE entran como definiciones
   fijas en `materiales` (campos en `jsonb`). No hace falta editor de hojas en
   Dafne: el terapeuta asigna, no diseña. Las escribe la sesión del paciente.
8. **Recursos del momento difícil.** El terapeuta elige para cada paciente de 3
   a 5 recursos (desde los kernels del caso). Propuesta: tabla
   `recursos_paciente` (paciente, material, orden), escrita por el terapeuta,
   leída por el paciente.
9. **Ficha del acompañante.** Lo que la Dafne del paciente puede saber del caso:
   plan, objetivos, valores y los campos de historia que el terapeuta marque.
   Propuesta: el terapeuta marca en Dafne; una función arma la ficha y el
   paciente solo accede a ella a través de la IA, nunca a las tablas del caso.
   **Actualizado:** Dafne conoce el mapa **tal como lo conoce el paciente**,
   con los nombres que él le puso a sus patrones ("miedo a que me dejen"), para
   poder traerlos como pregunta. Hace falta guardar ese nombre por nodo (p. ej.
   `nodos.nombre_paciente`) y marcar qué nodos ya se trabajaron con el
   paciente. Las hipótesis del terapeuta quedan fuera.
10. **Crisis.** La alerta sin contenido sale siempre. Además, si el paciente lo
    confirma en el momento, llega al terapeuta un resumen de dos o tres líneas
    con la frase literal que activó la alerta. Hace falta dónde guardar ese
    resumen ligado a la alerta, visible solo para el terapeuta tratante. El
    canal de urgencia humano de EJE está pendiente de definir (Gaby).

11. **Límites por paciente** (propuesta, 23 sep). El consentimiento del
    paciente pasó a ser único: acepta todo, y **el terapeuta decide qué usa y
    con qué límites** (p. ej. chat sí o no, minutos diarios de chat, diario
    sí o no). Hace falta una tabla que escribe el terapeuta desde la pestaña
    Paciente y que la app del paciente lee con una función.
12. **Próxima sesión** (hecho por la app del paciente: `db/10_proxima_sesion.sql`).
    `mi_proxima_sesion()` devuelve la fecha mínima de las sesiones con estado
    `programada` desde hoy. Si Dafne agenda sesiones, basta con guardarlas con
    ese estado. Más adelante podría venir de eholo.

## Abierto

- **IA en el chat del paciente, paso 1 (22 oct): `db/29_ia_chat.sql`**,
  aplicado en `dafne-pruebas`, prueba `db/30_prueba_ia_chat.sql` (8/8), y la
  Edge Function `supabase/functions/dafne-entender`, desplegada en
  `dafne-pruebas`. Decisión de David: el paciente escribe con sus palabras y
  la IA solo entiende qué quiere hacer; la app lo lleva ahí con sus guiones.
  La función pide turno a la base (`pedir_turno_ia`: paciente activo,
  consentimiento `chat` vigente, 40 por día) y a la IA le manda solo el
  mensaje y la fecha. Se guardan conteos por día (`uso_ia`), nunca el texto.
  **Para que funcione:** David pone `ANTHROPIC_API_KEY` (la rotada) en
  Supabase → Edge Functions → Secrets de `dafne-pruebas`. Sin ella, la app
  sigue como sin IA. **Producción:** aplicar 29 y desplegar la función a
  mano cuando se apruebe. **Para Dafne-terapeuta:** nada; el terapeuta no ve
  ni el texto ni los conteos.

- **Mapa compartido (22 oct): `db/25_mapa_compartido.sql`**, aplicado en
  `dafne-pruebas`, prueba `db/26_prueba_mapa.sql` (9/9). Decisión de David:
  el ARF entra en la app del paciente como una versión para él, que el
  terapeuta COMPARTE: el ciclo principal (1 a 8 pasos, en orden), lo que lo
  protege y hacia dónde va, con las palabras del paciente. Tabla
  `mapas_compartidos`: el terapeuta inserta (`paciente_id`, `caso_id`,
  `parte_id`, `nota`, `contenido`); quién y cuándo lo pone la base; no se
  edita (para cambiarlo se comparte uno nuevo, y el paciente ve qué cambió);
  se puede retirar con `delete`. Forma de `contenido`: `{ciclo: [{nombre,
  descripcion, nodo_id?}], protege: [...], rumbo: [...]}`.
  **Para Dafne-terapeuta:** botón "Compartir el mapa con el paciente" en el
  ARF: elegir los nodos del ciclo principal (en orden), los protectores y
  los objetivos/valores; escribir o revisar su nombre en palabras del
  paciente (`nodos.nombre_paciente`, punto 9); vista previa de cómo lo verá;
  una nota opcional; compartir.

- **Cuestionarios PHQ-9 y GAD-7 (21 oct): `db/23_cuestionarios.sql`**, aplicado
  en `dafne-pruebas`, prueba `db/24_prueba_cuestionarios.sql` (6/6). Son
  materiales de tipo `cuestionario` (claves `phq9`, `gad7`) que se asignan como
  cualquier tarea (`insert into tareas`). El paciente los responde en el chat.
  Al entregar, la base calcula `tarea_respuestas.puntaje` (suma de ítems 0–3),
  no deja entregar incompletos y, si el ítem 9 del PHQ-9 es 1 o más, crea una
  alerta de origen `evaluacion` con la respuesta (nivel 2 con "Varios días", 3
  con más). **Para Dafne-terapeuta:** asignarlos desde la pestaña Paciente,
  mostrar el puntaje y sus cortes (PHQ-9: 5/10/15/20; GAD-7: 5/10/15) y la
  evolución. Las medidas PHQ-9/GAD-7 que hoy escribe el terapeuta en
  `sesiones[].measures` deberían pasar a leerse de aquí.

- **Consentimientos separados (21 oct): `db/21_consentimiento_terapia_grabacion.sql`**,
  aplicado en `dafne-pruebas`, prueba `db/22_prueba_consentimientos.sql` (5/5).
  Decisión de David: tres documentos (textos en `paciente/textos.js`), cada uno
  con su aceptación, versión y huella. En `consentimientos.modulo` se suman
  `terapia` (consentimiento informado para la psicoterapia) y `grabacion`
  (autorización para grabar y transcribir: audio una semana, transcripción
  borrada al terminar las notas). La app sigue en los cuatro módulos de siempre.
  **Para Dafne-terapeuta:**
  - `dafne-nube.js` (`consiente:`) cuenta cualquier fila vigente como "usa la
    app"; debe contar solo `evaluaciones`, `tareas`, `diario` y `chat`.
  - Antes de grabar o subir una transcripción, mirar si hay `grabacion`
    vigente. Sin ella, no se graba. Mostrarlo en la pestaña Paciente.
  - Lo que promete el texto y aún no es cierto: "la IA no recibe mi nombre"
    (Dafne-terapeuta todavía envía `patient.name`; ver seudónimo en el mapa) y
    el borrado del audio a la semana y de la transcripción tras las notas.

- **Tareas (25 sep): `db/13_tareas.sql`**, aplicado en `dafne-pruebas`, prueba
  `db/14_prueba_tareas.sql` (25/25). Por decisión de David la escribió la
  sesión del paciente, porque la etapa 6 no había empezado. Sigue la etapa 6
  con dos diferencias: **no hay estado `en_curso`** (que el paciente empezó es
  parte de su borrador, que el terapeuta no ve), y la migración es la `13`, no
  la `06`. Además crea `acuerdos_hechos`: el paciente marca acuerdos del parte
  como hechos y **solo él lo ve** (decisión de David): no agregar política
  para el terapeuta.
  - Catálogo EJE en `materiales` (`creado_por` nulo): por ahora *Mi plan de
    crisis*, *Registro de actividad y estado de ánimo* y *La matriz: ¿hacia o
    lejos?*. `campos` usa el formato de pasos de `paciente/formulario.js`.
  - Terapeuta: `insert into tareas (paciente_id, material_id, parte_id,
    nodo_id, kernel_id, instrucciones, vence)`; quién y cuándo lo pone un
    trigger. Puede pasar `pendiente ↔ omitida` y `entregada → revisada`; no
    puede declararla entregada ni borrar lo entregado. Lee lo entregado en
    `tarea_respuestas` (el borrador no le llega).
  - **Falta del lado de Dafne:** la sección *Tareas* de la pestaña Paciente
    (asignar desde el catálogo, ver estado, leer lo entregado, marcar revisada).

- **Diario del paciente (23 sep): `db/11_diario.sql`**, aplicado en
  `dafne-pruebas`, prueba `db/12_prueba_diario.sql` (12/12). Tablas
  `diario_claves` y `diario_entradas` con contenido cifrado en el teléfono.
  **El terapeuta no tiene ninguna política sobre ellas, a propósito**: no
  agregar una. Lo que Dafne puede mostrar del diario es `uso_diario` y
  `alertas` (origen `diario`, sin contenido).

- **Hecho por la app del paciente (23 sep): `db/08_parte_sesion.sql`**, aplicado en
  `dafne-pruebas`, con su prueba `db/09_prueba_parte.sql` (14/14). Crea
  `partes_sesion` según el punto 5: el terapeuta escribe (política igual a las
  tablas del caso), la firma (`firmado_por`, `firmado_en`) la pone un trigger y
  un parte firmado no se puede editar. El paciente solo lee lo firmado con
  `mis_partes()` y responde el GPS con `responder_gps()` en las columnas `gps_*`.
  **Falta del lado de Dafne:** la pantalla para redactar el parte (IA desde las
  notas o la transcripción) y firmarlo: `update partes_sesion set estado =
  'firmado'`.
- **Hallazgo de `03_verificacion.sql` (23 sep):** el rol anónimo puede ejecutar
  `guardar_caso`, `cargar_caso`, `exportar_caso`, `importar_caso`,
  `app.escribir_caso` y `app.tocar_caso`. Son `security invoker` y el anónimo no
  ve tablas, así que no filtran datos, pero conviene cerrarlas como las demás:
  `revoke execute … from public, anon`.

- **Pacientes sin la app** (sin smartphone, o en la primera sesión antes de
  instalarla). Recomendación: en consulta el paciente responde en su propio
  teléfono —la invitación se canjea en la sesión 1—, y el modo paciente de Dafne
  queda solo como respaldo, guardando por la misma función que la app del
  paciente, marcado `en consulta`. Así hay una sola puerta de entrada a las
  evaluaciones.

## Para ejecutar

La etapa 1 necesita el conector de Supabase activo en la sesión de Dafne. Sin él,
el SQL se entrega para pegarlo en el editor de `dafne-pruebas`.

### Abrir un archivo con un paciente en pantalla + IA larga + historia por la skill (23 oct 2026)

- **Bug corregido:** abrir un `.json` (p. ej. el de la skill) reemplazaba TODO el caso abierto y lo soltaba del paciente de la base: se perdían datos personales, historia y notas. Ahora, con un paciente de la base abierto, la app pregunta **«Combinar con este paciente»** (conserva lo escrito; el archivo solo rellena lo vacío; la red se reemplaza con confirmación y guardando antes una versión del ARF) o «Abrir aparte» (el comportamiento anterior). `fusionarArchivoEnCaso` en `index.html`.
- **IA larga:** nueva Edge Function `ia-claude` (en `dafne-pruebas`): exige sesión de terapeuta activo con aal2, lista blanca de orígenes y modelos, hasta 140 s. `callClaudeAPI` la usa primero y cae al proxy de Netlify (9 s) si responde 503/404. **Pendiente de David:** guardar `ANTHROPIC_API_KEY` en Supabase → Edge Functions → Secrets (proyecto `dafne-pruebas`). Sin eso responde 503 y todo sigue como antes.
- **Skill `dafne` 1.3:** ahora también genera la historia clínica como segundo bloque `{ "historia": {...} }`, con el esquema en `skills/dafne/references/historia-esquema.md` (se regenera desde la app con `skills/dafne/regenerar-esquema-historia.js`). Paquete: `dafne_1.3.skill`.

### Alta de terapeutas (5 nov 2026)

- **Decisión de David:** todos los terapeutas del emparejador (`eje-equipo`, otro proyecto de Supabase con sus propias cuentas) deben poder entrar a Dafne. Son cuentas distintas; no se juntan las bases.
- **Hecho en `dafne-pruebas`:** `db/33` (columnas `invitado_en`, `origen_alta`, `firma_confidencialidad_nombre`; funciones `firmar_confidencialidad`, `listar_equipo`, `cambiar_activo_terapeuta`, `registrar_terapeuta`, `verificar_secreto_altas`; secreto `altas_secreto` en la bóveda; se cerró la escritura directa a `terapeutas`) y `db/34` (prueba 19/19). Edge Function `alta-terapeuta`: la llama el emparejador con `x-secreto` (alta y baja, nunca admin) o un admin desde Dafne (aal2). Crea la cuenta, la registra y manda por Resend el enlace para elegir contraseña (1 h). Contrato para el emparejador en `supabase/functions/alta-terapeuta/LEEME.md`.
- **Cliente:** pantalla de firma de confidencialidad antes de entrar (el texto es un borrador de pruebas en `TEXTO_CONFIDENCIALIDAD`; sustituir por el contrato de EJE y revisarlo antes de producción; o ponerlo en `DAFNE_CONFIG.textoConfidencialidad`) y botón/panel **Equipo** para admins.
- **Pendiente:** que el emparejador llame a la función (lo programa esa sesión); subir el enlace de invitación a más de 1 h (Supabase → Auth → Email OTP expiration); Resend como SMTP de Supabase Auth (sigue pendiente, afecta "olvidé mi contraseña"); reasignar pacientes al desactivar a un terapeuta; repetir todo en producción.


### Segundo factor exigido por la base (6 nov 2026)

- **El hueco:** con solo la contraseña (sin el código de 6 dígitos), un terapeuta que hablara directo a la API recibía sus pacientes y sus casos. Comprobado antes de cambiar nada: veía 2 filas (paciente y caso).
- **Hecho en `dafne-pruebas`:** `db/35_segundo_factor_en_la_base.sql`. Nueva `app.sesion_completa()` (token con `aal2`), exigida dentro de `soy_terapeuta_de`, `mi_organizacion` y `soy_admin` (de las que cuelgan casi todas las políticas), en las cuatro políticas que comparaban directo con `auth.uid()` (`asignaciones_propias`, `preferencias_propias`, `avisos_alerta_propios`, `material_kernels_escritura`) y en `crear_paciente`. Un token sin `aal` cuenta como incompleto.
- **Sigue igual a propósito:** `mi_perfil()` responde con solo la contraseña (Dafne la llama antes de pedir el código; devuelve solo la fila propia). La app del paciente no usa segundo factor y no cambia nada para ella.
- **Pruebas:** `db/36_prueba_segundo_factor.sql` (14/14). Las anteriores ahora se hacen pasar por terapeutas con `aal2` y por pacientes con `aal1`, y todas pasan de nuevo: 04, 07 (+1: el mismo terapeuta con solo contraseña no guarda), 09, 12, 14 (25/25), 16, 17, 18 (13/13), 20, 22 (5/5), 24, 26 (9/9), 28 (6/6), 30 (8/8), 32 (7/7), 34 (19/19). Asesores de seguridad: sin avisos nuevos.
- **Cliente:** nada que cambiar; Dafne ya entra solo con `aal2`.
- **Producción:** aplicar `db/35` en orden, después de las 01–34.

### Paquete de producción (6 nov 2026)

- **Guía para David:** `despliegue/PRODUCCION.md` (siete partes: panel de Auth, armar, subir con la CLI, datos iniciales, Netlify, ensayo con paciente ficticio, pacientes reales).
- **Armador:** `despliegue/preparar_produccion.sh ensayo|final` lee `despliegue/produccion.conf` (clave publishable y direcciones) y arma `despliegue/produccion/` (en .gitignore): `supabase/` con 21 migraciones (23 y 27 partidas en dos, como en pruebas), las 4 funciones y `config.toml` (verify_jwt por función); los dos sitios con la configuración de producción; y la plantilla `secretos.env`. `final` exige `despliegue/textos/confidencialidad-terapeutas.txt`. Se niega si queda algo de pruebas o una clave secreta.
- **Datos iniciales:** `despliegue/produccion_inicial.sql` (organización EJE, David admin, secreto `avisos_url`); se detiene si ya se cargó.
- **Ensayo hecho en una base vacía local (imagen de Postgres de Supabase):** las 21 migraciones entran sin error; la huella de estructura coincide con `dafne-pruebas` en 15 de 17 categorías; las otras dos: `avisos_url` (se crea a mano, es lo esperado) y 8 funciones que solo difieren en comentarios/espacios, salvo `guardar_caso`, cuyo mensaje de conflicto lleva tildes en el archivo y no en pruebas (mismo código P0409). 13 pruebas de permisos en verde, más el recorrido del primer admin.
- **Funciones:** `ia-claude` y `alta-terapeuta` leen `ORIGENES_PERMITIDOS` (si existe, solo esas direcciones exactas; si no, las de pruebas). Redesplegadas en pruebas (v3 y v2) y comprobadas: aceptan el sitio de pruebas y rechazan otros.

### Estado del paciente, reasignación, recursos como tarea e instrumentos (7 nov 2026)

- **db/37 + 38 (prueba 20/20):** estados del paciente `activo / pausa / alta / baja` (con fecha y nota); con alta o baja no se asignan tareas ni se mandan avisos, pero **las alertas de riesgo siguen llegando**. Reasignación solo por el admin, de paciente en paciente (`reasignar_paciente`): el anterior se cierra con su motivo o queda de coterapeuta; el admin no gana acceso al caso. Interfaz: pestañas por estado en «Mis pacientes», botón *Estado*, y «Pacientes y reasignación» dentro de *Equipo*.
- **db/39 (partes 1 y 2):** tipo de tarea `recurso` (`materiales.recurso` = clave de RECURSOS de la app del paciente) y 24 recursos sembrados con `db/generar_catalogo_recursos.py` (se vuelve a correr cuando haya recursos nuevos).
- **db/41:** `puntuar_cuestionario` valida el rango al entregar y solo suma si `puntaje` no es `ninguno` (PHQ-9/GAD-7 intactos). Materiales **rumbo, mapa_mpfi24, mapa_cfq7, mapa_vq, mapa_who5** generados desde los textos de Dafne-terapeuta (`db/generar_instrumentos.js`). El **GPS no**: ya lo responde el paciente conversando tras cada parte firmado (`sesiones.gps_*`). **db/42:** prueba 16/16.
- **Sesión del paciente:** su parte (tarea de recurso y cuestionarios con rango/extremos, por páginas y con borrador) está hecha y probada contra la base; sin commit hasta que David lo pida.
- **Hecho en Dafne-terapeuta (v1.9.0):** catálogo de tareas con buscador y filtros por enfoque y tipo (incluye los 24 recursos); la batería MAPA se envía como un solo paso (cuatro tareas); «Leer lo entregado» muestra RUMBO y MAPA y el botón **Pasar al caso** copia las respuestas a `state.pbat` / `state.mapa` (origen `remoto`, sin duplicar); con alta o baja no se asignan tareas. **Certificado** (`dafne-documentos.js`, botón en la pestaña Historia): asistencia, alta o proceso en curso, sin diagnóstico ni contenido de sesiones, con la cédula escrita a mano y sin guardarla. La historia clínica se exporta con «🖨 Imprimir / PDF» de su pestaña.
- **Falta:** la primera tanda de tareas nuevas (`diseno/CATALOGO_TAREAS_Y_TESTS.md`, redactada para revisión en `diseno/TAREAS_PRIMERA_TANDA.md`), los tests libres tras verificar licencia y texto oficial, y probar todo con la app del paciente real.

### Tests de libre acceso (7 nov 2026)

- **db/43 + 44 (prueba 14/14):** AAQ-II, SWLS, DASS-21 (versión de Daza), PCL-5, Rosenberg y autocompasión (SCS, 26 ítems) como materiales de cuestionario, con el texto oficial en español sin reescribir (`db/tests_libres.py`). `puntuar_cuestionario` toma el rango válido de `opciones` cuando no hay `rango`. Fuentes y licencias en `diseno/TESTS_LIBRES_VERIFICACION.md`; cada material lleva su `fuente` (y el PCL-5 su `aviso` de traducción no validada), que ve el terapeuta.
- **Decisión de David:** todos los envía el psicólogo, previo acuerdo con el paciente. Rosenberg y SCS se cargaron **sin haber podido verificar sus condiciones de uso** (queda anotado en su `fuente`).
- **Dafne-terapeuta (v1.10.0):** «Leer lo entregado» muestra el puntaje o las subescalas de cada uno (DASS-21 ×2 por subescala sin etiqueta de gravedad; PCL-5 con grupos del DSM-5, corte orientativo 31-33 y criterio provisional; SWLS con las bandas de Diener; Rosenberg con ítems invertidos; SCS con subescalas) y marca para explorar en sesión los ítems 10 y 21 del DASS-21 y el 16 del PCL-5 sin generar alerta.
- **Condición del DASS-21:** el paciente no ve puntajes (mis_tareas no los entrega) y la app es solo para pacientes invitados.

### Corrección del español de los cuestionarios (8 nov 2026)

- **db/45:** erratas, género inclusivo y etiquetas más claras para el español de Ecuador, según `diseno/revision-textos-cuestionarios.md` (decisión de David, «Corrige todo»): AAQ-II, SWLS, PCL-5, Rosenberg, SCS, VQ, MPFI-24 y WHO-5 (ahora con una etiqueta por cada punto, de la versión oficial en español de 1998). Cada material lo deja anotado en su `fuente`. Los generadores (`db/tests_libres.py`, `db/generar_instrumentos.js`) e `index.html` (VQ y anclas) quedaron con los mismos textos.
- **DASS-21 (db/46):** David decidió corregirlo igual (8 nov), aunque el sitio oficial indica que la escala no debe modificarse: erratas y género inclusivo en los ítems 2, 9, 10, 13 y 15, sin cambiar su sentido. Queda constancia en su `fuente`, con la advertencia.


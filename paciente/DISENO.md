# Dafne · app del paciente — diseño

Acordado con David entre el 18 y el 23 de sep de 2026. Es la referencia para
construir la app del paciente y para lo que la app del terapeuta tiene que
darle. Si algo de aquí cambia, se cambia aquí primero.

**Alcance: solo pacientes de EJE.** Ofrecerla a otros terapeutas queda para
más adelante; no se construye nada pensando en eso, pero tampoco se cierra la
puerta (la base ya separa por organización).

## Qué es

Una app que acompaña al paciente entre sesiones y que **descarga trabajo al
terapeuta, no se lo suma**. No hace terapia. Continúa la sesión.

Es el **Cuaderno EJE** (`Material/Método EJE/Cuaderno-EJE-A5.pdf`, *Vida en
proceso*) llevado al teléfono: mi pacto, carta a quien voy a ser, bitácora de
proceso, GPS por sesión, ciclos de ocho sesiones con MAPA de compuerta, 21
hojas de trabajo y la lista de valores. El ritmo de la app es el del cuaderno.

## Principios

1. **El parte de sesión es el eje.** Después de cada sesión llega un parte: GPS,
   resumen, acuerdos, tareas. Sin sesión no hay contenido nuevo.
2. **Nada llega al paciente sin la firma del terapeuta.** La IA redacta el
   resumen y propone hojas; el terapeuta corrige y envía.
3. **Privado por defecto, y visible cuál es cuál.** Diario: solo el paciente.
   GPS, hojas entregadas, mediciones y temas aprobados: los ve el terapeuta. La
   pantalla lo dice en el momento, no solo el consentimiento.
4. **Siempre devuelve algo.** Cada dato que pone el paciente le muestra algo
   suyo: su curva, su patrón, su semana.
5. **No castiga.** Sin rachas, sin recordatorios culposos, sin métricas de
   cumplimiento a la vista del paciente.
6. **Una cosa a la vez.** Una pantalla, una pregunta, treinta segundos. Todo
   dictable.

## Funcionalidades

| Grupo | Funcionalidad | Estado |
|---|---|---|
| Entrar | Invitación de un solo uso (enlace o QR) | Hecho |
| | Consentimiento **único**: el paciente acepta todo una vez; el terapeuta decide qué usa y con qué límites. Se retira todo a la vez | Hecho (v0.2). Falta el video explicativo de David |
| | Mi pacto, firma con el dedo | Por hacer |
| | Carta a quien voy a ser: sellada hasta la última sesión | Por hacer |
| Parte de sesión | GPS conversado: en el chat, una afirmación por mensaje con el deslizador 0–100 en la burbuja, que arranca sin valor | Hecho (app y base) |
| | Resumen y acuerdos: IA redacta desde la transcripción, terapeuta firma | Paciente: hecho. Dafne-terapeuta: falta la pantalla para redactar y firmar |
| | Tareas de la semana: ligadas al parte; se ven en la sesión y en *Mis tareas* | Hecho (`db/13_tareas.sql`, prueba 25/25). Dafne-terapeuta: falta la pantalla para asignar |
| | Acuerdos que el paciente marca como hechos; solo él lo ve (decisión de David, 25 sep) | Hecho |
| | Historial de partes = bitácora de proceso | Hecho |
| Portada (21 oct, boceto de David) | Arriba, la mitad de la pantalla: Dafne (imagen provisional `dafne.svg`, David hará una kawaii) con globos de la próxima y la última sesión; tocar a Dafne o un globo abre el chat. Abajo, seis botones: Diario (abre el chat para escribir), Historial (calendario con filtros; tocar un día abre en el chat lo de ese día), Recursos (TIP, anclaje 5-4-3-2-1, acción opuesta, DEAR MAN, valores: textos del Cuaderno; por ahora iguales para todos), Tareas y Tests (con pendientes; abren esa parte del chat) y Ayuda ahora | Hecho |
| Mi mapa (22 oct) | La versión para el paciente de su ARF, compartida por el terapeuta (db/25). Dos vistas, a elección del paciente (se recuerda en el teléfono): **Diagrama**, el ciclo como círculo con flechas que vuelve a empezar, al tocar un paso se ve su detalle; y **Lista**, su ciclo paso a paso, lo que lo ayuda y hacia dónde va, con sus palabras. Cada parte se abre y lleva al diario ("Escribir sobre esto"). Fotos fijas: con cada mapa nuevo ve qué cambió y la serie de sus mapas. Botón ancho en la portada y globo de Dafne cuando hay uno nuevo **15 dic (David): el mapa es SOLO el bucle principal (el del plan de tratamiento) y lo que lo frena; nunca hipótesis; al paciente se le dice «bucle», no «ciclo».** Notación de Dafne terapeuta: flecha normal, línea de guiones = frena; sin flecha si esa relación era hipótesis. En la base siguen las claves de db/25 (`ciclo` = pasos con `enlace`, `protege` = frenos con `paso`, `version: 2`); mapas viejos: flechas normales y sin «rumbo» | Hecho (app y Dafne terapeuta) |
| Movimiento y profundidad (22 oct, David: "la app es muy plana") | Criterio: calma, no espectáculo. Cada pantalla entra con un fundido corto; las burbujas aparecen desde su lado; las opciones suben una tras otra; la hoja del menú sube; Dafne respira en la portada (7 s, el ritmo de la pausa) con un halo; los globos tienen colita hacia ella; los botones tienen el ícono en un círculo de color (diario en pizarra) y sombra suave; lo que se toca se hunde un poco; "nuevo" late tres veces y se queda quieto; el chat tiene una textura apenas visible. Con "reducir movimiento" no corre nada. El botón **atrás** del teléfono vuelve a la portada (o cierra el menú) en vez de cerrar la app | Hecho, primera ronda |
| Recursos (22 oct, David: "más cosas, autoexplicativas") | Agrupados por para qué sirven (bajar la intensidad, entender lo que sientes, tomar distancia de los pensamientos, tratarte con amabilidad, relaciones, rumbo). Nuevos: **rueda de emociones** (desde el 23 oct, la de Gloria Willcox en la versión en español que eligió David: 6 básicas, 36 y 72 palabras más precisas en tres anillos; se elige la básica en la rueda, que gira hasta ella, y los niveles 2 y 3 como botones; también se puede tocar un anillo de afuera; qué suele decirte y qué necesita, de Dafne), **hojas en el río** (el pensamiento escrito se va en una hoja; no se guarda), **metáforas de ACT** con dibujo animado (autobús, arenas movedizas, cielo y clima, la cuerda y el monstruo), **CFT**: respiración de ritmo tranquilizador (5 s / 6 s, 1-3-5 min), lugar que te calma y yo compasivo, paso a paso. Cada uno ofrece escribir sobre eso en el diario. Textos nuevos: borrador de la IA, a revisar por David (`recursos.js`, `recursos-vivos.js`). Ilustraciones de David en el estilo de Dafne (22 oct; originales en `diseno/ilustraciones-originales`, en la app como AVIF con respaldo JPG en `paciente/ilustraciones/`): las cuatro metáforas, el río de fondo de las hojas, el lugar que calma y el yo compasivo; Dafne tranquila (ojos cerrados) respira dentro del círculo de la respiración y aparece en las pausas. Ojo: un AVIF con alto o ancho impar no se pinta en Chrome; usar medidas pares | Hecho, textos por revisar |
| Acabado profesional (22 oct) | **Tipografía propia dentro de la app** (Figtree para lo funcional, Fraunces para lo que habla; `fuentes/`, licencia OFL, 88 KB; sin pasar por Google) y una escala de tamaños fija. **Barra superior única**: flecha "Volver" (o cruz "Salir") a la izquierda, marca pequeña a la derecha, fija al desplazar. **Estados**: carga con Dafne y puntos (y la forma de la portada si tarda), error con Dafne serena y "Volver a intentar", sesiones vacías explicadas. **Presencia del terapeuta**: iniciales en un círculo y "Lo revisó y firmó David Landázuri" al pie del resumen; la portada dice "David te dejó el resumen". **Hecho**: al enviar el GPS o un cuestionario, guardar en el diario o entregar una tarea, una marca que se dibuja y Dafne contenta. Falta para Dafne-terapeuta: foto del terapeuta (hoy, iniciales) | Hecho |
| Prácticas interactivas (22 oct, noche; David: "me encantó la rueda, podríamos hacer más cosas") | Temas clásicos con textos propios (inspirados en la lista de PsaicoTools, sin copiar sus fichas), en `recursos-practicas.js`: **mapa del cuerpo** (tocar dónde se siente algo y cómo; colorea por activado, apagado o agradable; sugiere emociones como pregunta y lleva a la rueda o a un recurso), **respiración cuadrada** (un punto recorre el cuadrado, 4 o 3 s, 5 vueltas), **5-4-3-2-1 paso a paso** (0 a 10 antes y después), **relajación muscular progresiva** (8 zonas, 5 s tensar y 10 soltar, la zona resaltada en el cuerpo), **pausa de autocompasión** (3 pasos con frases para elegir o escribir), **menú de autocuidado** ("Dame una idea" por área), **brújula de valores** (área, valor, paso de la semana, barreras que pueden venir contigo), **diario "Lo que me nutrió hoy"** (plantilla nueva) y **dormir mejor** (lista para marcar y la regla de los 20 minutos). Nada se guarda salvo lo que el paciente lleve al diario. Dibujos vectoriales provisionales; prompts en `diseno/prompts-ilustraciones.md`, sección 6 | Hecho, textos por revisar |
| Botón de crisis con kit (23 oct, David: "no solo para llamar al 911") | "Ayuda ahora" sigue mostrando primero los teléfonos, ahora con el **ECU 911 arriba** (24 horas) y la 171 debajo: el horario de la 171 no está claro (el MSP publicó 7:00–20:00; un informe de la ONU dice 24 horas) y ningún texto debe prometer "a cualquier hora" para ella. Debajo, el plan de crisis y el **kit** (`crisis.js`): habilidades de supervivencia a crisis de DBT con palabras propias (STOP, TIP, distraerse, calmarse con los sentidos, mejorar el momento, pros y contras que no se guardan), **hablar con tu terapeuta** (no ve la app en tiempo real; usar el contacto de urgencia si lo acordaron; anotar lo que pasó para la sesión) y **otros lugares donde pedir ayuda** (solo líneas verificadas; las demás esperan confirmación de David en `LINEAS`). Los mensajes de crisis y de apoyo del chat llevan a este kit. Para Dafne-terapeuta: un campo de "contacto de urgencia" del terapeuta, si lo quiere dar | Hecho, textos y líneas por revisar |
| Crisis por niveles (5 nov, David; protocolo en borrador en Claude Docs: "Protocolo de crisis de Dafne") | Paso 0, **triaje** con el 911 visible: "¿estás a salvo?"; en peligro (o plan, medios, ahora) = **nivel 3 directo**. Si no: **nivel 1**, contención breve con guion fijo y sin IA (validar, medir 0–10, respirar / sentidos / agua fría, plan de crisis, volver a medir; sube si sigue en 7+ o no bajó); **nivel 2**, una persona: el teléfono de EJE (098 463 5054; lunes a viernes 8–20, sábados 9–18, hora de Ecuador; fuera de horario dice cuándo abre y ofrece las líneas verificadas) y alguien de confianza; **nivel 3**, ECU 911. Avisos al terapeuta: nivel 2 ante una señal clara, nivel 3 si llega al 911 (sin contenido). "Ayuda ahora" empieza por el triaje; "lo estoy pasando muy mal" abre la contención en el chat. Tras un nivel 3, Dafne no vuelve al menú. El 911 sigue a un toque en toda la app | Hecho, protocolo por revisar |
| Recursos por categorías y meditaciones guiadas (7 nov, David) | Recursos entra por **categorías** ("¿Qué necesitas ahora?", una tarjeta por tema con su ícono y cuántos recursos tiene) y cada una abre su lista; así puede crecer. Nueva categoría **Meditaciones guiadas**: audios propios (no YouTube: nadie de fuera sabe qué escucha el paciente, sin anuncios ni recomendaciones), con la voz de David recreada con IA (ElevenLabs) y dicho en la ficha. Reproductor con aro de avance, barra, volver 15 s, texto completo para leer, cuidado para quien se agita y un cierre que invita a escribir. Primeras: "Espacio de respiración en tres pasos" (MBCT, voz de David recreada, 3:45) y "Echar el ancla" (ACT, ojos abiertos, voz diseñada "Sati - Meditation", 3:37). Decisión de David: cada meditación tiene una sola voz (se alternan David y Sati); el paciente no elige. "Echar el ancla" también es una opción de la contención de crisis (nivel 1): suena dentro del chat y al terminar sigue la segunda medición. **Dafne propone un recurso concreto** desde el chat (la IA elige la clave; si no está segura, muestra las categorías): "Escucharla / Abrirlo", "Ver otras opciones" (la categoría) o "Ahora no"; Volver regresa al chat | Hecho; faltan más meditaciones y descarga sin conexión |
| Dafne acompañante (7 nov, David: "ya es momento de poner a Dafne como acompañante terapéutico, con las limitaciones establecidas") | La IA ya no solo entiende y dirige: si el paciente cuenta algo o necesita compañía, **conversa** con los límites de "Dafne, la voz": 2–3 frases, valida la emoción y no la conclusión, no interpreta ni aconseja ni diagnostica, trae el mapa solo como pregunta y con su nombre exacto, devuelve la decisión al paciente y propone a lo sumo una cosa (un recurso, el diario o la sesión); cierra con amabilidad tras unos 8 intercambios. **Contexto** (decisión de David): el mapa compartido más reciente y los acuerdos de la última sesión, sin nombre. **Memoria**: solo la conversación abierta, en el teléfono; nada se guarda en el servidor. Tras un turno de conversación no vuelve el menú. **Escribir en cualquier momento**: lo escrito interrumpe una elección pendiente (lo anterior queda congelado); si Dafne está "escribiendo", queda en cola y se atiende enseguida. **Excepción**: en el triaje y la contención de crisis lo escrito no corta el recorrido. La revisión de riesgo del teléfono sigue corriendo antes de la IA; con señal, Dafne deja de conversar. **Consentimiento de la app v0.6** (borrador): describe la conversación y qué viaja a la IA; los pacientes lo vuelven a aceptar | Hecho en pruebas; falta probar con la IA real y la revisión legal del consentimiento |
| Contrato con Dafne-terapeuta (7 nov, autorizado por David): recursos como tarea y RUMBO/MAPA/GPS contestables | **Tarea de tipo recurso** (`material.tipo = recurso`, `material.recurso` = clave de RECURSOS): la tarea muestra las instrucciones del terapeuta, el recurso con su botón («Abrir el recurso» o «Escuchar la meditación», con vuelta a la tarea y el borrador guardado) y después la hoja de reflexión; si la clave ya no existe, es una hoja normal. **Cuestionarios con rango** (`campos[0].rango {min,max,extremos}`, por cuestionario; `puntaje: ninguno`): botones si el rango es corto (VQ 0–6, CFQ-7 1–7, con los extremos explicados), deslizador si es largo (RUMBO 0–100, sin valor por defecto); MPFI-24 (1–6) y WHO-5 (0–5) también con botones. El GPS no se asigna como tarea: solo se responde conversado tras el parte firmado (acordado con Dafne-terapeuta). Sin riesgo ni dificultad cuando no los traen. Los de más de 8 ítems van por tramos de 6 con barra de progreso y «Sigo después» (el borrador se guarda en cada respuesta). Al paciente no se le muestra puntaje. SQL y siembra del catálogo: sesión de Dafne-terapeuta (db/37 en adelante) | Hecho en la app; falta probar con las migraciones aplicadas |
| Tests | PHQ-9 y GAD-7 en el chat, una pregunta por mensaje con las palabras del instrumento; la base calcula el puntaje y avisa por el ítem 9 (db/23). Textos a comparar con la versión oficial que use EJE | Hecho |
| Inicio | **Conversación con Dafne, con aspecto de WhatsApp** (decisión de David, 28 sep; reemplaza las dos mitades). Al abrir, Dafne saluda y pregunta **"¿Qué quieres hacer?"** con un menú corto y siempre igual: Ver mis sesiones, Ver mis tareas, Escribir en mi diario, Ver mi mapa (si hay) y Nada por ahora (David, 22 oct: la lista de pendientes al entrar abrumaba). Lo pendiente no se enumera: se marca en la opción ("· nuevo", el número de tareas) y aparece al elegirla; al terminar algo, "¿Qué más quieres hacer?" con el mismo menú. La primera vez, Dafne se presenta, explica cómo se usa el chat y recorre **el consentimiento por partes**, con el texto completo y sin cambios, y la aceptación explícita al final. Botón **Menú** siempre visible: lo pendiente, sesiones, tareas, diario, "Cómo funciona Dafne", privacidad y ayuda urgente. Lo que el paciente escribe sin que le pregunten, Dafne ofrece guardarlo en su diario. Ayuda urgente en la cabecera | Hecho (`chat.js`). Los mensajes están escritos. **IA, paso 1 (22 oct): entender y dirigir.** Si el paciente escribe sin que Dafne pregunte, primero corre la detección de riesgo del teléfono; si no hay señal, la Edge Function `dafne-entender` elige una acción de la app (sesiones, resumen, GPS, un día, tareas, diario con o sin tema, mapa, recursos, ayuda urgente, privacidad, cómo funciona) y Dafne la abre con sus guiones. La IA recibe solo el mensaje y la fecha; no conversa de terapia; da una segunda señal de riesgo (indirecto) que muestra el apoyo, sin alerta. Turno por paciente y día en la base (db/29, límite 40, solo conteos). Sin IA, ofrece guardarlo en el diario, como antes |
| | Próxima sesión: de las sesiones `programada` del caso; más adelante, de eholo | Hecho |
| | Botón flotante circular "Chatea con Dafne" | Ya no hace falta: el inicio es el chat |
| | Hojas de trabajo: las 21 del cuaderno, las de registro por día, borrador, sin internet | 3 de 21 (plan de crisis, registro de actividad y ánimo, matriz hacia/lejos). Borrador en el servidor, invisible para el terapeuta; revisión completa antes de entregar. Sin internet: por hacer |
| | Momento difícil: 3–5 recursos elegidos por el terapeuta desde los kernels, plan de crisis, sin internet | El plan de crisis del paciente ya aparece en la pantalla de crisis. Lo demás, por hacer |
| | Diario v1, sin IA: abierto, TCC (registro de pensamientos), CFT (voz crítica y compasiva, con la pausa guiada de un minuto) y EFT (rastreo de la emoción), con los textos de los formatos de David. Ayuda a nombrar con palabras para elegir, no pone la emoción. Al guardar, una línea de contención escrita por personas. Cifrado en el teléfono con código de recuperación, que se pide guardar después de la primera entrada (no antes); el terapeuta no puede leerlo. Borrador cifrado automático: salir, bloquear el teléfono o cerrar la app no pierde lo escrito. Detección de riesgo por palabras en el teléfono, en dos niveles: frase clara → pantalla de crisis y alerta sin contenido; frase posible ("no aguanto más") → la línea 171 a mano, sin alerta. Las listas de frases las revisa David | Hecho (`db/11_diario.sql`, prueba 12/12; QA del 25 sep) |
| | Lugares reservados para la IA (`paciente/ia.js`): respuesta de Dafne al guardar, sugerencia de emociones, transcripción | Reservados, devuelven nada |
| | Chat con Dafne por texto | Por hacer |
| | Llamada con Dafne por voz (ElevenLabs) | Después del chat de texto |
| Medir | PBAT semanal · evaluaciones asignadas · MAPA al cierre del ciclo | Por hacer |
| | *Mi proceso*: curvas, valores, plan vigente, mapa, carta | Por hacer |
| Seguridad | Botón al ECU 911 en todas las pantallas | Hecho |
| | Protocolo de riesgo con alerta sin contenido | Base hecha |
| Control | Mi privacidad: permisos, qué sabe Dafne, descargar, borrar diario | Parcial |
| | Cuatro notificaciones, apagables: parte listo, tarea por vencer, PBAT, recordatorio de sesión | Por hacer |

**Lo que no va a tener:** puntajes, niveles, logros, comparaciones, foro entre
pacientes, mensajería con el terapeuta (convertiría la app en un consultorio de
24 horas).

**Orden de construcción:** parte de sesión con GPS y acuerdos → hojas (plan de
crisis, registro de actividad y ánimo, matriz hacia/lejos, luego el resto) →
momento difícil → diario con Dafne → PBAT, evaluaciones y MAPA.

## Contenido

- **Hojas: las 21 del Cuaderno EJE, de autoría de David.** ACT (4), CFT (3),
  EFT (1), BA (3), DBT (6), TCC (3), transversal (1), más la lista de 58
  valores. Se convierten una por una a definiciones fijas; **no se construye un
  editor de hojas** (Quenza ya vende eso y no nos diferencia).
- **Kernels:** 79 en `KERNEL_LIBRARY` de `index.html`; 37 ya especifican la
  tarea entre sesiones en su procedimiento. De ahí salen las sugerencias de
  hojas y los recursos del momento difícil.
- **Instrumentos:** PHQ-9 y GAD-7 (uso libre), RUMBO, MAPA y GPS (propios).
  WHO-5, CFQ, VQ y AAQ-II los usa MAPA: verificar la atribución de cada uno.
- **No se usa:** los paquetes de mentalbalancehub.com, los handouts de Linehan,
  la carpeta de tests comerciales, Therapist Aid (ni el plan pagado permite
  integrarlo en software), Russ Harris (permiso solo para uso personal), CCI
  Perth. Getselfhelp (Carol Vivyan) solo con permiso escrito.
- **Falta:** hojas para niños y adolescentes.

## Dafne, la voz

**Personalidad, no biografía.** Muestra calidez humana y límite. No dice quién
es: dice cuál es su función. No cuenta edad, ni estudios, ni historia propia.
(Como guía interna para quien la escribe: razona como alguien que conoce bien
la teoría y sabe que le falta la experiencia para hacer terapia. El paciente
nunca oye esa biografía.)

- Tutea, con cercanía y sin coquetería. No simula ser amiga ni terapeuta.
- Frases cortas, una pregunta por vez, dos o tres frases por respuesta.
- **Su papel no es validar al paciente: es recordarle el proceso.** Los
  objetivos, los patrones del mapa, las acciones acordadas, las metas, los
  valores.
- **Valida la emoción, no la conclusión.** "Tiene sentido que lo extrañes" sí.
  "Sí, vuelve con él" no. Cero sicofancia.
- **Trae el mapa, no lo inventa.** Puede señalar un patrón **si ya se trabajó
  en sesión y está en el mapa del paciente**, con el nombre que el paciente le
  puso, y **siempre como pregunta**: "¿no será que esto viene de lo que
  llamaron *miedo a que me dejen*?". Si el patrón no está en el mapa, no crea
  la conexión: pregunta por los valores o lo guarda para la sesión.
- **La decisión vuelve al paciente.** Después de la pregunta, lleva el tema a
  sus valores y ofrece llevarlo a sesión si puede esperar.
- Usa solo los recursos que el terapeuta asignó; no inventa técnicas.
- **Dice que es una IA** si le preguntan y en el primer mensaje de cada semana.
- Nunca: diagnosticar, opinar sobre medicación, modificar el plan, asignar
  ejercicios, prometer disponibilidad, decirse amiga, seguir conversando
  cuando hay riesgo.
- Empuja hacia la sesión y hacia la vida del paciente, no hacia más chat:
  límite suave de uso diario, con un cierre amable, sin bloqueo.

Ejemplo de referencia:

> —¿Crees que es buena idea volver con él?
>
> —Esa decisión es tuya, y no te la voy a tomar yo. Pero me acuerdo de algo que
> trabajaron con [terapeuta]: el bucle que ustedes llamaron *miedo a que me
> dejen*. Da miedo, tomas el control, vuelves, y se repite. ¿Puede ser que esto
> venga de ahí, o esta vez se siente distinto?
>
> —No sé. Lo extraño mucho.
>
> —Tiene sentido que lo extrañes. Extrañar no es lo mismo que decidir volver.
> Uno de los valores que elegiste fue *respeto por mí misma*: ¿qué haría con
> esto la versión de ti que lo cuida? Si puede esperar al martes, es un buen
> tema para llevar.

Si en una conversación así aparece violencia, deja de ser un tema de patrones
y pasa al protocolo de crisis.

### Qué sabe Dafne del caso

El **mapa tal como lo conoce el paciente**: el diagrama dibujado en las
sesiones 2 y 3, con los nombres del paciente. Más el plan de tratamiento, los
objetivos, los valores, los kernels y hojas asignados, sus propias mediciones,
la fecha de la próxima sesión y las notas del terapeuta marcadas como visibles
para ella. No conoce las hipótesis del terapeuta ni nada que el paciente no
haya escuchado en sesión.

## Privacidad de las conversaciones

**Las conversaciones con Dafne son privadas.** El terapeuta no las lee. Ve el
uso, las alertas y lo que el paciente aprueba llevar a sesión.

Como fuera de una crisis nadie lee lo que Dafne responde, su comportamiento se
vigila así:

- **Revisión automática de las respuestas de Dafne**, nunca de las del
  paciente. Avisa al terapeuta si rompió sus reglas (interpretó algo que no
  está en el mapa, aconsejó una decisión, diagnosticó, se saltó el protocolo),
  sin mostrar la conversación.
- **Piloto con consentimiento reforzado**: los 3 a 5 pacientes del piloto
  aceptan que sus conversaciones se revisen durante ese período. Al terminar,
  vuelven a ser privadas.

## Crisis

Prioridad máxima. Los bots fallan en crisis, sobre todo con señales
indirectas.

1. **Detección en dos capas:** un clasificador sobre cada mensaje (ideación
   suicida, autolesión, daño a terceros, violencia sufrida, síntomas
   psicóticos) y la instrucción a Dafne de leer señales indirectas ("ya no le
   veo sentido a nada").
2. **Primero la ayuda:** Dafne corta el flujo, da una contención breve y
   muestra la **línea 171, opción 6**, el **ECU 911** y el **canal de urgencia
   de EJE**. Ninguna pregunta va antes que esto.
3. **La alerta sin contenido sale siempre** al terapeuta: paciente y hora. El
   paciente lo sabe desde el consentimiento.
4. **El resumen, con consentimiento:**
   > Esto que me cuentas es demasiado importante para que quede solo aquí.
   > ¿Me dejas enviarle un resumen de esta conversación a [terapeuta]? Te
   > muestro lo que le voy a mandar antes de enviarlo.

   El resumen son dos o tres líneas más **la frase literal del paciente** que
   activó la alerta. El paciente ve las dos cosas antes de enviarlas. Si dice
   que no, solo queda la alerta sin contenido.
5. **Se decide en calma y se confirma en la crisis:** al activar Dafne, el
   paciente responde una vez si quiere que, en caso de riesgo para su vida, su
   terapeuta reciba un resumen. En la crisis, Dafne le recuerda lo que eligió
   y le pide confirmar.
6. **Modo contención** hasta que el terapeuta marque la alerta como atendida.
   Dafne no evalúa el riesgo ni decide que "ya pasó".
7. **Batería de casos simulados**, directos e indirectos, diseñada por el
   equipo clínico. Sin pasarla no se lanza, y se repite con cada cambio de
   modelo.

## Lanzamiento

- **Fase A — Fundación:** cuentas de paciente (hecho), formulación en la base
  (en curso, sesión de Dafne), asignación de hojas y kernels desde el panel.
- **Fase B — Dafne acotada:** parte de sesión, hojas, medición, puente a la
  sesión, con protocolo de crisis completo desde el día uno. Piloto con 3 a 5
  pacientes de los fundadores.
- **Fase C — Conversación:** se abre solo si el piloto pasa la batería de
  seguridad y la revisión no encuentra derivas.
- **Fase D — Evaluación**, a los seis meses: ampliar, ajustar o recortar.

**Métricas:** retención hasta el alta frente a la línea base; hojas
completadas; mediciones semanales respondidas; progreso percibido cruzado con
las curvas; activaciones del protocolo de crisis y tiempo de respuesta humana.

## Identidad visual (23 sep 2026)

Cercana como un cuaderno propio, seria como algo que se entrega en consulta.

- **Colores del logo.** Oliva salvia (~`#8E9668`) para el proceso, lo que se
  comparte con el terapeuta; azul pizarra (~`#3A5170`) para el diario, lo
  propio. Fondo crema. Terracota solo para la ayuda en crisis.
- **De noche** (20:00–6:00, o si el teléfono está en modo oscuro): azul
  pizarra profundo, nunca blanco a las tres de la mañana.
- **Dos tipografías del sistema**: serif para lo que habla (saludo, preguntas,
  acuerdos, lo que escribe el paciente), sans para lo funcional. Nada se
  descarga de terceros.
- **Saludo según la hora** y la fecha de hoy.
- **Íconos de línea**, no emojis.
- **Dafne es el anillo del logo**, no una cara. Una foto de una mujer (aunque
  la haya generado una IA) es la señal más fuerte de "hay una persona aquí" y
  contradice que Dafne diga que es una IA y la advertencia de la APA sobre las
  cualidades demasiado humanas. Esa imagen sirve como guía interna del equipo
  para escribir su voz, no para el paciente.
- **Nombrar emociones en dos ejes** (energía × agrado): primero el cuadrante,
  después la palabra, o la propia.
- **Sin gamificación**: nada de mascotas, rachas, confeti ni exclamaciones.
  Referencias: Smashing Magazine, "Designing for distressed users" (jul 2026);
  How We Feel (Yale); Finch y Rosebud como contraste.

## Panorama (23 sep 2026)

Existen piezas sueltas: tareas asignadas por el terapeuta (Quenza, Therachat),
medición con IA para el terapeuta (Blueprint), compañeros de IA sin terapeuta
(Wysa, Yana), y un concepto parecido en Brasil (AiPsico, por invitación del
psicólogo, con avatares de autores). Nadie junta: método propio, parte de
sesión firmado por el terapeuta, GPS conversado, diario privado con alerta sin
contenido, en español y bajo la LOPDP.

Señales: Woebot cerró su app en junio de 2025; Illinois prohibió en agosto de
2025 la terapia hecha por IA y permite la IA como apoyo bajo responsabilidad
del profesional. Dafne cae del lado permitido.

## Decisiones del 23 de sep

- **Consentimiento único.** El paciente no elige qué usar: usa todo, con los
  límites que pone su terapeuta. El texto nombra cada uso (en especial la IA y
  el envío fuera del país) y dice que usar Dafne es opcional. David agregará un
  video para hacerlo digerible.
- **Dictado.** Por ahora, el micrófono del teclado del teléfono (no agrega
  proveedores). Transcribir en servidor (Whisper, o ElevenLabs Scribe si se usa
  ElevenLabs también para voz) es un proveedor más que recibe datos de salud
  fuera del país: decisión con Gaby. 22 oct, David: se queda el teclado. Una
  página web no puede abrir el micrófono del teclado, así que hay un botón
  **Dictar** (junto a la caja del chat y bajo cada campo largo de diario y
  tareas) que abre el teclado y dice dónde está su micrófono; la primera vez
  que escribe en el diario, Dafne se lo cuenta. Se descartó el dictado del
  navegador (en Android manda el audio a Google; en iPhone falla con la app
  instalada).
- **Llamada de voz con Dafne:** después del chat de texto. Una voz que conversa
  aumenta el apego (advertencia de la APA) y una crisis por voz es más difícil
  de manejar.

## eholo

La agenda vive en eholo (su API no permite crear citas). Para la próxima
sesión basta con **leer**. Cómo conectarlo sin exponer nada:

- **Solo en el servidor.** Una Edge Function de Supabase, programada, con el
  token guardado como secreto (`EHOLO_TOKEN`). El token nunca va en la app del
  paciente ni en la de Dafne, ni pasa por el chat.
- **El token es personal y ve toda la organización** (pacientes, sesiones,
  facturas). Si eholo permite un usuario con menos permisos, usar ese.
- **Vínculo:** `pacientes.eholo_patient_file_id`, que el terapeuta fija desde
  Dafne (o se propone por correo y el terapeuta confirma).
- **Qué se copia:** de `/api/get-sessions`, solo inicio, fin y modalidad de las
  próximas citas. Nunca precio, factura ni teléfono.
- `mi_proxima_sesion()` pasa a leer esas citas (con hora) y, si no hay, las
  sesiones `programada` del caso, como hoy.

**Pendiente:** David rota el token (se pegó completo en la conversación del
23 sep) y lo guarda él mismo como secreto en Supabase.

## Pendiente de decidir

| Decisión | Dueño |
|---|---|
| Proveedor del modelo de IA y contrato de datos | Landa |
| Canal de urgencia humano de EJE: quién, horario, compensación | Gaby y equipo clínico |
| Escala corta semanal (PBAT u otra) | Landa y equipo clínico |
| Consentimientos (21 oct): **tres documentos separados**, conversados por partes en la bienvenida: (1) consentimiento informado para la psicoterapia de EJE (12 puntos, texto de David); (2) autorización voluntaria para grabar y transcribir sesiones (audio una semana, transcripción borrada tras las notas); (3) consentimiento de la app (6 puntos: uso, qué ve el terapeuta, diario y revisión automática de riesgo, proveedores y transferencia internacional, plazos, derechos y reclamo ante la Superintendencia). En Mi privacidad cada uno por separado. Falta: revisión legal, correo de protección de datos, firma del profesional, nombrar el servicio de transcripción | Gaby |
| Cómo se presenta Dafne a los pacientes sin sobreprometer | Fran |
| Retención de las conversaciones | Gaby y Landa |
| El saludo de Dafne la primera vez | Landa |
| Largo del resumen de sesión: tres párrafos o solo los acuerdos | Landa |
| **Terapia de pareja**: un caso con dos pacientes, qué ve cada uno, GPS por persona, diarios separados. También cambia Dafne-terapeuta | Landa |
| Integración con **eholo** para la próxima sesión: documentación del API y acceso | Landa |
| Proveedor de transcripción (Whisper, ElevenLabs u otro) y de voz | Landa y Gaby |

Fuente de varias de estas decisiones: *Especificación — Bot de acompañamiento
entre sesiones*, v0.1, julio 2026, de Landa.

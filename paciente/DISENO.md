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
| | Consentimiento por módulo, revocable | Hecho; acortar la primera pantalla (tres frases + texto completo desplegable) |
| | Mi pacto, firma con el dedo | Por hacer |
| | Carta a quien voy a ser: sellada hasta la última sesión | Por hacer |
| Parte de sesión | GPS conversado: Dafne pregunta una cosa por vez | Por hacer |
| | Resumen y acuerdos: IA redacta desde la transcripción, terapeuta firma | Por hacer (Dafne-terapeuta) |
| | Tareas de la semana | Por hacer |
| | Historial de partes = bitácora de proceso | Por hacer |
| Día a día | *Hoy*: el acuerdo arriba, lo que toca hoy, nada más | Por hacer |
| | Hojas de trabajo: las 21 del cuaderno, las de registro por día, borrador, sin internet | Por hacer |
| | Momento difícil: 3–5 recursos elegidos por el terapeuta desde los kernels, plan de crisis, sin internet | Por hacer |
| | Diario con Dafne: conversación privada y cifrada | Por hacer, al final |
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

Mujer de 28 años terminando la maestría en psicología clínica. Sabe de qué se
trata todo; le falta la experiencia para hacer terapia, y lo sabe. Cálida, no
lejana.

- Tutea. Frases cortas, primera persona. Dos o tres frases por respuesta, una
  pregunta por vez. Casi sin emojis.
- **Nombra, no interpreta.** "Escribiste tres veces *cansada*" sí. "Usas el
  cansancio para evitar el conflicto" no.
- Sus límites son rasgo de carácter, no letra chica: "eso es justo lo que
  todavía no sé hacer bien, y tu terapeuta sí".
- Sabe solo lo que el terapeuta marcó en la *ficha del acompañante* (plan,
  objetivos, valores, parte de la historia). Nunca el ARF ni las hipótesis.
- Usa solo los recursos que el terapeuta asignó; no inventa técnicas.
- **Si le preguntan, dice que es una IA.** La personalidad es un estilo, no un
  engaño. Nunca dice que es humana ni que "pasó por lo mismo".
- Nunca: interpretar, diagnosticar, aconsejar decisiones de vida, contradecir
  al terapeuta, prometer disponibilidad, decirse amiga, seguir conversando
  cuando hay riesgo.
- En riesgo deja de conversar: 911, contactos de crisis del paciente, "me quedo
  aquí", y aviso al terapeuta sin contenido.
- No cierra el malestar a la fuerza: a veces la respuesta es "eso suena
  pesado" y una pregunta.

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

## Pendiente de decidir

- **Vigilar a Dafne sin leer al paciente.** El terapeuta responde por lo que la
  IA dice, pero no lee el diario. Propuesta: una revisión automática de las
  respuestas de Dafne (nunca las del paciente) que avisa si rompió sus reglas,
  más la posibilidad de que el paciente abra una conversación para revisarla
  si hubo un incidente.
- **El saludo de Dafne la primera vez**: lo firma David.
- **Límite entre nombrar e interpretar**: ¿puede señalar una contradicción
  entre dos frases seguidas del paciente?
- **Largo del resumen de sesión**: tres párrafos o solo los acuerdos.

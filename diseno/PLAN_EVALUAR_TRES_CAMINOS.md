# Evaluar por tres caminos · plan del cambio en la base

> **Estado (14 dic 2026):** David aprobó el cambio y el texto de consentimiento. La base de producción ya está cambiada (`db/47`, prueba `db/48`: 20 de 20). Las pantallas están hechas y probadas en local, pero falta publicarlas. En la práctica, el enlace por WhatsApp reemplazó a `responder_en_consulta`: "en consulta" abre la misma página en el dispositivo del terapeuta, sin consentimiento y con 90 minutos. Además, los botones "Aplicar en consulta" de siempre vuelven a funcionar.

Fecha: 12 dic 2026. Pedido de David: que el paciente pueda responder RUMBO, MAPA,
GPS y los tests de tres formas, y que todas alimenten la misma información:

1. **En consulta:** en el teléfono o la tablet del terapeuta, con Dafne abierta.
2. **Por enlace instantáneo:** se envía por WhatsApp, vence en 30 minutos y sirve
   también para pacientes sin cuenta.
3. **Desde su app:** como ya funciona hoy.

## Cómo funciona hoy (leído en la base, sin mirar datos de pacientes)

- Cuando el paciente responde un test en su app, queda como **tarea entregada**
  (tablas `tareas` y `tarea_respuestas`). La base calcula el puntaje sola y, si
  hay una señal de riesgo (por ejemplo, el ítem 9 del PHQ-9), crea la alerta
  sola.
- Solo el paciente puede entregar una tarea. Esa regla es la que bloquea la
  consulta y el enlace.
- El GPS se guarda en la sesión, y solo lo puede escribir el paciente.

## Lo que propongo

**Una sola puerta de entrada.** Los tres caminos terminan en el mismo lugar: una
tarea entregada. Así comparten el puntaje, las alertas de riesgo y el historial,
y cada respuesta lleva marcado por dónde llegó: *app*, *consulta* o *enlace*.

| Pieza | Qué hace |
|---|---|
| `responder_en_consulta` | El terapeuta, con su sesión completa (contraseña y código), guarda lo que el paciente respondió en su dispositivo. Solo para sus pacientes. |
| `gps_en_consulta` | Lo mismo para el GPS de la sesión. |
| Tabla `enlaces_evaluacion` | Guarda el enlace como huella cifrada (nunca el enlace en sí), el paciente, los instrumentos, el vencimiento y si ya se usó. |
| `crear_enlace_evaluacion` | El terapeuta genera el enlace. Vence a los 30 minutos y sirve una sola vez. |
| `leer_enlace` / `responder_enlace` | Las usa la página del enlace, sin cuenta. Muestran el test sin el nombre del paciente y guardan la respuesta con su consentimiento. |
| Ajuste a la regla de tareas | Permite la entrega cuando viene de la consulta o del enlace. Todo lo demás sigue igual. |

**En Dafne-terapeuta:**
- Vuelven los botones "Aplicar en consulta" y aparece "Enviar enlace".
- La pantalla de espera dice "Esperando a [nombre]…" y muestra el resultado en
  cuanto llega.
- Lo que llega se pasa solo al caso, sin el botón "Pasar al caso".

**Página del enlace:** una página aparte en el sitio del paciente. Es terreno de
la otra sesión, así que la hago como un archivo nuevo para no pisar su trabajo.

## Lo que encontré de paso: datos que hoy se pierden al guardar

La base guarda el caso repartido en tablas, y algunas partes no tienen lugar.
Por lo que leo, **se pierden al guardar y volver a abrir el caso**:

1. **La identificación ampliada de Datos:** cédula, teléfono, correo, dirección,
   representante y **contacto de emergencia**. Es lo más serio.
2. **RUMBO y MAPA pasados al caso** con "Pasar al caso". Las respuestas
   originales siguen en las tareas, pero las gráficas del caso se vacían al
   recargar.
3. Lo nuevo de hoy: **la marca de hipótesis** en las relaciones y **el avance de
   la guía de primera sesión**.

Propongo arreglarlo en el mismo cambio, agregando los campos que faltan. No se
borra nada existente.

## Una decisión pendiente

**Consentimiento en el enlace.** Un paciente sin cuenta no aceptó nada en
Dafne-paciente. Propongo que, antes del test, la página muestre un texto breve
("Tus respuestas se guardan en tu historia clínica en EJE y solo las ve tu
terapeuta…") con un botón "Acepto", y que quede registrado.

En consulta no hace falta, porque lo cubre el consentimiento informado firmado
en la primera sesión. **El texto conviene que lo revises tú.**

## Orden de trabajo

1. Migración en la base, con sus pruebas, en un archivo nuevo de `db/`.
2. Dafne-terapeuta: aplicar en consulta y guardar los datos que hoy se pierden.
3. Enlace instantáneo: botón, página del enlace y pantalla de espera.
4. Prueba completa con un paciente ficticio.

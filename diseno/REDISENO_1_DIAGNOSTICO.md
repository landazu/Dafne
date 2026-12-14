# Rediseño de Dafne-terapeuta · Paso 1: diagnóstico

Fecha: 12 dic 2026 · Rama: `rediseno-headspace` · Caso usado: el ejemplo ficticio
(`ejemplo_sebastian_sesion30.json`). No se tocó la base real.

## Qué se pidió

Que la app deje de sentirse como un sistema de gestión y se acerque al
espíritu de Headspace: calma, calidez, una cosa a la vez. Se conserva el logo
del anillo con hojas y se usa la mascota (el mismo anillo con carita, que hoy
vive solo en Dafne-paciente: `paciente/dafne/*.webp`, seis expresiones).

## Qué produce la sensación "Access 2010"

1. **Tres niveles de navegación a la vez.** Grupos arriba (Paciente, Progreso,
   Formulación, Plan, Sistema), subpestañas en píldoras, y además una migaja de
   seis pasos (Paciente › Notas › Red › Ciclos › Formulación › Plan) con un
   aviso "Paso 1 de 6". En el teléfono se suma una barra inferior de ocho
   íconos. El terapeuta no sabe cuál de las cuatro vías es la principal.
2. **Cabecera pesada y sin jerarquía.** Una franja verde oscura con cinco o seis
   botones del mismo peso (Pacientes, Guardar, Importar, Exportar, Nuevo, nombre
   del caso). Todo parece igual de importante. Guardar y Exportar compiten con
   "Nuevo".
3. **Tipografía de formulario.** Etiquetas en mayúsculas diminutas con
   espaciado, cuerpo pequeño (11–13 px en escritorio), fuente del sistema. La
   app del paciente ya usa Figtree y Fraunces; la del terapeuta no: parecen dos
   productos distintos.
4. **Pantallas que son formularios.** Datos del caso, notas y formulación son
   columnas de cajas de texto con barras de desplazamiento propias, bloques
   explicativos largos en cajas color durazno y la tabla EEMM como hoja de
   cálculo. Todo está abierto a la vez: no hay "lo que importa ahora".
5. **Emojis como íconos** (👥 💾 📂 ✨ 📝 📋 🧩) y, en el teléfono, íconos de
   estilos distintos en la barra inferior. La app del paciente usa íconos de
   línea dentro de círculos de color y se ve coherente.
6. **Sin calidez ni vida.** Dafne no aparece: el logo es un círculo pequeño en
   la esquina. No hay estados con mascota (guardado, pensando, vacío, error,
   logro), como los que ya existen en el paciente.
7. **Mensajes de sistema.** "El caso se guarda solo en la base, unos segundos
   después de cada cambio…" es un párrafo para algo que debería ser un
   indicador discreto.

## Qué ya funciona y se conserva

- **Hay un sistema de variables CSS** (`--brand-*`, `--warm-*`, radios, sombras,
  tiempos). El rediseño es una evolución, no una reescritura.
- La paleta cálida (crema, verde salvia, terracota) es buena base.
- El **diagrama ARF** se ve bien y es lo más cercano al nivel de la app del
  paciente.
- La app del paciente ya es la referencia de lenguaje visual (portada con
  Dafne, tarjetas redondeadas, íconos en círculos, movimiento calmado).

## Dirección propuesta (a validar con David)

- **Calma por defecto, detalle a demanda.** Cada pantalla muestra primero lo
  esencial; el resto se despliega.
- **Una sola navegación.** Barra inferior en teléfono y riel lateral en
  escritorio, con íconos de línea. La migaja de seis pasos pasa a ser una
  tarjeta "Siguiente paso" con Dafne.
- **Cabecera ligera:** logo, nombre del caso, estado de guardado discreto y un
  solo botón primario. Importar, Exportar y Nuevo, dentro de un menú.
- **Tipografía:** Figtree para lo funcional y Fraunces para lo que habla (las
  mismas del paciente, ya incluidas en `paciente/fuentes/`).
- **Color:** las dos notas del logo (verde oliva y azul pizarra) más crema; el
  durazno y la terracota quedan para alertas y acciones.
- **Mascota con intención:** bienvenida, guardado (contenta), IA trabajando
  (pensativa), vacíos (serena), errores (neutral), sesión terminada (feliz).
- **Íconos:** un solo juego de línea, en lugar de emojis.
- **Movimiento:** el mismo criterio del paciente: fundidos cortos, sin
  espectáculo, respetando "reducir movimiento".

## Orden de trabajo

1. Sistema base: colores, tipografías, íconos, componentes (botón, tarjeta,
   campo, píldora, estado vacío).
2. Una pantalla piloto: la portada del caso (qué se ve al abrir un paciente).
3. Navegación y cabecera.
4. Resto de pantallas, una por una, en escritorio y teléfono.

Reglas: solo cambia el diseño; si algo cambia de lugar, se avisa; nada se
publica sin aprobación de David; `sw.js` sube de versión solo al publicar.

## Decisiones de David (12 dic 2026)

- **Uso en computadora, tablet y teléfono** (en sesión presencial, sobre todo el
  teléfono; el armado del ARF, mejor en pantalla grande). Tiene que verse bien
  en los tres.
- **Estructura aprobada, cinco entradas** (barra inferior en teléfono, riel
  lateral en computadora): **Caso** (portada, Siguiente paso, Enviar al
  paciente, Historia clínica) · **Sesiones** (notas, GPS) · **Mapa** (Diagrama
  ARF, Bucles, Tabla EEMM) · **Formulación** (formulación, plan, kernels) ·
  **Evaluar** (evaluaciones y evolución). Sistema, Ayuda y Configuración en
  "Más".
- **"Bucles", no "ciclos"**, para lo de la red ARF. "Ciclo de 8 sesiones" del
  Método EJE sigue siendo ciclo. No se tocan los textos que viajan a la IA.
  `paciente/mapa.js` también dice "ciclo": pendiente de alinear con la otra
  sesión.
- **ARF en teléfono:** ver con zoom, vista de lista, agregar o corregir nodos con
  formulario; el armado completo, en pantalla grande.

## Funcionalidad nueva pedida: evaluar durante una sesión en línea

Enlace instantáneo de un solo uso que el terapeuta envía por WhatsApp en plena
sesión (ej. sesión compuerta con Andrea); el paciente lo llena en 5 minutos y
el resultado aparece en Dafne-terapeuta sin cerrar la sesión. Ver el diseño
propuesto en la conversación; pendiente de decisiones de David y de aprobar la
migración (la base ya es real).

### Enlace instantáneo: decisiones (12 dic)

- Vence a los **30 minutos**.
- Sirve para **cualquier paciente que exista en Dafne-terapeuta**, tenga o no
  cuenta en Dafne-paciente.
- Se construye **después** del rediseño (sección Evaluar). David pidió que no se
  olvide: está también en la memoria del proyecto.
- **Abierto:** un paciente sin cuenta no ha dado el consentimiento de
  Dafne-paciente. Recomendación: la página del enlace muestra un consentimiento
  breve antes del test y lo registra (LOPDP). Por confirmar con David.

// Plantillas del diario.
//
// Cada diario es una lista de pasos que la app muestra de a uno. Los textos
// salen, palabra por palabra, de los formatos de David:
//   · CFT: "Diario de la voz crítica y la voz compasiva" (Material/Formatos).
//   · TCC: "Registro de pensamientos" del Cuaderno EJE.
//   · EFT: "Rastreo de la emoción" del Cuaderno EJE.
//
// Tipos de paso:
//   texto    respuesta libre, escrita o dictada
//   emocion  ayuda a NOMBRAR lo que se siente: mapa de cuatro cuadrantes,
//            palabras para elegir y espacio para la propia. No pone la
//            emoción: la ofrece.
//   marcas   varias opciones
//   eleccion una opción
//   escala   0 a 10 (o 0 a 100), deslizador que arranca sin valor
//   pausa    una indicación, sin respuesta
//
// Ningún paso es obligatorio. La entrada se guarda si tiene algo escrito.

// Para ayudar a nombrar: un mapa en dos ejes, energía (mucha o poca) y
// agrado (agradable o desagradable), el modelo circumplejo de la emoción.
// Primero el paciente ubica cómo está su cuerpo, que es más fácil que buscar
// la palabra exacta; después elige entre pocas palabras de ese cuadrante, o
// escribe la suya. Ningún cuadrante es "el correcto".
export const CUADRANTES = [
  { clave: 'agitado', titulo: 'Agitado o tenso', ejes: 'mucha energía · desagradable',
    palabras: ['ansiedad', 'miedo', 'enojo', 'frustración', 'preocupación', 'irritación', 'tensión', 'celos', 'confusión', 'pánico'] },
  { clave: 'animado', titulo: 'Animado', ejes: 'mucha energía · agradable',
    palabras: ['alegría', 'entusiasmo', 'esperanza', 'orgullo', 'ilusión', 'motivación', 'curiosidad', 'confianza'] },
  { clave: 'bajo', titulo: 'Bajo o apagado', ejes: 'poca energía · desagradable',
    palabras: ['tristeza', 'cansancio', 'soledad', 'vacío', 'decepción', 'vergüenza', 'culpa', 'desánimo', 'desesperanza', 'aburrimiento'] },
  { clave: 'calma', titulo: 'En calma', ejes: 'poca energía · agradable',
    palabras: ['calma', 'alivio', 'paz', 'ternura', 'gratitud', 'satisfacción', 'cariño', 'seguridad'] },
];

const emocion = (extra = {}) => ({
  tipo: 'emocion', clave: 'emocion',
  pregunta: '¿Cómo dirías que te sientes?',
  ayuda: 'Puedes elegir palabras, escribir la tuya, o las dos cosas. No hay respuesta correcta.',
  ...extra,
});

export const DIARIOS = [
  {
    clave: 'abierto',
    titulo: 'Diario abierto',
    resumen: 'Escribe lo que quieras, como te salga.',
    pasos: [
      { tipo: 'texto', clave: 'texto', pregunta: '¿Qué pasó?', ayuda: 'Escribe lo que quieras, como te salga.', filas: 8 },
      emocion(),
    ],
  },
  {
    clave: 'tcc',
    titulo: 'Registro de pensamientos',
    enfoque: 'TCC',
    resumen: 'Qué pasó, qué pensaste, qué sentiste y cómo te podrías responder.',
    intro: 'Usa este formato cuando notes un cambio fuerte de emoción. La idea no es eliminar el pensamiento de un golpe, sino verlo con distancia y ensayar una respuesta más justa contigo.',
    pasos: [
      { tipo: 'texto', clave: 'situacion', pregunta: 'Situación', ayuda: '¿Dónde estabas, con quién, qué estaba pasando?' },
      { tipo: 'texto', clave: 'pensamiento', pregunta: 'Pensamiento automático', ayuda: 'Lo que te pasó por la cabeza, tal como lo pensaste.' },
      emocion({ intensidad: { max: 100, pregunta: '¿Qué tan fuerte? (0 a 100)' } }),
      { tipo: 'texto', clave: 'alternativa', pregunta: 'Respuesta alternativa', ayuda: 'Una respuesta más justa contigo.' },
    ],
  },
  {
    clave: 'cft',
    titulo: 'Diario de la voz crítica y la voz compasiva',
    enfoque: 'CFT',
    resumen: 'Lo que te dijo tu voz crítica y cómo te respondería tu voz compasiva.',
    intro: 'Todos tenemos una voz interna que nos juzga. Este diario te ayuda a notar cuándo aparece, qué te dice y cómo te deja, y luego te invita a practicar otra forma de hablarte. No se trata de callar a la voz crítica ni de convencerte de que todo está bien. Al principio la respuesta compasiva puede sonar falsa o incómoda. Es normal, y vale la pena anotarlo.',
    pasos: [
      { tipo: 'texto', clave: 'que_paso', pregunta: '¿Qué pasó?', ayuda: 'Situación concreta: dónde, con quién, qué hice o qué dejé de hacer.' },
      { tipo: 'texto', clave: 'voz_critica', pregunta: '¿Qué me dijo la voz crítica?', ayuda: 'Escríbelo con sus palabras exactas, aunque suenen duras.' },
      { tipo: 'marcas', clave: 'tono', pregunta: '¿Cómo sonaba esa voz?', ayuda: 'Marca lo que aplique.',
        opciones: ['desprecio', 'enojo', 'decepción', 'burla', 'frialdad', 'miedo', 'asco'], otro: true },
      { tipo: 'eleccion', clave: 'intencion', pregunta: 'Esta voz…',
        opciones: ['quería que yo mejorara', 'quería hacerme daño o castigarme', 'no lo sé'] },
      emocion({ pregunta: '¿Qué sentí al escucharla?', intensidad: { max: 10, pregunta: 'Intensidad (0 a 10)' },
        cuerpo: 'En el cuerpo, ¿dónde la sentí?' }),
      { tipo: 'texto', clave: 'protege', pregunta: '¿De qué intenta protegerme esta voz?', ayuda: '¿Qué teme que pase si deja de hablarme así?' },
      { tipo: 'pausa', clave: 'pausa', pregunta: 'Pausa antes de responder',
        texto: 'Un minuto de respiración lenta, hombros sueltos, gesto amable en la cara. Imagina la versión de ti que es sabia, fuerte y cálida. Desde ahí escribe lo que sigue.',
        segundos: 60 },
      { tipo: 'texto', clave: 'compasiva', pregunta: '¿Qué le responde mi voz compasiva?',
        ayuda: 'No discutas con la crítica. Háblale a la parte de ti que recibió el golpe.',
        pistas: [
          'Si una persona que quiero viviera esto, ¿qué le diría?',
          '¿Qué entiende mi yo sabio sobre por qué me pasó esto? ¿Qué influyó que no elegí?',
          '¿Qué necesito ahora: calma, ánimo, poner un límite o hacer un plan?',
          '¿Con qué tono me hablaría alguien que me quiere y que además es fuerte?',
          '¿Qué puedo aprender de esto sin tener que castigarme por ello?',
        ] },
      { tipo: 'texto', clave: 'paso', pregunta: '¿Qué haría hoy mi yo compasivo?', ayuda: 'Un paso pequeño y concreto: reparar, pedir ayuda, descansar, intentar de nuevo.' },
      { tipo: 'escala', clave: 'intensidad_ahora', max: 10, pregunta: 'Después de escribir: intensidad de la emoción ahora' },
      { tipo: 'escala', clave: 'cree_compasiva', max: 10, pregunta: '¿Cuánto le creo a mi voz compasiva?' },
      { tipo: 'escala', clave: 'cree_critica_antes', max: 10, pregunta: '¿Cuánto le creía a la voz crítica antes de escribir?' },
      { tipo: 'escala', clave: 'cree_critica_ahora', max: 10, pregunta: '¿Y cuánto le creo ahora?' },
    ],
    // Del formato en papel: "Si algún registro te deja más removido de lo que
    // esperabas, detente, respira y anótalo para conversarlo en consulta."
    cierre: 'Si esto te dejó más removido de lo que esperabas, detente, respira y anótalo para conversarlo en consulta.',
  },
  {
    clave: 'eft',
    titulo: 'Rastreo de la emoción',
    enfoque: 'EFT',
    resumen: 'Qué mostraste por fuera, qué había debajo y qué necesitabas.',
    intro: 'Lo que sientes primero no siempre es lo que hay debajo. Cuando notes una reacción fuerte, sigue el rastro: qué mostré por fuera, qué había en realidad, y qué necesidad señala esa emoción de fondo.',
    pasos: [
      { tipo: 'texto', clave: 'situacion', pregunta: 'La situación' },
      { tipo: 'texto', clave: 'por_fuera', pregunta: 'Lo que mostré por fuera', ayuda: 'Emoción reactiva: enojo, cierre, ironía…' },
      emocion({ clave: 'debajo', pregunta: 'Lo que había debajo, si me quedo un momento más', ayuda: 'Tristeza, miedo, vergüenza… Elige o escribe la tuya.' }),
      { tipo: 'texto', clave: 'cuerpo', pregunta: 'Dónde lo sentí en el cuerpo' },
      { tipo: 'texto', clave: 'necesidad', pregunta: 'Qué necesidad señala esa emoción de fondo' },
      { tipo: 'texto', clave: 'le_diria', pregunta: 'Qué le diría a esa necesidad si la tomo en serio' },
    ],
  },
];

// Agregado el 22 oct (David), desde Recursos → "Lo que me nutrió hoy".
// BORRADOR de la IA, para revisar.
DIARIOS.push({
  clave: 'nutre',
  titulo: 'Lo que me nutrió hoy',
  resumen: 'Algo que te hizo bien, qué sentiste y qué necesidad cubrió.',
  intro: 'No se trata de obligarte a ver lo bueno ni de negar lo difícil: es notar también lo que te hace bien, aunque sea pequeño.',
  pasos: [
    { tipo: 'texto', clave: 'que_paso', pregunta: '¿Qué pasó hoy que te hizo bien?', ayuda: 'Algo pequeño cuenta: un café caliente, un mensaje, un rato de sol.', filas: 4 },
    emocion({ pregunta: '¿Qué sentiste?' }),
    { tipo: 'marcas', clave: 'necesidad', pregunta: '¿Qué necesidad cubrió?', ayuda: 'Marca las que apliquen.',
      opciones: ['descanso', 'compañía', 'calma', 'sentirme útil', 'juego', 'reconocimiento', 'cuidar mi cuerpo', 'belleza', 'aprender algo'], otro: true },
    { tipo: 'texto', clave: 'mas', pregunta: '¿Cómo podrías darte un poco más de esto?', ayuda: 'Un paso pequeño, para esta semana.', filas: 3 },
  ],
});

// Después de guardar: una línea de contención escrita por personas, no
// generada. No resuelve nada ni interpreta: acompaña.
export const CIERRES = [
  'Gracias por escribirlo. Ponerlo en palabras ya es hacer algo con ello.',
  'Quedó guardado, solo para ti. No tienes que resolverlo hoy.',
  'Lo que escribiste importa, aunque no tenga respuesta todavía.',
  'Está bien sentir lo que sientes. Puedes volver aquí cuando lo necesites.',
];

// Textos de los consentimientos. Tres documentos separados (decisión de David,
// 21 oct 2026), cada uno con su aceptación, su versión y su huella:
//
//   TERAPIA    Consentimiento informado para la psicoterapia de EJE: el texto
//              de David, sin cambios salvo la errata "contato" → "contacto".
//   GRABACION  La autorización expresa para grabar y transcribir sesiones que
//              promete el punto 9 de TERAPIA. Voluntaria: sin ella la terapia
//              sigue igual.
//   APP        El consentimiento para usar Dafne: qué ve el terapeuta, diario,
//              transferencia internacional, plazos, derechos (LOPDP).
//
// En la base, TERAPIA se guarda como módulo `terapia`, GRABACION como
// `grabacion` y APP como los cuatro módulos de la app, todos con la misma
// versión y huella (db/21_consentimiento_terapia_grabacion.sql). Retirar uno
// no toca los otros.
//
// La app no pide cédula, fecha de nacimiento ni teléfono (minimización,
// art. 10 LOPDP): no los necesita. La aceptación digital queda guardada con
// fecha, versión y la huella SHA-256 del texto (textoDe).
//
// BORRADORES PENDIENTES DE REVISIÓN LEGAL, sobre todo GRABACION y APP.
//
// Cada vez que cambie una sola palabra de un documento hay que subir su
// `version`: lo guardado en la base apunta a la versión y a la huella del
// texto que el paciente vio. Si el texto cambia y la versión no, esa prueba
// deja de valer.

// Pendiente de EJE: correo donde el paciente ejerce sus derechos.
export const CONTACTO_DATOS = '[correo de protección de datos de EJE — pendiente]';

export const TERAPIA = {
  clave: 'terapia',
  version: 'terapia-v1-borrador',
  titulo: 'Consentimiento informado para psicoterapia',
  subtitulo: 'Modalidad presencial y/o virtual',
  // La declaración inicial con los datos de quien firma. Con los valores por
  // defecto es la forma genérica del texto, la que entra en la huella.
  declaracion: ({ nombre = '[nombre del paciente]', profesional = '[nombre del profesional]', representante = null } = {}) =>
    (representante
      ? `Yo, ${representante}, como representante legal de ${nombre}, declaro`
      : `Yo, ${nombre}, declaro`)
    + ` que he recibido información clara y comprensible sobre el proceso de atención psicoterapéutica que recibiré en EJE - Procesos de Cambio Humano, con el/la profesional ${profesional}.`,
  acepto: 'Declaro que comprendo y acepto lo siguiente:',
  secciones: [
    { n: 1, t: 'Naturaleza del servicio', p: 'La psicoterapia es un proceso profesional, colaborativo y confidencial orientado a evaluar, comprender y trabajar dificultades emocionales, conductuales, relacionales o personales. No constituye atención médica, psiquiátrica, evaluación forense ni pericia psicológica. La emisión de informes con fines judiciales requiere un proceso independiente, previamente acordado y con el consentimiento correspondiente.' },
    { n: 2, t: 'Proceso terapéutico', p: 'Las primeras sesiones pueden incluir evaluación inicial, definición de objetivos y plan de trabajo. La duración, frecuencia, metodología y cierre del proceso dependerán de mis necesidades, evolución y acuerdos con el/la profesional.' },
    { n: 3, t: 'Beneficios y posibles molestias', p: 'La psicoterapia puede favorecer el bienestar emocional, el autoconocimiento, la toma de decisiones y el desarrollo de recursos personales. También puede implicar hablar de temas difíciles y generar incomodidad emocional temporal. Entiendo que no se garantizan resultados específicos ni inmediatos.' },
    { n: 4, t: 'Confidencialidad', p: 'La información compartida en terapia será privada y tratada con reserva profesional. No será comunicada a familiares, instituciones ni terceros sin mi autorización.\n\nEsta confidencialidad solo podrá limitarse en situaciones excepcionales, como riesgo grave para mi vida o la de otras personas, presunta vulneración de derechos de niñas, niños, adolescentes o personas en situación de vulnerabilidad, o requerimiento de autoridad competente.' },
    { n: 5, t: 'Historia clínica y datos personales', p: 'Autorizo el registro y tratamiento de mis datos personales y datos de salud exclusivamente para fines clínicos, administrativos, seguimiento terapéutico, derivaciones autorizadas y obligaciones legales/profesionales. Puedo solicitar información sobre mis registros, conforme a la normativa aplicable y a los límites éticos y legales correspondientes.' },
    { n: 6, t: 'Modalidad virtual', p: 'En caso de sesiones virtuales, acepto usar medios digitales acordados con el/la profesional. Me comprometo a conectarme desde un lugar privado, seguro y con conexión adecuada. Entiendo que pueden existir riesgos técnicos o de privacidad propios del uso de tecnología.' },
    { n: 7, t: 'Comunicación fuera de sesión', p: 'Los mensajes, llamadas o correos se usarán principalmente para coordinación de citas o aspectos puntuales del proceso. No reemplazan una sesión terapéutica ni constituyen atención de emergencia. El/la profesional responderá dentro de tiempos razonables según disponibilidad.' },
    { n: 8, t: 'Emergencias', p: 'En situaciones emocionales urgentes podré contactar al centro o a mi terapeuta por los medios acordados, entendiendo que la respuesta dependerá de la disponibilidad profesional y no constituye atención de emergencia 24/7. Si existe riesgo inmediato, no recibo respuesta o la situación supera la contención por este medio, debo comunicarme con el ECU 911, acudir a emergencias o pedir apoyo a una persona de confianza.' },
    { n: 9, t: 'Grabaciones, informes y contacto con terceros', p: 'Si se requiere grabar una sesión o realizar algún registro audiovisual, seré informado/a previamente y se solicitará mi autorización expresa. Me comprometo a no grabar, tomar capturas ni difundir contenido de las sesiones sin autorización del/la profesional. Certificados, informes o contacto con familiares, instituciones u otros profesionales requerirán mi autorización previa, salvo obligación legal, requerimiento de autoridad competente o situación de riesgo.' },
    { n: 10, t: 'Honorarios, atrasos y cancelaciones', p: 'He sido informado/a sobre el valor de la sesión, su duración, forma de pago, política de atrasos, cancelaciones y reagendamientos del centro. El pago deberá realizarse al finalizar cada sesión, salvo que se haya acordado previamente otra modalidad. Acepto cumplir estos acuerdos como parte del proceso de atención.' },
    { n: 11, t: 'Derechos y responsabilidades', p: 'Tengo derecho a hacer preguntas, recibir información clara, participar activamente, solicitar aclaraciones, pedir derivación o segunda opinión, suspender el proceso y revocar este consentimiento. Me comprometo a brindar información veraz, asistir puntualmente, respetar los acuerdos terapéuticos y tratar con respeto al personal del centro.' },
    { n: 12, t: 'Interconsulta y derivación', p: 'Entiendo que, si el/la profesional lo considera necesario para una mejor atención, podrá sugerir interconsulta, derivación o coordinación con otros profesionales, como psiquiatría, medicina, neuropsicología, psicopedagogía u otras áreas pertinentes. La decisión será conversada conmigo y cualquier envío de información o contacto directo con terceros requerirá mi autorización previa, salvo situaciones de riesgo, obligación legal o requerimiento de autoridad competente.' },
  ],
  cierre: 'Declaro que he leído o me ha sido leído este documento, que he podido realizar preguntas y que acepto iniciar el proceso psicoterapéutico de manera libre e informada.',
};

export const GRABACION = {
  clave: 'grabacion',
  version: 'grabacion-v1-borrador',
  titulo: 'Autorización para grabar y transcribir mis sesiones',
  subtitulo: 'Es la autorización expresa que menciona el punto 9 del consentimiento para la psicoterapia. Es voluntaria.',
  secciones: [
    { n: 1, t: 'Qué se graba y para qué', p: 'Se graba solo el audio de mis sesiones, para obtener una transcripción con la que mi terapeuta prepara las notas clínicas y el resumen de la sesión que recibo en Dafne. No se graba video.' },
    { n: 2, t: 'Quién lo procesa', p: 'El audio se convierte en texto en un servicio externo de transcripción. La transcripción puede procesarse con inteligencia artificial de Anthropic, en Estados Unidos, para ayudar a mi terapeuta a redactar; ese servicio no la guarda y no recibe mi nombre. Autorizo esta transferencia internacional para este fin.' },
    { n: 3, t: 'Cuánto se guarda', p: 'El audio se guarda una semana y después se borra. La transcripción se borra cuando mi terapeuta termina las notas de la sesión. Lo que queda son las notas clínicas, que forman parte de mi historia clínica.' },
    { n: 4, t: 'Es voluntario', p: 'Puedo no autorizarlo, y mi atención sigue igual. Puedo pedir que una sesión concreta no se grabe, y retirar esta autorización cuando quiera, para las sesiones siguientes, desde "Mi privacidad" o diciéndoselo a mi terapeuta.' },
  ],
  cierre: 'Autorizo que mis sesiones se graben y se transcriban en estas condiciones.',
};

export const APP = {
  clave: 'app',
  version: 'app-v0.6-borrador',
  titulo: 'Consentimiento para usar la app Dafne',
  subtitulo: 'Cómo funciona Dafne y cómo se cuidan tus datos.',
  secciones: [
    { n: 1, t: 'Qué es Dafne', p: 'Dafne es una aplicación de EJE para acompañarme entre sesiones. Usarla es opcional: si no la uso, mi proceso terapéutico sigue igual. No reemplaza la terapia, no es un servicio de emergencias y nadie la está mirando en tiempo real. Si estoy en peligro, debo llamar al ECU 911 o a la línea 171, opción 6; la app siempre tiene un botón para hacerlo. Mi terapeuta decide qué partes de Dafne uso y con qué límites.' },
    { n: 2, t: 'Lo que mi terapeuta ve en Dafne', p: 'Después de cada sesión recibiré un resumen con lo acordado, que mi terapeuta revisa y firma. Mi terapeuta verá lo que responda sobre cómo me fue en la sesión (GPS), los cuestionarios que responda (como PHQ-9, GAD-7, RUMBO o MAPA) y las tareas que le entregue; todo ello forma parte de mi historia clínica. Lo que deje a medias no lo ve hasta que lo entregue. Si una respuesta a un cuestionario indica riesgo, mi terapeuta recibe un aviso con esa respuesta.' },
    { n: 3, t: 'Mi diario y mis conversaciones con Dafne', p: 'Son privados: ni mi terapeuta ni EJE pueden leerlos. El diario se cifra en mi teléfono con un código de recuperación que solo tengo yo; si lo pierdo, nadie puede recuperarlo. Dafne es una inteligencia artificial: no es mi terapeuta y puede equivocarse. Puede conversar conmigo para acompañarme entre sesiones: me escucha, me ayuda a ponerle nombre a lo que siento, me recuerda lo que trabajé en sesión y me propone recursos de la app, escribir en mi diario o llevar el tema a la próxima sesión. No diagnostica, no opina sobre medicación, no cambia mi tratamiento y no decide por mí. Recuerda la conversación solo mientras tengo la app abierta y no la guarda. Si lo que escribo sugiere riesgo, deja de conversar y me muestra cómo pedir ayuda. Si dicto con el micrófono de mi teclado, la conversión de voz a texto la hace mi teléfono o el servicio de su fabricante (como Apple o Google), según cómo tenga configurado mi teléfono. EJE no recibe ni guarda el audio. De este uso, mi terapeuta solo sabe cuántas veces uso la app.\n\nLa app revisa de forma automática, en mi propio teléfono y sin que nadie lo lea, si lo que escribo contiene frases de riesgo. Si encuentra una, me muestra a quién llamar y mi terapeuta recibe un aviso con la hora, sin nada de lo que escribí; solo si yo acepto en ese momento, recibe también un resumen de la conversación. Esa revisión automática puede equivocarse en los dos sentidos.' },
    { n: 4, t: 'Dónde se guardan mis datos y quién los trata', p: 'Los datos de Dafne se guardan en servidores de Supabase en São Paulo, Brasil. La app se publica desde Netlify y los correos se envían por un servicio externo de correo. Cuando converso con Dafne o uso otras funciones de inteligencia artificial, el texto se procesa en servidores de Anthropic en Estados Unidos y EJE no lo guarda. Para acompañarme, junto con lo que escribo viajan el mapa que mi terapeuta compartió conmigo y los acuerdos de mi última sesión. La inteligencia artificial nunca recibe mi nombre. Brasil y Estados Unidos tienen leyes de protección de datos distintas de la ecuatoriana. Autorizo esta transferencia internacional de mis datos para estos fines.' },
    { n: 5, t: 'Cuánto tiempo se guardan', p: 'Lo que forma parte de mi historia clínica (resúmenes de sesión, GPS, cuestionarios y tareas entregadas) se conserva el tiempo que exige la normativa sobre historias clínicas. Mi diario y lo que guardo en él se conservan hasta que yo lo borre o pida eliminar mi cuenta.' },
    { n: 6, t: 'Mis derechos sobre mis datos', p: 'El responsable del tratamiento es EJE - Procesos de Cambio Humano. Solo mi terapeuta, y el equipo clínico que yo conozca, accede a lo que comparto con él o ella. Puedo pedir acceso a mis datos, corregirlos, eliminarlos, llevármelos, oponerme a su uso o suspenderlo. Puedo retirar este consentimiento cuando quiera desde "Mi privacidad", sin dar explicaciones; lo hecho antes sigue siendo válido. Contacto: ' + CONTACTO_DATOS + '. Si considero que mis derechos no se respetan, puedo presentar un reclamo ante la Superintendencia de Protección de Datos Personales.' },
  ],
  cierre: 'Declaro que he leído esta información y acepto usar Dafne en estas condiciones.',
};

// Los cuatro módulos de la app (enum modulo_app). El consentimiento de la app
// es uno solo: se guarda una fila por módulo, todas a la vez.
export const MODULOS = [
  { clave: 'evaluaciones' }, { clave: 'tareas' }, { clave: 'diario' }, { clave: 'chat' },
];

// Un documento entero en un solo texto, en su forma genérica (sin los datos de
// quien firma): lo que entra en la huella que se guarda.
export function textoDe(doc) {
  return [doc.version, doc.titulo, doc.subtitulo, doc.declaracion?.(), doc.acepto,
    ...doc.secciones.map((x) => `${x.n}. ${x.t}. ${x.p}`), doc.cierre].filter(Boolean).join('\n\n');
}

// ── GPS de la sesión ────────────────────────────────────────────────────────
// Las cuatro afirmaciones y las dos preguntas abiertas son las del Cuaderno
// EJE, palabra por palabra: la medida tiene que ser la misma en papel y en la
// app. Lo que cambia es el marco: Dafne las presenta una por una.
// `clave` coincide con las columnas gps_* de `sesiones`.

// Se responde con un deslizador de 0 a 100, como la línea del cuaderno, con
// marcas cada 25.
export const GPS = {
  marcas: [0, 25, 50, 75, 100],
  extremos: ['Nada', 'Totalmente'],
  afirmaciones: [
    { clave: 'escuchado',  texto: 'Me sentí escuchado/a y comprendido/a en esta sesión.' },
    { clave: 'importante', texto: 'Siento que trabajamos en lo que realmente es importante para mí.' },
    { clave: 'relacion',   texto: 'Siento que, poco a poco, estoy relacionándome de forma diferente con lo que me pasa.' },
    { clave: 'avance',     texto: 'A pesar de las dificultades, siento que estoy avanzando hacia la vida que quiero.' },
  ],
  abiertas: [
    { clave: 'llevo',  texto: '¿Qué me llevo de hoy?' },
    { clave: 'semana', texto: 'Esta semana, yo…' },
  ],
};

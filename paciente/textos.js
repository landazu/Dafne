// Textos del consentimiento informado.
//
// BORRADOR PENDIENTE DE REVISIÓN LEGAL. Redactado contra la LOPDP de Ecuador
// (arts. 8, 21, 26, 30, 33, 60) pero no lo ha revisado un abogado.
//
// Cada vez que cambie una sola palabra hay que subir VERSION: el consentimiento
// guardado en la base apunta a la versión y a la huella SHA-256 del texto
// completo que el paciente vio (textoCompleto). Si el texto cambia y la
// versión no, esa prueba deja de valer.
//
// v0.2 (23 sep 2026): consentimiento único. El paciente acepta todo una vez;
// qué usa y con qué límites lo decide su terapeuta (decisión de David).

export const VERSION = 'v0.2-borrador';

// Pendiente de EJE: correo donde el paciente ejerce sus derechos.
export const CONTACTO_DATOS = '[correo de protección de datos de EJE — pendiente]';

export const GENERAL = {
  titulo: 'Cómo cuidamos tu información',
  secciones: [
    {
      t: 'Qué es Dafne',
      p: 'Dafne es una app para acompañarte entre sesiones. No reemplaza tu terapia y no es un servicio de emergencias: nadie la está mirando en tiempo real. Usarla es opcional: si no la usas, tu terapia sigue igual.',
    },
    {
      t: 'Si estás en peligro',
      p: 'Llama al ECU 911 o a la línea 171, opción 6. Dafne siempre tendrá un botón para hacerlo.',
    },
    {
      t: 'Quién es responsable de tus datos',
      p: 'EJE Procesos de Cambio Humano. Solo tu terapeuta, y el equipo clínico que tú conozcas, puede ver la información que compartas con él.',
    },
    {
      t: 'Qué ve tu terapeuta y qué no',
      p: 'Ve los resultados de las evaluaciones y las tareas que le entregues. No ve tu diario ni tus conversaciones con Dafne: de eso solo sabe cuántas veces usas la app. Si Dafne detecta una señal de riesgo, tu terapeuta recibe un aviso con la hora, sin nada de lo que escribiste.',
    },
    {
      t: 'Dónde se guarda',
      p: 'En servidores de Supabase en São Paulo, Brasil. Cuando usas funciones de inteligencia artificial, el texto se procesa en servidores de Anthropic en Estados Unidos y EJE no lo guarda. Brasil y Estados Unidos tienen leyes de protección de datos distintas de la ecuatoriana. Al aceptar, autorizas este envío fuera del país. La IA nunca recibe tu nombre.',
    },
    {
      t: 'Tus derechos',
      p: 'Puedes pedir acceso a tus datos, corregirlos, eliminarlos, llevártelos, oponerte a su uso o suspenderlo. Puedes retirar tu consentimiento cuando quieras desde "Mi privacidad", sin dar explicaciones; lo que se hizo antes sigue siendo válido. Contacto: ' + CONTACTO_DATOS + '.',
    },
  ],
};

// Lo que incluye Dafne. El paciente consiente una sola vez a todo; qué partes
// usa y con qué límites lo decide su terapeuta. `clave` coincide con el enum
// modulo_app: se guarda una fila de consentimiento por módulo, todas a la vez.
export const MODULOS = [
  {
    clave: 'evaluaciones',
    titulo: 'Tu sesión y tus cuestionarios',
    texto: 'Después de cada sesión recibes un resumen con lo que acordaron, que tu terapeuta revisa y firma. Te preguntaremos cómo te fue (GPS) y a veces te enviaremos cuestionarios como PHQ-9, GAD-7, RUMBO o MAPA. Tus respuestas llegan a tu terapeuta y quedan en tu historia clínica. Si una respuesta indica riesgo, tu terapeuta recibe un aviso con esa respuesta.',
  },
  {
    clave: 'tareas',
    titulo: 'Tareas entre sesiones',
    texto: 'Tu terapeuta podrá enviarte hojas de trabajo, lecturas o registros para hacer entre sesiones. Lo que entregues lo ve tu terapeuta y queda en tu historia clínica. Lo que dejes a medias no lo ve hasta que lo entregues.',
  },
  {
    clave: 'diario',
    titulo: 'Tu diario',
    texto: 'Un diario que solo lees tú: ni tu terapeuta ni EJE pueden leerlo. Puedes escribir libre o seguir una guía. Puede ayudarte a ponerle nombre a lo que sientes, pero no te dice qué sentir. Si dictas en vez de escribir, el audio se convierte en texto en servidores externos y no se guarda. Si lo que escribes muestra una señal de riesgo, te mostraremos a quién llamar y tu terapeuta recibirá un aviso sin el contenido.',
  },
  {
    clave: 'chat',
    titulo: 'Conversar con Dafne',
    texto: 'Dafne es una inteligencia artificial. No es tu terapeuta ni lo reemplaza, y puede equivocarse. Conoce tu plan de tratamiento, tus objetivos, tus valores y el mapa que armaste con tu terapeuta, y te ayuda a tenerlos presentes. Tus conversaciones son privadas: tu terapeuta no las lee. Si detecta una señal de riesgo, te mostrará a quién llamar, tu terapeuta recibirá un aviso sin el contenido y, solo si tú aceptas en ese momento, un resumen de la conversación.',
  },
];

// Todo el consentimiento en un solo texto: lo que el paciente leyó y aceptó.
export function textoCompleto() {
  const g = GENERAL.secciones.map((x) => x.t + '\n' + x.p).join('\n\n');
  const m = MODULOS.map((x) => x.titulo + '\n' + x.texto).join('\n\n');
  return VERSION + '\n\n' + GENERAL.titulo + '\n\n' + g + '\n\nQué incluye Dafne\n\n' + m;
}

// Tipos de diario. Los guiados salen de las hojas del Cuaderno EJE.
export const DIARIOS = [
  { clave: 'abierto', titulo: 'Diario abierto', texto: 'Escribe lo que quieras, como te salga.' },
  { clave: 'tcc', titulo: 'Diario TCC', texto: 'Qué pasó, qué pensaste, qué sentiste y qué hiciste.' },
  { clave: 'cft', titulo: 'Diario compasivo (CFT)', texto: 'Lo que te dijo tu voz crítica y cómo te respondería alguien que te quiere.' },
  { clave: 'eft', titulo: 'Diario emocional (EFT)', texto: 'Qué sentiste, dónde lo sentiste en el cuerpo y qué necesitabas.' },
];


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

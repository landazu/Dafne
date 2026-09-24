// Textos del consentimiento informado.
//
// BORRADOR PENDIENTE DE REVISIÓN LEGAL. Redactado contra la LOPDP de Ecuador
// (arts. 8, 21, 26, 30, 33, 60) pero no lo ha revisado un abogado.
//
// Cada vez que cambie una sola palabra hay que subir VERSION: el consentimiento
// guardado en la base apunta a la versión y a la huella SHA-256 del texto
// exacto que el paciente vio (general + módulo). Si el texto cambia y la
// versión no, esa prueba deja de valer.

export const VERSION = 'v0.1-borrador';

// Pendiente de EJE: correo donde el paciente ejerce sus derechos.
export const CONTACTO_DATOS = '[correo de protección de datos de EJE — pendiente]';

export const GENERAL = {
  titulo: 'Cómo cuidamos tu información',
  secciones: [
    {
      t: 'Qué es Dafne',
      p: 'Dafne es una app para acompañarte entre sesiones. No reemplaza tu terapia y no es un servicio de emergencias: nadie la está mirando en tiempo real.',
    },
    {
      t: 'Si estás en peligro',
      p: 'Llama al ECU 911. Dafne siempre tendrá un botón para hacerlo.',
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
      p: 'Puedes pedir acceso a tus datos, corregirlos, eliminarlos, llevártelos, oponerte a su uso o suspenderlo. Puedes retirar cualquier permiso cuando quieras desde "Mi privacidad", sin dar explicaciones. Lo que se hizo antes de retirarlo sigue siendo válido. Contacto: ' + CONTACTO_DATOS + '.',
    },
  ],
};

// Orden en que se muestran. `clave` coincide con el enum modulo_app.
export const MODULOS = [
  {
    clave: 'evaluaciones',
    titulo: 'Evaluaciones',
    resumen: 'Responder cuestionarios que te envíe tu terapeuta.',
    texto: 'Responderás cuestionarios como PHQ-9, GAD-7, RUMBO, MAPA o GPS. Los resultados llegan a tu terapeuta y quedan en tu historia clínica. Si una respuesta indica riesgo, por ejemplo pensamientos de hacerte daño, tu terapeuta recibe un aviso con esa respuesta.',
  },
  {
    clave: 'tareas',
    titulo: 'Tareas entre sesiones',
    resumen: 'Recibir ejercicios de tu terapeuta y entregarle tus respuestas.',
    texto: 'Tu terapeuta podrá enviarte ejercicios, lecturas o registros para hacer entre sesiones. Lo que entregues lo ve tu terapeuta y queda en tu historia clínica.',
  },
  {
    clave: 'diario',
    titulo: 'Diario',
    resumen: 'Escribir o dictar un diario que solo lees tú.',
    texto: 'Tu diario se cifra en tu propio teléfono: ni tu terapeuta ni EJE pueden leerlo. Si activas las sugerencias de emociones, el texto viaja cifrado a la inteligencia artificial, que lo procesa sin guardarlo. Si lo que escribes muestra una señal de riesgo, la app te ofrecerá ayuda y tu terapeuta recibirá un aviso sin el contenido. Si pierdes tu teléfono y tu código de recuperación, el diario no se puede recuperar.',
  },
  {
    clave: 'chat',
    titulo: 'Conversar con Dafne',
    resumen: 'Hablar con Dafne, una inteligencia artificial de acompañamiento.',
    texto: 'Dafne es una inteligencia artificial. No es tu terapeuta ni lo reemplaza, y puede equivocarse. Para acompañarte conoce tu plan de tratamiento y la parte de tu historia que tu terapeuta decida compartir; puedes ver qué sabe en "Mi privacidad". Tus conversaciones son privadas: tu terapeuta no las lee. Al final de una conversación, Dafne puede proponerte temas para tu próxima sesión, y solo se envían si tú los apruebas. Si detecta una señal de riesgo, te pedirá que llames al ECU 911 y tu terapeuta recibirá un aviso sin el contenido.',
  },
];

export function textoParaHuella(modulo) {
  const g = GENERAL.secciones.map((s) => s.t + '\n' + s.p).join('\n\n');
  return VERSION + '\n\n' + GENERAL.titulo + '\n\n' + g + '\n\n' + modulo.titulo + '\n' + modulo.texto;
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

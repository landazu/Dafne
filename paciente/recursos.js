// Recursos: fichas informativas para tener a mano, con los textos del
// Cuaderno EJE de David (segunda parte, hojas de trabajo). Decisión de David
// (21 oct 2026): por ahora todos los pacientes ven los mismos; que el
// terapeuta elija 3 a 5 por paciente queda para cuando Dafne-terapeuta tenga
// esa pantalla.
//
// Son para leer, no se entregan: lo que el paciente quiera registrar lo hace
// en su diario o en una tarea.
//
// 22 oct (David): más recursos y que se expliquen solos. Se agrupan por para
// qué sirven y hay cuatro tipos: ficha (para leer), metáfora de ACT (historia
// con su ilustración), ejercicio guiado de CFT (paso a paso, con respiración) e
// interactivo (rueda de emociones, hojas en el río). Los nuevos son BORRADOR
// de la IA con palabras propias: David los revisa (recursos-vivos.js).
//
// 22 oct, noche (David): nueve más, inspirados en temas clásicos (no en los
// textos de nadie): mapa del cuerpo, respiración cuadrada, 5-4-3-2-1 paso a
// paso, relajación muscular progresiva, pausa de autocompasión, menú de
// autocuidado, brújula de valores, el diario "Lo que me nutrió hoy" y dormir
// mejor (recursos-practicas.js).

//
// 7 nov (David): Recursos va a seguir creciendo, así que se entra por
// categorías ("¿Qué necesitas ahora?") y cada una abre su lista. Nueva
// categoría: meditaciones guiadas en audio (meditaciones.js). Dafne puede
// proponer un recurso concreto desde el chat: las claves de aquí son las que
// conoce la IA (supabase/functions/dafne-entender, RECURSOS). Si agregas un
// recurso, agrégalo también allí.

import { ilustracion, icono } from './ui.js';
import { MEDITACIONES, htmlAudio, enlazarAudio, minutos } from './meditaciones.js';
import { RECURSOS_SOCIALES, htmlHielo, enlazarHielo, htmlPareja, enlazarPareja,
  htmlEscalera, enlazarEscalera } from './recursos-sociales.js';
import { htmlRueda, enlazarRueda, htmlHojas, enlazarHojas,
  htmlRespiracion, enlazarRespiracion, htmlGuiada, enlazarGuiada } from './recursos-vivos.js';
import { htmlCuerpo, enlazarCuerpo, htmlCuadrada, enlazarCuadrada, htmlAnclaje, enlazarAnclaje,
  htmlRelajacion, enlazarRelajacion, htmlPausa, enlazarPausa, htmlAutocuidado, enlazarAutocuidado,
  htmlBrujula, enlazarBrujula, htmlSueno, enlazarSueno, DIBUJOS } from './recursos-practicas.js';
import { DIARIOS } from './plantillas.js';

export const GRUPOS = [
  { clave: 'calmar', titulo: 'Para bajar la intensidad', icono: 'ola', desc: 'Respiraciones y técnicas para cuando todo va muy rápido.' },
  { clave: 'meditar', titulo: 'Meditaciones guiadas', icono: 'audifonos', desc: 'Audios para escuchar con calma, a tu ritmo.' },
  { clave: 'sentir', titulo: 'Para entender lo que sientes', icono: 'emocion', desc: 'Ponerle nombre a la emoción y notar dónde vive en el cuerpo.' },
  { clave: 'distancia', titulo: 'Para tomar distancia de tus pensamientos', icono: 'hoja', desc: 'Metáforas y ejercicios para no engancharte con lo que piensas.' },
  { clave: 'amabilidad', titulo: 'Para tratarte con amabilidad', icono: 'corazon', desc: 'Para cuando te tratas con dureza.' },
  { clave: 'cuidado', titulo: 'Para cuidarte en el día a día', icono: 'taza', desc: 'Sueño, autocuidado y lo que te hace bien.' },
  { clave: 'relaciones', titulo: 'Para tus relaciones', icono: 'dialogo', desc: 'Para conectar con otras personas, pedir algo o poner un límite sin quemar el vínculo.' },
  { clave: 'rumbo', titulo: 'Para recordar hacia dónde vas', icono: 'brujula', desc: 'Tus valores y un paso pequeño hacia ellos.' },
];

const TIPOS = {
  audio: 'Audio', hielo: 'Interactivo', pareja: 'Interactivo', escalera: 'Interactivo',
  metafora: 'Metáfora', guiada: 'Ejercicio guiado', respiracion: 'Ejercicio guiado', cuadrada: 'Ejercicio guiado',
  anclaje: 'Ejercicio guiado', relajacion: 'Ejercicio guiado', rueda: 'Interactivo', hojas: 'Interactivo',
  cuerpo: 'Interactivo', pausa: 'Interactivo', autocuidado: 'Interactivo', brujula: 'Interactivo', sueno: 'Interactivo', diario: 'Diario',
};

export const RECURSOS = [
  {
    clave: 'tip', grupo: 'calmar',
    titulo: 'TIP: bajar la intensidad en minutos',
    para: 'Cuando la emoción está demasiado alta',
    intro: 'Cuando la emoción está tan alta que ninguna otra habilidad alcanza, TIP baja la activación del cuerpo rápido, para que después sí puedas pensar.',
    pasos: [
      ['Temperatura', 'Agua fría en la cara o en las muñecas, unos segundos alcanza.'],
      ['Ejercicio intenso', '1 o 2 minutos de esfuerzo fuerte: saltos, sentadillas, correr en el sitio.'],
      ['Respiración pausada', 'Exhala más largo de lo que inhalas. Por ejemplo, inhala en 4, exhala en 6.'],
      ['Relajación muscular', 'Tensa un grupo muscular grande unos segundos y suéltalo.'],
    ],
    cierre: '¿Cuál de estas te funciona mejor a ti?',
  },
  {
    // Del Cuaderno, ahora paso a paso (22 oct): sentido por sentido, con la
    // intensidad de 0 a 10 antes y después.
    clave: 'anclaje', grupo: 'calmar', tipo: 'anclaje',
    titulo: 'Anclaje al presente: 5‑4‑3‑2‑1',   // guiones que no se cortan
    para: 'Cuando la mente se va al pasado o al futuro',
    intro: 'Cuando la mente se vaya al pasado o al futuro y el cuerpo se acelere, usa los sentidos para volver. Ve sentido por sentido, despacio, nombrando cada cosa.',
  },
  {
    clave: 'accion_opuesta', grupo: 'calmar',
    titulo: 'Acción opuesta',
    para: 'Cuando el impulso de una emoción no te sirve',
    intro: 'Cada emoción trae un impulso: el miedo empuja a huir, el enojo a atacar, la tristeza a esconderse. Cuando el impulso no encaja con los hechos o no te sirve, actuar en la dirección contraria cambia la emoción desde el cuerpo.',
    pasos: [
      ['1', 'La emoción que siento, y su intensidad de 0 a 10.'],
      ['2', 'Qué me empuja a hacer: el impulso.'],
      ['3', '¿El impulso encaja con los hechos y me acerca a lo que quiero? Si la respuesta es sí, sigue al impulso: no toda emoción se contradice.'],
      ['4', 'Si no encaja o no me sirve: cuál sería la acción opuesta.'],
      ['5', 'Qué pasó cuando la hice, y la intensidad después, de 0 a 10.'],
    ],
  },
  {
    clave: 'dear_man', grupo: 'relaciones',
    titulo: 'Mi guion DEAR MAN',
    para: 'Antes de pedir algo o poner un límite',
    intro: 'Úsalo para prepararte antes de pedir algo o poner un límite, sin quemar el vínculo. Escribe tu guion letra por letra antes de la conversación difícil.',
    pasos: [
      ['Describe', 'Los hechos, sin opinión.'],
      ['Expresa', 'Cómo te sientes con eso.'],
      ['Afirma', 'Lo que necesitas, claro y directo.'],
      ['Refuerza', 'Qué gana la otra persona si accede.'],
      ['Mantente', 'Atento/a, no te desvíes del tema.'],
      ['Aparenta', 'Seguridad: tono y postura firmes.'],
      ['Negocia', 'Con qué estás dispuesto/a a ceder.'],
    ],
    cierre: 'Si lo que más te importa es la relación, suma GIVE: sé amable, muestra interés, valida al otro, mantén un tono fácil. Si lo que más te importa es tu autorespeto, suma FAST: sé justo/a, pocas disculpas, sostén tus valores, sé honesto/a.',
  },
  {
    clave: 'valores', grupo: 'rumbo',
    titulo: 'Lista de valores',
    para: 'Para recordar hacia dónde quieres ir',
    intro: 'No son metas ni logros, son direcciones. Marca las que te resuenen al leerlas, sin pensarlo demasiado. Después vuelve y elige las cinco que más te representen hoy.',
    valores: ['Aceptación', 'Aventura', 'Amistad', 'Amor', 'Aprendizaje', 'Autenticidad', 'Autonomía', 'Belleza', 'Bondad', 'Calma', 'Coraje', 'Comunidad', 'Compasión', 'Compromiso', 'Conexión', 'Contribución', 'Cooperación', 'Creatividad', 'Crecimiento', 'Curiosidad', 'Diversión', 'Disciplina', 'Empatía', 'Equidad', 'Equilibrio', 'Espiritualidad', 'Estabilidad', 'Excelencia', 'Familia', 'Fe', 'Flexibilidad', 'Fortaleza', 'Generosidad', 'Gratitud', 'Honestidad', 'Humildad', 'Humor', 'Independencia', 'Integridad', 'Intimidad', 'Justicia', 'Lealtad', 'Libertad', 'Logro', 'Orden', 'Paciencia', 'Paz', 'Perdón', 'Pertenencia', 'Placer', 'Presencia', 'Respeto', 'Responsabilidad', 'Salud', 'Seguridad', 'Sencillez', 'Servicio', 'Sabiduría', 'Trabajo', 'Valentía'],
  },

  // ── Nuevos (22 oct) · BORRADOR para revisar ─────────────────────────────
  {
    clave: 'respiracion', grupo: 'calmar', tipo: 'respiracion',
    titulo: 'Respiración que tranquiliza',
    para: 'Para calmar el cuerpo en unos minutos',
    intro: 'Respira un poco más lento y suave que de costumbre, dejando que la exhalación sea más larga que la inhalación. Sigue el círculo: crece cuando inhalas y se encoge cuando exhalas. Si te mareas, vuelve a tu ritmo normal.',
  },
  {
    clave: 'rueda', grupo: 'sentir', tipo: 'rueda',
    titulo: 'Rueda de emociones',
    para: 'Para ponerle nombre a lo que sientes',
    intro: 'Ponerle nombre a lo que sientes ya baja un poco su intensidad. En el centro están las emociones básicas; hacia afuera, palabras cada vez más precisas. Empieza por la básica que más se parezca a lo tuyo.',
  },
  {
    clave: 'hojas', grupo: 'distancia', tipo: 'hojas',
    titulo: 'Hojas en el río',
    para: 'Para mirar tus pensamientos sin engancharte',
    intro: 'Imagina que estás a la orilla de un río y que por él bajan hojas. Cada vez que aparezca un pensamiento, ponlo en una hoja y mira cómo se lo lleva la corriente. No lo empujes ni lo detengas. Si te enganchas con uno, está bien: vuelve a la orilla y sigue mirando.',
    cierre: 'Los pensamientos van y vienen. Tú puedes mirarlos pasar sin tener que hacer lo que dicen.',
  },
  {
    clave: 'autobus', grupo: 'distancia', tipo: 'metafora', dibujo: 'metafora-autobus', alto: 800,
    titulo: 'Los pasajeros del autobús',
    para: 'Cuando tus pensamientos quieren decidir por ti',
    historia: [
      'Imagina que manejas un autobús. Es tu vida, y tú decides hacia dónde va.',
      'En el camino suben pasajeros: pensamientos, recuerdos, sensaciones. Algunos son amables. Otros se acercan a gritarte: «No vas a poder», «Gira aquí, no sigas», «Todos se van a reír de ti».',
      'Puedes detenerte a pelear con ellos, pero mientras discutes el autobús no avanza. Puedes obedecerles para que se callen, pero entonces terminas yendo a donde ellos quieren.',
      'Hay otra opción: dejar que viajen, que digan lo que quieran, y seguir manejando hacia lo que te importa. Pueden asustar, pero no pueden tomar el volante.',
    ],
    idea: 'No necesitas que tus pensamientos se callen para ir hacia lo que te importa.',
    prueba: 'Cuando aparezca un pasajero ruidoso, ponle nombre («ahí está el de "no vas a poder"») y pregúntate: ¿hacia dónde quiero llevar el autobús ahora?',
  },
  {
    clave: 'arenas', grupo: 'distancia', tipo: 'metafora', dibujo: 'metafora-arenas', alto: 800,
    titulo: 'Arenas movedizas',
    para: 'Cuando luchar contra lo que sientes lo empeora',
    historia: [
      'Si caes en arenas movedizas, el instinto es forcejear para salir. Pero mientras más te mueves, más te hundes.',
      'Lo que ayuda es lo contrario de lo que pide el cuerpo: dejar de luchar, estirarte y apoyar todo el cuerpo sobre la superficie. Así dejas de hundirte y puedes moverte, despacio, hacia la orilla.',
    ],
    idea: 'Con algunas emociones pasa igual: pelear contra ellas las vuelve más fuertes. Hacerles espacio, aunque incomode, a veces es lo que permite moverse.',
    prueba: 'La próxima vez que aparezca una emoción difícil, en vez de empujarla, nota dónde la sientes en el cuerpo y respira hacia ese lugar, como dándole espacio.',
  },
  {
    clave: 'cielo', grupo: 'distancia', tipo: 'metafora', dibujo: 'metafora-cielo', ancho: 1216, alto: 684,
    titulo: 'El cielo y el clima',
    para: 'Para recordar que eres más que lo que sientes ahora',
    historia: [
      'Tus pensamientos y emociones son como el clima: hay días de sol, días nublados, tormentas.',
      'Tú eres como el cielo. El cielo contiene todas las tormentas, y ninguna lo daña. Por fuerte que sea una tormenta, detrás de las nubes el cielo sigue ahí.',
    ],
    idea: 'Puedes notar lo que sientes sin ser solo eso. Las tormentas pasan; el cielo se queda.',
    prueba: 'En medio de una emoción fuerte, cambia «tengo miedo» por «estoy notando que tengo miedo». Nota si algo cambia, aunque sea un poco.',
  },
  {
    clave: 'cuerda', grupo: 'distancia', tipo: 'metafora', dibujo: 'metafora-cuerda', alto: 800,
    titulo: 'La cuerda y el monstruo',
    para: 'Cuando estás en una pelea que no se puede ganar',
    historia: [
      'Imagina que tiras de una cuerda. Del otro lado hay un monstruo enorme: tu ansiedad, tu tristeza, esa voz que te critica. Entre los dos hay un abismo.',
      'Tiras con todas tus fuerzas para no caer, y el monstruo tira más fuerte. Llevas tanto tiempo así que ya no te quedan manos para nada más.',
      '¿Qué pasa si sueltas la cuerda? El monstruo sigue ahí, quizá te haga muecas. Pero ya no estás atrapado/a tirando, y tus manos quedan libres para otras cosas.',
    ],
    idea: 'No siempre hay que ganarle la pelea a lo que sientes. A veces basta con dejar de pelear.',
    prueba: '¿De qué cuerda estás tirando estos días? Si la soltaras un rato, ¿qué harías con las manos libres?',
  },
  {
    clave: 'lugar', grupo: 'amabilidad', tipo: 'guiada', dibujo: 'cft-lugar',
    titulo: 'Un lugar que te calma',
    para: 'Para crear un refugio al que puedas volver',
    intro: 'Un ejercicio de imaginación para crear un lugar que te dé calma y seguridad. Busca un momento tranquilo, siéntate cómodo/a y avanza a tu ritmo. Si en vez de calma aparece algo difícil, abre los ojos, mira a tu alrededor y vuelve cuando quieras.',
    guia: [
      'Siéntate cómodo/a. Respira unas veces, un poco más lento que de costumbre. Si quieres, cierra los ojos entre paso y paso.',
      'Imagina un lugar donde te sientas en calma y a salvo. Puede ser real o inventado. No tiene que ser perfecto.',
      'Mira a tu alrededor. ¿Qué colores hay? ¿Cómo es la luz?',
      '¿Qué sonidos se oyen? Quizá el agua, el viento, el silencio.',
      '¿Qué sientes en la piel? El aire, la temperatura, lo que tocas.',
      'Imagina que este lugar se alegra de que estés aquí. Te recibe tal como eres.',
      'Nota tu cara y tu cuerpo. Quizá algo se suaviza un poco.',
      'Cuando quieras, vuelve despacio. Este lugar es tuyo: puedes volver a él cuando lo necesites.',
    ],
    cierre: 'Al principio la imagen puede ser borrosa o cambiar. Es normal: con la práctica se vuelve más clara.',
  },
  {
    clave: 'yo_compasivo', grupo: 'amabilidad', tipo: 'guiada', dibujo: 'cft-yo-compasivo',
    titulo: 'Tu yo compasivo',
    para: 'Cuando te tratas con dureza',
    intro: 'Un ejercicio para practicar hablarte con la amabilidad con que hablarías a alguien que quieres. Puede sentirse raro o incómodo al principio: es una habilidad, y se entrena.',
    guia: [
      'Respira unas veces, un poco más lento que de costumbre. Deja que el cuerpo se apoye.',
      'Recuerda un momento en que fuiste amable con alguien que lo estaba pasando mal. No importa si fue algo pequeño.',
      'Ahora imagina una versión de ti con tres cualidades: sabiduría, para entender que la vida es difícil y que no todo lo que sientes es tu culpa; fortaleza, para sostener lo difícil; y calidez, para desear de verdad que estés bien.',
      'Nota cómo sería tu postura, tu expresión y tu tono de voz siendo esa versión de ti. Puedes sonreír apenas.',
      'Piensa en algo que te esté costando ahora. Desde ese yo compasivo, ¿qué te dirías? Usa el tono que usarías con alguien que quieres.',
      'Antes de terminar, nota cómo se siente hablarte así, aunque sea extraño.',
    ],
    cierre: 'Si te cuesta, empieza por imaginar qué te diría alguien que te quiere bien.',
  },

  // ── Prácticas (22 oct, noche) · BORRADOR para revisar ───────────────────
  {
    clave: 'cuadrada', grupo: 'calmar', tipo: 'cuadrada',
    titulo: 'Respiración cuadrada',
    para: 'Cuando la mente va muy rápido',
    intro: 'Sigue el punto alrededor del cuadrado: inhala mientras sube, sostén el aire arriba, exhala mientras baja y sostén abajo. Cuatro tiempos iguales, como los lados de un cuadrado.',
  },
  {
    clave: 'relajacion', grupo: 'calmar', tipo: 'relajacion',
    titulo: 'Relajación muscular progresiva',
    para: 'Cuando el cuerpo está tenso o no puedes dormir',
    intro: 'Vas a tensar y soltar los músculos por zonas: 5 segundos apretando, 10 soltando. Al notar la diferencia, el cuerpo aprende a aflojar. Sigue las indicaciones y el cuerpo de la pantalla.',
  },
  {
    clave: 'cuerpo', grupo: 'sentir', tipo: 'cuerpo',
    titulo: 'Mapa del cuerpo',
    para: 'Para notar dónde sientes lo que sientes',
    intro: 'Las emociones también se sienten en el cuerpo. Toca dónde notas algo y elige cómo se siente. Al final verás qué emociones suelen sentirse así.',
  },
  {
    clave: 'pausa', grupo: 'amabilidad', tipo: 'pausa', vector: 'pausa',
    titulo: 'Pausa de autocompasión',
    para: 'Cuando aparece la autocrítica',
    intro: 'Tres pasos cortos para cuando te estás tratando con dureza. En cada uno, elige la frase que más te sirva o escribe la tuya.',
  },
  {
    clave: 'autocuidado', grupo: 'cuidado', tipo: 'autocuidado', vector: 'autocuidado',
    titulo: 'Menú de autocuidado',
    para: 'Ideas de menos de 5 minutos',
    intro: 'Cuando cuesta saber qué hacer por ti, deja que el azar elija. Ideas pequeñas para el cuerpo, la mente, las emociones y los vínculos.',
  },
  {
    clave: 'nutre', grupo: 'cuidado', tipo: 'diario', plantilla: 'nutre', vector: 'nutre',
    titulo: 'Lo que me nutrió hoy',
    para: 'Un diario para notar lo que te hace bien',
    intro: 'No se trata de obligarte a ver lo bueno ni de negar lo difícil. Es entrenar la atención para notar también lo que te hace bien, aunque sea pequeño.',
  },
  {
    clave: 'sueno', grupo: 'cuidado', tipo: 'sueno', vector: 'sueno',
    titulo: 'Dormir mejor',
    para: 'Revisa tus hábitos de sueño',
    intro: 'El sueño se entrena, y la regularidad importa más que las horas exactas. Marca lo que ya haces y verás qué podrías probar.',
  },
  {
    clave: 'brujula', grupo: 'rumbo', tipo: 'brujula',
    titulo: 'Brújula de valores',
    para: 'Para elegir un paso hacia lo que te importa',
    intro: 'Los valores son como una brújula: no son un lugar al que se llega, sino una dirección. Elige hacia dónde quieres mirar hoy y un paso pequeño para esta semana.',
  },

  // ── Meditaciones guiadas (7 nov) · meditaciones.js ──────────────────────
  ...MEDITACIONES,

  // ── Habilidades sociales (18 dic) · recursos-sociales.js ────────────────
  ...RECURSOS_SOCIALES,
];

// Pantallas: la lista (por grupos) y cada recurso. Las marcas de la lista de
// valores son del momento: no se guardan (para registrar, el diario).
export function crearRecursos({ pintar, esc, cabecera, barraCrisis, volverAlInicio, planDeCrisis, escribir, escribirCon, pacienteId }) {
  // `volver`: adónde lleva "Volver" (por defecto, la lista; desde la pantalla de
  // crisis, de vuelta a ella).
  const abrirRecurso = (clave, volver) => pantallaFicha(RECURSOS.find((r) => r.clave === clave), volver);
  const titulos = Object.fromEntries(RECURSOS.map((r) => [r.clave, r.titulo]));
  // La escalera social se guarda SOLO en este teléfono (decisión de David, 18 dic),
  // una por paciente. Si el navegador no deja guardar, sigue sin guardar.
  const guardadoEscalera = () => {
    const llave = `dafne.escalera.${pacienteId?.() || 'yo'}`;
    return {
      cargar: () => { try { return JSON.parse(localStorage.getItem(llave) || 'null'); } catch { return null; } },
      guardar: (e) => { try { localStorage.setItem(llave, JSON.stringify(e)); } catch { /* sin guardar */ } },
    };
  };

  // Los interactivos de recursos-practicas.js: cómo se pinta y cómo se enlaza.
  const PRACTICAS = {
    cuerpo: [htmlCuerpo, () => enlazarCuerpo(esc, { abrirRecurso, escribir, titulos })],
    cuadrada: [htmlCuadrada, enlazarCuadrada],
    anclaje: [htmlAnclaje, () => enlazarAnclaje({ abrirRecurso })],
    relajacion: [htmlRelajacion, enlazarRelajacion],
    pausa: [htmlPausa, () => enlazarPausa(esc, { escribir })],
    autocuidado: [htmlAutocuidado, enlazarAutocuidado],
    brujula: [htmlBrujula, () => enlazarBrujula(esc, { escribir, abrirRecurso })],
    sueno: [htmlSueno, enlazarSueno],
    hielo: [htmlHielo, () => enlazarHielo(esc, { escribir })],
    pareja: [htmlPareja, () => enlazarPareja(esc, { escribir })],
    escalera: [htmlEscalera, () => enlazarEscalera(esc, { escribir, abrirRecurso, ...guardadoEscalera() })],
  };

  // Entrada: una tarjeta por categoría, con cuántos recursos tiene.
  function pantallaLista() {
    const plan = planDeCrisis();
    const grupos = GRUPOS.map((g) => ({ ...g, n: RECURSOS.filter((r) => r.grupo === g.clave).length })).filter((g) => g.n);
    pintar(`
      ${cabecera('<button class="enlace" id="r-volver" type="button">Volver</button>')}
      <main>
        <h1 tabindex="-1">Recursos</h1>
        <p class="suave">¿Qué necesitas ahora? Elige un tema. Si los lees con calma cuando estás bien, te van a servir más cuando los necesites.</p>
        ${plan ? `<details class="tarjeta"><summary>Tu plan de crisis</summary>${plan}</details>` : ''}
        <ul class="categorias">
          ${grupos.map((g) => `
            <li><button type="button" data-grupo="${g.clave}">
              <span class="cat-icono">${icono(g.icono)}</span>
              <span class="cat-texto">
                <strong>${esc(g.titulo)}</strong>
                <span class="suave">${esc(g.desc)}</span>
                <span class="cat-cuenta">${g.n === 1 ? '1 recurso' : `${g.n} recursos`}</span>
              </span>
              ${icono('siguiente')}
            </button></li>`).join('')}
        </ul>
      </main>
      ${barraCrisis}`);
    document.getElementById('r-volver').addEventListener('click', volverAlInicio);
    document.querySelectorAll('[data-grupo]').forEach((b) => b.addEventListener('click', () => pantallaCategoria(b.dataset.grupo)));
  }

  // Una categoría: sus recursos. "Volver" regresa a las categorías (o adonde
  // se pida, p. ej. al chat cuando Dafne la ofreció).
  function pantallaCategoria(clave, volver = pantallaLista) {
    const g = GRUPOS.find((x) => x.clave === clave) || GRUPOS[0];
    const lista = RECURSOS.filter((r) => r.grupo === g.clave);
    const aqui = () => pantallaCategoria(g.clave, volver);
    pintar(`
      ${cabecera('<button class="enlace" id="r-volver" type="button">Volver</button>')}
      <main>
        <p class="etiqueta-pequena">Recursos</p>
        <h1 tabindex="-1">${esc(g.titulo)}</h1>
        <p class="suave">${esc(g.desc)}</p>
        <ul class="lista-sesiones lista-recursos">
          ${lista.map((r) => `
            <li><button type="button" data-recurso="${r.clave}">
              ${TIPOS[r.tipo] ? `<span class="tipo-recurso">${esc(TIPOS[r.tipo])}${r.duracion ? ` · ${minutos(r.duracion)}` : ''}</span>` : ''}
              <strong>${esc(r.titulo)}</strong>
              <span class="suave">${esc(r.para)}</span>
            </button></li>`).join('')}
        </ul>
        ${g.clave === 'meditar' ? '<p class="nota">Vamos a ir sumando meditaciones.</p>' : ''}
      </main>
      ${barraCrisis}`);
    document.getElementById('r-volver').addEventListener('click', () => volver());
    document.querySelectorAll('[data-recurso]').forEach((b) => b.addEventListener('click', () =>
      pantallaFicha(RECURSOS.find((r) => r.clave === b.dataset.recurso), aqui)));
  }

  function pantallaFicha(r, volver = () => pantallaCategoria(r.grupo)) {
    const conTema = () => escribir(r.titulo.toLowerCase());
    let cuerpo = '';
    if (r.tipo === 'metafora') {
      cuerpo = `
        <div class="dibujo-recurso">${ilustracion(r.dibujo, r.ancho || 1200, r.alto)}</div>
        <div class="historia">${r.historia.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
        <div class="tarjeta destacada"><p class="sub">Lo que te propone</p><p>${esc(r.idea)}</p></div>
        <div class="tarjeta"><p class="sub">Pruébalo</p><p>${esc(r.prueba)}</p></div>
        <button class="boton secundario" type="button" id="r-escribir">Escribir sobre esto en mi diario</button>`;
    } else if (r.tipo === 'audio') {
      cuerpo = htmlAudio(r, esc);
    } else if (r.tipo === 'rueda') {
      cuerpo = htmlRueda(esc);
    } else if (r.tipo === 'hojas') {
      cuerpo = htmlHojas() + (r.cierre ? `<p class="tarjeta destacada">${esc(r.cierre)}</p>` : '');
    } else if (r.tipo === 'respiracion') {
      cuerpo = htmlRespiracion();
    } else if (r.tipo === 'guiada') {
      cuerpo = htmlGuiada(r, esc);
    } else if (PRACTICAS[r.tipo]) {
      cuerpo = PRACTICAS[r.tipo][0](esc);
    } else if (r.tipo === 'diario') {
      const d = DIARIOS.find((x) => x.clave === r.plantilla);
      cuerpo = `
        <ol class="ficha-pasos">${d.pasos.map((p, i) => `<li><strong>${i + 1}</strong><span>${esc(p.pregunta)}</span></li>`).join('')}</ol>
        <button class="boton" type="button" id="r-diario">Escribir ahora en mi diario</button>
        <p class="nota">Solo tú lo vas a leer, como todo tu diario.</p>`;
    } else {
      cuerpo = `
        ${r.pasos ? `<ol class="ficha-pasos">${r.pasos.map(([a, b]) => `<li><strong>${esc(a)}</strong><span>${esc(b)}</span></li>`).join('')}</ol>` : ''}
        ${r.valores ? `<div class="chips" role="group" aria-label="Valores">${r.valores.map((v) =>
          `<button type="button" aria-pressed="false">${esc(v)}</button>`).join('')}</div>
          <p class="nota">Lo que marques aquí no se guarda. Si quieres, escribe tus cinco valores en tu diario.</p>` : ''}
        ${r.cierre ? `<p class="tarjeta destacada">${esc(r.cierre)}</p>` : ''}`;
    }
    pintar(`
      ${cabecera('<button class="enlace" id="r-volver" type="button">Volver</button>')}
      <main class="recurso recurso-${r.tipo || 'ficha'}">
        <p class="etiqueta-pequena">${esc(r.para)}</p>
        <h1 tabindex="-1">${esc(r.titulo)}</h1>
        ${r.vector ? `<div class="dibujo-recurso">${DIBUJOS[r.vector]}</div>` : ''}
        ${r.intro ? `<p>${esc(r.intro)}</p>` : ''}
        ${cuerpo}
      </main>
      ${barraCrisis}`);
    document.getElementById('r-volver').addEventListener('click', () => volver());
    document.getElementById('r-escribir')?.addEventListener('click', conTema);
    if (r.tipo === 'audio') enlazarAudio(r, { escribir });
    else if (r.tipo === 'rueda') enlazarRueda(esc, escribir);
    else if (r.tipo === 'hojas') enlazarHojas();
    else if (r.tipo === 'respiracion') enlazarRespiracion();
    else if (r.tipo === 'guiada') enlazarGuiada(r, escribir);
    else if (PRACTICAS[r.tipo]) PRACTICAS[r.tipo][1]();
    else if (r.tipo === 'diario') document.getElementById('r-diario').addEventListener('click', () => escribirCon(r.plantilla));
    else {
      document.querySelectorAll('.chips button').forEach((b) => b.addEventListener('click', () =>
        b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'))));
    }
  }

  return { pantallaLista, pantallaCategoria, abrir: abrirRecurso };
}

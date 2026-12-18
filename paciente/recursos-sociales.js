// Habilidades sociales (David, 18 dic 2026): romper el hielo, sostener una
// conversación, acercarse a alguien que atrae y preguntas para parejas.
// Van en el grupo 'relaciones', junto a DEAR MAN.
//
// Igual que el resto: textos BORRADOR de la IA, con palabras propias e
// inspirados en temas clásicos (no en los textos de nadie). Nada de lo que el
// paciente toca aquí se guarda; para registrar, el diario.
//
// Respaldo empírico, para David (no aparece en pantalla):
//  - Preguntas de seguimiento aumentan el agrado: Huang, Yeomans, Brooks,
//    Minson y Gino (2017), JPSP 113(3).
//  - "Brecha del agrado": subestimamos cuánto le gustamos al otro tras una
//    conversación. Boothby, Cooney, Sandstrom y Clark (2018), Psych. Science.
//  - Conversar con desconocidos sale mejor de lo que predecimos: Epley y
//    Schroeder (2014), JEP: General.
//  - Las conversaciones profundas resultan menos incómodas y más gratas de lo
//    esperado: Kardas, Kumar y Epley (2022), JPSP 122(3).
//  - Autorrevelación recíproca y escalonada genera cercanía: Aron et al.
//    (1997), PSPB. La baraja de pareja sigue ese principio (niveles), con
//    preguntas propias, ninguna tomada de las 36.
//  - Escalera de exposición: modelo de aprendizaje inhibitorio (Craske,
//    Treanor, Conway, Zbozinek y Vervliet, 2014, BRAT 58). Lo central es que
//    la predicción temida no se cumpla (violación de expectativa), más que
//    esperar a que baje la ansiedad. Por eso cada práctica registra qué temía
//    el paciente y qué pasó, y pregunta por conductas de seguridad.
//
// CÓMO CONECTARLO EN recursos.js
//  1. import { RECURSOS_SOCIALES, htmlHielo, enlazarHielo, htmlPareja, enlazarPareja,
//              htmlEscalera, enlazarEscalera } from './recursos-sociales.js';
//  2. Al final del arreglo RECURSOS: ...RECURSOS_SOCIALES,
//  3. En PRACTICAS:
//       hielo:    [htmlHielo,    () => enlazarHielo(esc, { escribir })],
//       pareja:   [htmlPareja,   () => enlazarPareja(esc, { escribir })],
//       escalera: [htmlEscalera, () => enlazarEscalera(esc, { escribir, abrirRecurso })],
//  4. En TIPOS: hielo: 'Interactivo', pareja: 'Interactivo', escalera: 'Interactivo',
//  5. GRUPOS, 'relaciones', nueva desc: 'Para conectar con otras personas,
//     pedir algo o poner un límite sin quemar el vínculo.'
//  6. supabase/functions/dafne-entender, RECURSOS: agregar las cinco claves
//     (romper_hielo, sostener_conversacion, acercarte, preguntas_pareja, escalera) con el
//     "para" de cada una, para que Dafne las pueda proponer desde el chat.
//  Usa clases que ya existen (tarjeta, chips, boton, sub, suave, nota). La
//  escalera dibuja los peldaños con estilos en línea; si quieres afinarla,
//  sus clases propias son .escalera y .peldano.
//
// DECIDIDO (David, 18 dic): la escalera se guarda SOLO en el teléfono
// (localStorage, una por paciente). recursos.js le pasa { cargar, guardar }.
// No va a la base: el terapeuta no la ve y se pierde si cambia de teléfono.
// La clave 'conversar' se renombró a 'sostener_conversacion' para no chocar
// con la acción "conversar" de la IA.

const vivo = (el) => el && document.body.contains(el);

// Baraja sin repeticiones: se reparte en orden aleatorio y, cuando se acaba,
// se vuelve a barajar.
function mazo(lista) {
  let cola = [];
  return () => {
    let reinicio = false;
    if (!cola.length) {
      cola = lista.map((_, i) => i);
      for (let i = cola.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cola[i], cola[j]] = [cola[j], cola[i]];
      }
      reinicio = true;
    }
    return { carta: lista[cola.pop()], reinicio };
  };
}

// ── Fichas ──────────────────────────────────────────────────────────────────

export const RECURSOS_SOCIALES = [
  {
    clave: 'romper_hielo', grupo: 'relaciones', tipo: 'hielo',
    titulo: 'Para romper el hielo',
    para: 'Cuando quieres hablar con alguien y no sabes cómo empezar',
    intro: 'Elige dónde estás y saca una pregunta. Cada una trae una idea para seguir si la otra persona responde. Úsalas como punto de partida, con tus propias palabras.',
  },
  {
    clave: 'sostener_conversacion', grupo: 'relaciones',
    titulo: 'Para que la conversación no se apague',
    para: 'Cuando no sabes qué decir después del saludo',
    intro: 'Una conversación se sostiene con curiosidad más que con frases ingeniosas. Estas piezas son las que más ayudan, y ninguna te pide ser gracioso/a.',
    pasos: [
      ['Pregunta abierta', 'Las que empiezan con qué, cómo o por qué invitan a contar. "¿Cómo terminaste viviendo aquí?" da para mucho más que "¿Vives aquí?".'],
      ['Pregunta de seguimiento', 'Retoma algo que la otra persona acaba de decir: "¿Y cómo fue eso?". Pocas cosas hacen sentir tan escuchado a alguien.'],
      ['Cuenta algo tuyo', 'Después de que te cuente, comparte algo parecido de tu vida. Así la conversación va y viene y no se vuelve entrevista.'],
      ['Agarra los ganchos', 'Al responder, la gente suelta datos de más: un lugar, un nombre, algo que le gusta. Cualquiera de esos sirve para la siguiente pregunta.'],
      ['Aguanta el silencio', 'Una pausa de unos segundos es normal. No tienes que llenarla de inmediato; muchas veces la otra persona retoma.'],
      ['Despídete con calidez', '"Me encantó conversar contigo" o "Qué bueno haberte conocido, ojalá nos crucemos otra vez". Irse bien también es parte de la conversación.'],
    ],
    cierre: 'Casi siempre la otra persona disfrutó la conversación más de lo que tú crees. En psicología eso se llama la brecha del agrado y le pasa a casi todo el mundo.',
  },
  {
    clave: 'acercarte', grupo: 'relaciones',
    titulo: 'Acercarte a alguien que te atrae',
    para: 'Cuando alguien te gusta y no sabes cómo dar el paso',
    intro: 'Los nervios aparecen porque esto te importa. No hace falta esperar a que se vayan: la idea es dar un paso pequeño y respetuoso con los nervios incluidos.',
    pasos: [
      ['Baja la meta', 'Lo de hoy es una conversación corta y amable, no conquistar a nadie. Si conversaron un rato, ya salió bien.'],
      ['Lleva los nervios contigo', 'Corazón rápido, manos frías, la mente diciendo "vas a quedar mal". Respira, nómbralos para ti ("aquí están los nervios") y avanza igual.'],
      ['Empieza por lo que comparten', 'El lugar, la clase, lo que está pasando ahí mismo: "¿Ya habías venido antes?". Lo sencillo funciona mejor que una frase preparada.'],
      ['Fíjate cómo responde', 'El interés suele notarse: te mira, te pregunta de vuelta, se ríe, la conversación se alarga. El desinterés también: respuestas cortas, mira el celular, se voltea. Ajusta según lo que ves.'],
      ['Propón algo concreto', '"Me gustó conversar contigo, ¿te gustaría tomar un café esta semana?". Claro, sin presión y fácil de rechazar.'],
      ['Recibe la respuesta con dignidad', 'Si dice que sí, acuerden el cuándo. Si dice que no o duda, agradece y despídete con amabilidad. Un no se respeta a la primera, sin insistir.'],
    ],
    cierre: 'Un no duele, y aun así habla bien de ti: te animaste a hacer algo que te importaba. Si después te tratas con dureza, prueba la pausa de autocompasión.',
  },
  {
    clave: 'preguntas_pareja', grupo: 'relaciones', tipo: 'pareja',
    titulo: 'Preguntas para conversar en pareja',
    para: 'Para conocerse más y sentirse cerca',
    intro: 'Busquen un momento sin apuro y sin pantallas. Empiecen por las suaves y vayan más hondo solo si los dos quieren. Respondan los dos, uno a la vez.',
  },
  {
    clave: 'escalera', grupo: 'relaciones', tipo: 'escalera',
    titulo: 'Mi escalera social',
    para: 'Cuando evitas situaciones con gente y quieres ir ganando terreno',
    intro: 'Arma una escalera de situaciones, de la más llevadera a la más difícil, y súbela de a un peldaño. Antes de cada práctica anotas qué temes que pase; después, qué pasó de verdad. Lo que más ayuda es comprobar con tus propios ojos que lo temido casi nunca ocurre como lo imaginabas.',
  },
];

// ── Baraja: romper el hielo ─────────────────────────────────────────────────
// Cada carta: [pregunta, cómo seguir si la otra persona responde].

const HIELO = [
  {
    clave: 'nuevo', nombre: 'Alguien que recién conoces',
    cartas: [
      ['¿Qué te trajo por aquí?', 'Si menciona a alguien: "¿Y de dónde se conocen?".'],
      ['¿En qué andas estos días, aparte del trabajo o los estudios?', '"¿Y cómo empezaste con eso?"'],
      ['¿Eres de aquí o llegaste de otro lado?', '"¿Qué es lo que más extrañas de allá?" o "¿Qué te gusta de vivir aquí?"'],
      ['¿Qué ha sido lo mejor de tu semana?', '"¿Y eso cómo se dio?"'],
      ['¿Has descubierto algún lugar bueno para comer últimamente?', '"¿Qué es lo que hay que pedir ahí?"'],
      ['¿Qué estás viendo, leyendo o escuchando estos días?', '"¿Qué es lo que te engancha?"'],
      ['Si mañana tuvieras el día libre, ¿qué harías?', '"¿Hace cuánto no tienes un día así?"'],
      ['¿Qué te gusta hacer cuando nadie te pide nada?', '"¿Desde cuándo te gusta?"'],
    ],
  },
  {
    clave: 'trabajo', nombre: 'En el trabajo o en clases',
    cartas: [
      ['¿Cómo llegaste a hacer lo que haces?', '"¿Te lo imaginabas así cuando empezaste?"'],
      ['¿Qué parte de tu trabajo disfrutas más?', '"¿Y cuál te cuesta más?"'],
      ['¿En qué estás metido/a ahora?', '"¿Qué es lo más difícil de eso?"'],
      ['¿Algún plan para el fin de semana?', '"¿Lo haces seguido o es algo especial?"'],
      ['¿Hace cuánto estás aquí?', '"¿Qué ha cambiado desde que llegaste?"'],
      ['¿Qué materia o tema te ha gustado más?', '"¿Qué fue lo que te atrapó?"'],
      ['Si no hicieras esto, ¿a qué te dedicarías?', '"¿Algo de eso sigue en tu vida?"'],
      ['¿Dónde almuerzas por aquí? ¿Algún lugar que recomiendes?', 'Si te gusta lo que cuenta: "¿Vamos un día?".'],
    ],
  },
  {
    clave: 'reunion', nombre: 'En una reunión o fiesta',
    cartas: [
      ['¿De dónde conoces a quien organizó esto?', '"¿Hace cuánto se conocen?"'],
      ['¿Ya probaste algo de la comida? ¿Qué recomiendas?', '"¿Cocinas tú también?"'],
      ['Casi no conozco a nadie aquí, ¿y tú?', '"¿Con quién me recomiendas conversar?"'],
      ['¿Cuál ha sido tu mejor viaje?', '"¿Qué es lo que más recuerdas de ese viaje?"'],
      ['¿Qué haces normalmente un sábado como hoy?', '"¿Y eso desde cuándo?"'],
      ['¿Tienes algún plan para las vacaciones?', '"¿Ya habías ido antes?"'],
      ['¿Qué es lo último que aprendiste a hacer?', '"¿Cómo te va con eso?"'],
      ['Qué buena la música, ¿sabes quién la escogió?', '"¿Qué estás escuchando tú últimamente?"'],
    ],
  },
  {
    clave: 'retomar', nombre: 'Alguien que no ves hace tiempo',
    cartas: [
      ['¡Cuánto tiempo! ¿Qué ha cambiado en tu vida desde la última vez?', '"¿Y cómo te sientes con eso?"'],
      ['¿Sigues con eso que hacías cuando nos vimos?', '"¿Qué tal te va?"'],
      ['El otro día me acordé de ti porque...', 'Cuenta qué te hizo acordar y pregunta: "¿Te acuerdas de esa vez?".'],
      ['¿Qué ha sido lo más importante de tu año?', '"¿Cómo lo viviste?"'],
      ['¿Cómo está tu familia?', '"¿Y tú, cómo estás de verdad?"'],
      ['¿Qué planes tienes para lo que viene?', '"¿Qué te entusiasma de eso?"'],
    ],
  },
];

// ── Baraja: pareja ──────────────────────────────────────────────────────────

const PAREJA = [
  {
    clave: 'ligeras', nombre: 'Para empezar suave',
    cartas: [
      '¿Qué comida te devuelve a tu infancia apenas la pruebas?',
      'Si pudiéramos escaparnos un fin de semana sin plan, ¿a dónde iríamos?',
      '¿Qué canción te pone de buen humor sin falta?',
      '¿Qué cosa pequeña de tu rutina disfrutas más de lo que admites?',
      '¿Qué serie, película o libro me recomendarías ahora, y por qué a mí?',
      '¿Qué habilidad inútil te encantaría tener?',
      '¿Cuándo fue la última vez que te reíste hasta que te dolió la barriga?',
      '¿Qué antojo tienes hoy?',
    ],
  },
  {
    clave: 'conocerse', nombre: 'Para conocerse más',
    cartas: [
      '¿Qué querías ser de niño o niña, y qué queda de eso en ti?',
      '¿Quién te enseñó algo importante sin proponérselo?',
      '¿Qué decisión de tu vida te sorprende haber tomado?',
      '¿En qué momento del día te sientes más tú?',
      '¿Qué te pone nervioso/a aunque sepas que no tiene mucho sentido?',
      '¿Qué tradición de tu familia quieres conservar, y cuál dejarías atrás?',
      '¿Qué es algo que la gente suele entender mal de ti?',
      '¿De qué estás orgulloso/a y casi nunca cuentas?',
    ],
  },
  {
    clave: 'profundas', nombre: 'Para ir más hondo',
    cartas: [
      '¿Qué te costó aprender sobre ti?',
      '¿Hay algo de cuando eras más joven que todavía te duela?',
      '¿Cuándo te has sentido de verdad acompañado/a? ¿Qué hizo la otra persona?',
      '¿Qué te da miedo perder?',
      '¿Qué parte de ti te cuesta mostrar, incluso a mí?',
      '¿Qué necesitas cuando estás triste, aunque no lo pidas?',
      '¿Cómo te gustaría que te recuerden las personas que quieres?',
      '¿Qué harías distinto en tu vida si nadie te fuera a juzgar?',
    ],
  },
  {
    clave: 'nosotros', nombre: 'Sobre nosotros',
    cartas: [
      '¿Qué recuerdo nuestro vuelves a mirar cuando necesitas sentirte bien?',
      '¿En qué momento sentiste que lo nuestro iba en serio?',
      '¿Qué hago yo, aunque sea pequeño, que te hace sentir querido/a?',
      '¿Hay algo que te gustaría que hiciéramos más seguido?',
      '¿Qué crees que hemos aprendido de nuestras peleas?',
      '¿Qué sueño tuyo te gustaría que yo conociera mejor?',
      '¿Qué parte de nuestra rutina quieres que cuidemos?',
      'Termina la frase: "Me gusta quiénes somos cuando..."',
    ],
  },
];

// ── Pantallas ───────────────────────────────────────────────────────────────
// Una sola función arma las dos barajas; cambian los textos y si la carta
// trae una idea para seguir.

function crearBaraja({ id, mazos, pregunta, nota, otra, diario, pie, conSeguimiento }) {
  const html = (esc) => `
    <div class="baraja" id="${id}">
      <p class="sub">${esc(pregunta)}</p>
      <div class="chips" data-unico="true" role="group" aria-label="${esc(pregunta)}">
        ${mazos.map((m) => `<button type="button" aria-pressed="false" data-mazo="${m.clave}">${esc(m.nombre)}</button>`).join('')}
      </div>
      <div id="${id}-carta" aria-live="polite"></div>
      ${pie ? `<p class="nota">${esc(pie)}</p>` : ''}
    </div>`;

  const enlazar = (esc, { escribir }) => {
    const raiz = document.getElementById(id);
    const caja = document.getElementById(`${id}-carta`);
    const repartir = Object.fromEntries(mazos.map((m) => [m.clave, mazo(m.cartas)]));
    let actual = null;

    const mostrar = () => {
      if (!vivo(caja) || !actual) return;
      const { carta, reinicio } = repartir[actual]();
      const [texto, seguir] = conSeguimiento ? carta : [carta, ''];
      caja.innerHTML = `
        <div class="tarjeta destacada">
          ${reinicio && caja.dataset.vistas ? '<p class="etiqueta-pequena">Ya salieron todas; la baraja empieza de nuevo</p>' : ''}
          <h2>${esc(texto)}</h2>
          ${seguir ? `<p class="sub">Si responde, puedes seguir con</p><p class="suave">${esc(seguir)}</p>` : ''}
        </div>
        <p class="nota">${esc(nota)}</p>
        <div class="acciones">
          <button class="boton" type="button" id="${id}-otra">${esc(otra)}</button>
          <button class="boton secundario" type="button" id="${id}-diario">Escribir sobre esto en mi diario</button>
        </div>`;
      caja.dataset.vistas = '1';
      document.getElementById(`${id}-otra`).addEventListener('click', mostrar);
      document.getElementById(`${id}-diario`).addEventListener('click', () => escribir(diario));
    };

    raiz.querySelectorAll('[data-mazo]').forEach((b) => b.addEventListener('click', () => {
      raiz.querySelectorAll('[data-mazo]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      if (actual !== b.dataset.mazo) delete caja.dataset.vistas;
      actual = b.dataset.mazo;
      mostrar();
    }));
  };

  return [html, enlazar];
}

export const [htmlHielo, enlazarHielo] = crearBaraja({
  id: 'hielo',
  mazos: HIELO,
  pregunta: '¿Dónde estás o con quién?',
  nota: 'Si una no te sale natural, pasa a la siguiente. No hace falta decirla tal cual.',
  otra: 'Otra pregunta',
  diario: 'una conversación que quiero animarme a tener',
  pie: 'Lo que más ayuda no es la primera pregunta: es escuchar la respuesta y preguntar algo más sobre ella.',
  conSeguimiento: true,
});

export const [htmlPareja, enlazarPareja] = crearBaraja({
  id: 'pareja',
  mazos: PAREJA,
  pregunta: '¿Qué tan hondo quieren ir hoy?',
  nota: 'Quien escucha solo escucha y pregunta más, sin corregir ni dar consejos. Cualquiera puede pasar una pregunta sin explicar por qué.',
  otra: 'Siguiente pregunta',
  diario: 'algo que descubrí conversando con mi pareja',
  pie: 'Si una pregunta abre una pelea, paren ahí. Pueden retomarla con calma o llevarla a sesión.',
  conSeguimiento: false,
});

// ── Escalera de exposición social ───────────────────────────────────────────
// Cuatro momentos: para qué (valor), armar la escalera (peldaños con su nivel
// de 0 a 10), practicar un peldaño (predicción y nervios antes; qué pasó,
// nervios y conductas de seguridad después) y el contraste entre lo que
// esperaba y lo que pasó. Sugerencia para subir: repetir un peldaño hasta que
// la predicción falle un par de veces, no hasta que la ansiedad sea cero.

const PARA_QUE = [
  'Hacer amigos', 'Conocer a alguien', 'Sentirme cómodo/a en el trabajo o en clases',
  'Animarme a opinar', 'Reconectar con gente que quiero',
];

const SUGERENCIAS = [
  ['Saludar con una sonrisa a alguien que conozco de vista', 2],
  ['Pedir algo en una tienda y hacer una pregunta extra', 3],
  ['Preguntarle una dirección o la hora a alguien', 3],
  ['Llamar por teléfono para pedir información', 4],
  ['Hacerle un comentario corto a un compañero/a', 4],
  ['Conversar cinco minutos con alguien conocido', 5],
  ['Dar mi opinión en una reunión o en clase', 6],
  ['Escribirle a alguien para retomar el contacto', 5],
  ['Unirme a un grupo que ya está conversando', 7],
  ['Invitar a alguien a tomar un café', 7],
  ['Ir a una reunión donde conozco a poca gente y quedarme una hora', 8],
  ['Acercarme a alguien que me atrae y conversar', 8],
  ['Hablar frente a un grupo', 9],
];

const SEGURIDAD = [
  'Mirar el celular', 'Ensayar mucho lo que iba a decir', 'Evitar mirar a los ojos',
  'Ir con alguien que me cuide', 'Irme antes de tiempo', 'Hablar lo menos posible',
];

const CUMPLIO = [
  ['si', 'Sí, pasó lo que temía'],
  ['parte', 'En parte'],
  ['no', 'No, no pasó'],
];

export function htmlEscalera() {
  return '<div id="escalera" class="escalera"></div>';
}

export function enlazarEscalera(esc, { escribir, abrirRecurso, cargar, guardar } = {}) {
  const caja = document.getElementById('escalera');
  let estado = null;
  try { estado = cargar ? cargar() : null; } catch { estado = null; }
  if (!estado || !Array.isArray(estado.peldanos)) estado = { para: '', peldanos: [] };
  const persistir = () => { try { guardar?.(estado); } catch { /* si falla, sigue sin guardar */ } };

  const deslizador = (id, etiqueta, valor = 5) => `
    <label class="sub" for="${id}">${esc(etiqueta)}: <output id="${id}-v">${valor}</output> de 10</label>
    <input type="range" id="${id}" min="0" max="10" step="1" value="${valor}">`;
  const leerDeslizador = (id) => {
    const r = document.getElementById(id);
    const o = document.getElementById(`${id}-v`);
    r.addEventListener('input', () => { o.textContent = r.value; });
    return () => Number(r.value);
  };
  const ordenar = () => estado.peldanos.sort((a, b) => a.nivel - b.nivel);
  // El primer peldaño que conviene: el de nivel más bajo entre 3 y 5 que aún
  // no se domina; si no hay, el más bajo sin dominar.
  const dominado = (p) => p.intentos.filter((i) => i.cumplio === 'no').length >= 2;
  const siguiente = () => {
    const pend = estado.peldanos.filter((p) => !dominado(p));
    return pend.find((p) => p.nivel >= 3 && p.nivel <= 5) || pend[0] || null;
  };

  // 1. Para qué
  const pantallaParaQue = () => {
    caja.innerHTML = `
      <div class="tarjeta">
        <p class="sub">¿Para qué quieres subir esta escalera?</p>
        <p class="suave">Tenerlo claro ayuda en los días en que los nervios piden quedarse en casa.</p>
        <div class="chips" data-unico="true">${PARA_QUE.map((p) => `<button type="button" aria-pressed="${estado.para === p}">${esc(p)}</button>`).join('')}</div>
        <label for="esc-para" class="sub">O con tus palabras</label>
        <input type="text" id="esc-para" maxlength="140" autocomplete="off">
        <button class="boton" type="button" id="esc-sigue" ${estado.para ? '' : 'disabled'}>Siguiente</button>
      </div>`;
    const sigue = document.getElementById('esc-sigue');
    const propio = document.getElementById('esc-para');
    caja.querySelectorAll('.chips button').forEach((b) => b.addEventListener('click', () => {
      caja.querySelectorAll('.chips button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      estado.para = b.textContent; propio.value = ''; sigue.disabled = false;
    }));
    propio.addEventListener('input', () => {
      if (propio.value.trim()) caja.querySelectorAll('.chips button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      estado.para = propio.value.trim(); sigue.disabled = !estado.para;
    });
    sigue.addEventListener('click', () => { persistir(); pantallaArmar(); });
  };

  // 2. Armar la escalera
  const pantallaArmar = () => {
    const elegidos = new Set(estado.peldanos.map((p) => p.texto));
    caja.innerHTML = `
      <div class="tarjeta">
        <p class="sub">Elige entre 5 y 8 situaciones que hoy evitas o te cuestan</p>
        <p class="suave">El número es cuánta ansiedad crees que te darían, de 0 a 10. Puedes cambiarlo: lo que vale es cómo es para ti.</p>
        <div class="lista-sugerencias">
          ${SUGERENCIAS.map(([t, n], i) => `
            <div class="fila-sugerencia">
              <button type="button" class="sugerencia" data-i="${i}" aria-pressed="${elegidos.has(t)}">${esc(t)}</button>
              <input type="number" min="0" max="10" value="${estado.peldanos.find((p) => p.texto === t)?.nivel ?? n}" data-nivel="${i}" aria-label="Nivel de ansiedad" style="width:3.5em">
            </div>`).join('')}
        </div>
        <label for="esc-propio" class="sub">Agregar una situación tuya</label>
        <input type="text" id="esc-propio" maxlength="120" autocomplete="off" placeholder="Por ejemplo: pedir ayuda a mi jefa">
        <input type="number" id="esc-propio-nivel" min="0" max="10" value="5" aria-label="Nivel de ansiedad" style="width:3.5em">
        <button class="boton secundario" type="button" id="esc-agregar">Agregar</button>
        <ul id="esc-propios" class="lista-chat">${estado.peldanos.filter((p) => !SUGERENCIAS.some(([t]) => t === p.texto)).map((p) => `<li>${esc(p.texto)} (${p.nivel})</li>`).join('')}</ul>
        <p class="nota" id="esc-cuenta"></p>
        <button class="boton" type="button" id="esc-ver">Ver mi escalera</button>
      </div>`;
    const cuenta = document.getElementById('esc-cuenta');
    const ver = document.getElementById('esc-ver');
    const contar = () => {
      const n = estado.peldanos.length;
      cuenta.textContent = n < 3 ? `Llevas ${n}. Con 3 ya puedes empezar; lo ideal son 5 a 8.` : `Llevas ${n} peldaños.`;
      ver.disabled = n < 3;
    };
    const nivelDe = (i) => Math.max(0, Math.min(10, Number(caja.querySelector(`[data-nivel="${i}"]`).value) || 0));
    caja.querySelectorAll('.sugerencia').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.i);
      const [t] = SUGERENCIAS[i];
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      if (on) estado.peldanos.push({ texto: t, nivel: nivelDe(i), intentos: [] });
      else estado.peldanos = estado.peldanos.filter((p) => p.texto !== t);
      contar();
    }));
    caja.querySelectorAll('[data-nivel]').forEach((inp) => inp.addEventListener('change', () => {
      const i = Number(inp.dataset.nivel);
      const p = estado.peldanos.find((x) => x.texto === SUGERENCIAS[i][0]);
      if (p) p.nivel = nivelDe(i);
    }));
    document.getElementById('esc-agregar').addEventListener('click', () => {
      const t = document.getElementById('esc-propio').value.trim();
      if (!t || estado.peldanos.some((p) => p.texto === t)) return;
      const n = Math.max(0, Math.min(10, Number(document.getElementById('esc-propio-nivel').value) || 0));
      estado.peldanos.push({ texto: t, nivel: n, intentos: [] });
      document.getElementById('esc-propios').insertAdjacentHTML('beforeend', `<li>${esc(t)} (${n})</li>`);
      document.getElementById('esc-propio').value = '';
      contar();
    });
    ver.addEventListener('click', () => { ordenar(); persistir(); pantallaEscalera(); });
    contar();
  };

  // 3. La escalera
  const pantallaEscalera = () => {
    ordenar();
    const prox = siguiente();
    const n = estado.peldanos.length;
    caja.innerHTML = `
      ${estado.para ? `<p class="etiqueta-pequena">Para: ${esc(estado.para)}</p>` : ''}
      <ol class="escalera-lista" reversed style="list-style:none;padding:0">
        ${[...estado.peldanos].reverse().map((p, k) => {
          const i = n - 1 - k;
          const hechos = p.intentos.length;
          return `
          <li class="peldano tarjeta${p === prox ? ' destacada' : ''}" style="margin-left:${i * 6}%">
            <p><strong>${p.nivel}</strong> · ${esc(p.texto)}</p>
            <p class="nota">${dominado(p) ? 'Peldaño ganado' : hechos ? `Practicado ${hechos} ${hechos === 1 ? 'vez' : 'veces'}` : 'Sin practicar'}</p>
            <button class="boton secundario" type="button" data-practicar="${i}">Practicar este</button>
          </li>`;
        }).join('')}
      </ol>
      ${prox ? `<p class="tarjeta destacada">Te sugiero empezar por: ${esc(prox.texto)}. Un peldaño que te ponga nervioso/a pero que puedas sostener.</p>` : '<p class="tarjeta destacada">Ganaste todos los peldaños. Puedes agregar otros más altos.</p>'}
      <div class="acciones">
        <button class="boton secundario" type="button" id="esc-editar">Cambiar mi escalera</button>
      </div>
      <p class="nota">${cargar ? '' : 'Esta escalera no se guarda al salir. Si quieres conservarla, anótala en tu diario. '}Si un peldaño te deja muy mal, háblalo con tu terapeuta antes de seguir.</p>`;
    caja.querySelectorAll('[data-practicar]').forEach((b) => b.addEventListener('click', () => pantallaAntes(estado.peldanos[Number(b.dataset.practicar)])));
    document.getElementById('esc-editar').addEventListener('click', pantallaArmar);
  };

  // 4a. Antes de practicar
  const pantallaAntes = (p) => {
    caja.innerHTML = `
      <div class="tarjeta">
        <p class="etiqueta-pequena">Antes</p>
        <h2>${esc(p.texto)}</h2>
        <label for="esc-teme" class="sub">¿Qué temes que pase?</label>
        <input type="text" id="esc-teme" maxlength="160" autocomplete="off" placeholder="Por ejemplo: me voy a quedar en blanco y se va a reír">
        ${deslizador('esc-antes', 'Nervios ahora')}
        <p class="suave">Mientras lo haces, intenta quedarte en la situación aunque los nervios suban, y suelta lo que haces para sentirte a salvo (mirar el celular, ensayar, no mirar a los ojos). Así aprendes que puedes con ello.</p>
        <button class="boton" type="button" id="esc-voy" disabled>Ya lo voy a hacer</button>
        <button class="boton secundario" type="button" id="esc-volver">Volver a la escalera</button>
      </div>`;
    const teme = document.getElementById('esc-teme');
    const voy = document.getElementById('esc-voy');
    const antes = leerDeslizador('esc-antes');
    teme.addEventListener('input', () => { voy.disabled = !teme.value.trim(); });
    voy.addEventListener('click', () => pantallaDespues(p, { teme: teme.value.trim(), antes: antes() }));
    document.getElementById('esc-volver').addEventListener('click', pantallaEscalera);
  };

  // 4b. Después
  const pantallaDespues = (p, previo) => {
    caja.innerHTML = `
      <div class="tarjeta">
        <p class="etiqueta-pequena">Después</p>
        <h2>${esc(p.texto)}</h2>
        <p class="suave">Vuelve aquí cuando lo hayas hecho. Si al final no pudiste, también cuenta: anota hasta dónde llegaste.</p>
        <p class="sub">Temías: "${esc(previo.teme)}". ¿Pasó?</p>
        <div class="chips" data-unico="true" id="esc-cumplio">${CUMPLIO.map(([c, t]) => `<button type="button" aria-pressed="false" data-c="${c}">${esc(t)}</button>`).join('')}</div>
        <label for="esc-paso" class="sub">¿Qué pasó de verdad?</label>
        <input type="text" id="esc-paso" maxlength="160" autocomplete="off">
        ${deslizador('esc-durante', 'Nervios en el momento más alto', previo.antes)}
        <p class="sub">¿Usaste algo para sentirte a salvo?</p>
        <div class="chips" id="esc-seg">${SEGURIDAD.map((s) => `<button type="button" aria-pressed="false">${esc(s)}</button>`).join('')}</div>
        <button class="boton" type="button" id="esc-listo" disabled>Listo</button>
      </div>`;
    let cumplio = '';
    const listo = document.getElementById('esc-listo');
    const durante = leerDeslizador('esc-durante');
    caja.querySelectorAll('#esc-cumplio button').forEach((b) => b.addEventListener('click', () => {
      caja.querySelectorAll('#esc-cumplio button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      cumplio = b.dataset.c; listo.disabled = false;
    }));
    caja.querySelectorAll('#esc-seg button').forEach((b) => b.addEventListener('click', () =>
      b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'))));
    listo.addEventListener('click', () => {
      const intento = {
        fecha: new Date().toISOString().slice(0, 10),
        teme: previo.teme, antes: previo.antes, durante: durante(), cumplio,
        paso: document.getElementById('esc-paso').value.trim(),
        seguridad: [...caja.querySelectorAll('#esc-seg button[aria-pressed="true"]')].map((b) => b.textContent),
      };
      p.intentos.push(intento);
      persistir();
      pantallaResultado(p, intento);
    });
  };

  // 5. Lo que aprendiste
  const pantallaResultado = (p, it) => {
    const mensaje = {
      no: 'Lo que temías no pasó. Esa es la información que tu cerebro necesita. Repite este peldaño una vez más y, si vuelve a salir así, sube al siguiente.',
      parte: 'Pasó algo de lo que temías, y aun así lo atravesaste. Mira qué parte no ocurrió y qué hiciste con la que sí.',
      si: 'Pasó lo que temías, y aquí estás. Que algo incómodo ocurra y puedas con ello también es aprender. Si te dejó muy mal, prueba la pausa de autocompasión o baja un peldaño.',
    }[it.cumplio];
    caja.innerHTML = `
      <section class="tarjeta destacada">
        <h2>Lo que aprendiste</h2>
        <ul class="lista-chat">
          <li>Temías: ${esc(it.teme)}.</li>
          ${it.paso ? `<li>Pasó: ${esc(it.paso)}.</li>` : ''}
          <li>Nervios antes: ${it.antes} de 10. En el momento más alto: ${it.durante} de 10.</li>
        </ul>
        <p>${esc(mensaje)}</p>
        ${it.seguridad.length ? `<p class="suave">Usaste: ${esc(it.seguridad.join(', ').toLowerCase())}. La próxima vez, prueba a soltar una de esas cosas: así sabrás que lo lograste tú.</p>` : ''}
      </section>
      <div class="acciones">
        <button class="boton" type="button" id="esc-a-escalera">Volver a mi escalera</button>
        ${it.cumplio === 'si' ? '<button class="boton secundario" type="button" id="esc-pausa">Pausa de autocompasión</button>' : ''}
        <button class="boton secundario" type="button" id="esc-diario">Escribir sobre esto en mi diario</button>
      </div>`;
    document.getElementById('esc-a-escalera').addEventListener('click', pantallaEscalera);
    document.getElementById('esc-pausa')?.addEventListener('click', () => abrirRecurso?.('pausa'));
    document.getElementById('esc-diario').addEventListener('click', () => escribir?.(`lo que aprendí al ${p.texto.toLowerCase()}`));
  };

  if (estado.peldanos.length >= 3) pantallaEscalera();
  else pantallaParaQue();
}

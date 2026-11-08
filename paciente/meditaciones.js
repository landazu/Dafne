// Meditaciones guiadas en audio (7 nov 2026, David).
//
// Audios propios, no videos de YouTube: nada de terceros sabe qué escucha el
// paciente, no hay anuncios ni recomendaciones al terminar, y el texto es de EJE.
// Cada meditación tiene UNA voz (David, 7 nov: el paciente no elige): la de
// David recreada con IA ("David Landa Meditation") o una voz diseñada que no es
// de nadie ("Sati - Meditation"). La ficha dice cuál, con transparencia.
// Guiones en diseno/meditaciones/; el audio se
// arma con diseno/meditaciones/armar_meditacion.swift y se copia a
// paciente/meditaciones/.
//
// El reproductor: un botón grande con un aro que muestra el avance, la barra
// para moverse, volver 15 s, el texto completo para leer en vez de escuchar y
// un cierre amable. `preload="none"`: el audio solo se baja al tocar Escuchar.

import { icono } from './ui.js';

export const MEDITACIONES = [
  {
    clave: 'espacio_respiracion', grupo: 'meditar', tipo: 'audio',
    titulo: 'Espacio de respiración en tres pasos',
    para: 'Una pausa breve en cualquier momento del día',
    intro: 'Tres pasos: notar lo que hay, juntar la atención en la respiración y abrirla al cuerpo entero. Puedes hacerla sentado/a, de pie o acostado/a, con los ojos cerrados o abiertos.',
    archivo: 'meditaciones/01_espacio_de_respiracion.m4a',
    duracion: 225,
    basado: 'Basada en el espacio de respiración de la terapia cognitiva basada en mindfulness (MBCT).',
    voz: 'La voz es la de David Landázuri, recreada con inteligencia artificial.',
    guion: [
      'Vamos a hacer una pausa corta. Solo esto: parar un momento y darte cuenta de lo que hay.',
      'Si puedes, siéntate con la espalda derecha, sin tensión, y los pies apoyados en el suelo. Puedes cerrar los ojos, o dejarlos abiertos, con la mirada en un punto hacia abajo.',
      'Primer paso. Date cuenta de lo que está pasando ahora mismo dentro de ti. No tienes que cambiar nada. ¿Qué pensamientos hay? Solo nótalos, como si los vieras pasar. ¿Qué emoción hay? Lo que haya está bien. ¿Y en el cuerpo? Alguna tensión, algún peso, algo de calor. Nótalo, sin pelearte con eso.',
      'Segundo paso. Ahora junta la atención y llévala a la respiración. Al aire que entra y sale. Puedes sentirla en el abdomen, cómo sube y cómo baja. Si la respiración te incomoda, apoya la atención en tus pies sobre el suelo, o en tus manos.',
      'Inhala, y nota que inhalas. Exhala, y nota que exhalas. Una respiración a la vez. La mente se va a ir a otra parte: es lo que hacen las mentes. Cuando te des cuenta, vuelve con amabilidad. Volver también es la práctica.',
      'Tercer paso. Ahora deja que la atención se abra. Siente la respiración en todo el cuerpo. La postura. La cara. Las manos. Si hay alguna molestia, puedes respirar hacia ella, como haciéndole un poco de espacio. No tienes que quitarla.',
      'Antes de terminar, piensa en lo que viene ahora en tu día. Llévate un poco de esta atención contigo. Puedes volver a esta pausa siempre que la necesites.',
    ],
  },
  {
    clave: 'echar_ancla', grupo: 'meditar', tipo: 'audio',
    titulo: 'Echar el ancla',
    para: 'Cuando una emoción fuerte te arrastra',
    intro: 'La emoción puede seguir ahí. Esta práctica no busca quitarla: te ayuda a tener los pies en el suelo y elegir tu siguiente paso. Se hace con los ojos abiertos, donde estés.',
    archivo: 'meditaciones/02_echar_el_ancla.m4a',
    duracion: 217,
    basado: 'Basada en el ejercicio de echar el ancla de la terapia de aceptación y compromiso (ACT).',
    voz: 'La voz es una voz diseñada con inteligencia artificial.',
    guion: [
      'Esta práctica es para cuando una emoción fuerte te arrastra. La emoción puede seguir ahí. La idea es que, aunque siga, tengas los pies en el suelo. Puedes hacerla con los ojos abiertos, donde estés.',
      'Primero, reconoce lo que hay. En silencio, ponle nombre: estoy notando miedo; estoy notando un pensamiento que dice que no voy a poder. Nota también dónde lo sientes en el cuerpo. No tienes que cambiarlo. Solo reconocer que está.',
      'Ahora, sin dejar de notar eso, empuja tus pies contra el suelo. Endereza un poco la espalda. Junta las yemas de los dedos y presiónalas despacio. Mueve los hombros. Hay una emoción fuerte, y también hay un cuerpo que puedes mover.',
      'Mira a tu alrededor y nombra en silencio cinco cosas que puedes ver. Escucha los sonidos, cerca y lejos. Nota dónde estás y qué estabas haciendo.',
      'Una vuelta más: nota la emoción, sin pelear con ella. Presiona los pies contra el suelo. Mira a tu alrededor. La tormenta puede seguir, y tú tienes los pies en el suelo.',
      'Pregúntate: ¿qué es lo siguiente que quiero hacer, que me importe, aunque sea pequeño? Cuando estés listo o lista, hazlo. Puedes echar el ancla las veces que lo necesites.',
    ],
  },
];

const CUIDADO = 'Si en algún momento te sientes peor, más agitado/a o lejos de tu cuerpo, abre los ojos, mira a tu alrededor y detén el audio. Puedes parar cuando quieras.';
const ARO = 2 * Math.PI * 54;

export const minutos = (s) => `${Math.max(1, Math.round(s / 60))} min`;
const mmss = (s) => {
  const t = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

export function htmlAudio(r, esc) {
  return `
    <div class="medita" id="medita">
      <div class="medita-centro">
        <svg class="medita-aro" viewBox="0 0 120 120" aria-hidden="true">
          <circle class="aro-fondo" cx="60" cy="60" r="54"/>
          <circle class="aro-avance" id="m-aro" cx="60" cy="60" r="54" style="stroke-dasharray:${ARO};stroke-dashoffset:${ARO}"/>
        </svg>
        <button class="medita-boton" id="m-play" type="button" aria-label="Escuchar">${icono('play')}</button>
      </div>
      <p class="medita-tiempo"><span id="m-actual">0:00</span> / ${mmss(r.duracion)}</p>
      <input class="medita-barra" id="m-barra" type="range" min="0" max="${r.duracion}" step="1" value="0"
        aria-label="Avance de la meditación" aria-valuetext="0:00 de ${mmss(r.duracion)}">
      <button class="enlace medita-atras" id="m-atras" type="button">${icono('retroceder')} Volver 15 segundos</button>
      <p class="aviso" id="m-error" role="alert" hidden>No se pudo cargar el audio. Revisa tu conexión e inténtalo otra vez.</p>
      <audio id="m-audio" preload="none" src="${esc(r.archivo)}"></audio>
    </div>
    <div class="tarjeta destacada medita-fin" id="m-fin" hidden>
      <p>Terminaste. Tómate un momento antes de seguir con tu día.</p>
      <button class="boton secundario" id="m-escribir" type="button">Escribir cómo me fue</button>
    </div>
    <details class="tarjeta medita-texto">
      <summary>Leer el texto</summary>
      ${r.guion.map((p) => `<p>${esc(p)}</p>`).join('')}
    </details>
    <p class="nota">${esc(CUIDADO)}</p>
    <p class="nota">${esc(r.basado)} ${esc(r.voz)}</p>`;
}

// Versión corta para la contención de crisis (chat.js, nivel 1): solo el botón,
// el tiempo y la barra, dentro de una burbuja de Dafne.
export function htmlAudioCompacto(r, esc) {
  return `
    <div class="medita compacta" id="medita">
      <div class="medita-centro">
        <svg class="medita-aro" viewBox="0 0 120 120" aria-hidden="true">
          <circle class="aro-fondo" cx="60" cy="60" r="54"/>
          <circle class="aro-avance" id="m-aro" cx="60" cy="60" r="54" style="stroke-dasharray:${ARO};stroke-dashoffset:${ARO}"/>
        </svg>
        <button class="medita-boton" id="m-play" type="button" aria-label="Escuchar">${icono('play')}</button>
      </div>
      <p class="medita-tiempo"><span id="m-actual">0:00</span> / ${mmss(r.duracion)}</p>
      <input class="medita-barra" id="m-barra" type="range" min="0" max="${r.duracion}" step="1" value="0"
        aria-label="Avance de la guía" aria-valuetext="0:00 de ${mmss(r.duracion)}">
      <p class="aviso" id="m-error" role="alert" hidden>No se pudo cargar el audio. Revisa tu conexión.</p>
      <audio id="m-audio" preload="none" src="${esc(r.archivo)}"></audio>
    </div>`;
}

export function enlazarAudio(r, { escribir } = {}) {
  const $ = (id) => document.getElementById(id);
  const audio = $('m-audio'); const boton = $('m-play'); const barra = $('m-barra');
  const aro = $('m-aro'); const actual = $('m-actual'); const caja = $('medita');
  if (!audio) return;
  let moviendo = false;
  let buscarAl = null;   // si se mueve la barra antes de que el audio cargue

  const pintarTiempo = (t) => {
    const d = audio.duration && Number.isFinite(audio.duration) ? audio.duration : r.duracion;
    actual.textContent = mmss(t);
    if (!moviendo) barra.value = String(Math.floor(t));
    barra.setAttribute('aria-valuetext', `${mmss(t)} de ${mmss(d)}`);
    aro.style.strokeDashoffset = String(ARO * (1 - Math.min(1, t / d)));
  };
  const pintarEstado = () => {
    const suena = !audio.paused && !audio.ended;
    caja.classList.toggle('sonando', suena);
    boton.innerHTML = icono(suena ? 'pausa' : 'play');
    boton.setAttribute('aria-label', suena ? 'Pausar' : 'Escuchar');
  };

  const fin = $('m-fin');
  boton.addEventListener('click', () => {
    $('m-error').hidden = true;
    if (audio.paused) {
      if (fin) fin.hidden = true;
      if (audio.ended) audio.currentTime = 0;
      audio.play().catch(() => { $('m-error').hidden = false; });
    } else audio.pause();
  });
  audio.addEventListener('play', pintarEstado);
  audio.addEventListener('pause', pintarEstado);
  audio.addEventListener('timeupdate', () => pintarTiempo(audio.currentTime));
  audio.addEventListener('loadedmetadata', () => {
    barra.max = String(Math.floor(audio.duration));
    if (buscarAl !== null) { audio.currentTime = buscarAl; buscarAl = null; }
  });
  audio.addEventListener('ended', () => {
    pintarEstado();
    pintarTiempo(audio.duration);
    if (fin) fin.hidden = false;
  });
  audio.addEventListener('error', () => { $('m-error').hidden = false; pintarEstado(); });

  const ir = (t) => {
    if (audio.readyState >= 1) audio.currentTime = t;
    else { buscarAl = t; pintarTiempo(t); }
  };
  barra.addEventListener('input', () => { moviendo = true; pintarTiempo(Number(barra.value)); });
  barra.addEventListener('change', () => { moviendo = false; ir(Number(barra.value)); });
  $('m-atras')?.addEventListener('click', () => ir(Math.max(0, (buscarAl ?? audio.currentTime) - 15)));
  if (escribir) $('m-escribir')?.addEventListener('click', () => escribir(r.titulo.toLowerCase()));

  // Con la pantalla bloqueada, el teléfono muestra el título y deja pausar.
  if ('mediaSession' in navigator && 'MediaMetadata' in window) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: r.titulo, artist: 'Dafne · EJE',
      artwork: [{ src: 'anillo.png', sizes: '160x160', type: 'image/png' }],
    });
  }
}

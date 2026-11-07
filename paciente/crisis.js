// Kit de crisis (David, 23 oct: "el botón de ayuda no solo tiene que servir
// para llamar a 911… un botón de crisis"). Va debajo de los teléfonos, que
// siguen primero y a un toque: si hay peligro, se llama antes de leer nada.
//
//   · Para atravesar el momento sin empeorarlo: las habilidades de
//     supervivencia a crisis de DBT (Linehan), con palabras propias: STOP,
//     TIP, distraerse (ACCEPTS), calmarse con los sentidos, mejorar el momento
//     (IMPROVE) y pros y contras.
//   · Hablar con tu terapeuta: qué esperar y qué llevar a sesión.
//   · Otros lugares donde pedir ayuda: solo los VERIFICADOS (LINEAS). Un
//     número equivocado en una crisis hace daño: los que falten por confirmar
//     no se muestran.
//
// Nada de lo que se escribe aquí se guarda (los pros y contras tampoco). Los
// textos son BORRADOR de la IA, para que David los revise.
//
// 5 nov (David): las crisis van por niveles (protocolo de crisis, borrador en
// Claude Docs): triaje con el 911 visible; peligro = nivel 3 directo; si no,
// nivel 1 (contención breve de Dafne), nivel 2 (una persona: EJE en su
// horario) y nivel 3 (ECU 911). Aquí viven el teléfono de EJE, su horario y
// los textos de los niveles 2 y 3; el guion está en chat.js.

import { icono } from './ui.js';

// Teléfono de EJE: lunes a viernes de 8:00 a 20:00 y sábados de 9:00 a 18:00,
// hora de Ecuador. Fuera de ese horario Dafne no lo ofrece como si alguien
// fuera a contestar: dice cuándo abre.
export const EJE = {
  tel: '+593984635054', mostrar: '098 463 5054',
  horario: { 1: [8, 20], 2: [8, 20], 3: [8, 20], 4: [8, 20], 5: [8, 20], 6: [9, 18] },   // 0 = domingo
};
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function enEcuador(fecha) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Guayaquil', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  }).formatToParts(fecha).map((x) => [x.type, x.value]));
  return { dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), hora: (Number(p.hour) % 24) + Number(p.minute) / 60 };
}

export function ejeAbierto(fecha = new Date()) {
  const { dia, hora } = enEcuador(fecha);
  const h = EJE.horario[dia];
  return !!h && hora >= h[0] && hora < h[1];
}

// "hoy a las 8:00", "mañana a las 9:00" o "el lunes a las 8:00".
export function proximaApertura(fecha = new Date()) {
  const { dia, hora } = enEcuador(fecha);
  for (let k = 0; k < 8; k += 1) {
    const d = (dia + k) % 7;
    const h = EJE.horario[d];
    if (!h || (k === 0 && hora >= h[0])) continue;
    return `${k === 0 ? 'hoy' : k === 1 ? 'mañana' : `el ${DIAS[d]}`} a las ${h[0]}:00`;
  }
  return '';
}

export const botonEJE = () => `<a class="boton" href="tel:${EJE.tel}">${icono('telefono')} Llamar a EJE · ${EJE.mostrar}</a>`;

// Nivel 2: hablar con una persona. Con EJE abierto, su teléfono; cerrado,
// cuándo abre y las líneas que pueden escuchar. Siempre, alguien de confianza.
export function htmlNivel2(esc) {
  const lineas = LINEAS.filter((l) => l.verificada && l.tel !== '911' && l.tel !== EJE.tel);
  return ejeAbierto()
    ? `<p>A veces hace falta hablar con alguien. Si quieres, puedes llamar ahora a EJE.</p>${botonEJE()}
       <p>¿Hay alguien de confianza a quien puedas llamar o pedirle que venga?</p>`
    : `<p>A veces hace falta hablar con alguien. EJE está cerrado ahora; abre ${esc(proximaApertura())}. Estas líneas pueden escucharte:</p>
       ${lineas.map((l) => `<a class="boton secundario" href="tel:${l.tel}">${icono('telefono')} ${esc(l.nombre)}</a>`).join('')}
       <p>¿Hay alguien de confianza a quien puedas llamar o pedirle que venga?</p>`;
}

// Nivel 3: el 911 primero y en grande. Sin preguntas ni ejercicios.
export function htmlNivel3() {
  return `<p><strong>Ahora lo más importante es que estés a salvo.</strong> Llama al ECU 911: atiende las 24 horas.</p>
    <a class="boton boton-urgente" href="tel:911">${icono('telefono')} Llamar al ECU 911</a>
    <p>Si puedes, aleja lo que podría hacerte daño y busca a alguien que se quede contigo.</p>
    <p>También puedes ir a la emergencia del hospital más cercano.</p>
    ${ejeAbierto() ? botonEJE() : ''}`;
}

// Líneas de ayuda. `verificada: false` = no se muestra hasta que David confirme
// número y horario. Fuentes de la búsqueda del 23 oct en el comentario.
export const LINEAS = [
  { nombre: 'ECU 911', detalle: 'Emergencias, las 24 horas.', tel: '911', verificada: true },
  { nombre: 'EJE', detalle: '098 463 5054. Lunes a viernes de 8:00 a 20:00, sábados de 9:00 a 18:00.', tel: '+593984635054', verificada: true },
  { nombre: 'Línea 171, opción 6', detalle: 'Apoyo psicológico gratuito del Ministerio de Salud.', tel: '171', verificada: true,
    // El horario no está claro: el MSP publicó de 7:00 a 20:00; un informe de
    // la ONU dice 24 horas. David lo confirma y se agrega aquí.
    horario: '' },
  // Confirmadas por David el 23 oct.
  { nombre: 'Salud mental del Municipio de Quito', detalle: '101, opción 9. Lunes a viernes, de 7:00 a 19:00.', tel: '101', verificada: true },
  { nombre: 'Teléfono de la Esperanza (Quito)', detalle: '02 600 0477. Crisis emocional, gratuito y anónimo.', tel: '026000477', verificada: true },
  { nombre: 'Anima EC', detalle: '099 719 6911. Escucha por teléfono y WhatsApp.', tel: '+593997196911', whatsapp: '593997196911', verificada: true },
];

const HABILIDADES = [
  { clave: 'stop', titulo: 'STOP: frena antes de actuar', para: 'Cuando el impulso te empuja a hacer algo de lo que te puedes arrepentir',
    cuerpo: `<ol class="ficha-pasos">
      <li><strong>Para</strong><span>No reacciones todavía. Quédate quieto/a un momento, aunque sea difícil.</span></li>
      <li><strong>Toma distancia</strong><span>Da un paso atrás, literal o en tu mente. Respira una vez, lento.</span></li>
      <li><strong>Observa</strong><span>¿Qué está pasando afuera? ¿Qué pasa adentro: en el cuerpo, en los pensamientos?</span></li>
      <li><strong>Procede con calma</strong><span>Pregúntate qué quieres que pase después, y qué te ayudaría de verdad a eso.</span></li>
    </ol>` },
  { clave: 'tip', titulo: 'TIP: baja la intensidad del cuerpo', para: 'Cuando la emoción está tan alta que no puedes pensar',
    cuerpo: `<ol class="ficha-pasos">
      <li><strong>Temperatura</strong><span>Agua fría en la cara o hielo en las manos unos segundos.</span></li>
      <li><strong>Ejercicio intenso</strong><span>Uno o dos minutos: saltos, sentadillas, correr en el sitio.</span></li>
      <li><strong>Respiración pausada</strong><span>Exhala más largo de lo que inhalas.</span></li>
      <li><strong>Relajación</strong><span>Tensa un grupo de músculos y suéltalo.</span></li>
    </ol>
    <div class="acciones"><button class="boton secundario" type="button" data-recurso="respiracion">Respirar con el círculo</button>
      <button class="boton secundario" type="button" data-recurso="relajacion">Relajación guiada</button></div>` },
  { clave: 'distraer', titulo: 'Distráete un rato', para: 'Para dejar pasar la ola hasta que puedas pensar',
    cuerpo: `<p>Distraerse no es huir: es darle tiempo a la ola para que baje. Elige una:</p>
    <ul class="lista-chat">
      <li><strong>Haz algo:</strong> ordena un cajón, lava los platos, sal a caminar.</li>
      <li><strong>Haz algo por alguien:</strong> un mensaje amable, ayudar en casa.</li>
      <li><strong>Recuerda que ya pudiste:</strong> piensa en otro momento difícil que atravesaste.</li>
      <li><strong>Busca otra emoción:</strong> un video que te haga reír, una canción que te dé fuerza.</li>
      <li><strong>Ocupa la mente:</strong> cuenta hacia atrás de 7 en 7 desde 100, nombra animales de la A a la Z.</li>
      <li><strong>Siente algo fuerte:</strong> hielo en la mano, una ducha fría, algo ácido o picante.</li>
    </ul>` },
  { clave: 'sentidos', titulo: 'Cálmate con los cinco sentidos', para: 'Para tratarte con suavidad mientras pasa',
    cuerpo: `<ul class="lista-chat">
      <li><strong>Vista:</strong> mira el cielo, una foto querida, una vela.</li>
      <li><strong>Oído:</strong> música tranquila, sonidos de lluvia, una voz que te calma.</li>
      <li><strong>Olfato:</strong> café, una crema, una prenda con un olor querido.</li>
      <li><strong>Gusto:</strong> una bebida caliente, despacio; algo que te guste mucho.</li>
      <li><strong>Tacto:</strong> una cobija suave, una ducha tibia, acariciar a tu mascota.</li>
    </ul>
    <div class="acciones"><button class="boton secundario" type="button" data-recurso="anclaje">Anclaje 5-4-3-2-1</button></div>` },
  { clave: 'mejorar', titulo: 'Mejora el momento', para: 'Para hacer este momento un poco más llevadero',
    cuerpo: `<ul class="lista-chat">
      <li><strong>Imagina</strong> un lugar donde te sientes a salvo.</li>
      <li><strong>Busca un sentido:</strong> ¿para qué o por quién vale la pena atravesar esto?</li>
      <li><strong>Conéctate</strong> con lo que te da fuerza: una oración, la naturaleza, alguien que te quiere.</li>
      <li><strong>Haz una sola cosa a la vez,</strong> con toda tu atención.</li>
      <li><strong>Tómate unas vacaciones breves:</strong> cinco minutos de pausa, sin culpa.</li>
      <li><strong>Date ánimo:</strong> «Ya pasé por momentos difíciles», «Esto no va a durar para siempre».</li>
    </ul>
    <div class="acciones"><button class="boton secundario" type="button" data-recurso="lugar">Un lugar que te calma</button></div>` },
  { clave: 'pros', titulo: 'Pros y contras', para: 'Cuando dudas entre seguir el impulso o resistirlo',
    cuerpo: `<p>Escríbelo rápido, sin pensarlo mucho. No se guarda.</p>
    <div class="pros-contras">
      <div><p class="sub">Si sigo el impulso</p>
        <label>A favor<textarea rows="2" data-pc></textarea></label><label>En contra<textarea rows="2" data-pc></textarea></label></div>
      <div><p class="sub">Si lo resisto</p>
        <label>A favor<textarea rows="2" data-pc></textarea></label><label>En contra<textarea rows="2" data-pc></textarea></label></div>
    </div>
    <p class="suave">Mira sobre todo lo que pasa a largo plazo. ¿Qué te diría tu yo de mañana?</p>` },
];

export function htmlKitCrisis(esc, { proxima, fechaSesion, terapeuta }) {
  const lineas = LINEAS.filter((l) => l.verificada);
  return `
    <section class="kit-crisis" aria-labelledby="kit-titulo">
      <h2 class="subtitulo" id="kit-titulo">Para atravesar el momento sin empeorarlo</h2>
      <p class="suave">Si no estás en peligro inmediato, elige una. Puedes probar varias.</p>
      ${HABILIDADES.map((h) => `
        <details class="kit" data-kit="${h.clave}">
          <summary><strong>${esc(h.titulo)}</strong><span>${esc(h.para)}</span></summary>
          <div class="kit-cuerpo">${h.cuerpo}</div>
        </details>`).join('')}

      <h2 class="subtitulo">Hablar con tu terapeuta</h2>
      <div class="tarjeta">
        <p>${esc(terapeuta || 'Tu terapeuta')} no ve la app en tiempo real. Si estás en peligro, llama al 911.</p>
        <p>Si acordaron una forma de contactarse en una urgencia, úsala. También puedes llamar a EJE en su horario: ${ejeAbierto() ? 'ahora está abierto.' : `abre ${esc(proximaApertura())}.`}</p>
        ${ejeAbierto() ? botonEJE() : ''}
        <p>Cuando pase, llévalo a sesión${proxima ? ` (la próxima es el ${esc(fechaSesion(proxima))})` : ''}. Ayuda anotar ahora qué pasó, qué sentiste, qué te ayudó y qué no.</p>
        <button class="boton secundario" type="button" id="kit-escribir">Anotar lo que pasó en mi diario</button>
        <p class="nota">Si todavía no tienes un plan de crisis, pídele a tu terapeuta que lo armen juntos.</p>
      </div>

      <h2 class="subtitulo">Otros lugares donde pedir ayuda</h2>
      <ul class="lineas">
        ${lineas.map((l) => `<li><a href="tel:${l.tel}"><span class="linea-nombre">${esc(l.nombre)}</span><span class="suave">${esc(l.detalle)}${l.horario ? ' ' + esc(l.horario) : ''}</span></a>
          ${l.whatsapp ? `<a class="linea-whatsapp" href="https://wa.me/${l.whatsapp}" target="_blank" rel="noopener">Escribir por WhatsApp</a>` : ''}</li>`).join('')}
        <li><div><span class="linea-nombre">La emergencia del hospital más cercano</span><span class="suave">Si puedes llegar acompañado/a, mejor.</span></div></li>
      </ul>
    </section>`;
}

export function enlazarKitCrisis({ abrirRecurso, escribir }) {
  document.querySelectorAll('.kit-crisis [data-recurso]').forEach((b) =>
    b.addEventListener('click', () => abrirRecurso(b.dataset.recurso)));
  document.getElementById('kit-escribir')?.addEventListener('click', () => escribir('lo que pasó en mi crisis'));
  // Una sola habilidad abierta a la vez: menos que leer en un mal momento.
  document.querySelectorAll('.kit').forEach((d) => d.addEventListener('toggle', () => {
    if (d.open) document.querySelectorAll('.kit').forEach((o) => { if (o !== d) o.open = false; });
  }));
}

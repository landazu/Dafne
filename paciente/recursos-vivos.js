// Recursos que se usan, no solo se leen (David, 22 oct: "cosas que sean
// autoexplicativas"): la rueda de emociones, las hojas en el río, la
// respiración de ritmo tranquilizador y los ejercicios guiados de CFT. Y las
// ilustraciones de las metáforas de ACT.
//
// Nada de lo que el paciente toca o escribe aquí se guarda: para registrar,
// el diario (cada recurso ofrece "Escribir sobre esto en mi diario").
//
// Los textos son BORRADOR de la IA, escritos con palabras propias a partir de
// ejercicios clásicos de ACT y CFT: David los revisa antes de lanzar.

// ── Rueda de emociones ──────────────────────────────────────────────────────
// Ocho familias, de las agradables a las difíciles, cada una con palabras más
// precisas, lo que suele decirte y lo que suele necesitar (la emoción como
// mensaje, no como problema).

export const EMOCIONES = [
  { clave: 'alegria', nombre: 'Alegría', palabras: ['Contento/a', 'Entusiasmo', 'Orgullo', 'Gratitud', 'Esperanza'],
    dice: 'Algo que te importa va bien.', necesita: 'Saborearlo sin apuro y, si quieres, compartirlo.' },
  { clave: 'calma', nombre: 'Calma', palabras: ['Paz', 'Alivio', 'Ternura', 'Confianza', 'Satisfacción'],
    dice: 'En este momento estás a salvo.', necesita: 'Quedarte un rato ahí, notando cómo se siente.' },
  { clave: 'sorpresa', nombre: 'Sorpresa', palabras: ['Asombro', 'Desconcierto', 'Curiosidad', 'Sobresalto'],
    dice: 'Pasó algo que no esperabas.', necesita: 'Un momento para entender qué pasó antes de reaccionar.' },
  { clave: 'miedo', nombre: 'Miedo', palabras: ['Ansiedad', 'Preocupación', 'Inseguridad', 'Nervios', 'Pánico'],
    dice: 'Algo podría ser un peligro.', necesita: 'Sentirte a salvo, y revisar si el peligro es real y qué está en tus manos.' },
  { clave: 'enojo', nombre: 'Enojo', palabras: ['Frustración', 'Irritación', 'Rabia', 'Resentimiento', 'Impotencia'],
    dice: 'Algo te parece injusto, o alguien cruzó un límite.', necesita: 'Poner un límite o pedir algo, sin dañar ni dañarte.' },
  { clave: 'rechazo', nombre: 'Rechazo', palabras: ['Asco', 'Desagrado', 'Desprecio', 'Aversión'],
    dice: 'Algo choca con lo que valoras, o te hace daño.', necesita: 'Distancia de lo que te daña, y revisar si el rechazo encaja con los hechos.' },
  { clave: 'tristeza', nombre: 'Tristeza', palabras: ['Pena', 'Soledad', 'Decepción', 'Nostalgia', 'Desánimo'],
    dice: 'Perdiste o extrañas algo que te importa.', necesita: 'Consuelo, compañía y tiempo.' },
  { clave: 'verguenza', nombre: 'Vergüenza', palabras: ['Culpa', 'Humillación', 'Timidez', 'Sentirme expuesto/a'],
    dice: 'Temes que te vean mal, o sientes que hiciste algo contra tus valores.', necesita: 'Reparar si hace falta, y tratarte como tratarías a alguien que quieres.' },
];

const R_FUERA = 100;
const R_DENTRO = 36;
const punto = (r, grados) => {
  const a = ((grados - 90) * Math.PI) / 180;
  return [r * Math.cos(a), r * Math.sin(a)];
};

function sector(i, n) {
  const a0 = (i * 360) / n; const a1 = ((i + 1) * 360) / n;
  const [x0, y0] = punto(R_FUERA, a0); const [x1, y1] = punto(R_FUERA, a1);
  const [x2, y2] = punto(R_DENTRO, a1); const [x3, y3] = punto(R_DENTRO, a0);
  const f = (v) => v.toFixed(2);
  return `M ${f(x0)} ${f(y0)} A ${R_FUERA} ${R_FUERA} 0 0 1 ${f(x1)} ${f(y1)} L ${f(x2)} ${f(y2)} A ${R_DENTRO} ${R_DENTRO} 0 0 0 ${f(x3)} ${f(y3)} Z`;
}

export function htmlRueda(esc) {
  const n = EMOCIONES.length;
  return `
    <div class="rueda" style="--giro: 0deg">
      <svg viewBox="-104 -104 208 208" role="group" aria-label="Rueda de emociones">
        <g class="rueda-giro">
          ${EMOCIONES.map((e, i) => {
            const [x, y] = punto((R_FUERA + R_DENTRO) / 2, ((i + 0.5) * 360) / n);
            return `<g class="rueda-sector e-${e.clave}" data-emocion="${i}" role="button" tabindex="0" aria-label="${esc(e.nombre)}">
              <path d="${sector(i, n)}"/>
              <text class="rueda-etq" x="${x.toFixed(2)}" y="${y.toFixed(2)}" text-anchor="middle" dominant-baseline="central">${esc(e.nombre)}</text>
            </g>`;
          }).join('')}
        </g>
        <circle r="${R_DENTRO - 3}" class="rueda-centro"/>
        <text class="rueda-centro-texto" id="rueda-centro" text-anchor="middle" dominant-baseline="central">¿Qué sientes?</text>
      </svg>
    </div>
    <div id="rueda-detalle" class="tarjeta detalle-emocion" aria-live="polite">
      <p class="suave">Toca una emoción de la rueda.</p>
    </div>`;
}

export function enlazarRueda(esc, escribir) {
  const rueda = document.querySelector('.rueda');
  const centro = document.getElementById('rueda-centro');
  const detalle = document.getElementById('rueda-detalle');
  let giro = 0;
  const elegir = (i) => {
    const e = EMOCIONES[i];
    // Gira por el camino corto hasta dejar la emoción arriba.
    const objetivo = -((i + 0.5) * 360) / EMOCIONES.length;
    let delta = (objetivo - giro) % 360;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    giro += delta;
    rueda.style.setProperty('--giro', `${giro}deg`);
    rueda.querySelectorAll('[data-emocion]').forEach((s) => s.classList.toggle('elegido', s.dataset.emocion === String(i)));
    rueda.classList.add('con-eleccion');
    centro.textContent = e.nombre;
    let palabra = e.nombre;
    detalle.className = `tarjeta detalle-emocion e-${e.clave}`;
    detalle.innerHTML = `
      <h2>${esc(e.nombre)}</h2>
      <p class="sub">¿Alguna de estas palabras lo dice mejor?</p>
      <div class="chips" data-unico="true">${e.palabras.map((p) => `<button type="button" aria-pressed="false">${esc(p)}</button>`).join('')}</div>
      <p class="sub">Qué suele decirte</p><p>${esc(e.dice)}</p>
      <p class="sub">Qué suele necesitar</p><p>${esc(e.necesita)}</p>
      <button class="boton secundario" type="button" id="rueda-escribir">Escribir sobre esto en mi diario</button>`;
    detalle.querySelectorAll('.chips button').forEach((b) => b.addEventListener('click', () => {
      const activo = b.getAttribute('aria-pressed') === 'true';
      detalle.querySelectorAll('.chips button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      b.setAttribute('aria-pressed', String(!activo));
      palabra = activo ? e.nombre : b.textContent;
    }));
    document.getElementById('rueda-escribir').addEventListener('click', () => escribir(palabra.toLowerCase()));
  };
  rueda.querySelectorAll('[data-emocion]').forEach((s) => {
    s.addEventListener('click', () => elegir(Number(s.dataset.emocion)));
    s.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir(Number(s.dataset.emocion)); } });
  });
}

// ── Hojas en el río ─────────────────────────────────────────────────────────
// El paciente escribe un pensamiento, lo pone en una hoja y la mira irse. Lo
// escrito no se guarda en ningún lado: se borra del campo al soltarlo.

export function htmlHojas() {
  return `
    <div class="rio" id="rio" aria-hidden="true"><div class="rio-agua"></div></div>
    <label for="hoja-texto" class="sub">Escribe un pensamiento y suéltalo</label>
    <div class="fila-hoja">
      <input type="text" id="hoja-texto" maxlength="80" placeholder="Por ejemplo: «no voy a poder»" autocomplete="off">
      <button class="boton pequeno" type="button" id="hoja-soltar">Soltar</button>
    </div>
    <p class="nota">Lo que escribes aquí no se guarda: se va con la hoja.</p>`;
}

export function enlazarHojas() {
  const rio = document.getElementById('rio');
  const campo = document.getElementById('hoja-texto');
  const soltar = (texto) => {
    const hoja = document.createElement('div');
    hoja.className = 'hoja' + (texto ? ' con-texto' : '');
    hoja.style.setProperty('--y', `${12 + Math.random() * 60}%`);
    hoja.style.setProperty('--dur', `${texto ? 13 + Math.random() * 4 : 10 + Math.random() * 6}s`);
    hoja.textContent = texto || '';
    hoja.addEventListener('animationend', () => hoja.remove());
    rio.appendChild(hoja);
  };
  const enviar = () => {
    const t = campo.value.trim();
    if (!t) { campo.focus(); return; }
    soltar(t);
    campo.value = '';
  };
  document.getElementById('hoja-soltar').addEventListener('click', enviar);
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); enviar(); } });
  // Hojas sin texto bajan solas: si no vienen palabras, basta con mirarlas.
  soltar(''); setTimeout(() => soltar(''), 3000);
  const reloj = setInterval(() => {
    if (!document.body.contains(rio)) { clearInterval(reloj); return; }
    if (rio.querySelectorAll('.hoja:not(.con-texto)').length < 3) soltar('');
  }, 4500);
}

// ── Respiración de ritmo tranquilizador (CFT) ───────────────────────────────
// Un círculo que crece al inhalar (5 s) y se encoge al exhalar (6 s): unas 5
// respiraciones y media por minuto, más lento que lo habitual sin forzar.

const INHALA = 5000;
const EXHALA = 6000;

export function htmlRespiracion() {
  return `
    <div class="respiracion">
      <div class="burbuja-aire" id="aire"><span id="aire-texto">Cuando quieras</span></div>
    </div>
    <div class="chips centrado" role="group" aria-label="Cuánto tiempo" data-unico="true">
      <button type="button" data-min="1" aria-pressed="false">1 minuto</button>
      <button type="button" data-min="3" aria-pressed="true">3 minutos</button>
      <button type="button" data-min="5" aria-pressed="false">5 minutos</button>
    </div>
    <button class="boton" type="button" id="aire-empezar">Empezar</button>
    <p class="nota centrado" id="aire-queda" aria-live="polite"></p>`;
}

export function enlazarRespiracion() {
  const aire = document.getElementById('aire');
  const texto = document.getElementById('aire-texto');
  const boton = document.getElementById('aire-empezar');
  const queda = document.getElementById('aire-queda');
  let minutos = 3; let reloj = null; let fin = 0;
  document.querySelectorAll('[data-min]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-min]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    minutos = Number(b.dataset.min);
  }));
  const parar = (terminado) => {
    clearTimeout(reloj); reloj = null;
    aire.className = 'burbuja-aire';
    texto.textContent = terminado ? 'Listo' : 'Cuando quieras';
    boton.textContent = 'Empezar';
    queda.textContent = terminado ? 'Nota cómo está tu cuerpo ahora. ¿Cambió algo?' : '';
  };
  const ciclo = (inhalar) => {
    if (!document.body.contains(aire)) return;
    if (Date.now() >= fin && inhalar) { parar(true); return; }
    aire.style.transitionDuration = `${inhalar ? INHALA : EXHALA}ms`;
    aire.className = 'burbuja-aire ' + (inhalar ? 'inhala' : 'exhala');
    texto.textContent = inhalar ? 'Inhala…' : 'Exhala…';
    const resta = Math.max(0, Math.ceil((fin - Date.now()) / 60000));
    queda.textContent = resta > 1 ? `Quedan unos ${resta} minutos` : 'Último minuto';
    reloj = setTimeout(() => ciclo(!inhalar), inhalar ? INHALA : EXHALA);
  };
  boton.addEventListener('click', () => {
    if (reloj) { parar(false); return; }
    fin = Date.now() + minutos * 60000;
    boton.textContent = 'Detener';
    ciclo(true);
  });
}

// ── Ejercicio guiado, paso a paso ───────────────────────────────────────────
// Una indicación por pantalla, con un círculo que respira detrás. El paciente
// avanza a su ritmo.

export function htmlGuiada(r, esc) {
  return `
    <div class="guia">
      <div class="guia-fondo" aria-hidden="true"></div>
      <p class="guia-paso" id="guia-paso" aria-live="polite">${esc(r.guia[0])}</p>
    </div>
    <div class="puntos-guia" id="guia-puntos" aria-hidden="true">${r.guia.map((_, i) => `<span class="${i === 0 ? 'actual' : ''}"></span>`).join('')}</div>
    <div class="botones-paso">
      <button class="boton secundario" type="button" id="guia-atras" disabled>Anterior</button>
      <button class="boton" type="button" id="guia-sigue">Siguiente</button>
    </div>
    <div id="guia-final" hidden>
      ${r.cierre ? `<p class="tarjeta destacada">${esc(r.cierre)}</p>` : ''}
      <button class="boton secundario" type="button" id="guia-escribir">Escribir en mi diario cómo me fue</button>
    </div>`;
}

export function enlazarGuiada(r, escribir) {
  let i = 0;
  const paso = document.getElementById('guia-paso');
  const atras = document.getElementById('guia-atras');
  const sigue = document.getElementById('guia-sigue');
  const mostrar = () => {
    paso.classList.remove('cambia'); void paso.offsetWidth; paso.classList.add('cambia');
    paso.textContent = r.guia[i];
    document.querySelectorAll('#guia-puntos span').forEach((s, k) => s.classList.toggle('actual', k <= i));
    atras.disabled = i === 0;
    const ultimo = i === r.guia.length - 1;
    sigue.textContent = ultimo ? 'Terminar' : 'Siguiente';
  };
  atras.addEventListener('click', () => { if (i > 0) { i -= 1; mostrar(); } });
  sigue.addEventListener('click', () => {
    if (i < r.guia.length - 1) { i += 1; mostrar(); return; }
    document.getElementById('guia-final').hidden = false;
    sigue.disabled = true;
    document.getElementById('guia-final').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  document.getElementById('guia-escribir').addEventListener('click', () => escribir(r.titulo.toLowerCase()));
}

// ── Ilustraciones de las metáforas ──────────────────────────────────────────
// Dibujos de línea, con el color del tema y un movimiento lento.

export const ILUSTRACIONES = {
  autobus: `<svg viewBox="0 0 240 110" aria-hidden="true" class="ilustra">
    <path class="ilu-camino" d="M0 96 H240"/>
    <g class="ilu-bus"><rect x="58" y="34" width="120" height="50" rx="10"/><path d="M70 46h20v14H70zM98 46h20v14H98zM126 46h20v14h-20zM154 46h14v22h-14z"/>
    <circle cx="86" cy="86" r="9"/><circle cx="152" cy="86" r="9"/></g>
    <g class="ilu-voces"><text x="74" y="22">¡no puedes!</text><text x="150" y="16">¡gira!</text></g></svg>`,
  arenas: `<svg viewBox="0 0 240 110" aria-hidden="true" class="ilustra">
    <path class="ilu-arena a1" d="M0 70 Q30 62 60 70 T120 70 T180 70 T240 70"/>
    <path class="ilu-arena a2" d="M0 84 Q30 76 60 84 T120 84 T180 84 T240 84"/>
    <g class="ilu-flota"><circle cx="120" cy="54" r="9"/><path d="M92 64 L148 64"/></g></svg>`,
  cielo: `<svg viewBox="0 0 240 110" aria-hidden="true" class="ilustra ilu-cielo">
    <rect x="0" y="0" width="240" height="110" rx="14" class="ilu-fondo-cielo"/>
    <g class="ilu-nube n1"><ellipse cx="50" cy="40" rx="26" ry="12"/><ellipse cx="66" cy="34" rx="16" ry="11"/></g>
    <g class="ilu-nube n2"><ellipse cx="150" cy="70" rx="30" ry="13"/><ellipse cx="168" cy="62" rx="18" ry="12"/></g>
    <circle class="ilu-sol" cx="200" cy="28" r="10"/></svg>`,
  cuerda: `<svg viewBox="0 0 240 110" aria-hidden="true" class="ilustra">
    <path class="ilu-abismo" d="M104 100 V60 M136 100 V60"/>
    <g class="ilu-persona"><circle cx="40" cy="44" r="8"/><path d="M40 52 V76 M40 76 L32 94 M40 76 L48 94 M40 60 L58 64"/></g>
    <path class="ilu-cuerda" d="M58 64 Q120 74 176 62"/>
    <g class="ilu-monstruo"><path d="M186 46 l-4 -12 l10 8 M206 46 l4 -12 l-10 8"/><ellipse cx="196" cy="66" rx="20" ry="22"/><circle cx="189" cy="60" r="2.8"/><circle cx="203" cy="60" r="2.8"/><path class="ilu-boca" d="M189 74 q7 4 14 0"/></g></svg>`,
};

import { ilustracion, dafneTranquila } from './ui.js';

// Recursos que se usan, no solo se leen (David, 22 oct: "cosas que sean
// autoexplicativas"): la rueda de emociones (de Willcox, desde el 23 oct), las hojas en el río, la
// respiración de ritmo tranquilizador y los ejercicios guiados de CFT. Las
// ilustraciones son de David (diseno/ilustraciones-originales), en el estilo
// de Dafne.
//
// Nada de lo que el paciente toca o escribe aquí se guarda: para registrar,
// el diario (cada recurso ofrece "Escribir sobre esto en mi diario").
//
// Los textos son BORRADOR de la IA, escritos con palabras propias a partir de
// ejercicios clásicos de ACT y CFT: David los revisa antes de lanzar.

// ── Rueda de emociones ──────────────────────────────────────────────────────
// Decisión de David (23 oct): la rueda de los sentimientos de Gloria Willcox
// (1982), en la versión en español que él eligió. Tres niveles: en el centro,
// seis emociones básicas; luego, palabras más precisas; y afuera, las más
// precisas de todas. En el dibujo se ven los tres anillos; las palabras de los
// niveles 2 y 3 se eligen abajo (72 palabras no se leen sobre un teléfono).
// Cada familia trae, además, lo que suele decirte y lo que suele necesitar
// (la emoción como mensaje, no como problema): eso es de Dafne, no de Willcox.

export const EMOCIONES = [
  { clave: 'ira', nombre: 'Ira',
    dice: 'Algo te parece injusto, o alguien cruzó un límite.', necesita: 'Poner un límite o pedir algo, sin dañar ni dañarte.',
    ramas: [['Herido', ['Apenado', 'Devastado']], ['Amenazado', ['Atacado', 'Celoso']], ['Lleno de odio', ['Resentido', 'Ultrajado']],
      ['Loco', ['Furioso', 'Rabioso']], ['Agresivo', ['Provocador', 'Hostil']], ['Frustrado', ['Enfurecido', 'Irritado']],
      ['Distante', ['Introvertido', 'Desconfiado']], ['Crítico', ['Escéptico', 'Sarcástico']]] },
  { clave: 'asco', nombre: 'Asco',
    dice: 'Algo choca con lo que valoras, o te hace daño.', necesita: 'Distancia de lo que te daña, y revisar si el rechazo encaja con los hechos.',
    ramas: [['Disconforme', ['Moralista', 'Reacio']], ['Decepcionado', ['Repugnante', 'Revoltoso']],
      ['Horrible', ['Asco', 'Odioso']], ['Abstinencia', ['Aversión', 'Vacilante']]] },
  { clave: 'tristeza', nombre: 'Tristeza',
    dice: 'Perdiste o extrañas algo que te importa.', necesita: 'Consuelo, compañía y tiempo.',
    ramas: [['Culpable', ['Arrepentido', 'Avergonzado']], ['Abandonado', ['Ignorado', 'Victimizado']], ['Desesperado', ['Desvalido', 'Vulnerable']],
      ['Deprimido', ['Melancólico', 'Vacío']], ['Solo', ['Desamparado', 'Aislado']], ['Aburrido', ['Apático', 'Indiferente']]] },
  { clave: 'felicidad', nombre: 'Felicidad',
    dice: 'Algo que te importa va bien.', necesita: 'Saborearlo sin apuro y, si quieres, compartirlo.',
    ramas: [['Optimista', ['Inspirado', 'Abierto']], ['Íntimo', ['Bromista', 'Sensible']], ['Pacífico', ['Esperanzado', 'Cariñoso']],
      ['Poderoso', ['Provocativo', 'Valiente']], ['Aceptado', ['Satisfecho', 'Respetado']], ['Orgulloso', ['Seguro', 'Importante']],
      ['Interesado', ['Curioso', 'Entretenido']], ['Alegre', ['Eufórico', 'Liberado']]] },
  { clave: 'sorpresa', nombre: 'Sorpresa',
    dice: 'Pasó algo que no esperabas.', necesita: 'Un momento para entender qué pasó antes de reaccionar.',
    ramas: [['Entusiasmado', ['Enérgico', 'Entusiasta']], ['Asombrado', ['Impresionado', 'Estupefacto']],
      ['Confundido', ['Perplejo', 'Desilusionado']], ['Sorprendido', ['Abatido', 'Conmocionado']]] },
  { clave: 'miedo', nombre: 'Miedo',
    dice: 'Algo podría ser un peligro.', necesita: 'Sentirte a salvo, y revisar si el peligro es real y qué está en tus manos.',
    ramas: [['Asustado', ['Aterrado', 'Espantado']], ['Ansioso', ['Agobiado', 'Preocupado']], ['Inseguro', ['Insuficiente', 'Inferior']],
      ['Sumiso', ['Inútil', 'Insignificante']], ['Rechazado', ['Marginado', 'Alienado']], ['Humillado', ['Irrespetado', 'Ridiculizado']]] },
];

// Radios de los anillos: centro, básicas, nivel 2 y nivel 3.
const R = [19, 54, 79, 100];
const punto = (r, grados) => {
  const a = ((grados - 90) * Math.PI) / 180;
  return [r * Math.cos(a), r * Math.sin(a)];
};
function anillo(r0, r1, a0, a1) {
  const f = (v) => v.toFixed(2);
  const [x0, y0] = punto(r1, a0); const [x1, y1] = punto(r1, a1);
  const [x2, y2] = punto(r0, a1); const [x3, y3] = punto(r0, a0);
  return `M ${f(x0)} ${f(y0)} A ${r1} ${r1} 0 0 1 ${f(x1)} ${f(y1)} L ${f(x2)} ${f(y2)} A ${r0} ${r0} 0 0 0 ${f(x3)} ${f(y3)} Z`;
}

export function htmlRueda(esc) {
  const paso = 360 / EMOCIONES.length;
  return `
    <div class="rueda" style="--giro: 0deg">
      <svg viewBox="-104 -104 208 208" role="group" aria-label="Rueda de emociones">
        <g class="rueda-giro">
          ${EMOCIONES.map((e, i) => {
            const a0 = i * paso;
            const ancho = paso / e.ramas.length;
            const [x, y] = punto((R[0] + R[1]) / 2 + 2, a0 + paso / 2);
            return `<g class="rueda-familia e-${e.clave}" data-emocion="${i}">
              ${e.ramas.map(([rama, hojas], j) => `
                <path class="anillo-2" data-rama="${j}" d="${anillo(R[1], R[2], a0 + j * ancho, a0 + (j + 1) * ancho)}"><title>${esc(rama)}</title></path>
                ${hojas.map((h, k) => `<path class="anillo-3" data-rama="${j}" data-hoja="${k}" d="${anillo(R[2], R[3], a0 + (j + k / 2) * ancho, a0 + (j + (k + 1) / 2) * ancho)}"><title>${esc(h)}</title></path>`).join('')}`).join('')}
              <g class="rueda-sector" role="button" tabindex="0" aria-label="${esc(e.nombre)}">
                <path class="anillo-1" d="${anillo(R[0], R[1], a0, a0 + paso)}"/>
                <text class="rueda-etq" x="${x.toFixed(2)}" y="${y.toFixed(2)}" text-anchor="middle" dominant-baseline="central">${esc(e.nombre)}</text>
              </g>
            </g>`;
          }).join('')}
        </g>
        <circle r="${R[0] - 2}" class="rueda-centro"/>
        <text class="rueda-centro-texto" id="rueda-centro" text-anchor="middle" dominant-baseline="central">¿Qué sientes?</text>
      </svg>
    </div>
    <div id="rueda-detalle" class="tarjeta detalle-emocion" aria-live="polite">
      <p class="suave">Toca una emoción de la rueda. Las del centro son las básicas; hacia afuera, cada vez más precisas.</p>
    </div>
    <p class="nota">Basada en la rueda de los sentimientos de Gloria Willcox.</p>`;
}

export function enlazarRueda(esc, escribir) {
  const rueda = document.querySelector('.rueda');
  const centro = document.getElementById('rueda-centro');
  const detalle = document.getElementById('rueda-detalle');
  const paso = 360 / EMOCIONES.length;
  let giro = 0;
  // Marca en la rueda lo elegido: la familia, la rama y la hoja.
  const resaltar = (i, j = null, k = null) => {
    rueda.classList.add('con-eleccion');
    rueda.querySelectorAll('[data-emocion]').forEach((g) => g.classList.toggle('elegido', g.dataset.emocion === String(i)));
    rueda.querySelectorAll('.anillo-2, .anillo-3').forEach((p) => p.classList.remove('marcado'));
    const familia = rueda.querySelector(`[data-emocion="${i}"]`);
    if (j !== null) familia.querySelector(`.anillo-2[data-rama="${j}"]`).classList.add('marcado');
    if (k !== null) familia.querySelector(`.anillo-3[data-rama="${j}"][data-hoja="${k}"]`).classList.add('marcado');
  };
  const elegir = (i, j = null, k = null) => {
    const e = EMOCIONES[i];
    // Gira por el camino corto hasta dejar la familia arriba.
    const objetivo = -(i * paso + paso / 2);
    let delta = (objetivo - giro) % 360;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    giro += delta;
    rueda.style.setProperty('--giro', `${giro}deg`);
    centro.textContent = e.nombre;
    detalle.className = `tarjeta detalle-emocion e-${e.clave}`;
    const pintar = () => {
      const ruta = [e.nombre, j !== null && e.ramas[j][0], k !== null && e.ramas[j][1][k]].filter(Boolean);
      detalle.innerHTML = `
        <h2>${esc(e.nombre)}</h2>
        <p class="sub">¿Cuál se parece más a lo que sientes?</p>
        <div class="chips nivel-2">${e.ramas.map(([r], x) => `<button type="button" data-j="${x}" aria-pressed="${x === j}">${esc(r)}</button>`).join('')}</div>
        ${j !== null ? `<p class="sub">¿Y más precisamente?</p>
          <div class="chips nivel-3">${e.ramas[j][1].map((h, y) => `<button type="button" data-k="${y}" aria-pressed="${y === k}">${esc(h)}</button>`).join('')}</div>` : ''}
        ${ruta.length > 1 ? `<p class="ruta-emocion">${ruta.map((r) => `<span>${esc(r)}</span>`).join('<span class="flecha" aria-hidden="true">›</span>')}</p>` : ''}
        <p class="sub">Qué suele decirte</p><p>${esc(e.dice)}</p>
        <p class="sub">Qué suele necesitar</p><p>${esc(e.necesita)}</p>
        <button class="boton secundario" type="button" id="rueda-escribir">Escribir sobre esto en mi diario</button>`;
      detalle.querySelectorAll('[data-j]').forEach((b) => b.addEventListener('click', () => {
        const x = Number(b.dataset.j);
        j = j === x ? null : x; k = null; resaltar(i, j, k); pintar();
      }));
      detalle.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => {
        const y = Number(b.dataset.k);
        k = k === y ? null : y; resaltar(i, j, k); pintar();
      }));
      document.getElementById('rueda-escribir').addEventListener('click', () => escribir(ruta[ruta.length - 1].toLowerCase()));
    };
    resaltar(i, j, k);
    pintar();
  };
  rueda.querySelectorAll('[data-emocion]').forEach((g) => {
    const i = Number(g.dataset.emocion);
    const sector = g.querySelector('.rueda-sector');
    sector.addEventListener('click', () => elegir(i));
    sector.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir(i); } });
    // Tocar un anillo de afuera elige directo esa palabra.
    g.querySelectorAll('.anillo-2, .anillo-3').forEach((p) => p.addEventListener('click', () =>
      elegir(i, Number(p.dataset.rama), p.dataset.hoja !== undefined ? Number(p.dataset.hoja) : null)));
  });
}

// ── Hojas en el río ─────────────────────────────────────────────────────────
// El paciente escribe un pensamiento, lo pone en una hoja y la mira irse. Lo
// escrito no se guarda en ningún lado: se borra del campo al soltarlo.

export function htmlHojas() {
  return `
    <div class="rio" id="rio" aria-hidden="true">${ilustracion('hojas-rio', 1216, 684)}<div class="rio-agua"></div></div>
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
      <div class="burbuja-aire" id="aire">${dafneTranquila('cara-aire')}</div>
      <p class="aire-texto" id="aire-texto" aria-live="polite">Cuando quieras</p>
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
    ${r.dibujo ? `<div class="dibujo-recurso">${ilustracion(r.dibujo)}</div>` : ''}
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

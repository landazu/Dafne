// Prácticas interactivas (David, 22 oct: "me encantó la rueda de las
// emociones, podríamos hacer más cosas"). Temas clásicos, con palabras
// propias, hechos para tocarse en el teléfono: el mapa del cuerpo, la
// respiración cuadrada, el anclaje 5-4-3-2-1 paso a paso, la relajación
// muscular progresiva, la pausa de autocompasión, el menú de autocuidado, la
// brújula de valores y la higiene del sueño.
//
// Igual que en recursos-vivos.js: nada de lo que el paciente toca aquí se
// guarda. Para registrar, el diario. Los textos son BORRADOR de la IA para que
// David los revise. Los dibujos son vectoriales y provisionales: David puede
// reemplazarlos por ilustraciones (diseno/prompts-ilustraciones.md, sección 6).

import { icono } from './ui.js';

const vivo = (el) => el && document.body.contains(el);
const azar = (lista) => lista[Math.floor(Math.random() * lista.length)];

// ── El cuerpo (lo usan el mapa del cuerpo y la relajación) ──────────────────
// Una silueta redonda y amable, del estilo de Dafne. Cada zona se puede tocar.

export const ZONAS = [
  { clave: 'cabeza', nombre: 'la cabeza y la cara' },
  { clave: 'garganta', nombre: 'la garganta' },
  { clave: 'hombros', nombre: 'los hombros y la nuca' },
  { clave: 'pecho', nombre: 'el pecho' },
  { clave: 'estomago', nombre: 'el estómago' },
  { clave: 'brazos', nombre: 'los brazos y las manos' },
  { clave: 'piernas', nombre: 'las piernas y los pies' },
];

const FORMAS = {
  cabeza: '<ellipse cx="100" cy="44" rx="31" ry="30"/>',
  garganta: '<rect x="88" y="73" width="24" height="16" rx="7"/>',
  hombros: '<path d="M58 106 Q60 90 82 88 H118 Q140 90 142 106 Z"/>',
  pecho: '<path d="M60 108 H140 Q142 132 138 152 H62 Q58 132 60 108 Z"/>',
  estomago: '<path d="M62 154 H138 Q138 180 130 198 H70 Q62 180 62 154 Z"/>',
  brazos: '<path d="M54 104 Q38 108 36 140 L34 196 Q34 210 46 210 Q56 210 56 198 L58 150 Z"/><path d="M146 104 Q162 108 164 140 L166 196 Q166 210 154 210 Q144 210 144 198 L142 150 Z"/>',
  piernas: '<path d="M70 200 H98 L96 278 Q96 290 84 290 Q72 290 72 278 Z"/><path d="M102 200 H130 L128 278 Q128 290 116 290 Q104 290 104 278 Z"/>',
};

export function cuerpoSVG(esc, { tocable = true } = {}) {
  return `<svg class="cuerpo" viewBox="20 6 160 290" role="group" aria-label="Tu cuerpo">
    ${ZONAS.map((z) => `<g class="zona" data-zona="${z.clave}" ${tocable ? `role="button" tabindex="0" aria-label="${esc(z.nombre)}"` : ''}>${FORMAS[z.clave]}</g>`).join('')}
    <g class="cuerpo-cara" aria-hidden="true"><path d="M88 46 q4 3 8 0 M104 46 q4 3 8 0"/><ellipse cx="86" cy="54" rx="5" ry="3"/><ellipse cx="114" cy="54" rx="5" ry="3"/></g>
  </svg>`;
}

// ── 1. Mapa del cuerpo ──────────────────────────────────────────────────────
// Tocar dónde se siente algo y elegir cómo se siente. Cada sensación es de una
// familia (activada, apagada o agradable) y eso pinta la zona. Al final, qué
// emociones suelen sentirse así (como pregunta, nunca como diagnóstico).

const SENSACIONES = [
  { nombre: 'Apretado o tenso', tipo: 'activa' }, { nombre: 'Nudo', tipo: 'activa' },
  { nombre: 'Caliente', tipo: 'activa' }, { nombre: 'Inquieto, con cosquilleo', tipo: 'activa' },
  { nombre: 'Late rápido', tipo: 'activa' }, { nombre: 'Dolor', tipo: 'activa' },
  { nombre: 'Pesado', tipo: 'apagada' }, { nombre: 'Vacío', tipo: 'apagada' },
  { nombre: 'Frío', tipo: 'apagada' }, { nombre: 'Cansado, sin fuerza', tipo: 'apagada' },
  { nombre: 'Tibio, agradable', tipo: 'agradable' }, { nombre: 'Ligero, suelto', tipo: 'agradable' },
];

// Lo que suele sentirse así. Primero lo específico de la zona, luego lo general.
const PISTAS = {
  'pecho:activa': ['miedo', 'ansiedad', 'enojo'], 'pecho:apagada': ['tristeza', 'soledad'],
  'garganta:activa': ['tristeza contenida', 'algo que no dijiste', 'miedo'],
  'estomago:activa': ['nervios', 'miedo', 'preocupación'], 'estomago:apagada': ['tristeza', 'desánimo'],
  'hombros:activa': ['estrés', 'enojo', 'carga'], 'cabeza:activa': ['enojo', 'vergüenza', 'preocupación'],
  'brazos:activa': ['enojo', 'impaciencia'], 'piernas:activa': ['ganas de escapar', 'inquietud'],
  'piernas:apagada': ['cansancio', 'desánimo'],
  activa: ['miedo', 'enojo', 'nervios'], apagada: ['tristeza', 'cansancio', 'desánimo'], agradable: ['calma', 'alegría', 'ternura'],
};

const AYUDA = {
  activa: { texto: 'Cuando el cuerpo está activado, ayuda bajarle el ritmo: respirar más lento, soltar los músculos, agua fría.', recursos: ['respiracion', 'cuadrada', 'relajacion'] },
  apagada: { texto: 'Cuando el cuerpo está apagado, ayuda moverlo un poco y buscar calor o compañía, sin exigirte.', recursos: ['autocuidado', 'pausa'] },
  agradable: { texto: 'Cuando algo se siente bien, vale la pena quedarse un momento ahí y notarlo.', recursos: [] },
};

export function htmlCuerpo(esc) {
  return `
    <div class="mapa-cuerpo">
      ${cuerpoSVG(esc)}
      <div class="leyenda-cuerpo" aria-hidden="true">
        <span><i class="activa"></i>Activado</span><span><i class="apagada"></i>Apagado</span><span><i class="agradable"></i>Agradable</span>
      </div>
    </div>
    <div id="cuerpo-zona" class="tarjeta" aria-live="polite"><p class="suave">Toca una parte del cuerpo donde notes algo.</p></div>
    <div id="cuerpo-resumen" hidden></div>`;
}

export function enlazarCuerpo(esc, { abrirRecurso, escribir, titulos }) {
  const marcas = {};   // zona → Set de sensaciones
  const panel = document.getElementById('cuerpo-zona');
  const resumen = document.getElementById('cuerpo-resumen');
  const tipoDe = (n) => SENSACIONES.find((s) => s.nombre === n)?.tipo;
  const tipoZona = (z) => {
    const tipos = [...(marcas[z] || [])].map(tipoDe);
    return ['activa', 'apagada', 'agradable'].find((t) => tipos.includes(t)) || '';
  };
  const pintarZonas = (elegida) => document.querySelectorAll('.cuerpo [data-zona]').forEach((g) => {
    g.dataset.tipo = tipoZona(g.dataset.zona);
    g.classList.toggle('elegida', g.dataset.zona === elegida);
  });
  const pintarResumen = () => {
    const zonas = ZONAS.filter((z) => marcas[z.clave]?.size);
    resumen.hidden = !zonas.length;
    if (!zonas.length) return;
    const pistas = new Set(); const tipos = new Set();
    zonas.forEach((z) => [...marcas[z.clave]].forEach((s) => {
      const t = tipoDe(s); tipos.add(t);
      (PISTAS[`${z.clave}:${t}`] || PISTAS[t]).forEach((p) => pistas.add(p));
    }));
    const principal = ['activa', 'apagada', 'agradable'].find((t) => tipos.has(t));
    const ayuda = AYUDA[principal];
    resumen.innerHTML = `
      <section class="tarjeta destacada">
        <h2>Lo que nota tu cuerpo</h2>
        <ul class="lista-chat">${zonas.map((z) => `<li>En ${esc(z.nombre)}: ${esc([...marcas[z.clave]].join(', ').toLowerCase())}.</li>`).join('')}</ul>
        <p class="sub">Así suelen sentirse a veces</p>
        <p>${esc([...pistas].slice(0, 5).join(', '))}. ¿Alguna se parece a lo tuyo? Solo tú lo sabes.</p>
        <p class="suave">${esc(ayuda.texto)}</p>
        <div class="acciones">
          <button class="boton secundario" type="button" data-abrir="rueda">Buscar el nombre en la rueda de emociones</button>
          ${ayuda.recursos.map((c) => `<button class="boton secundario" type="button" data-abrir="${c}">${esc(titulos[c])}</button>`).join('')}
          <button class="boton secundario" type="button" id="cuerpo-escribir">Escribir sobre esto en mi diario</button>
        </div>
      </section>`;
    resumen.querySelectorAll('[data-abrir]').forEach((b) => b.addEventListener('click', () => abrirRecurso(b.dataset.abrir)));
    document.getElementById('cuerpo-escribir').addEventListener('click', () => escribir('lo que siento en el cuerpo'));
  };
  const elegir = (clave) => {
    const z = ZONAS.find((x) => x.clave === clave);
    const actuales = marcas[clave] || new Set();
    pintarZonas(clave);
    panel.innerHTML = `
      <p class="sub">¿Qué notas en ${esc(z.nombre)}?</p>
      <div class="chips">${SENSACIONES.map((s) => `<button type="button" class="sensacion ${s.tipo}" aria-pressed="${actuales.has(s.nombre)}">${esc(s.nombre)}</button>`).join('')}</div>
      <p class="nota">Puedes marcar más de una, y tocar otras partes del cuerpo.</p>`;
    panel.querySelectorAll('.chips button').forEach((b) => b.addEventListener('click', () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      marcas[clave] = marcas[clave] || new Set();
      marcas[clave][on ? 'add' : 'delete'](b.textContent);
      pintarZonas(clave);
      pintarResumen();
    }));
  };
  document.querySelectorAll('.cuerpo [data-zona]').forEach((g) => {
    g.addEventListener('click', () => elegir(g.dataset.zona));
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(g.dataset.zona); } });
  });
}

// ── 2. Respiración cuadrada ─────────────────────────────────────────────────
// Un punto recorre los cuatro lados: inhala, sostén, exhala, sostén. Cada lado,
// 4 segundos (o 3, la versión suave).

const LADOS = ['Inhala', 'Sostén', 'Exhala', 'Sostén'];

export function htmlCuadrada() {
  return `
    <div class="cuadrada">
      <svg viewBox="0 0 220 220" aria-hidden="true">
        <rect class="cuadro" x="30" y="30" width="160" height="160" rx="18"/>
        <path class="lado" data-lado="0" d="M30 190 V30"/><path class="lado" data-lado="1" d="M30 30 H190"/>
        <path class="lado" data-lado="2" d="M190 30 V190"/><path class="lado" data-lado="3" d="M190 190 H30"/>
        <text x="16" y="110" class="etq-lado" transform="rotate(-90 16 110)">inhala</text>
        <text x="110" y="20" class="etq-lado">sostén</text>
        <text x="204" y="110" class="etq-lado" transform="rotate(90 204 110)">exhala</text>
        <text x="110" y="210" class="etq-lado">sostén</text>
        <circle class="punto-aire" id="cuad-punto" cx="30" cy="190" r="9"/>
      </svg>
      <div class="cuadrada-centro"><strong id="cuad-fase">Cuando quieras</strong><span id="cuad-cuenta"></span></div>
    </div>
    <div class="chips centrado" role="group" aria-label="Ritmo" data-unico="true">
      <button type="button" data-ritmo="4" aria-pressed="true">4 segundos</button>
      <button type="button" data-ritmo="3" aria-pressed="false">Más suave: 3</button>
    </div>
    <button class="boton" type="button" id="cuad-empezar">Empezar</button>
    <p class="nota centrado" id="cuad-nota">Unas 5 vueltas suelen bastar. Si te mareas, vuelve a tu ritmo normal.</p>`;
}

export function enlazarCuadrada() {
  const punto = document.getElementById('cuad-punto');
  const fase = document.getElementById('cuad-fase');
  const cuenta = document.getElementById('cuad-cuenta');
  const boton = document.getElementById('cuad-empezar');
  const nota = document.getElementById('cuad-nota');
  const esquinas = [[30, 190], [30, 30], [190, 30], [190, 190]];
  let ritmo = 4; let inicio = 0; let anim = null; let vueltas = 0;
  document.querySelectorAll('[data-ritmo]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-ritmo]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    ritmo = Number(b.dataset.ritmo);
  }));
  const parar = (texto = 'Cuando quieras') => {
    cancelAnimationFrame(anim); anim = null;
    fase.textContent = texto; cuenta.textContent = '';
    boton.textContent = 'Empezar';
    punto.setAttribute('cx', 30); punto.setAttribute('cy', 190);
    document.querySelectorAll('.cuadrada .lado').forEach((l) => l.classList.remove('activo'));
  };
  const paso = (ahora) => {
    if (!vivo(punto)) return;
    const t = (ahora - inicio) / 1000;
    const lado = Math.floor(t / ritmo) % 4;
    const v = Math.floor(t / (ritmo * 4));
    if (v >= 5 && v !== vueltas) { parar('Listo'); nota.textContent = 'Nota cómo está tu cuerpo ahora.'; return; }
    vueltas = v;
    const p = (t % ritmo) / ritmo;
    const [x0, y0] = esquinas[lado]; const [x1, y1] = esquinas[(lado + 1) % 4];
    punto.setAttribute('cx', (x0 + (x1 - x0) * p).toFixed(1));
    punto.setAttribute('cy', (y0 + (y1 - y0) * p).toFixed(1));
    document.querySelectorAll('.cuadrada .lado').forEach((l) => l.classList.toggle('activo', l.dataset.lado === String(lado)));
    fase.textContent = LADOS[lado];
    cuenta.textContent = String(Math.floor(t % ritmo) + 1);
    nota.textContent = `Vuelta ${v + 1} de 5`;
    anim = requestAnimationFrame(paso);
  };
  boton.addEventListener('click', () => {
    if (anim) { parar(); return; }
    inicio = performance.now(); vueltas = 0;
    boton.textContent = 'Detener';
    anim = requestAnimationFrame(paso);
  });
}

// ── 3. Anclaje 5-4-3-2-1, paso a paso ───────────────────────────────────────

const SENTIDOS = [
  { n: 5, verbo: 'ves', icono: 'ojo', ayuda: 'Colores, formas, algo que no habías notado.' },
  { n: 4, verbo: 'puedes tocar', icono: 'tacto', ayuda: 'La ropa, la silla, el suelo bajo los pies.' },
  { n: 3, verbo: 'oyes', icono: 'oido', ayuda: 'Lejos y cerca: el tráfico, tu respiración, un zumbido.' },
  { n: 2, verbo: 'hueles', icono: 'olfato', ayuda: 'Si no hueles nada, acerca algo: tu ropa, tu mano, un café.' },
  { n: 1, verbo: 'saboreas', icono: 'gusto', ayuda: 'El sabor de tu boca ahora, o un sorbo de agua.' },
];

export function htmlAnclaje() {
  return `<div id="anclaje" class="tarjeta anclaje"></div>
    <p class="nota">Se puede hacer en cualquier lugar, en silencio y con los ojos abiertos: nadie tiene por qué notarlo.</p>`;
}

const escala = (id, valor = 5) => `
  <input type="range" id="${id}" min="0" max="10" step="1" value="${valor}" aria-label="De 0 a 10">
  <div class="marcas"><span>0</span><span>5</span><span>10</span></div>
  <div class="extremos"><span>Tranquilo/a</span><span>Muy intenso</span></div>`;

export function enlazarAnclaje({ abrirRecurso }) {
  const caja = document.getElementById('anclaje');
  let antes = 5;
  const inicio = () => {
    caja.innerHTML = `
      <p class="afirmacion">¿Qué tan intenso está todo ahora, de 0 a 10?</p>
      <output class="valor" id="anc-valor">5</output>
      ${escala('anc-antes')}
      <button class="boton" type="button" id="anc-ir">Empezar</button>`;
    const r = document.getElementById('anc-antes');
    r.addEventListener('input', () => { document.getElementById('anc-valor').textContent = r.value; });
    document.getElementById('anc-ir').addEventListener('click', () => { antes = Number(r.value); sentido(0); });
  };
  const sentido = (i) => {
    const s = SENTIDOS[i];
    let hechos = 0;
    caja.innerHTML = `
      <div class="sentido">
        <span class="sentido-icono">${icono(s.icono)}</span>
        <p class="afirmacion">Nombra ${s.n === 1 ? 'una cosa' : `${s.n} cosas`} que ${s.verbo}</p>
        <p class="suave">${s.ayuda}</p>
        <div class="cuentas" aria-hidden="true">${'<span></span>'.repeat(s.n)}</div>
        <button class="boton" type="button" id="anc-una">${s.n === 1 ? 'Listo' : 'Una'}</button>
        <p class="nota centrado">Toca el botón cada vez que nombres una, en voz baja o en tu mente.</p>
      </div>`;
    const marcas = caja.querySelectorAll('.cuentas span');
    const b = document.getElementById('anc-una');
    b.addEventListener('click', () => {
      marcas[hechos].classList.add('hecha');
      hechos += 1;
      if (hechos < s.n) { b.textContent = hechos === s.n - 1 ? 'Y la última' : 'Otra'; return; }
      b.disabled = true;
      setTimeout(() => (i < SENTIDOS.length - 1 ? sentido(i + 1) : final()), 450);
    });
  };
  const final = () => {
    caja.innerHTML = `
      <p class="afirmacion">¿Y ahora, de 0 a 10?</p>
      <output class="valor" id="anc-valor">${antes}</output>
      ${escala('anc-despues', antes)}
      <button class="boton" type="button" id="anc-ver">Ver</button>`;
    const r = document.getElementById('anc-despues');
    r.addEventListener('input', () => { document.getElementById('anc-valor').textContent = r.value; });
    document.getElementById('anc-ver').addEventListener('click', () => {
      const despues = Number(r.value);
      const bajo = despues < antes;
      caja.innerHTML = `
        <div class="hecho grande" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5"/><path d="M7 12.5l3.3 3.3L17 9"/></svg></div>
        <p class="afirmacion centrado">${bajo ? `Pasaste de ${antes} a ${despues}.` : `Seguías en ${antes}; ahora, ${despues}.`}</p>
        <p class="centrado">${bajo ? 'Tus sentidos te trajeron un poco más al presente.' : 'A veces no alcanza con una herramienta, y está bien. Puedes probar otra.'}</p>
        <div class="acciones">
          ${bajo ? '' : '<button class="boton secundario" type="button" data-abrir="respiracion">Respiración que tranquiliza</button><button class="boton secundario" type="button" data-abrir="tip">TIP: bajar la intensidad en minutos</button>'}
          <button class="boton secundario" type="button" id="anc-otra">Hacerlo otra vez</button>
        </div>`;
      caja.querySelectorAll('[data-abrir]').forEach((x) => x.addEventListener('click', () => abrirRecurso(x.dataset.abrir)));
      document.getElementById('anc-otra').addEventListener('click', inicio);
    });
  };
  inicio();
}

// ── 4. Relajación muscular progresiva ───────────────────────────────────────
// Por zonas: tensar 5 segundos y soltar 10, con la zona resaltada en el cuerpo.

const MUSCULOS = [
  { zona: 'brazos', tensa: 'Cierra los puños y aprieta las manos.' },
  { zona: 'brazos', tensa: 'Dobla los codos y aprieta los brazos contra el cuerpo.' },
  { zona: 'hombros', tensa: 'Sube los hombros hacia las orejas.' },
  { zona: 'cabeza', tensa: 'Arruga la frente y aprieta los ojos con suavidad.' },
  { zona: 'garganta', tensa: 'Aprieta los dientes y lleva la barbilla un poco hacia el pecho.' },
  { zona: 'pecho', tensa: 'Inhala hondo y sostén el aire.' },
  { zona: 'estomago', tensa: 'Endurece el abdomen, como si fueras a recibir un empujón.' },
  { zona: 'piernas', tensa: 'Estira las piernas y lleva las puntas de los pies hacia ti.' },
];
const TENSA = 5; const SUELTA = 10;

export function htmlRelajacion(esc) {
  return `
    <div class="relajacion">
      ${cuerpoSVG(esc, { tocable: false })}
      <div class="relajacion-texto">
        <p class="etiqueta-pequena" id="rel-paso">8 zonas · unos 3 minutos</p>
        <p class="afirmacion" id="rel-indica">Siéntate o acuéstate cómodo/a.</p>
        <p class="valor" id="rel-cuenta" aria-hidden="true"></p>
      </div>
    </div>
    <button class="boton" type="button" id="rel-empezar">Empezar</button>
    <p class="nota">Tensa más o menos a la mitad de tu fuerza, nunca hasta que duela. Si una zona tiene dolor o una lesión, sáltala o solo imagínala.</p>`;
}

export function enlazarRelajacion() {
  const paso = document.getElementById('rel-paso');
  const indica = document.getElementById('rel-indica');
  const cuenta = document.getElementById('rel-cuenta');
  const boton = document.getElementById('rel-empezar');
  let reloj = null; let i = 0; let fase = 'tensa'; let quedan = 0;
  const marcar = (zona, clase) => document.querySelectorAll('.relajacion [data-zona]').forEach((g) => {
    g.classList.toggle('tensa', g.dataset.zona === zona && clase === 'tensa');
    g.classList.toggle('suelta', g.dataset.zona === zona && clase === 'suelta');
  });
  const parar = (texto) => {
    clearInterval(reloj); reloj = null;
    boton.textContent = 'Empezar';
    cuenta.textContent = '';
    marcar(null);
    if (texto) indica.textContent = texto;
  };
  const tic = () => {
    if (!vivo(boton)) { clearInterval(reloj); return; }
    quedan -= 1;
    if (quedan > 0) { cuenta.textContent = String(quedan); return; }
    if (fase === 'tensa') { fase = 'suelta'; quedan = SUELTA; mostrar(); return; }
    i += 1; fase = 'tensa'; quedan = TENSA;
    if (i >= MUSCULOS.length) { parar('Listo. Quédate un momento quieto/a y nota todo el cuerpo, más suelto.'); paso.textContent = 'Terminaste'; return; }
    mostrar();
  };
  const mostrar = () => {
    const m = MUSCULOS[i];
    paso.textContent = `Zona ${i + 1} de ${MUSCULOS.length}`;
    indica.textContent = fase === 'tensa' ? m.tensa : 'Suelta de golpe. Nota la diferencia entre tensión y calma.';
    cuenta.textContent = String(quedan);
    marcar(m.zona, fase);
  };
  boton.addEventListener('click', () => {
    if (reloj) { parar('En pausa. Puedes empezar de nuevo cuando quieras.'); return; }
    i = 0; fase = 'tensa'; quedan = TENSA;
    boton.textContent = 'Detener';
    mostrar();
    reloj = setInterval(tic, 1000);
  });
}

// ── 5. Pausa de autocompasión ───────────────────────────────────────────────
// Tres pasos breves: reconocer lo que duele, recordar que es humano, responder
// con amabilidad. Se eligen frases o se escriben las propias.

const PAUSA = [
  { titulo: 'Reconoce lo que duele', ayuda: 'Nómbralo sin juzgarlo.',
    frases: ['Esto es difícil.', 'Esto duele.', 'Estoy pasando un mal momento.', 'Me estoy exigiendo mucho.'] },
  { titulo: 'No estás solo/a en esto', ayuda: 'Sufrir es parte de ser humano, no un error tuyo.',
    frases: ['Cualquiera en mi lugar podría sentirse así.', 'Mucha gente pasa por algo parecido.', 'Equivocarse es humano.'] },
  { titulo: 'Respóndete con amabilidad', ayuda: 'Como le hablarías a alguien que quieres.',
    frases: ['Que pueda tratarme con paciencia.', 'Hago lo que puedo con lo que tengo hoy.', 'Me doy permiso para ir más despacio.', '¿Qué necesito ahora mismo?'] },
];
const GESTOS = ['Pon una mano en el pecho y siente su calor.', 'Respira tres veces, más lento de lo normal.', 'Toma algo caliente, despacio.', 'Sal un minuto a mirar el cielo.', 'Afloja la mandíbula y los hombros.'];

export function htmlPausa() {
  return '<div id="pausa" class="pausa"></div>';
}

export function enlazarPausa(esc, { escribir }) {
  const caja = document.getElementById('pausa');
  const elegidas = [];
  const paso = (i) => {
    const p = PAUSA[i];
    caja.innerHTML = `
      <div class="tarjeta pausa-paso">
        <p class="etiqueta-pequena">Paso ${i + 1} de 3</p>
        <h2>${esc(p.titulo)}</h2>
        <p class="suave">${esc(p.ayuda)}</p>
        <div class="chips frases" data-unico="true">${p.frases.map((f) => `<button type="button" aria-pressed="false">${esc(f)}</button>`).join('')}</div>
        <label for="pausa-propia" class="sub">O con tus palabras</label>
        <input type="text" id="pausa-propia" maxlength="140" autocomplete="off">
        <button class="boton" type="button" id="pausa-sigue" disabled>${i < 2 ? 'Siguiente' : 'Terminar'}</button>
      </div>`;
    const sigue = document.getElementById('pausa-sigue');
    const propia = document.getElementById('pausa-propia');
    let frase = '';
    caja.querySelectorAll('.frases button').forEach((b) => b.addEventListener('click', () => {
      caja.querySelectorAll('.frases button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      frase = b.textContent; propia.value = ''; sigue.disabled = false;
    }));
    propia.addEventListener('input', () => {
      if (propia.value.trim()) caja.querySelectorAll('.frases button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      frase = propia.value.trim(); sigue.disabled = !frase;
    });
    sigue.addEventListener('click', () => { elegidas[i] = frase; return i < 2 ? paso(i + 1) : final(); });
  };
  const final = () => {
    caja.innerHTML = `
      <div class="tarjeta-sos">
        <p class="etiqueta-pequena">Tu pausa</p>
        ${elegidas.map((f) => `<p class="frase-sos">${esc(f)}</p>`).join('')}
      </div>
      <p class="sub">Y un gesto pequeño para el cuerpo</p>
      <p class="tarjeta" id="pausa-gesto">${esc(azar(GESTOS))}</p>
      <div class="acciones">
        <button class="boton secundario" type="button" id="pausa-otro">Otro gesto</button>
        <button class="boton secundario" type="button" id="pausa-escribir">Guardar mis frases en mi diario</button>
        <button class="boton secundario" type="button" id="pausa-otra">Hacerla otra vez</button>
      </div>
      <p class="nota">Lee tus frases despacio, dos o tres veces. Si suenan raras, es normal al principio.</p>`;
    document.getElementById('pausa-otro').addEventListener('click', () => { document.getElementById('pausa-gesto').textContent = azar(GESTOS); });
    document.getElementById('pausa-escribir').addEventListener('click', () => escribir(`mi pausa: ${elegidas.join(' ')}`));
    document.getElementById('pausa-otra').addEventListener('click', () => { elegidas.length = 0; paso(0); });
  };
  paso(0);
}

// ── 6. Menú de autocuidado de 5 minutos ─────────────────────────────────────

const CUIDADOS = {
  cuerpo: { nombre: 'Cuerpo', ideas: ['Estírate como al despertar, lento.', 'Toma un vaso de agua.', 'Sal a caminar 5 minutos, sin el teléfono.', 'Lávate la cara con agua tibia, despacio.', 'Pon una canción y muévete como quieras.', 'Come algo nutritivo, sentado/a y sin pantallas.'] },
  mente: { nombre: 'Mente', ideas: ['Mira por la ventana y nombra 5 colores.', 'Escribe 3 cosas que tienes pendientes y elige solo una.', 'Lee una página de algo que te guste.', 'Ordena un rincón pequeño: un cajón, el escritorio.', 'Deja el teléfono en otra habitación 5 minutos.'] },
  emociones: { nombre: 'Emociones', ideas: ['Ponle nombre a lo que sientes con la rueda de emociones.', 'Escribe tres líneas en tu diario, sin corregir.', 'Respira con el círculo de la respiración un minuto.', 'Mira una foto que te traiga un buen recuerdo.', 'Dite en voz baja: «Esto es difícil, y estoy haciendo lo que puedo».'] },
  vinculos: { nombre: 'Vínculos', ideas: ['Envía un mensaje corto a alguien que aprecias.', 'Agradece algo a alguien, aunque sea pequeño.', 'Llama a alguien solo para saber cómo está.', 'Acaricia a tu mascota o abraza a alguien.', 'Pregúntale a alguien cómo le fue, y escucha.'] },
};

export function htmlAutocuidado(esc) {
  return `
    <div class="chips centrado" role="group" aria-label="Área" data-unico="true">
      <button type="button" data-area="" aria-pressed="true">Todas</button>
      ${Object.entries(CUIDADOS).map(([k, a]) => `<button type="button" data-area="${k}" aria-pressed="false">${esc(a.nombre)}</button>`).join('')}
    </div>
    <div class="idea" id="idea" aria-live="polite">
      <p class="etiqueta-pequena" id="idea-area">Toca el botón</p>
      <p class="idea-texto" id="idea-texto">Una idea pequeña, de menos de 5 minutos, para cuidarte ahora.</p>
    </div>
    <button class="boton" type="button" id="idea-dar">Dame una idea</button>
    <button class="boton secundario" type="button" id="idea-hecha" hidden>La hice</button>`;
}

export function enlazarAutocuidado() {
  let area = '';
  let ultima = '';
  const caja = document.getElementById('idea');
  const texto = document.getElementById('idea-texto');
  const etq = document.getElementById('idea-area');
  const hecha = document.getElementById('idea-hecha');
  document.querySelectorAll('[data-area]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-area]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    area = b.dataset.area;
  }));
  document.getElementById('idea-dar').addEventListener('click', (e) => {
    const areas = area ? [area] : Object.keys(CUIDADOS);
    let a; let idea;
    do { a = azar(areas); idea = azar(CUIDADOS[a].ideas); } while (idea === ultima);
    ultima = idea;
    caja.classList.remove('cambia', 'lograda'); void caja.offsetWidth; caja.classList.add('cambia');
    etq.textContent = CUIDADOS[a].nombre;
    texto.textContent = idea;
    e.currentTarget.textContent = 'Otra idea';
    hecha.hidden = false;
  });
  hecha.addEventListener('click', () => {
    caja.classList.add('lograda');
    etq.textContent = 'Hecho';
    texto.textContent = 'Bien. Nota cómo te sientes ahora, aunque el cambio sea pequeño.';
    hecha.hidden = true;
  });
}

// ── 7. Brújula de valores ───────────────────────────────────────────────────
// Elegir un área de la vida, qué tipo de persona quieres ser ahí y un paso
// pequeño para esta semana. Lo que aparezca en el camino puede venir contigo.

const AREAS = [
  { clave: 'vinculos', nombre: 'Relaciones', corto: 'Relaciones', en: 'mis relaciones', angulo: 0, valores: ['Cercanía', 'Honestidad', 'Cuidado', 'Lealtad', 'Diversión', 'Respeto'],
    ejemplo: 'Llamar a mi hermana el jueves.' },
  { clave: 'trabajo', nombre: 'Trabajo o estudio', corto: 'Trabajo', en: 'mi trabajo o estudio', angulo: 90, valores: ['Responsabilidad', 'Aprendizaje', 'Creatividad', 'Cooperación', 'Excelencia', 'Servicio'],
    ejemplo: 'Avanzar 25 minutos en lo que vengo postergando.' },
  { clave: 'salud', nombre: 'Salud y cuerpo', corto: 'Salud', en: 'mi salud y mi cuerpo', angulo: 180, valores: ['Cuidado', 'Fortaleza', 'Equilibrio', 'Paciencia', 'Disciplina', 'Calma'],
    ejemplo: 'Caminar 15 minutos el sábado por la mañana.' },
  { clave: 'ocio', nombre: 'Tiempo para mí', corto: 'Para mí', en: 'el tiempo para mí', angulo: 270, valores: ['Curiosidad', 'Placer', 'Libertad', 'Belleza', 'Aventura', 'Espiritualidad'],
    ejemplo: 'Ir a ver el atardecer una tarde.' },
];
const BARRERAS = ['Miedo', 'Cansancio', '«No tengo ganas»', '«No va a servir»', 'Vergüenza', 'Falta de tiempo'];

export function htmlBrujula(esc) {
  return `
    <div class="brujula">
      <svg viewBox="-110 -110 220 220" aria-hidden="true">
        <circle r="96" class="brujula-aro"/><circle r="80" class="brujula-fondo"/>
        ${[0, 45, 90, 135, 180, 225, 270, 315].map((g) => `<line class="brujula-marca" x1="0" y1="-80" x2="0" y2="${g % 90 ? -74 : -68}" transform="rotate(${g})"/>`).join('')}
        <g class="aguja" id="aguja"><path d="M0 -62 L9 0 L0 10 L-9 0 Z" class="aguja-norte"/><path d="M0 62 L9 0 L0 -10 L-9 0 Z" class="aguja-sur"/></g>
        <circle r="6" class="brujula-eje"/>
      </svg>
      ${AREAS.map((a) => `<button type="button" class="punto-cardinal p${a.angulo}" data-area="${a.clave}" aria-label="${esc(a.nombre)}">${esc(a.corto)}</button>`).join('')}
    </div>
    <div id="brujula-paso" aria-live="polite"><p class="suave centrado">Toca el área de tu vida hacia la que quieres mirar hoy.</p></div>`;
}

export function enlazarBrujula(esc, { escribir, abrirRecurso }) {
  const aguja = document.getElementById('aguja');
  const caja = document.getElementById('brujula-paso');
  let giro = 0;
  const elegirArea = (a) => {
    let delta = (a.angulo - giro) % 360;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    giro += delta;
    aguja.style.transform = `rotate(${giro}deg)`;
    document.querySelectorAll('.punto-cardinal').forEach((b) => b.classList.toggle('elegido', b.dataset.area === a.clave));
    let valor = '';
    caja.innerHTML = `
      <div class="tarjeta">
        <p class="sub">En ${esc(a.nombre.toLowerCase())}, ¿qué tipo de persona quieres ser?</p>
        <div class="chips" data-unico="true">${a.valores.map((v) => `<button type="button" aria-pressed="false">${esc(v)}</button>`).join('')}</div>
        <label for="bru-accion" class="sub">Un paso pequeño en esa dirección, esta semana</label>
        <input type="text" id="bru-accion" maxlength="160" placeholder="Por ejemplo: ${esc(a.ejemplo)}" autocomplete="off">
        <p class="sub">¿Qué podría aparecer en el camino?</p>
        <div class="chips barreras">${BARRERAS.map((b) => `<button type="button" aria-pressed="false">${esc(b)}</button>`).join('')}</div>
        <button class="boton" type="button" id="bru-listo" disabled>Listo</button>
      </div>`;
    const listo = document.getElementById('bru-listo');
    const accion = document.getElementById('bru-accion');
    const revisar = () => { listo.disabled = !(valor && accion.value.trim()); };
    caja.querySelectorAll('.chips:not(.barreras) button').forEach((b) => b.addEventListener('click', () => {
      caja.querySelectorAll('.chips:not(.barreras) button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      valor = b.textContent; revisar();
    }));
    caja.querySelectorAll('.barreras button').forEach((b) => b.addEventListener('click', () =>
      b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'))));
    accion.addEventListener('input', revisar);
    listo.addEventListener('click', () => {
      const barreras = [...caja.querySelectorAll('.barreras [aria-pressed="true"]')].map((b) => b.textContent);
      caja.innerHTML = `
        <div class="tarjeta destacada rumbo-final">
          <p class="etiqueta-pequena">Mi rumbo esta semana</p>
          <p class="afirmacion">En ${esc(a.en)}, quiero guiarme por: ${esc(valor.toLowerCase())}.</p>
          <p><strong>Mi paso:</strong> ${esc(accion.value.trim())}</p>
          ${barreras.length ? `<p class="suave">Si aparece ${esc(barreras.join(', ').toLowerCase())}, puede venir contigo: no hace falta que se vaya para dar el paso.</p>` : ''}
        </div>
        <div class="acciones">
          <button class="boton secundario" type="button" id="bru-escribir">Guardarlo en mi diario</button>
          ${barreras.length ? '<button class="boton secundario" type="button" data-abrir="autobus">Leer «Los pasajeros del autobús»</button>' : ''}
        </div>`;
      document.getElementById('bru-escribir').addEventListener('click', () => escribir(`mi rumbo en ${a.en}: ${valor.toLowerCase()}. Mi paso: ${accion.value.trim()}`));
      caja.querySelector('[data-abrir]')?.addEventListener('click', () => abrirRecurso('autobus'));
    });
  };
  document.querySelectorAll('.punto-cardinal').forEach((b) => b.addEventListener('click', () =>
    elegirArea(AREAS.find((a) => a.clave === b.dataset.area))));
}

// ── 9. Higiene del sueño ────────────────────────────────────────────────────
// Una lista para revisar lo que ya se hace (se marca en el momento, no se
// guarda) y la regla de los 20 minutos.

const SUENO = [
  { titulo: 'Durante el día', items: ['Me levanto a la misma hora, también el fin de semana.', 'Me da la luz del día por la mañana.', 'Evito el café y el té después de las 2 de la tarde.', 'Si duermo siesta, es corta (menos de 30 minutos) y antes de las 4.', 'Me muevo un poco cada día.'] },
  { titulo: 'Antes de dormir', items: ['Dejo las pantallas al menos media hora antes.', 'Tengo una rutina tranquila: ducha, lectura, música suave.', 'Ceno liviano y no muy tarde.', 'No uso alcohol para dormir.', 'Anoto las preocupaciones en papel para dejarlas fuera de la cama.'] },
  { titulo: 'Mi dormitorio', items: ['Está oscuro, fresco y silencioso.', 'Uso la cama solo para dormir (y la intimidad).', 'El reloj no está a la vista.'] },
];

export function htmlSueno(esc) {
  return `
    ${SUENO.map((g, gi) => `
      <h2 class="subtitulo">${esc(g.titulo)}</h2>
      <ul class="lista-revisar">${g.items.map((t, i) => `<li><label class="revisar"><input type="checkbox" data-sueno="${gi}-${i}"><span>${esc(t)}</span></label></li>`).join('')}</ul>`).join('')}
    <p class="tarjeta" id="sueno-cuenta" aria-live="polite"></p>
    <section class="tarjeta destacada">
      <h2>La regla de los 20 minutos</h2>
      <p>Si llevas un rato largo despierto/a en la cama (unos 20 minutos, sin mirar el reloj), levántate. Ve a otro lugar con poca luz y haz algo tranquilo y aburrido. Vuelve a la cama solo cuando tengas sueño. Así la cama vuelve a ser el lugar donde se duerme, no donde se da vueltas.</p>
    </section>
    <p class="nota">Si llevas semanas durmiendo mal, cuéntaselo a tu terapeuta: el sueño también se trabaja en terapia.</p>`;
}

export function enlazarSueno() {
  const total = SUENO.reduce((n, g) => n + g.items.length, 0);
  const cuenta = document.getElementById('sueno-cuenta');
  const actualizar = () => {
    const hechos = document.querySelectorAll('[data-sueno]:checked').length;
    cuenta.textContent = hechos === 0 ? 'Marca lo que ya haces. Nadie más lo ve.'
      : hechos === total ? `Ya haces las ${total}. Si igual duermes mal, coméntalo en sesión.`
        : `Ya haces ${hechos} de ${total}. Elige una que no hagas y pruébala durante una semana.`;
  };
  document.querySelectorAll('[data-sueno]').forEach((c) => c.addEventListener('change', actualizar));
  actualizar();
}

// ── Dibujos vectoriales de cabecera (provisionales) ─────────────────────────
// Formas suaves con la paleta de Dafne, sin personas, hasta tener las
// ilustraciones de David.

export const DIBUJOS = {
  sueno: `<svg viewBox="0 0 320 140" class="dibujo-vector" aria-hidden="true">
    <defs><linearGradient id="dv-noche" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="140"><stop offset="0" stop-color="#2E4260"/><stop offset="1" stop-color="#4E6A8E"/></linearGradient></defs>
    <rect width="320" height="140" rx="22" fill="url(#dv-noche)"/>
    <circle cx="232" cy="58" r="30" fill="#F3E3A6"/><circle cx="246" cy="48" r="28" fill="url(#dv-noche)"/>
    <g fill="#F5F2EA"><circle class="dv-estrella" cx="60" cy="34" r="2.5"/><circle class="dv-estrella e2" cx="110" cy="58" r="1.8"/><circle class="dv-estrella e3" cx="150" cy="28" r="2.2"/><circle class="dv-estrella" cx="290" cy="100" r="1.8"/><circle class="dv-estrella e2" cx="190" cy="96" r="1.5"/></g>
    <path d="M0 120 Q80 96 160 116 T320 108 V140 H0 Z" fill="#8E9668" opacity=".55"/>
    <path class="dv-nube" d="M44 96 q8 -18 26 -10 q10 -14 26 -2 q16 0 14 14 h-66 q-8 -2 0 -2 z" fill="#F5F2EA" opacity=".85"/></svg>`,
  autocuidado: `<svg viewBox="0 0 320 140" class="dibujo-vector" aria-hidden="true">
    <rect width="320" height="140" rx="22" fill="#ECEEDF"/>
    <circle cx="160" cy="70" r="54" fill="#F5F2EA"/>
    <path d="M124 64 h64 v18 q0 28 -32 28 q-32 0 -32 -28 z" fill="#3A5170"/><path d="M188 70 q20 0 18 14 q-2 12 -22 10" fill="none" stroke="#3A5170" stroke-width="7" stroke-linecap="round"/>
    <path d="M118 112 h84" stroke="#8E9668" stroke-width="6" stroke-linecap="round"/>
    <g fill="none" stroke="#8E9668" stroke-width="4" stroke-linecap="round"><path class="dv-vapor" d="M144 56 q-6 -10 0 -18 t0 -18"/><path class="dv-vapor v2" d="M160 52 q-6 -10 0 -18 t0 -18"/><path class="dv-vapor v3" d="M176 56 q-6 -10 0 -18 t0 -18"/></g>
    <path d="M256 104 q14 -30 34 -26 q-6 22 -34 26 z M60 40 q-4 -24 14 -32 q8 18 -14 32 z" fill="#8E9668" opacity=".7"/></svg>`,
  pausa: `<svg viewBox="0 0 320 140" class="dibujo-vector" aria-hidden="true">
    <defs><radialGradient id="dv-halo"><stop offset="0" stop-color="#F3E3A6"/><stop offset="1" stop-color="#F3E3A6" stop-opacity="0"/></radialGradient></defs>
    <rect width="320" height="140" rx="22" fill="#EDD3DD" opacity=".55"/>
    <circle class="dv-halo" cx="160" cy="72" r="62" fill="url(#dv-halo)"/>
    <path class="dv-corazon" d="M160 104 C120 80 122 46 144 44 C154 43 160 52 160 58 C160 52 166 43 176 44 C198 46 200 80 160 104 Z" fill="#A9553A" opacity=".85"/>
    <path d="M116 100 q-18 -6 -24 -22 q22 -2 34 16 z" fill="#8E9668"/><path d="M204 100 q18 -6 24 -22 q-22 -2 -34 16 z" fill="#A7AE83"/><path d="M110 104 q50 30 100 0" fill="none" stroke="#5E6642" stroke-width="5" stroke-linecap="round"/></svg>`,
  nutre: `<svg viewBox="0 0 320 140" class="dibujo-vector" aria-hidden="true">
    <rect width="320" height="140" rx="22" fill="#ECEEDF"/>
    <circle cx="250" cy="40" r="18" fill="#F3E3A6"/>
    <path d="M160 118 V64" stroke="#5E6642" stroke-width="5" stroke-linecap="round"/>
    <path class="dv-hoja" d="M160 82 q-34 -4 -40 -30 q30 0 40 30 z" fill="#8E9668"/><path class="dv-hoja h2" d="M160 70 q30 -6 36 -32 q-28 2 -36 32 z" fill="#A7AE83"/>
    <path d="M110 118 q50 -16 100 0 v8 h-100 z" fill="#C9B79C"/></svg>`,
};

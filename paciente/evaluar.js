// ════════════════════════════════════════════════════════════════════════════
// Evaluación por enlace (db/47) · página sin cuenta
// ════════════════════════════════════════════════════════════════════════════
// El terapeuta genera en Dafne un enlace de un solo uso
// (`evaluar.html#e=<token>`) y lo envía por WhatsApp, o lo abre en su propio
// teléfono en consulta. Aquí el paciente responde RUMBO, MAPA, GPS o un test,
// sin cuenta ni contraseña.
//
//   · El enlace va después del "#": no llega a los registros del servidor.
//     Se guarda en la pestaña (sessionStorage) y se quita de la barra.
//   · Por enlace, antes de nada se acepta el texto de abajo (aprobado por
//     David, 14 dic 2026). En consulta no: lo cubre el consentimiento
//     informado firmado.
//   · Lo respondido a medias se guarda solo en esta pestaña; a la base va
//     cada cuestionario completo (responder_enlace). Puntaje y alerta de
//     riesgo los calcula la base, igual que en la app.
//   · Las palabras de cada ítem son las del instrumento validado: no se tocan.
//   · `evaluar.html#demo` muestra la página con datos de ejemplo, sin base.
// ════════════════════════════════════════════════════════════════════════════

import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { GPS } from './textos.js';

const CONSENTIMIENTO = {
  version: 'enlace-v1',
  texto: 'Tus respuestas se guardan en tu historia clínica en EJE y solo las ve tu terapeuta.',
  nota: 'Si alguna respuesta indica que podrías estar en riesgo, tu terapeuta recibe un aviso. No es un servicio de emergencias: si estás en peligro, llama al ECU 911.',
};

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const marca = '<div class="marca"><img src="anillo.png" alt=""><span>EJE · Procesos de Cambio Humano</span></div>';
const pintar = (html) => { app.innerHTML = marca + html; window.scrollTo(0, 0); const f = app.querySelector('h1, .pregunta'); if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); } };

// ── El enlace ───────────────────────────────────────────────────────────────

const hash = new URLSearchParams(location.hash.slice(1));
const DEMO = location.hash === '#demo';
let token = hash.get('e') || sessionStorage.getItem('eje_enlace') || '';
if (hash.get('e')) {
  sessionStorage.setItem('eje_enlace', token);
  history.replaceState(null, '', location.pathname);
}
const CLAVE_BORRADOR = 'eje_enlace_borrador_' + token.slice(0, 8);

// ── Conexión: llamadas RPC directas (sin cuenta, clave publicable) ─────────

async function rpc(nombre, args) {
  if (DEMO) return demo(nombre, args);
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${nombre}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const cuerpo = await r.json().catch(() => null);
  if (!r.ok) throw new Error((cuerpo && cuerpo.message) || 'No se pudo conectar. Revisa tu internet e inténtalo otra vez.');
  return cuerpo;
}

// ── Estado ──────────────────────────────────────────────────────────────────

let info = null;          // lo que devuelve leer_enlace
let cola = [];            // instrumentos por responder, en orden
let borrador = {};        // { clave: { respuestas } } solo en esta pestaña
try { borrador = JSON.parse(sessionStorage.getItem(CLAVE_BORRADOR) || '{}'); } catch (e) { borrador = {}; }
const guardarBorrador = () => sessionStorage.setItem(CLAVE_BORRADOR, JSON.stringify(borrador));

async function iniciar() {
  if (!token && !DEMO) return pintarFin('invalido');
  try { info = await rpc('leer_enlace', { p_token: token }); }
  catch (e) { return pintarError(e.message, iniciar); }
  if (info.estado !== 'vigente') return pintarFin(info.estado);
  cola = info.instrumentos.filter((i) => i.pendiente);
  if (info.gps && info.gps.pendiente) cola.push({ clave: 'gps', titulo: 'GPS de la sesión' });
  if (!cola.length) return pintarFin('terminado');
  if (info.requiere_consentimiento) return pintarConsentimiento();
  pintarBienvenida();
}

// ── Pantallas ───────────────────────────────────────────────────────────────

function pintarFin(estado) {
  const textos = {
    terminado: ['Listo, gracias', 'Tus respuestas ya le llegaron a tu terapeuta. Puedes cerrar esta página.'],
    vencido: ['Este enlace venció', 'Por seguridad, los enlaces duran poco tiempo. Pídele uno nuevo a tu terapeuta.'],
    cancelado: ['Este enlace ya no está activo', 'Tu terapeuta lo cerró. Si necesitas responder, pídele uno nuevo.'],
    invalido: ['Este enlace no funciona', 'Revisa que esté completo o pídele uno nuevo a tu terapeuta.'],
  };
  const [t, p] = textos[estado] || textos.invalido;
  if (estado === 'terminado') { sessionStorage.removeItem(CLAVE_BORRADOR); sessionStorage.removeItem('eje_enlace'); }
  pintar(`<h1>${esc(t)}</h1><p class="suave">${esc(p)}</p>`);
}

function pintarError(mensaje, reintentar) {
  pintar(`<h1>Algo no salió bien</h1><p class="error">${esc(mensaje)}</p><button class="boton" id="reintentar">Intentar otra vez</button>`);
  document.getElementById('reintentar').onclick = reintentar;
}

function pintarConsentimiento() {
  pintar(`
    <h1>Antes de empezar</h1>
    <div class="tarjeta"><p><strong>${esc(CONSENTIMIENTO.texto)}</strong></p><p class="nota">${esc(CONSENTIMIENTO.nota)}</p></div>
    <button class="boton" id="acepto">Acepto</button>`);
  document.getElementById('acepto').onclick = async (ev) => {
    ev.target.disabled = true;
    try { await rpc('aceptar_enlace', { p_token: token, p_version: CONSENTIMIENTO.version }); pintarBienvenida(); }
    catch (e) { pintarError(e.message, pintarConsentimiento); }
  };
}

function pintarBienvenida() {
  const quien = info.terapeuta ? `Tu terapeuta, ${esc(info.terapeuta)},` : 'Tu terapeuta';
  pintar(`
    <h1>${info.canal === 'consulta' ? 'Para responder ahora' : 'Hola'}</h1>
    <p class="suave">${quien} te pide responder:</p>
    <ul class="lista">${cola.map((i) => `<li>${esc(i.titulo)}</li>`).join('')}</ul>
    <p class="nota">Una pregunta por pantalla. Si te equivocas, puedes volver atrás.</p>
    <button class="boton" id="empezar">Empezar</button>`);
  document.getElementById('empezar').onclick = () => siguienteInstrumento();
}

function siguienteInstrumento() {
  const inst = cola[0];
  if (!inst) return pintarFin('terminado');
  if (inst.clave === 'gps') return pintarGPS();
  const def = inst.def || {};
  pintar(`
    <h1>${esc(inst.titulo)}</h1>
    ${inst.intro ? `<p class="suave">${esc(inst.intro)}</p>` : ''}
    ${def.aviso ? `<div class="tarjeta"><p class="nota">${esc(def.aviso)}</p></div>` : ''}
    ${def.instruccion ? `<div class="tarjeta"><p>${esc(def.instruccion)}</p></div>` : ''}
    <button class="boton" id="seguir">${(borrador[inst.clave] && Object.keys(borrador[inst.clave]).length) ? 'Seguir donde lo dejé' : 'Empezar'}</button>`);
  document.getElementById('seguir').onclick = () => {
    const r = borrador[inst.clave] || {};
    const primero = def.items.findIndex((it) => r[it.clave] == null);
    pintarItem(inst, primero < 0 ? def.items.length : primero);
  };
}

// Un ítem por pantalla. i === items.length es la pregunta de dificultad (si hay).
function pintarItem(inst, i) {
  const def = inst.def;
  const total = def.items.length;
  const r = borrador[inst.clave] || (borrador[inst.clave] = {});
  if (i >= total) {
    if (def.dificultad && r[def.dificultad.clave] == null) return pintarDificultad(inst);
    return enviar(inst);
  }
  const item = def.items[i];
  const ins = String(def.instruccion || '').trim();
  const tallo = ins.endsWith(':') ? ins.split(/(?<=[.!?])\s+/).pop() : '';
  const actual = r[item.clave];
  let cuerpo;
  if (Array.isArray(def.opciones) && def.opciones.length) {
    cuerpo = `<div class="opciones">${def.opciones.map((o) =>
      `<button class="op" data-v="${esc(o.v)}" aria-pressed="${actual === o.v}">${esc(o.t)}</button>`).join('')}</div>`;
  } else {
    const { min = 0, max = 100, extremos = [] } = def.rango || {};
    if (max - min <= 10) {
      const nums = []; for (let v = min; v <= max; v++) nums.push(v);
      cuerpo = `<div class="opciones fila">${nums.map((v) =>
        `<button class="op" data-v="${v}" aria-pressed="${actual === v}">${v}</button>`).join('')}</div>
        <div class="extremos"><span>${esc(extremos[0] || min)}</span><span>${esc(extremos[1] || max)}</span></div>`;
    } else {
      cuerpo = `<div class="valor${actual == null ? ' sin' : ''}" id="valor">${actual ?? '—'}</div>
        <input type="range" id="rango" min="${min}" max="${max}" step="1" value="${actual ?? Math.round((min + max) / 2)}" aria-label="${esc(item.texto)}">
        <div class="extremos"><span>${esc(extremos[0] || min)}</span><span>${esc(extremos[1] || max)}</span></div>
        <button class="boton" id="siguiente" ${actual == null ? 'disabled' : ''}>Siguiente</button>`;
    }
  }
  pintar(`
    <div class="progreso" aria-hidden="true"><span style="width:${Math.round((i / total) * 100)}%"></span></div>
    <div class="cuenta"><span>${esc(inst.titulo)}</span><span>${i + 1} de ${total}</span></div>
    ${tallo ? `<p class="tallo">${esc(tallo)}</p>` : ''}
    <p class="pregunta">${esc(item.texto)}</p>
    ${cuerpo}
    <button class="atras" id="atras">← Atrás</button>`);

  const elegir = async (v) => {
    r[item.clave] = v; guardarBorrador();
    if (def.riesgo && def.riesgo.item === item.clave && v >= 1) await pintarRiesgo();
    pintarItem(inst, i + 1);
  };
  app.querySelectorAll('.op').forEach((b) => {
    b.onclick = () => {
      app.querySelectorAll('.op').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      b.setAttribute('aria-pressed', 'true');
      setTimeout(() => elegir(Number(b.dataset.v)), 160);
    };
  });
  const rango = document.getElementById('rango');
  if (rango) {
    const marcar = () => {
      const v = document.getElementById('valor'); v.textContent = rango.value; v.classList.remove('sin');
      document.getElementById('siguiente').disabled = false;
    };
    ['input', 'change', 'pointerup'].forEach((e) => rango.addEventListener(e, marcar));
    document.getElementById('siguiente').onclick = () => elegir(Number(rango.value));
  }
  document.getElementById('atras').onclick = () => (i === 0 ? siguienteInstrumento() : pintarItem(inst, i - 1));
}

function pintarDificultad(inst) {
  const d = inst.def.dificultad;
  const r = borrador[inst.clave];
  pintar(`
    <div class="cuenta"><span>${esc(inst.titulo)}</span><span>Última pregunta</span></div>
    <p class="pregunta">${esc(d.texto)}</p>
    <div class="opciones">${d.opciones.map((o) => `<button class="op" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
    <button class="atras" id="atras">← Atrás</button>`);
  app.querySelectorAll('.op').forEach((b) => {
    b.onclick = () => { r[d.clave] = b.dataset.v; guardarBorrador(); enviar(inst); };
  });
  document.getElementById('atras').onclick = () => pintarItem(inst, inst.def.items.length - 1);
}

// Si marca riesgo: los teléfonos primero, sin alarmar. Luego sigue.
function pintarRiesgo() {
  return new Promise((listo) => {
    pintar(`
      <div class="tarjeta crisis">
        <p><strong>Gracias por responder esto con sinceridad.</strong> Si piensas en hacerte daño, no tienes que sostenerlo en soledad.</p>
        <a class="boton urgente" href="tel:911">Llamar al ECU 911 · 24 horas</a>
        <a class="boton sec" href="tel:171">Línea 171 · opción 6 · apoyo psicológico</a>
        <p class="nota" style="margin-top:12px">Cuando termines, tu terapeuta recibirá un aviso con esta respuesta. Lo verá en su horario de trabajo: no es una respuesta inmediata. Si necesitas ayuda ahora, llama.</p>
      </div>
      <button class="boton sec" id="sigo">Sigo con el cuestionario</button>`);
    document.getElementById('sigo').onclick = listo;
  });
}

async function enviar(inst) {
  pintar(`<h1>Enviando…</h1><p class="suave">${esc(inst.titulo)}</p>`);
  try {
    const res = await rpc('responder_enlace', { p_token: token, p_clave: inst.clave, p_respuestas: borrador[inst.clave] });
    delete borrador[inst.clave]; guardarBorrador();
    cola.shift();
    if (res.terminado || !cola.length) return pintarFin('terminado');
    pintar(`<h1>Listo: ${esc(inst.titulo)}</h1><p class="suave">Te ${cola.length === 1 ? 'falta uno' : `faltan ${cola.length}`}: ${esc(cola.map((c) => c.titulo).join(', '))}.</p>
      <button class="boton" id="seguir">Seguir</button>`);
    document.getElementById('seguir').onclick = siguienteInstrumento;
  } catch (e) {
    pintarError(e.message, () => enviar(inst));
  }
}

// ── GPS: cuatro escalas de 0 a 100 y dos preguntas abiertas ─────────────────

function pintarGPS() {
  const r = borrador.gps || (borrador.gps = {});
  pintar(`
    <h1>¿Cómo te fue hoy?</h1>
    <p class="suave">Mueve cada barra. 0 es "${esc(GPS.extremos[0])}" y 100 es "${esc(GPS.extremos[1])}".</p>
    ${GPS.afirmaciones.map((a) => `
      <div class="tarjeta">
        <p class="pregunta" style="font-size:1.05rem;margin-bottom:8px">${esc(a.texto)}</p>
        <div class="valor${r[a.clave] == null ? ' sin' : ''}" id="v-${a.clave}">${r[a.clave] ?? '—'}</div>
        <input type="range" min="0" max="100" step="5" value="${r[a.clave] ?? 50}" data-clave="${a.clave}" aria-label="${esc(a.texto)}">
        <div class="extremos"><span>${esc(GPS.extremos[0])}</span><span>${esc(GPS.extremos[1])}</span></div>
      </div>`).join('')}
    ${GPS.abiertas.map((a) => `
      <div class="tarjeta"><label class="pregunta" style="font-size:1.05rem;display:block;margin-bottom:8px" for="t-${a.clave}">${esc(a.texto)}</label>
        <textarea id="t-${a.clave}" data-clave="${a.clave}" maxlength="2000">${esc(r[a.clave] || '')}</textarea></div>`).join('')}
    <button class="boton" id="enviar-gps">Enviar</button>
    <p class="nota" id="falta"></p>`);
  app.querySelectorAll('input[type=range]').forEach((el) => {
    const marcar = () => { r[el.dataset.clave] = Number(el.value); const v = document.getElementById('v-' + el.dataset.clave); v.textContent = el.value; v.classList.remove('sin'); guardarBorrador(); };
    ['input', 'change', 'pointerup'].forEach((e) => el.addEventListener(e, marcar));
  });
  app.querySelectorAll('textarea').forEach((el) => { el.oninput = () => { r[el.dataset.clave] = el.value; guardarBorrador(); }; });
  document.getElementById('enviar-gps').onclick = () => {
    const faltan = GPS.afirmaciones.filter((a) => r[a.clave] == null);
    if (faltan.length) { document.getElementById('falta').textContent = 'Mueve las cuatro barras, aunque sea un poco.'; return; }
    enviar({ clave: 'gps', titulo: 'GPS de la sesión' });
  };
}

// ── Demostración sin base (#demo) ───────────────────────────────────────────

function demo(nombre, args) {
  const espera = (x) => new Promise((ok) => setTimeout(() => ok(x), 250));
  if (nombre === 'leer_enlace') {
    return espera({
      estado: 'vigente', terapeuta: 'Terapeuta de ejemplo', canal: 'enlace', requiere_consentimiento: true,
      instrumentos: [
        { clave: 'phq9', titulo: 'Cuestionario de ánimo (PHQ-9) · ejemplo', intro: 'Tres preguntas de ejemplo.', pendiente: true,
          def: { instruccion: 'Durante las últimas 2 semanas, ¿con qué frecuencia le han molestado los siguientes problemas?',
            opciones: [{ v: 0, t: 'Ningún día' }, { v: 1, t: 'Varios días' }, { v: 2, t: 'Más de la mitad de los días' }, { v: 3, t: 'Casi todos los días' }],
            items: [{ clave: 'i1', texto: 'Pregunta de ejemplo 1' }, { clave: 'i2', texto: 'Pregunta de ejemplo 2' }, { clave: 'i9', texto: 'Pregunta de ejemplo con aviso de riesgo' }],
            riesgo: { item: 'i9' },
            dificultad: { clave: 'dificultad', texto: '¿Qué tanta dificultad le han dado estos problemas?', opciones: ['No ha sido difícil', 'Un poco difícil', 'Muy difícil', 'Extremadamente difícil'] } } },
        { clave: 'rumbo', titulo: 'RUMBO · ejemplo', intro: 'Dos frases de ejemplo.', pendiente: true,
          def: { instruccion: 'Marca tu grado de acuerdo con cada afirmación.', rango: { min: 0, max: 100, extremos: ['Totalmente en desacuerdo', 'Totalmente de acuerdo'] },
            items: [{ clave: 'pbat1', texto: 'Frase de ejemplo 1' }, { clave: 'pbat2', texto: 'Frase de ejemplo 2' }] } },
        { clave: 'mapa_cfq7', titulo: 'MAPA · ejemplo', intro: 'Una frase de ejemplo.', pendiente: true,
          def: { rango: { min: 1, max: 7, extremos: ['Nunca es verdad', 'Siempre es verdad'] }, items: [{ clave: 'cfq1', texto: 'Frase de ejemplo' }] } },
      ],
      gps: { pendiente: true },
    });
  }
  if (nombre === 'responder_enlace') {
    demo.hechos = (demo.hechos || 0) + 1;
    return espera({ terminado: demo.hechos >= 4 });
  }
  return espera(null);
}

iniciar();

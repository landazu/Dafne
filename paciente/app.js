// Dafne · app del paciente
//
// Flujo:
//   enlace de invitación (#i=TOKEN) → correo → código o enlace del correo →
//   canje de la invitación → consentimiento por módulo → hoy
//   hoy → parte de sesión (GPS conversado → resumen y acuerdos) → mis sesiones
//
// Se entra con un CÓDIGO o con el ENLACE del correo; la app acepta ambos.
// El código es lo preferible: el enlace se abre en el navegador por defecto,
// que a menudo no es donde el paciente tiene la app. Desde el 14 dic de 2026
// el correo sale por Resend (acceso@ejehumano.com) con el código en grande y
// el enlace como alternativa: plantillas en despliegue/correos_acceso/.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.116.0/+esm';
import { SUPABASE_URL, SUPABASE_KEY, ENTORNO } from './config.js';
import { TERAPIA, GRABACION, APP, MODULOS, CONTACTO_DATOS, GPS, textoDe } from './textos.js';
import { crearDiario } from './diario.js';
import { crearTareas } from './tareas.js';
import { icono, aplicarTema, caraDafne, firma } from './ui.js';
import { crearChat } from './chat.js';
import { crearPortada } from './portada.js';
import { crearHistorial } from './historial.js';
import { crearRecursos } from './recursos.js';
import { crearMapa } from './mapa.js';
import { htmlKitCrisis, enlazarKitCrisis, htmlNivel3 } from './crisis.js';

// ── Almacenamiento tolerante ────────────────────────────────────────────────
// En modo privado o con datos bloqueados, localStorage lanza. La app debe
// seguir funcionando (la sesión durará lo que dure la pestaña).
const memoria = new Map();
const almacen = {
  getItem(k) { try { return localStorage.getItem(k); } catch { return memoria.get(k) ?? null; } },
  setItem(k, v) { try { localStorage.setItem(k, v); } catch { memoria.set(k, v); } },
  removeItem(k) { try { localStorage.removeItem(k); } catch { memoria.delete(k); } },
};

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  // detectSessionInUrl: al volver del enlace del correo, la sesión llega en la URL.
  auth: { storage: almacen, storageKey: 'dafne-paciente', persistSession: true, detectSessionInUrl: true, flowType: 'implicit' },
});

const CLAVE_INVITACION = 'dafne-invitacion';
const $app = document.getElementById('app');

const estado = {
  correo: '',
  paciente: null,        // { id, nombre_visible, menor_de_15, representante }
  consentimientos: [],   // todas las filas, vigentes y revocadas
  partes: [],            // partes de sesión firmados, del más reciente al más antiguo
  proxima: null,         // fecha de la próxima sesión programada, si hay
  tareas: [],            // tareas asignadas (no las retiradas), con su borrador o lo entregado
  hechos: new Set(),     // acuerdos marcados como hechos: "parteId:índice". Solo los ve el paciente
  mapas: [],             // mapas compartidos por el terapeuta, del más reciente al más antiguo
};

// ── Utilidades ──────────────────────────────────────────────────────────────

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function pintar(html, enfocar) {
  aplicarTema();
  const esPortada = html.includes('class="portada"');
  document.body.classList.toggle('en-chat', html.includes('class="chat"'));
  document.body.classList.toggle('en-portada', esPortada);
  // Una meditación que suena no sigue sonando al cambiar de pantalla.
  $app.querySelectorAll('audio').forEach((a) => a.pause());
  $app.innerHTML = html;
  // Cada pantalla entra con un fundido corto (estilos.css, "Movimiento").
  $app.classList.remove('entra');
  void $app.offsetWidth;
  $app.classList.add('entra');
  const f = enfocar && $app.querySelector(enfocar);
  (f || $app.querySelector('h1'))?.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  marcarHistoria(esPortada);
}

// El botón "atrás" del teléfono (Android, o el gesto) vuelve a la portada en
// vez de cerrar la app. Se activa al llegar a la portada por primera vez: antes
// (ingreso, consentimiento) no hay adónde volver. Desde la portada, atrás sale.
let conHistoria = false;
let ignorarAtras = false;
function marcarHistoria(esPortada) {
  if (esPortada) {
    conHistoria = true;
    if (history.state?.dafne) { ignorarAtras = true; history.back(); }
  } else if (conHistoria && !history.state?.dafne) {
    history.pushState({ dafne: 1 }, '');
  }
}
window.addEventListener('popstate', () => {
  if (ignorarAtras) { ignorarAtras = false; return; }
  if (!conHistoria) return;
  // Si el menú del chat está abierto, atrás solo lo cierra.
  const menu = document.getElementById('menu-panel');
  if (menu && !menu.hidden) { menu.querySelector('[data-menu="cerrar"]')?.click(); history.pushState({ dafne: 1 }, ''); return; }
  pantallaInicio();
});

function aviso(texto, tipo = 'error') {
  const el = $app.querySelector('[data-aviso]');
  if (!el) return;
  el.textContent = texto;
  el.className = 'aviso aviso-' + tipo;
  el.hidden = !texto;
}

function ocupado(boton, si) {
  if (!boton) return;
  boton.disabled = si;
  boton.setAttribute('aria-busy', si ? 'true' : 'false');
}

async function sha256(texto) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Los errores de las RPC traen el mensaje que escribimos en SQL (en español).
function mensajeDe(error) {
  const m = error?.message || '';
  if (/Invitación inválida o vencida/.test(m)) return 'Este enlace ya se usó o venció. Pide a tu terapeuta uno nuevo.';
  if (/ya tiene una cuenta vinculada/.test(m)) return 'Esta invitación ya se activó con otro correo. Si fuiste tú, entra con ese correo.';
  if (/terapeuta no puede ser cuenta de paciente/.test(m)) return 'Este correo pertenece a una cuenta de terapeuta. Usa tu correo personal.';
  if (/rate limit|security purposes|too many/i.test(m)) return 'Pediste varios códigos seguidos. Espera un minuto y vuelve a intentarlo.';
  if (/expired|invalid/i.test(m) && /token|otp/i.test(m)) return 'El código no es correcto o ya venció. Revísalo o pide uno nuevo.';
  if (/Ya respondiste el GPS/.test(m)) return 'Ya contaste cómo te fue en esta sesión.';
  if (/activa Evaluaciones/.test(m)) return 'Para responder, activa Evaluaciones en Mi privacidad.';
  if (/Parte inexistente/.test(m)) return 'No encontramos esa sesión. Vuelve a abrir la app.';
  if (/Esta tarea ya se entregó/.test(m)) return 'Esta tarea ya se entregó. Vuelve al inicio para ver lo último.';
  if (/Para guardar tareas activa/.test(m)) return 'Para guardar tareas necesitas tu consentimiento vigente (Mi privacidad).';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'No hay conexión. Revisa tu internet y vuelve a intentarlo.';
  return m || 'Algo salió mal. Vuelve a intentarlo.';
}

const barraCrisis = `
  <a class="crisis" href="tel:911">
    ${icono('telefono')}
    <span><strong>¿Estás en peligro o en crisis?</strong> Llama al ECU 911</span>
  </a>`;

// La barra de arriba, igual en todas las pantallas. Si la pantalla trae un
// botón "Volver" o "Salir", va a la izquierda como flecha o cruz (con el mismo
// id, así cada pantalla lo sigue enlazando igual) y la marca queda a la
// derecha, pequeña. Si no, la marca va a la izquierda.
const cabecera = (derecha = '') => {
  const m = derecha.match(/^<button class="enlace" id="([\w-]+)" type="button">(Volver|Salir)<\/button>$/);
  const entorno = ENTORNO !== 'produccion' ? '<span class="entorno">pruebas</span>' : '';
  if (m) {
    const [, id, texto] = m;
    return `
  <header class="cabecera con-atras">
    <button class="atras" id="${id}" type="button">${icono(texto === 'Salir' ? 'cerrar' : 'atras')}<span>${texto}</span></button>
    <span class="cabecera-der">${entorno}<img class="marca-mini" src="anillo.png" alt="Dafne" width="24" height="24"></span>
  </header>`;
  }
  return `
  <header class="cabecera">
    <span class="marca"><img src="anillo.png" alt="" width="26" height="26">Dafne</span>
    ${entorno}
    <span class="cabecera-der">${derecha}</span>
  </header>`;
};

// Mientras carga: Dafne y los puntos de "escribiendo", no una pantalla vacía.
const cargando = (texto = 'Cargando…') => `
  <main class="centro cargando">
    <img class="cara-cargando" src="${caraDafne('neutral')}" alt="">
    <div class="burbuja de-dafne escribiendo" aria-hidden="true"><span></span><span></span><span></span></div>
    <p class="suave" role="status">${esc(texto)}</p>
  </main>`;

// ── Invitación en la URL ────────────────────────────────────────────────────
// El token va en el fragmento (#), que el navegador nunca envía al servidor.
// Se guarda y se borra de la barra de direcciones para que no quede en el
// historial ni se comparta por accidente al copiar la URL.

function leerInvitacionDeURL() {
  const m = location.hash.match(/[#&]i=([A-Za-z0-9_-]{20,})/);
  if (!m) return;
  almacen.setItem(CLAVE_INVITACION, m[1]);
  history.replaceState(null, '', location.pathname + location.search);
}

const invitacionPendiente = () => almacen.getItem(CLAVE_INVITACION);

// ── Arranque: decide qué pantalla toca ──────────────────────────────────────

async function arrancar() {
  pintar(`${cabecera()}${cargando()}`);

  const { data: { session } } = await sb.auth.getSession();
  if (!session) return pantallaCorreo();

  if (invitacionPendiente()) {
    const { error } = await sb.rpc('canjear_invitacion', { p_token: invitacionPendiente() });
    if (error) {
      // Si ya soy la paciente de esa invitación (volví a abrir el enlace), sigo.
      const yo = await cargarPaciente();
      almacen.removeItem(CLAVE_INVITACION);
      if (!yo) return pantallaError(mensajeDe(error));
    } else {
      almacen.removeItem(CLAVE_INVITACION);
    }
  }

  if (!(await cargarPaciente())) return pantallaSinVinculo();
  await cargarConsentimientos();
  if (!consentimientoVigente()) return chat.bienvenida({ actualizado: consintioAntes() });
  pantallaInicio();
}

async function cargarPaciente() {
  const { data, error } = await sb.from('pacientes')
    .select('id, nombre_visible, menor_de_15, representante').maybeSingle();
  if (error) throw error;
  estado.paciente = data;
  return data;
}

async function cargarConsentimientos() {
  const { data, error } = await sb.from('consentimientos')
    .select('modulo, version_texto, otorgado_por, otorgado_en, revocado_en')
    .order('otorgado_en', { ascending: false });
  if (error) throw error;
  estado.consentimientos = data;
}

const vigente = (clave) => estado.consentimientos.find((c) => c.modulo === clave && !c.revocado_en);
// Tres consentimientos separados (textos.js). Para usar la app hacen falta el
// de terapia y el de la app, vigentes y de la versión actual de su texto: si
// un texto cambió, hay que leerlo y aceptarlo de nuevo. La grabación es
// voluntaria y no bloquea nada.
const alDia = (clave, doc) => vigente(clave)?.version_texto === doc.version;
const terapiaVigente = () => alDia('terapia', TERAPIA);
const appVigente = () => MODULOS.some((m) => alDia(m.clave, APP));
const consentimientoVigente = () => terapiaVigente() && appVigente();
// ¿Había aceptado algo antes (otra versión)? Entonces no es su primera vez.
const consintioAntes = () => estado.consentimientos.some((c) => !c.revocado_en);

// ── Pantalla: correo ────────────────────────────────────────────────────────

function pantallaCorreo() {
  const conInvitacion = !!invitacionPendiente();
  pintar(`
    ${cabecera()}
    <main class="centro">
      <h1 tabindex="-1">${conInvitacion ? 'Tu terapeuta te invitó a Dafne' : 'Entrar a Dafne'}</h1>
      <p class="suave">${conInvitacion
        ? 'Dafne te acompaña entre sesiones. Para empezar, escribe tu correo: te enviaremos un correo para entrar.'
        : 'Escribe el correo con el que activaste Dafne. Te enviaremos un correo para entrar.'}</p>
      <form id="f-correo" class="tarjeta" novalidate>
        <label for="correo">Tu correo</label>
        <input id="correo" type="email" autocomplete="email" inputmode="email" required value="${esc(estado.correo)}">
        <div data-aviso hidden></div>
        <button class="boton" type="submit">Enviarme el correo</button>
      </form>
      ${conInvitacion ? '' : '<p class="nota">¿Es tu primera vez? Necesitas el enlace que te da tu terapeuta.</p>'}
    </main>
    ${barraCrisis}`, '#correo');

  document.getElementById('f-correo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const correo = document.getElementById('correo').value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return aviso('Revisa el correo: parece incompleto.');
    const boton = e.submitter; ocupado(boton, true); aviso('');
    // Solo se crean cuentas nuevas cuando se llega con una invitación.
    const { error } = await sb.auth.signInWithOtp({
      email: correo,
      options: { shouldCreateUser: conInvitacion, emailRedirectTo: location.origin + location.pathname },
    });
    ocupado(boton, false);
    if (error) {
      if (!conInvitacion && /signups? not allowed|not found/i.test(error.message)) {
        return aviso('No encontramos una cuenta con ese correo. Si es tu primera vez, abre el enlace que te dio tu terapeuta.');
      }
      return aviso(mensajeDe(error));
    }
    estado.correo = correo;
    pantallaCodigo();
  });
}

// ── Pantalla: código ────────────────────────────────────────────────────────

function pantallaCodigo() {
  pintar(`
    ${cabecera()}
    <main class="centro">
      <h1 tabindex="-1">Revisa tu correo</h1>
      <p class="suave">Te enviamos un correo a <strong>${esc(estado.correo)}</strong>. Puede tardar un minuto; si no llega, mira en la carpeta de spam.</p>
      <p>Si el correo trae un <strong>enlace</strong>, tócalo desde este mismo dispositivo. Si trae un <strong>código</strong>, escríbelo aquí:</p>
      <form id="f-codigo" class="tarjeta" novalidate>
        <label for="codigo">Código</label>
        <input id="codigo" class="codigo" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="10" required>
        <div data-aviso hidden></div>
        <button class="boton" type="submit">Entrar</button>
      </form>
      <p class="nota"><button class="enlace" id="otro-correo" type="button">Usar otro correo</button></p>
    </main>
    ${barraCrisis}`, '#codigo');

  document.getElementById('otro-correo').addEventListener('click', pantallaCorreo);
  document.getElementById('f-codigo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const codigo = document.getElementById('codigo').value.replace(/\D/g, '');
    if (codigo.length < 6) return aviso('El código tiene al menos 6 dígitos.');
    const boton = e.submitter; ocupado(boton, true); aviso('');
    const { error } = await sb.auth.verifyOtp({ email: estado.correo, token: codigo, type: 'email' });
    ocupado(boton, false);
    if (error) return aviso(mensajeDe(error));
    arrancar();
  });
}

// ── Pantallas de salida ─────────────────────────────────────────────────────

// Un error de carga o de cuenta: Dafne serena, qué pasó en palabras simples y
// qué se puede hacer (reintentar primero; cerrar sesión, si no se arregla).
function pantallaError(texto) {
  pintar(`
    ${cabecera()}
    <main class="centro estado-vacio">
      <img class="cara-estado" src="${caraDafne('serena')}" alt="">
      <h1 tabindex="-1">Algo no salió bien</h1>
      <p class="suave">${esc(texto)}</p>
      <button class="boton" id="reintentar" type="button">Volver a intentar</button>
      <button class="boton secundario" id="salir" type="button">Cerrar sesión</button>
    </main>
    ${barraCrisis}`);
  document.getElementById('reintentar').addEventListener('click', () => location.reload());
  document.getElementById('salir').addEventListener('click', salir);
}

function pantallaSinVinculo() {
  pintar(`
    ${cabecera()}
    <main class="centro">
      <h1 tabindex="-1">Tu cuenta aún no está vinculada</h1>
      <p>Entraste con tu correo, pero todavía no está unido a un proceso terapéutico. Pide a tu terapeuta el enlace de invitación y ábrelo en este teléfono.</p>
      <button class="boton secundario" id="salir" type="button">Cerrar sesión</button>
    </main>
    ${barraCrisis}`);
  document.getElementById('salir').addEventListener('click', salir);
}

async function salir() {
  await sb.auth.signOut();
  estado.paciente = null; estado.consentimientos = [];
  pantallaCorreo();
}

// ── Consentimiento ──────────────────────────────────────────────────────────

// El consentimiento se da en la conversación con Dafne (chat.js), con el
// texto completo de textos.js por partes. Aquí se guarda y se arma el texto
// completo para leerlo (en el chat y en Mi privacidad).

// Quién firma: el paciente (o su representante) y su terapeuta, si ya se sabe.
const datosFirma = () => ({
  nombre: estado.paciente.nombre_visible,
  profesional: estado.partes[0]?.terapeuta || 'que me atiende',
  representante: estado.paciente.menor_de_15 ? estado.paciente.representante : null,
});

// Un documento completo, para leerlo (en el chat y en Mi privacidad).
function documentoHTML(doc) {
  return `<p class="sub">${esc(doc.titulo)}</p>${doc.subtitulo ? `<p class="suave">${esc(doc.subtitulo)}</p>` : ''}
    ${doc.declaracion ? `<p>${esc(doc.declaracion(datosFirma()))}</p>` : ''}${doc.acepto ? `<p>${esc(doc.acepto)}</p>` : ''}
    ${doc.secciones.map((x) => `<h3>${x.n}. ${esc(x.t)}</h3>${parrafos(x.p)}`).join('')}
    <p>${esc(doc.cierre)}</p>
    <p class="nota">Versión del texto: ${esc(doc.version)}</p>`;
}

// Los módulos de la base en que se guarda cada documento.
const modulosDe = (doc) => (doc === APP ? MODULOS.map((m) => m.clave) : [doc.clave]);

// Guarda la aceptación de un documento: una fila por módulo, con la versión y
// la huella del texto. Si había una vigente de otra versión, queda cerrada y
// la nueva la reemplaza (la base no admite dos vigentes por módulo).
async function otorgar(doc, porRepresentante) {
  const huella = await sha256(textoDe(doc));
  for (const modulo of modulosDe(doc)) {
    if (vigente(modulo) && vigente(modulo).version_texto !== doc.version) {
      const { error: e } = await sb.rpc('revocar_consentimiento', { p_modulo: modulo });
      if (e) throw e;
    }
    const { error } = await sb.rpc('otorgar_consentimiento', {
      p_modulo: modulo, p_version: doc.version, p_sha256: huella,
      p_por: porRepresentante ? 'representante' : 'titular',
    });
    if (error) throw error;
  }
  await cargarConsentimientos();
}

async function retirar(doc) {
  for (const modulo of modulosDe(doc)) {
    if (!vigente(modulo)) continue;
    const { error } = await sb.rpc('revocar_consentimiento', { p_modulo: modulo });
    if (error) throw error;
  }
  await cargarConsentimientos();
}

// ── Partes de sesión ────────────────────────────────────────────────────────
// Lo que el paciente recibe después de cada sesión: resumen y acuerdos que el
// terapeuta firmó, y el GPS que él responde. Llegan por mis_partes(), que solo
// devuelve lo firmado y lo propio. Diseño en paciente/DISENO.md.

async function cargarPartes() {
  const { data, error } = await sb.rpc('mis_partes');
  if (error) throw error;
  estado.partes = data || [];
}

const fechaSesion = (f) => (f
  ? new Date(f + 'T12:00:00').toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' })
  : '');

const primerNombre = (s) => (s || '').split(/\s+/)[0];
const puedeResponderGps = () => !!vigente('evaluaciones');
const gpsPendiente = (p) => !p.gps && puedeResponderGps();

function parrafos(texto) {
  return String(texto || '').split(/\n\s*\n/).filter((t) => t.trim())
    .map((t) => `<p>${esc(t.trim())}</p>`).join('');
}

// ── Inicio: la conversación con Dafne ───────────────────────────────────────
// Desde el 28 sep el inicio es un chat con aspecto de WhatsApp (chat.js): Dafne
// guía con lo que hay (resumen y GPS, tareas, diario). Nada regaña por no
// haber entrado.

async function cargarProximaSesion() {
  // Viene de las sesiones programadas del caso; más adelante, de eholo.
  const { data, error } = await sb.rpc('mi_proxima_sesion');
  estado.proxima = error ? null : data;
}

// ── Acuerdos marcables ──────────────────────────────────────────────────────
// Marcar un acuerdo como hecho es para el paciente, no un informe: el
// terapeuta no lo ve (decisión de David, 25 sep; db/13_tareas.sql).

async function cargarHechos() {
  const { data, error } = await sb.from('acuerdos_hechos').select('parte_id, indice');
  if (error) throw error;
  estado.hechos = new Set((data || []).map((h) => `${h.parte_id}:${h.indice}`));
}

const acuerdosMarcables = (parte) => `
  <ul class="acuerdos marcables">${parte.acuerdos.map((a, i) => `
    <li><label class="acuerdo">
      <input type="checkbox" data-acuerdo="${parte.id}:${i}" ${estado.hechos.has(`${parte.id}:${i}`) ? 'checked' : ''}>
      <span>${esc(a)}</span>
    </label></li>`).join('')}
  </ul>`;

function enlazarAcuerdos(raiz = $app) {
  raiz.querySelectorAll('[data-acuerdo]').forEach((c) => c.addEventListener('change', async () => {
    const [parteId, i] = c.dataset.acuerdo.split(':');
    const indice = Number(i);
    const { error } = c.checked
      ? await sb.from('acuerdos_hechos').insert({ parte_id: parteId, indice, paciente_id: estado.paciente.id })
      : await sb.from('acuerdos_hechos').delete().eq('parte_id', parteId).eq('indice', indice);
    if (error) { c.checked = !c.checked; return aviso(mensajeDe(error)); }
    if (c.checked) estado.hechos.add(c.dataset.acuerdo); else estado.hechos.delete(c.dataset.acuerdo);
  }));
}

// Todo lo del proceso del paciente, de una vez.
const cargarTodo = () => Promise.all([cargarPartes(), cargarProximaSesion(), tareas.cargar(), cargarHechos(), mapa.cargar()]);

// El inicio es la portada (portada.js): Dafne, sus globos y seis botones.
function pantallaInicio() {
  return portada.abrir().catch((err) => pantallaError(mensajeDe(err)));
}

// ── Diario ──────────────────────────────────────────────────────────────────
// Vive en diario.js; aquí solo se le pasan las utilidades comunes.

const diario = crearDiario({
  sb, pintar, esc, cabecera, barraCrisis, aviso, ocupado, mensajeDe, almacen, estado,
  volverAlInicio: () => pantallaInicio(),
  pantallaCrisis: (opciones) => pantallaCrisis(opciones),
});

// ── Tareas ──────────────────────────────────────────────────────────────────
// Viven en tareas.js.

const tareas = crearTareas({
  sb, pintar, esc, cabecera, barraCrisis, aviso, ocupado, mensajeDe, estado, primerNombre,
  volverAlInicio: () => pantallaInicio(),
  pantallaCrisis: (opciones) => pantallaCrisis(opciones),
  abrirRecurso: (clave, volver) => recursos.abrir(clave, volver),
});

const chat = crearChat({
  sb, esc, pintar, estado, GPS, diario, tareas, cargarTodo, primerNombre, fechaSesion,
  gpsPendiente, acuerdosMarcables, enlazarAcuerdos, parrafos, mensajeDe,
  pantallaSesiones: () => pantallaSesiones(),
  pantallaPrivacidad: () => pantallaPrivacidad(),
  pantallaCrisis: (opciones) => pantallaCrisis(opciones),
  pantallaRecursos: () => recursos.pantallaLista(),
  abrirRecurso: (clave, volver) => recursos.abrir(clave, volver),
  pantallaCategoria: (grupo, volver) => recursos.pantallaCategoria(grupo, volver),
  TERAPIA, GRABACION, APP, datosFirma, documentoHTML, otorgar,
  falta: { terapia: () => !terapiaVigente(), app: () => !appVigente() },
  irAPortada: () => pantallaInicio(),
  mapaNuevo: () => mapa.nuevo(),
  irAMapa: () => mapa.pantalla(),
});

// ── Portada, historial y recursos ───────────────────────────────────────────

const historial = crearHistorial({
  pintar, esc, cabecera, barraCrisis, estado, diario, chat, volverAlInicio: () => pantallaInicio(),
});
const recursos = crearRecursos({
  pintar, esc, cabecera, barraCrisis, volverAlInicio: () => pantallaInicio(), planDeCrisis: () => tareas.planDeCrisis(),
  escribir: (tema) => chat.abrir({ intencion: 'diario', tema }),
  escribirCon: (plantilla) => chat.abrir({ intencion: 'diario', plantilla }),
  pacienteId: () => estado.paciente?.id,
});
const mapa = crearMapa({
  sb, pintar, esc, cabecera, barraCrisis, estado, chat, primerNombre, volverAlInicio: () => pantallaInicio(),
});
const portada = crearPortada({
  pintar, esc, estado, entorno: ENTORNO, cargarTodo, primerNombre, fechaSesion, gpsPendiente, tareas, chat,
  pantallaHistorial: () => historial.abrir(),
  mapa,
  pantallaRecursos: () => recursos.pantallaLista(),
  pantallaPrivacidad: () => pantallaPrivacidad(),
  pantallaCrisis: (opciones) => pantallaCrisis(opciones),
  pantallaError, mensajeDe,
});

// ── Pantalla: crisis ────────────────────────────────────────────────────────
// Primero la ayuda, sin preguntas antes (paciente/DISENO.md, "Crisis"). La
// alerta sin contenido ya salió al terapeuta antes de llegar aquí; si no hubo
// alerta (una tarea entregada), `nota` dice qué va a pasar en su lugar. Si el
// paciente escribió su plan de crisis, se le muestra aquí. Con `manual`, la
// abrió el paciente desde el botón de ayuda: no hubo ninguna alerta.

//
// 23 oct (David): además de llamar, saber qué hacer. Primero siguen los
// teléfonos (el 911 arriba: atiende las 24 horas; el horario de la 171 está por
// confirmar) y el plan de crisis; debajo, el kit de crisis (crisis.js).
// 5 nov (protocolo de crisis): arriba, el triaje. "Estoy en peligro" = nivel 3
// aquí mismo (con aviso al terapeuta); "lo estoy pasando muy mal" = la
// contención de Dafne en el chat. El 911 sigue a un toque antes de responder.
function pantallaCrisis(opciones = {}) {
  const { alContinuar, nota, manual = false } = opciones;
  const aqui = () => pantallaCrisis(opciones);
  pintar(`
    ${cabecera()}
    <main class="crisis-pantalla">
      <div class="crisis-arriba">
        <img class="cara-ayuda" src="${caraDafne('serena')}" alt="" width="96" height="96">
        <h1 tabindex="-1">${manual ? 'Ayuda ahora' : 'Esto es importante'}</h1>
        <p>${manual ? 'No tienes que sostenerlo en soledad. Vamos paso a paso.'
          : 'Lo que escribiste suena a que estás pasando por algo muy difícil. No tienes que sostenerlo en soledad.'}</p>
        <p class="afirmacion">¿Estás en peligro ahora mismo?</p>
        <a class="boton boton-urgente" href="tel:911">${icono('telefono')} Llamar al ECU 911 · 24 horas</a>
        <div class="triaje" id="cr-triaje">
          <button class="boton secundario" type="button" id="cr-peligro">Sí, estoy en peligro</button>
          <button class="boton secundario" type="button" id="cr-mal">No, pero lo estoy pasando muy mal</button>
        </div>
        <div class="tarjeta crisis-chat nivel-3" id="cr-nivel3" hidden>${htmlNivel3()}</div>
      </div>
      ${manual ? '' : `<p class="aviso aviso-info">${esc(nota || 'Tu terapeuta va a recibir un aviso de que pasó algo, sin nada de lo que escribiste. Lo verá en su horario de trabajo: no es una respuesta inmediata. Si necesitas ayuda ahora, llama.')}</p>`}
      ${tareas.planDeCrisis()}
      ${htmlKitCrisis(esc, { proxima: estado.proxima, fechaSesion, terapeuta: primerNombre(estado.partes[0]?.terapeuta) })}
      <button class="boton secundario" id="crisis-seguir" type="button">${manual ? 'Volver' : 'Continuar'}</button>
    </main>
    ${barraCrisis}`);
  document.getElementById('crisis-seguir').addEventListener('click', () => (alContinuar || pantallaInicio)());
  document.getElementById('cr-peligro').addEventListener('click', () => {
    sb.rpc('registrar_alerta_privada', { p_origen: 'chat', p_nivel: 3 });
    document.getElementById('cr-triaje').hidden = true;
    const n3 = document.getElementById('cr-nivel3');
    n3.hidden = false;
    n3.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  document.getElementById('cr-mal').addEventListener('click', () => chat.abrir({ intencion: 'contencion' }));
  enlazarKitCrisis({
    abrirRecurso: (clave) => recursos.abrir(clave, aqui),
    escribir: (tema) => chat.abrir({ intencion: 'diario', tema }),
  });
}

// ── Pantalla: el parte ──────────────────────────────────────────────────────

async function pantallaParte(parte, volver = pantallaInicio) {
  const terapeuta = primerNombre(parte.terapeuta) || 'tu terapeuta';
  const suyas = estado.tareas.filter((t) => t.parte_id === parte.id);
  const gps = parte.gps ? `
    <section class="tarjeta" aria-labelledby="t-gps">
      <h2 id="t-gps">Cómo te fue</h2>
      ${GPS.afirmaciones.map((a) => `
        <div class="medida">
          <span>${esc(a.texto)}</span>
          <span class="barra" role="img" aria-label="${parte.gps[a.clave]} de 100"><span style="width:${Number(parte.gps[a.clave]) || 0}%"></span></span>
        </div>`).join('')}
      ${GPS.abiertas.filter((a) => parte.gps[a.clave]).map((a) => `
        <h3>${esc(a.texto)}</h3><p class="cita">${esc(parte.gps[a.clave])}</p>`).join('')}
    </section>` : (gpsPendiente(parte) ? `
    <p class="nota">¿Quieres contarle a ${esc(terapeuta)} cómo te fue?
      <button class="enlace" id="parte-gps" type="button">Responder</button></p>` : '');

  pintar(`
    ${cabecera('<button class="enlace" id="parte-volver" type="button">Volver</button>')}
    <main>
      <h1 tabindex="-1">Sesión ${esc(parte.numero)}</h1>
      <p class="suave">${esc(fechaSesion(parte.fecha))} · con ${esc(parte.terapeuta || 'tu terapeuta')}</p>
      ${parte.acuerdos?.length ? `
        <section class="tarjeta destacada" aria-labelledby="t-acuerdos">
          <h2 id="t-acuerdos">Lo que acordamos</h2>
          ${acuerdosMarcables(parte)}
          <p class="nota">Solo tú ves lo que marcas.</p>
          <div data-aviso hidden></div>
        </section>` : ''}
      ${suyas.length ? `
        <section aria-labelledby="t-tareas-sesion">
          <h2 id="t-tareas-sesion" class="subtitulo">Tareas de esta sesión</h2>
          <ul class="lista-sesiones compacta">${suyas.map(tareas.fila).join('')}</ul>
        </section>` : ''}
      <section class="tarjeta resumen" aria-labelledby="t-resumen">
        <h2 id="t-resumen">Lo que hablamos</h2>
        ${parrafos(parte.resumen)}
        ${firma(parte.terapeuta, esc, 'Lo revisó y firmó')}
      </section>
      ${gps}
    </main>
    ${barraCrisis}`);

  document.getElementById('parte-volver').addEventListener('click', volver);
  document.getElementById('parte-gps')?.addEventListener('click', () => chat.contarGps(parte));
  enlazarAcuerdos();
  tareas.enlazarFilas(() => pantallaParte(parte, volver));
  if (!parte.visto) {
    const { error } = await sb.rpc('marcar_parte_visto', { p_parte: parte.id });
    if (!error) parte.visto = true;
  }
}

// ── Pantalla: mis sesiones (la bitácora) ────────────────────────────────────

const cuantos = (n, uno, varios) => (n ? `${n} ${n === 1 ? uno : varios}` : '');

function pantallaSesiones() {
  pintar(`
    ${cabecera('<button class="enlace" id="ses-volver" type="button">Volver</button>')}
    <main>
      <h1 tabindex="-1">Mis sesiones</h1>
      ${estado.partes.length ? '' : `<div class="estado-vacio">
        <img class="cara-estado" src="${caraDafne('neutral')}" alt="">
        <p>Todavía no hay resúmenes de sesión.</p>
        <p class="suave">Después de cada sesión, tu terapeuta te deja aquí lo que hablaron y lo que acordaron.</p>
      </div>`}
      <ul class="lista-sesiones">
        ${estado.partes.map((p) => `
          <li><button type="button" data-parte="${p.id}">
            <strong>Sesión ${esc(p.numero)}</strong>
            <span class="suave">${esc([fechaSesion(p.fecha), cuantos(p.acuerdos?.length, 'acuerdo', 'acuerdos'),
              cuantos(estado.tareas.filter((t) => t.parte_id === p.id).length, 'tarea', 'tareas')].filter(Boolean).join(' · '))}</span>
            ${p.acuerdos?.[0] ? `<span class="nota">${esc(p.acuerdos[0])}</span>` : ''}
          </button></li>`).join('')}
      </ul>
    </main>
    ${barraCrisis}`);
  document.getElementById('ses-volver').addEventListener('click', pantallaInicio);
  $app.querySelectorAll('[data-parte]').forEach((b) => b.addEventListener('click', () => {
    pantallaParte(estado.partes.find((p) => p.id === b.dataset.parte), pantallaSesiones);
  }));
}

// ── Pantalla: mi privacidad ─────────────────────────────────────────────────

// Los tres consentimientos, cada uno con su fecha, su texto y lo que se puede
// hacer con él. El de terapia no se retira desde aquí: dejar la terapia se
// conversa con el terapeuta, y la historia clínica se conserva por ley.
function pantallaPrivacidad() {
  const fecha = (c) => new Date(c.otorgado_en).toLocaleDateString('es-EC');
  const quien = (c) => (c.otorgado_por === 'representante' ? ', por medio de tu representante' : '');
  const ter = vigente('terapia');
  const app = MODULOS.map((m) => vigente(m.clave)).find(Boolean);
  const grab = vigente('grabacion');
  pintar(`
    ${cabecera('<button class="enlace" id="volver" type="button">Volver</button>')}
    <main>
      <h1 tabindex="-1">Mi privacidad</h1>
      <div data-aviso hidden></div>

      <section class="tarjeta" aria-labelledby="p-ter">
        <h2 id="p-ter">Tu terapia</h2>
        <p class="suave">${ter ? `Aceptado el ${esc(fecha(ter))}${quien(ter)}. Versión ${esc(ter.version_texto)}.` : 'Sin aceptar.'}</p>
        <details class="legal"><summary>Leer el consentimiento para la psicoterapia</summary>${documentoHTML(TERAPIA)}</details>
        <p class="nota">Para revocarlo o dejar la terapia, conversa con tu terapeuta o escribe a ${esc(CONTACTO_DATOS)}. Tu historia clínica se conserva por ley.</p>
      </section>

      <section class="tarjeta" aria-labelledby="p-grab">
        <h2 id="p-grab">Grabación de tus sesiones</h2>
        <p class="suave">${grab ? `Autorizada el ${esc(fecha(grab))}${quien(grab)}.` : 'No autorizada: tus sesiones no se graban.'}</p>
        <details class="legal"><summary>Leer la autorización</summary>${documentoHTML(GRABACION)}</details>
        <button class="boton secundario ${grab ? 'peligro' : ''}" id="grabacion" type="button">${grab ? 'Retirar la autorización' : 'Autorizar la grabación'}</button>
      </section>

      <section class="tarjeta" aria-labelledby="p-app">
        <h2 id="p-app">La app Dafne</h2>
        <p class="suave">${app ? `Aceptado el ${esc(fecha(app))}${quien(app)}. Versión ${esc(app.version_texto)}.` : 'Sin aceptar.'}</p>
        <details class="legal"><summary>Leer el consentimiento de la app</summary>${documentoHTML(APP)}</details>
        <button class="boton secundario peligro" id="retirar" type="button">Retirar mi consentimiento para usar Dafne</button>
        <p class="nota">Si lo retiras, dejas de usar Dafne hasta que lo vuelvas a dar. Lo que ya compartiste con tu terapeuta queda en tu historia clínica.</p>
      </section>

      <div class="acciones">
        <button class="boton secundario" id="descargar" type="button">Descargar mis datos</button>
        <button class="boton secundario" id="salir" type="button">Cerrar sesión</button>
      </div>
      <p class="nota">Para corregir o eliminar tus datos escribe a ${esc(CONTACTO_DATOS)}.</p>
    </main>
    ${barraCrisis}`);

  document.getElementById('volver').addEventListener('click', pantallaInicio);
  document.getElementById('salir').addEventListener('click', salir);
  document.getElementById('descargar').addEventListener('click', descargarMisDatos);
  document.getElementById('grabacion').addEventListener('click', async (e) => {
    const pregunta = grab
      ? '¿Retirar la autorización? Tus próximas sesiones no se grabarán. Tu terapia sigue igual.'
      : '¿Autorizas que tus sesiones se graben y se transcriban en las condiciones de la autorización?';
    if (!confirm(pregunta)) return;
    ocupado(e.currentTarget, true);
    try { await (grab ? retirar(GRABACION) : otorgar(GRABACION, estado.paciente.menor_de_15)); }
    catch (err) { ocupado(e.currentTarget, false); return aviso(mensajeDe(err)); }
    pantallaPrivacidad();
  });
  document.getElementById('retirar').addEventListener('click', async (e) => {
    if (!confirm('¿Retirar tu consentimiento para usar Dafne? Dejarás de usarla hasta que lo vuelvas a dar. No tienes que explicar por qué.')) return;
    ocupado(e.currentTarget, true);
    try { await retirar(APP); } catch (err) { ocupado(e.currentTarget, false); return aviso(mensajeDe(err)); }
    chat.bienvenida({ retirado: true });
  });
}

// Derecho de acceso y portabilidad (arts. 13 y 17): todo lo que la base
// guarda del paciente y que él puede leer, en un archivo. Incluye sus
// sesiones (resumen, acuerdos y lo que respondió en el GPS), sus tareas y su diario,
// descifrado aquí si este teléfono tiene el código.
async function descargarMisDatos(e) {
  const boton = e?.currentTarget; ocupado(boton, true); aviso('');
  try {
    const [{ data: ficha, error: e1 }, { data: uso, error: e2 }] = await Promise.all([
      sb.from('pacientes').select('nombre_visible, menor_de_15, representante, creado_en').maybeSingle(),
      sb.from('uso_diario').select('fecha, modulo, eventos, minutos').order('fecha'),
      cargarPartes(), tareas.cargar(), cargarHechos(),
    ]);
    if (e1 || e2) throw e1 || e2;
    const diarioLegible = await diario.exportar();
    const { data: { user } } = await sb.auth.getUser();
    const paquete = {
      generado_en: new Date().toISOString(),
      responsable: 'EJE Procesos de Cambio Humano',
      cuenta: { correo: user?.email },
      ficha,
      consentimientos: estado.consentimientos,
      sesiones: estado.partes.map((p) => ({
        numero: p.numero, fecha: p.fecha, terapeuta: p.terapeuta,
        resumen: p.resumen,
        acuerdos: (p.acuerdos || []).map((texto, i) => ({ texto, lo_marque_como_hecho: estado.hechos.has(`${p.id}:${i}`) })),
        como_me_fue: p.gps ? {
          ...Object.fromEntries(GPS.afirmaciones.map((a) => [a.texto, p.gps[a.clave]])),
          ...Object.fromEntries(GPS.abiertas.map((a) => [a.texto, p.gps[a.clave] || null])),
        } : null,
      })),
      tareas: estado.tareas.map((t) => ({
        hoja: t.material.titulo, estado: t.estado, instrucciones: t.instrucciones, para: t.vence,
        asignada_en: t.asignada_en, entregada_en: t.entregada_en,
        respuestas: tareas.esCuestionario(t)
          ? t.material.campos[0].items.map((i) => ({ pregunta: i.texto,
            respuesta: t.material.campos[0].opciones.find((o) => o.v === t.respuestas?.[i.clave])?.t ?? null }))
          : (t.material.campos || []).filter((c) => t.respuestas?.[c.clave] != null && t.respuestas[c.clave] !== '')
            .map((c) => ({ pregunta: c.pregunta, respuesta: t.respuestas[c.clave] })),
      })),
      mapas_compartidos: estado.mapas.map((m) => ({ compartido_en: m.compartido_en, nota: m.nota, ...m.contenido })),
      diario: diarioLegible ?? 'Tu diario está cifrado y el código no está en este teléfono. Ábrelo aquí con tu código y vuelve a descargar.',
      uso_de_la_app: uso || [],
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(paquete, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'mis-datos-dafne.json' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    aviso('Listo. El archivo tiene tu diario sin cifrar: guárdalo en un lugar seguro.', 'info');
  } catch (err) {
    aviso(mensajeDe(err));
  } finally {
    ocupado(boton, false);
  }
}

// ── Inicio ──────────────────────────────────────────────────────────────────

leerInvitacionDeURL();
// Si la app ya estaba abierta y llega un enlace de invitación, cambia solo el
// fragmento (#) y el navegador no recarga: hay que atenderlo a mano.
window.addEventListener('hashchange', () => {
  if (!/[#&]i=/.test(location.hash)) return;
  leerInvitacionDeURL();
  estado.correo = '';
  arrancar().catch((err) => pantallaError(mensajeDe(err)));
});
sb.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT' && estado.paciente) pantallaCorreo(); });

// Teclado del teléfono: la pantalla útil es la que queda por encima. Android
// ya la achica (interactive-widget en index.html); en iPhone se calcula aquí.
// El chat usa esta altura para que la caja de escribir nunca quede tapada.
if (window.visualViewport) {
  const vv = window.visualViewport;
  const ajustar = () => {
    document.documentElement.style.setProperty('--alto-visible', `${Math.round(vv.height)}px`);
    const hilo = document.getElementById('hilo');
    if (hilo && document.activeElement?.id === 'mensaje') {
      window.scrollTo(0, 0);
      hilo.scrollTop = hilo.scrollHeight;
    }
  };
  vv.addEventListener('resize', ajustar);
  ajustar();
}
arrancar().catch((err) => pantallaError(mensajeDe(err)));

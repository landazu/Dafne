// Dafne · app del paciente
//
// Flujo:
//   enlace de invitación (#i=TOKEN) → correo → código o enlace del correo →
//   canje de la invitación → consentimiento por módulo → hoy
//   hoy → parte de sesión (GPS conversado → resumen y acuerdos) → mis sesiones
//
// Se entra con un CÓDIGO o con el ENLACE del correo; la app acepta ambos.
// El código es lo preferible: el enlace se abre en el navegador por defecto,
// que a menudo no es donde el paciente tiene la app. Pero mostrar el código
// exige editar la plantilla de correo, y en el plan gratuito de Supabase eso
// requiere un servicio de correo propio (SMTP). Hasta tenerlo, el correo que
// llega trae solo el enlace.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.116.0/+esm';
import { SUPABASE_URL, SUPABASE_KEY, ENTORNO } from './config.js';
import { VERSION, GENERAL, MODULOS, CONTACTO_DATOS, GPS, textoCompleto } from './textos.js';
import { crearDiario } from './diario.js';
import { crearTareas } from './tareas.js';
import { icono, saludo, fechaDeHoy, aplicarTema, progreso } from './ui.js';
import { chatDisponible } from './ia.js';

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
};

// ── Utilidades ──────────────────────────────────────────────────────────────

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function pintar(html, enfocar) {
  aplicarTema();
  document.body.classList.toggle('en-inicio', html.includes('class="inicio"'));
  $app.innerHTML = html;
  const f = enfocar && $app.querySelector(enfocar);
  (f || $app.querySelector('h1'))?.focus();
  window.scrollTo(0, 0);
}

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

const cabecera = (derecha = '') => `
  <header class="cabecera">
    <span class="marca"><img src="anillo.png" alt="" width="26" height="26">Dafne</span>
    ${ENTORNO !== 'produccion' ? '<span class="entorno">pruebas</span>' : ''}
    <span class="cabecera-der">${derecha}</span>
  </header>`;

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
  pintar(`${cabecera()}<main class="centro"><p class="suave" role="status">Cargando…</p></main>`);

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
  if (!consentimientoVigente()) return pantallaConsentimiento();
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
// El consentimiento es único (v0.2): se otorgan todos los módulos a la vez y
// se retiran todos a la vez. Basta con que haya alguno vigente.
const consentimientoVigente = () => MODULOS.some((m) => vigente(m.clave));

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

function pantallaError(texto) {
  pintar(`
    ${cabecera()}
    <main class="centro">
      <h1 tabindex="-1">No pudimos activar tu cuenta</h1>
      <p>${esc(texto)}</p>
      <button class="boton secundario" id="salir" type="button">Cerrar sesión</button>
    </main>
    ${barraCrisis}`);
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

// ── Pantalla: consentimiento ────────────────────────────────────────────────

function bloqueGeneral() {
  return `
    <section class="tarjeta legal" aria-labelledby="t-general">
      <h2 id="t-general">${esc(GENERAL.titulo)}</h2>
      ${GENERAL.secciones.map((s) => `<h3>${esc(s.t)}</h3><p>${esc(s.p)}</p>`).join('')}
    </section>`;
}

function pantallaConsentimiento() {
  const p = estado.paciente;
  const porRepresentante = p.menor_de_15;
  const retirado = estado.consentimientos.length > 0;
  pintar(`
    ${cabecera()}
    <main>
      <h1 tabindex="-1">Antes de empezar</h1>
      <p class="suave">${retirado
        ? 'Retiraste tu consentimiento. Para volver a usar Dafne, léelo de nuevo y acéptalo.'
        : 'Lee con calma. Es lo que Dafne hace con lo que escribes y respondes.'}</p>
      ${porRepresentante ? `<p class="aviso aviso-info">Como tienes menos de 15 años, este consentimiento lo da tu representante legal, <strong>${esc(p.representante)}</strong> (art. 21 de la Ley de Protección de Datos).</p>` : ''}
      ${bloqueGeneral()}
      <section class="tarjeta legal" aria-labelledby="t-incluye">
        <h2 id="t-incluye">Qué incluye Dafne</h2>
        ${MODULOS.map((m) => `<h3>${esc(m.titulo)}</h3><p>${esc(m.texto)}</p>`).join('')}
        <p class="nota">Tu terapeuta decide qué partes de Dafne usas y con qué límites.</p>
      </section>
      <form id="f-consent" novalidate>
        <label class="confirmar">
          <input type="checkbox" id="leido" required>
          <span>${porRepresentante
            ? `Soy ${esc(p.representante)}, representante legal. Leí esta información y doy mi consentimiento.`
            : 'Leí esta información y doy mi consentimiento.'}</span>
        </label>
        <div data-aviso hidden></div>
        <button class="boton" type="submit">Aceptar y continuar</button>
        <p class="nota">Versión del texto: ${esc(VERSION)}</p>
      </form>
    </main>
    ${barraCrisis}`);

  document.getElementById('f-consent').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!document.getElementById('leido').checked) return aviso('Confirma que leíste la información para continuar.');
    const boton = e.submitter; ocupado(boton, true); aviso('');
    try {
      await otorgarTodo(porRepresentante);
      await cargarConsentimientos();
      pantallaInicio();
    } catch (err) {
      ocupado(boton, false);
      aviso(mensajeDe(err));
    }
  });
}

// Una fila por módulo, todas con la misma versión y la huella del texto
// completo: así la base conserva el detalle aunque el paciente acepte una vez.
async function otorgarTodo(porRepresentante) {
  const huella = await sha256(textoCompleto());
  for (const m of MODULOS) {
    const { error } = await sb.rpc('otorgar_consentimiento', {
      p_modulo: m.clave, p_version: VERSION, p_sha256: huella,
      p_por: porRepresentante ? 'representante' : 'titular',
    });
    if (error) throw error;
  }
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

// ── Pantalla: inicio ────────────────────────────────────────────────────────
// Dividida en dos (decisión de David, 23 sep):
//   arriba, TU PROCESO: próxima sesión, accesos a sesiones y tareas, lo que
//     hay POR HACER (GPS, tareas) y los acuerdos de la semana, que el
//     paciente marca como hechos. Más adelante, cuestionarios.
//   abajo, TU DIARIO: privado, para escribir o dictar.
// Flotando, el botón para conversar con Dafne. Nada regaña por no haber entrado.

async function cargarProximaSesion() {
  // Viene de las sesiones programadas del caso; más adelante, de eholo.
  const { data, error } = await sb.rpc('mi_proxima_sesion');
  estado.proxima = error ? null : data;
}

// Si lo de arriba no cabe, se nota que sigue más abajo: un borde que se
// desvanece mientras quede algo por ver (QA del 25 sep: los acuerdos quedaban
// ocultos sin que nada lo indicara).
function marcarDesborde() {
  const zona = $app.querySelector('.proceso');
  if (!zona) return;
  const revisar = () => zona.classList.toggle('desborda',
    zona.scrollHeight - zona.scrollTop - zona.clientHeight > 4);
  zona.addEventListener('scroll', revisar, { passive: true });
  revisar();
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

function enlazarAcuerdos() {
  $app.querySelectorAll('[data-acuerdo]').forEach((c) => c.addEventListener('change', async () => {
    const [parteId, i] = c.dataset.acuerdo.split(':');
    const indice = Number(i);
    const { error } = c.checked
      ? await sb.from('acuerdos_hechos').insert({ parte_id: parteId, indice, paciente_id: estado.paciente.id })
      : await sb.from('acuerdos_hechos').delete().eq('parte_id', parteId).eq('indice', indice);
    if (error) { c.checked = !c.checked; return aviso(mensajeDe(error)); }
    if (c.checked) estado.hechos.add(c.dataset.acuerdo); else estado.hechos.delete(c.dataset.acuerdo);
  }));
}

async function pantallaInicio() {
  try { await Promise.all([cargarPartes(), cargarProximaSesion(), tareas.cargar(), cargarHechos()]); }
  catch (err) { return pantallaError(mensajeDe(err)); }
  const nombre = primerNombre(estado.paciente.nombre_visible);
  const ultimo = estado.partes[0];
  const nuevo = ultimo && !ultimo.visto;
  const vigenteAcuerdos = estado.partes.find((p) => p.visto) || ultimo;

  const proxima = estado.proxima ? `
    <p class="proxima">${icono('calendario')}
      <span><span class="suave">Próxima sesión</span><strong>${esc(fechaSesion(estado.proxima))}</strong></span></p>` : '';

  let destacado = '';
  if (nuevo) {
    destacado = `
      <section class="tarjeta destacada" aria-labelledby="t-nuevo">
        <h3 id="t-nuevo">Tu sesión del ${esc(fechaSesion(ultimo.fecha))}</h3>
        <p>${esc(primerNombre(ultimo.terapeuta) || 'Tu terapeuta')} te dejó el resumen y lo que acordaron.</p>
        <button class="boton" type="button" data-abrir="${ultimo.id}">
          ${gpsPendiente(ultimo) ? 'Cuéntame cómo te fue' : 'Ver lo que acordamos'}</button>
      </section>`;
  }

  // Por hacer: el GPS pendiente y las tareas, lo más próximo primero.
  const gpsFila = !nuevo && ultimo && gpsPendiente(ultimo) ? `
    <p class="pendiente-gps">
      <span>¿Cómo te fue en tu sesión del ${esc(fechaSesion(ultimo.fecha))}?</span>
      <button class="enlace" type="button" data-gps="${ultimo.id}">Contar</button>
    </p>` : '';
  const pendientes = tareas.pendientes();
  const porHacer = gpsFila || pendientes.length ? `
    <section class="por-hacer" aria-labelledby="t-por-hacer">
      <p class="etiqueta-pequena" id="t-por-hacer">Por hacer</p>
      ${gpsFila}
      ${pendientes.length ? `<ul class="lista-sesiones compacta">${pendientes.map(tareas.fila).join('')}</ul>` : ''}
    </section>` : '';

  const atajos = estado.partes.length || estado.tareas.length ? `
    <nav class="atajos" aria-label="Ver lo anterior">
      ${estado.partes.length ? '<button type="button" id="ir-sesiones">Mis sesiones</button>' : ''}
      ${estado.tareas.length ? '<button type="button" id="ir-tareas">Mis tareas</button>' : ''}
    </nav>` : '';

  const acuerdos = vigenteAcuerdos && !nuevo && vigenteAcuerdos.acuerdos?.length ? `
    <section class="semana" aria-labelledby="t-semana">
      <p class="etiqueta-pequena" id="t-semana">Esta semana acordamos</p>
      ${acuerdosMarcables(vigenteAcuerdos)}
      <p class="nota">Márcalos cuando los hagas. Solo tú ves lo que marcas.</p>
      <p class="nota">De tu sesión del ${esc(fechaSesion(vigenteAcuerdos.fecha))} ·
        <button class="enlace" type="button" data-abrir="${vigenteAcuerdos.id}">ver la sesión</button></p>
    </section>` : '';

  const vacio = !ultimo ? `
    <p class="suave">Después de tu próxima sesión, aquí vas a encontrar lo que conversaron, lo que acordaron y lo que tu terapeuta te pida para la semana.</p>` : '';

  pintar(`
    ${cabecera('<button class="enlace" id="ir-privacidad" type="button">Mi privacidad</button>')}
    <main class="inicio">
      <h1 tabindex="-1" class="saludo">${saludo()}${nombre ? ', ' + esc(nombre) : ''}</h1>
      <p class="fecha-hoy">${esc(fechaDeHoy())}</p>

      <section class="mitad proceso" aria-label="Tu proceso">
        ${proxima}${atajos}${destacado}${porHacer}${acuerdos}${vacio}
        <div data-aviso hidden></div>
      </section>

      <section class="mitad diario ${chatDisponible ? 'con-fab' : ''}" aria-labelledby="t-diario">
        <p class="etiqueta-pequena">${icono('candado')}<span id="t-diario">Tu diario · solo tú lo lees</span></p>
        <p class="invita">¿Qué quieres contar hoy?</p>
        <button class="boton" id="ir-diario" type="button">Escribir o dictar</button>
      </section>
    </main>
    ${chatDisponible ? `<button class="fab" id="ir-chat" type="button" aria-label="Chatea con Dafne">
      <img src="anillo.png" alt="" width="40" height="40"><span class="fab-texto">Dafne</span>
    </button>` : ''}
    ${barraCrisis}`);

  document.getElementById('ir-privacidad').addEventListener('click', pantallaPrivacidad);
  document.getElementById('ir-sesiones')?.addEventListener('click', pantallaSesiones);
  document.getElementById('ir-tareas')?.addEventListener('click', tareas.pantallaLista);
  tareas.enlazarFilas(pantallaInicio);
  enlazarAcuerdos();
  document.getElementById('ir-diario').addEventListener('click', pantallaDiario);
  document.getElementById('ir-chat')?.addEventListener('click', pantallaChat);
  marcarDesborde();
  $app.querySelectorAll('[data-abrir]').forEach((b) => b.addEventListener('click', () => {
    const p = estado.partes.find((x) => x.id === b.dataset.abrir);
    gpsPendiente(p) && !p.visto ? pantallaGps(p) : pantallaParte(p);
  }));
  $app.querySelectorAll('[data-gps]').forEach((b) => b.addEventListener('click', () => {
    pantallaGps(estado.partes.find((x) => x.id === b.dataset.gps));
  }));
}

// ── Diario ──────────────────────────────────────────────────────────────────
// Vive en diario.js; aquí solo se le pasan las utilidades comunes.

const diario = crearDiario({
  sb, pintar, esc, cabecera, barraCrisis, aviso, ocupado, mensajeDe, almacen, estado,
  volverAlInicio: () => pantallaInicio(),
  pantallaCrisis: (opciones) => pantallaCrisis(opciones),
});
function pantallaDiario() { diario.abrir(); }

// ── Tareas ──────────────────────────────────────────────────────────────────
// Viven en tareas.js.

const tareas = crearTareas({
  sb, pintar, esc, cabecera, barraCrisis, aviso, ocupado, mensajeDe, estado, primerNombre,
  volverAlInicio: () => pantallaInicio(),
  pantallaCrisis: (opciones) => pantallaCrisis(opciones),
});

// ── Pantalla: crisis ────────────────────────────────────────────────────────
// Primero la ayuda, sin preguntas antes (paciente/DISENO.md, "Crisis"). La
// alerta sin contenido ya salió al terapeuta antes de llegar aquí; si no hubo
// alerta (una tarea entregada), `nota` dice qué va a pasar en su lugar. Si el
// paciente escribió su plan de crisis, se le muestra aquí.

function pantallaCrisis({ alContinuar, nota } = {}) {
  pintar(`
    ${cabecera()}
    <main class="centro">
      <h1 tabindex="-1">Esto es importante</h1>
      <p>Lo que escribiste suena a que estás pasando por algo muy difícil. No tienes que sostenerlo en soledad.</p>
      <a class="boton" href="tel:171">Llamar a la línea 171 · opción 6</a>
      <a class="boton" href="tel:911">Llamar al ECU 911</a>
      <p class="suave">Si puedes, busca a alguien de confianza para que te acompañe ahora.</p>
      ${tareas.planDeCrisis()}
      <p class="aviso aviso-info">${esc(nota || 'Tu terapeuta va a recibir un aviso de que pasó algo, sin nada de lo que escribiste. Lo verá en su horario de trabajo: no es una respuesta inmediata. Si necesitas ayuda ahora, llama.')}</p>
      <p><button class="enlace" id="crisis-seguir" type="button">Continuar</button></p>
    </main>
    ${barraCrisis}`);
  document.getElementById('crisis-seguir').addEventListener('click', () => (alContinuar || pantallaInicio)());
}

// ── Pantalla: chat con Dafne (en construcción) ─────────────────────────────

function pantallaChat() {
  pintar(`
    ${cabecera('<button class="enlace" id="chat-volver" type="button">Volver</button>')}
    <main class="centro">
      <h1 tabindex="-1">Chatea con Dafne</h1>
      <p>Dafne te va a ayudar a tener presente lo que trabajas con tu terapeuta: tus objetivos, tus valores, lo que acordaron.</p>
      <p class="aviso aviso-info">Estamos terminando de construirla. Muy pronto.</p>
    </main>
    ${barraCrisis}`);
  document.getElementById('chat-volver').addEventListener('click', pantallaInicio);
}

// ── Pantalla: GPS conversado ────────────────────────────────────────────────
// Una afirmación por pantalla, con las palabras exactas del cuaderno. Dafne
// solo pone el marco. Antes de empezar, el paciente sabe que esto SÍ lo lee su
// terapeuta: es lo contrario de sus conversaciones con Dafne.

function pantallaGps(parte, paso = 0, respuestas = {}) {
  const terapeuta = primerNombre(parte.terapeuta) || 'tu terapeuta';
  const total = GPS.afirmaciones.length + GPS.abiertas.length;
  const volver = `<button class="enlace" id="gps-atras" type="button">${paso === 0 ? 'Ahora no' : 'Atrás'}</button>`;

  if (paso === 0) {
    pintar(`
      ${cabecera(volver)}
      <main class="centro">
        <h1 tabindex="-1">¿Cómo te fue en tu sesión del ${esc(fechaSesion(parte.fecha))}?</h1>
        <p>Antes de ver lo que acordaron, cuéntame cómo te fue. Son cuatro frases para marcar y dos preguntas para escribir, si quieres.</p>
        <p class="aviso aviso-info">${icono('ojo')} Esto sí lo lee ${esc(terapeuta)}. Puedes responder con total sinceridad, también si algo no funcionó: le sirve para acompañarte mejor.</p>
        <button class="boton" id="gps-empezar" type="button">Empezar</button>
      </main>
      ${barraCrisis}`);
    document.getElementById('gps-empezar').addEventListener('click', () => pantallaGps(parte, 1, respuestas));
    document.getElementById('gps-atras').addEventListener('click', () => pantallaParte(parte));
    return;
  }

  const atras = () => pantallaGps(parte, paso - 1, respuestas);

  if (paso <= GPS.afirmaciones.length) {
    const item = GPS.afirmaciones[paso - 1];
    const previo = respuestas[item.clave];
    const tocado = previo !== undefined;
    pintar(`
      ${cabecera(volver)}
      <main class="centro">
        ${progreso(paso, total)}
        <h1 tabindex="-1" class="afirmacion" id="gps-afirmacion">${esc(item.texto)}</h1>
        <div class="deslizador">
          <output id="gps-valor" class="valor ${tocado ? '' : 'pendiente'}" for="gps-rango">${tocado ? previo : 'Desliza o toca la línea'}</output>
          <input type="range" id="gps-rango" min="0" max="100" step="1" value="${tocado ? previo : 50}"
                 class="${tocado ? '' : 'sin-tocar'}" aria-labelledby="gps-afirmacion"
                 aria-valuetext="${tocado ? previo + ' de 100' : 'sin responder'}">
          <div class="marcas" aria-hidden="true">${GPS.marcas.map((m) => `<span>${m}</span>`).join('')}</div>
          <div class="extremos" aria-hidden="true"><span>${GPS.extremos[0]}</span><span>${GPS.extremos[1]}</span></div>
        </div>
        <button class="boton" id="gps-siguiente" type="button" ${tocado ? '' : 'disabled'}>Siguiente</button>
      </main>
      ${barraCrisis}`);
    document.getElementById('gps-atras').addEventListener('click', atras);
    const rango = document.getElementById('gps-rango');
    const valor = document.getElementById('gps-valor');
    const siguiente = document.getElementById('gps-siguiente');
    // El deslizador arranca sin valor visible: si arrancara marcado en 50, mucha
    // gente pasaría sin moverlo y la medida registraría una respuesta que nadie
    // dio. Cuenta como respuesta solo cuando el paciente lo toca.
    const marcar = () => {
      respuestas[item.clave] = Number(rango.value);
      rango.classList.remove('sin-tocar');
      rango.setAttribute('aria-valuetext', `${rango.value} de 100`);
      valor.textContent = rango.value;
      valor.classList.remove('pendiente');
      siguiente.disabled = false;
    };
    ['input', 'change', 'pointerup', 'keyup'].forEach((ev) => rango.addEventListener(ev, marcar));
    siguiente.addEventListener('click', () => pantallaGps(parte, paso + 1, respuestas));
    return;
  }

  const k = paso - GPS.afirmaciones.length - 1;
  const abierta = GPS.abiertas[k];
  const ultima = k === GPS.abiertas.length - 1;
  pintar(`
    ${cabecera(volver)}
    <main class="centro">
      ${progreso(paso, total)}
      <form id="f-abierta" novalidate>
        <label for="abierta" class="afirmacion">${esc(abierta.texto)}</label>
        <textarea id="abierta" rows="4" maxlength="1000">${esc(respuestas[abierta.clave] || '')}</textarea>
        <p class="nota">Puedes dictarlo con el micrófono del teclado. También puedes dejarlo en blanco.</p>
        <div data-aviso hidden></div>
        <button class="boton" type="submit">${ultima ? 'Enviar' : 'Siguiente'}</button>
      </form>
    </main>
    ${barraCrisis}`, '#abierta');
  document.getElementById('gps-atras').addEventListener('click', () => {
    respuestas[abierta.clave] = document.getElementById('abierta').value;
    atras();
  });
  document.getElementById('f-abierta').addEventListener('submit', async (e) => {
    e.preventDefault();
    respuestas[abierta.clave] = document.getElementById('abierta').value;
    if (!ultima) return pantallaGps(parte, paso + 1, respuestas);
    const boton = e.submitter; ocupado(boton, true); aviso('');
    const { error } = await sb.rpc('responder_gps', {
      p_parte: parte.id,
      p_escuchado: respuestas.escuchado, p_importante: respuestas.importante,
      p_relacion: respuestas.relacion, p_avance: respuestas.avance,
      p_llevo: respuestas.llevo?.trim() || null, p_semana: respuestas.semana?.trim() || null,
    });
    if (error) { ocupado(boton, false); return aviso(mensajeDe(error)); }
    await cargarPartes();
    pantallaParte(estado.partes.find((p) => p.id === parte.id) || parte, true);
  });
}

// ── Pantalla: el parte ──────────────────────────────────────────────────────

async function pantallaParte(parte, recienGps = false, volver = pantallaInicio) {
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
      ${recienGps ? `<p class="aviso aviso-info">Gracias. Esto le va a llegar a ${esc(terapeuta)}. Ahora, lo que acordaron:</p>` : ''}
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
      </section>
      ${gps}
    </main>
    ${barraCrisis}`);

  document.getElementById('parte-volver').addEventListener('click', volver);
  document.getElementById('parte-gps')?.addEventListener('click', () => pantallaGps(parte));
  enlazarAcuerdos();
  tareas.enlazarFilas(() => pantallaParte(parte, false, volver));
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
    pantallaParte(estado.partes.find((p) => p.id === b.dataset.parte), false, pantallaSesiones);
  }));
}

// ── Pantalla: mi privacidad ─────────────────────────────────────────────────

function pantallaPrivacidad() {
  const c = MODULOS.map((m) => vigente(m.clave)).find(Boolean);
  pintar(`
    ${cabecera('<button class="enlace" id="volver" type="button">Volver</button>')}
    <main>
      <h1 tabindex="-1">Mi privacidad</h1>
      <p class="suave">Diste tu consentimiento el ${esc(new Date(c.otorgado_en).toLocaleDateString('es-EC'))}${c.otorgado_por === 'representante' ? ', por medio de tu representante' : ''}. Versión ${esc(c.version_texto)}.</p>
      <div data-aviso hidden></div>
      <details class="tarjeta legal"><summary>${esc(GENERAL.titulo)}</summary>
        ${GENERAL.secciones.map((x) => `<h3>${esc(x.t)}</h3><p>${esc(x.p)}</p>`).join('')}
      </details>
      <details class="tarjeta legal"><summary>Qué incluye Dafne</summary>
        ${MODULOS.map((m) => `<h3>${esc(m.titulo)}</h3><p>${esc(m.texto)}</p>`).join('')}
      </details>
      <div class="acciones">
        <button class="boton secundario" id="descargar" type="button">Descargar mis datos</button>
        <button class="boton secundario" id="salir" type="button">Cerrar sesión</button>
        <button class="boton secundario peligro" id="retirar" type="button">Retirar mi consentimiento</button>
      </div>
      <p class="nota">Si lo retiras, dejas de usar Dafne hasta que lo vuelvas a dar. Lo que ya compartiste con tu terapeuta queda en tu historia clínica. Para corregir o eliminar tus datos escribe a ${esc(CONTACTO_DATOS)}.</p>
    </main>
    ${barraCrisis}`);

  document.getElementById('volver').addEventListener('click', pantallaInicio);
  document.getElementById('salir').addEventListener('click', salir);
  document.getElementById('descargar').addEventListener('click', descargarMisDatos);
  document.getElementById('retirar').addEventListener('click', async (e) => {
    if (!confirm('¿Retirar tu consentimiento? Dejarás de usar Dafne hasta que lo vuelvas a dar. No tienes que explicar por qué.')) return;
    ocupado(e.currentTarget, true);
    for (const m of MODULOS) {
      if (!vigente(m.clave)) continue;
      const { error } = await sb.rpc('revocar_consentimiento', { p_modulo: m.clave });
      if (error) { ocupado(e.currentTarget, false); return aviso(mensajeDe(error)); }
    }
    await cargarConsentimientos();
    pantallaConsentimiento();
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
        respuestas: (t.material.campos || []).filter((c) => t.respuestas?.[c.clave] != null && t.respuestas[c.clave] !== '')
          .map((c) => ({ pregunta: c.pregunta, respuesta: t.respuestas[c.clave] })),
      })),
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
arrancar().catch((err) => pantallaError(mensajeDe(err)));

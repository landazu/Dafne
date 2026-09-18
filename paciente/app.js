// Dafne · app del paciente (Fase 0)
//
// Flujo:
//   enlace de invitación (#i=TOKEN) → correo → código o enlace del correo →
//   canje de la invitación → consentimiento por módulo → inicio
//
// Se entra con un CÓDIGO o con el ENLACE del correo; la app acepta ambos.
// El código es lo preferible: el enlace se abre en el navegador por defecto,
// que a menudo no es donde el paciente tiene la app. Pero mostrar el código
// exige editar la plantilla de correo, y en el plan gratuito de Supabase eso
// requiere un servicio de correo propio (SMTP). Hasta tenerlo, el correo que
// llega trae solo el enlace.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.116.0/+esm';
import { SUPABASE_URL, SUPABASE_KEY, ENTORNO } from './config.js';
import { VERSION, GENERAL, MODULOS, CONTACTO_DATOS, textoParaHuella } from './textos.js';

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
};

// ── Utilidades ──────────────────────────────────────────────────────────────

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function pintar(html, enfocar) {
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
  if (/Failed to fetch|NetworkError/i.test(m)) return 'No hay conexión. Revisa tu internet y vuelve a intentarlo.';
  return m || 'Algo salió mal. Vuelve a intentarlo.';
}

const barraCrisis = `
  <a class="crisis" href="tel:911">
    <span class="crisis-icono" aria-hidden="true">✆</span>
    <span><strong>¿Estás en peligro o en crisis?</strong> Llama al ECU 911</span>
  </a>`;

const cabecera = (derecha = '') => `
  <header class="cabecera">
    <span class="marca">Dafne</span>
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
  if (estado.consentimientos.length === 0) return pantallaConsentimiento();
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
  pintar(`
    ${cabecera()}
    <main>
      <h1 tabindex="-1">Antes de empezar</h1>
      <p class="suave">Lee con calma. Puedes activar solo lo que quieras y cambiarlo cuando quieras.</p>
      ${porRepresentante ? `<p class="aviso aviso-info">Como tienes menos de 15 años, estos permisos los da tu representante legal, <strong>${esc(p.representante)}</strong> (art. 21 de la Ley de Protección de Datos).</p>` : ''}
      ${bloqueGeneral()}
      <form id="f-consent" novalidate>
        <h2 class="subtitulo">¿Qué quieres usar?</h2>
        ${MODULOS.map((m) => `
          <div class="modulo tarjeta">
            <label class="interruptor">
              <input type="checkbox" name="modulo" value="${m.clave}">
              <span><strong>${esc(m.titulo)}</strong><br><span class="suave">${esc(m.resumen)}</span></span>
            </label>
            <details><summary>Qué implica</summary><p>${esc(m.texto)}</p></details>
          </div>`).join('')}
        <label class="confirmar">
          <input type="checkbox" id="leido" required>
          <span>${porRepresentante
            ? `Soy ${esc(p.representante)}, representante legal, leí esta información y autorizo lo que marqué.`
            : 'Leí esta información y autorizo lo que marqué.'}</span>
        </label>
        <div data-aviso hidden></div>
        <button class="boton" type="submit">Continuar</button>
        <p class="nota">Versión del texto: ${esc(VERSION)}</p>
      </form>
    </main>
    ${barraCrisis}`);

  document.getElementById('f-consent').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!document.getElementById('leido').checked) return aviso('Confirma que leíste la información para continuar.');
    const elegidos = [...e.target.querySelectorAll('input[name=modulo]:checked')].map((i) => i.value);
    if (!elegidos.length) return aviso('Activa al menos una función. Podrás cambiarlo después.');
    const boton = e.submitter; ocupado(boton, true); aviso('');
    try {
      for (const clave of elegidos) await otorgar(clave, porRepresentante);
      await cargarConsentimientos();
      pantallaInicio();
    } catch (err) {
      ocupado(boton, false);
      aviso(mensajeDe(err));
    }
  });
}

async function otorgar(clave, porRepresentante) {
  const modulo = MODULOS.find((m) => m.clave === clave);
  const { error } = await sb.rpc('otorgar_consentimiento', {
    p_modulo: clave,
    p_version: VERSION,
    p_sha256: await sha256(textoParaHuella(modulo)),
    p_por: porRepresentante ? 'representante' : 'titular',
  });
  if (error) throw error;
}

// ── Pantalla: inicio ────────────────────────────────────────────────────────

function pantallaInicio() {
  const nombre = (estado.paciente.nombre_visible || '').split(/\s+/)[0];
  pintar(`
    ${cabecera('<button class="enlace" id="ir-privacidad" type="button">Mi privacidad</button>')}
    <main>
      <h1 tabindex="-1">Hola${nombre ? ', ' + esc(nombre) : ''}</h1>
      <p class="suave">Este es tu espacio entre sesiones.</p>
      <div class="rejilla">
        ${MODULOS.map((m) => `
          <div class="mosaico ${vigente(m.clave) ? '' : 'apagado'}">
            <strong>${esc(m.titulo)}</strong>
            <span class="suave">${esc(m.resumen)}</span>
            <span class="etiqueta">${vigente(m.clave) ? 'Próximamente' : 'Sin activar'}</span>
          </div>`).join('')}
      </div>
    </main>
    ${barraCrisis}`);
  document.getElementById('ir-privacidad').addEventListener('click', pantallaPrivacidad);
}

// ── Pantalla: mi privacidad ─────────────────────────────────────────────────

function pantallaPrivacidad() {
  const porRep = estado.paciente.menor_de_15;
  pintar(`
    ${cabecera('<button class="enlace" id="volver" type="button">Volver</button>')}
    <main>
      <h1 tabindex="-1">Mi privacidad</h1>
      <p class="suave">Puedes activar o retirar cada permiso cuando quieras, sin dar explicaciones.</p>
      <div data-aviso hidden></div>
      ${MODULOS.map((m) => {
        const c = vigente(m.clave);
        return `
          <div class="modulo tarjeta">
            <div class="fila">
              <div><strong>${esc(m.titulo)}</strong><br>
                <span class="suave">${c ? 'Activo desde el ' + new Date(c.otorgado_en).toLocaleDateString('es-EC') : 'Sin activar'}</span></div>
              <button class="boton ${c ? 'secundario' : ''} pequeno" type="button" data-accion="${c ? 'retirar' : 'activar'}" data-modulo="${m.clave}">
                ${c ? 'Retirar' : 'Activar'}</button>
            </div>
            <details><summary>Qué implica</summary><p>${esc(m.texto)}</p></details>
          </div>`;
      }).join('')}
      <details class="tarjeta legal"><summary>${esc(GENERAL.titulo)}</summary>
        ${GENERAL.secciones.map((s) => `<h3>${esc(s.t)}</h3><p>${esc(s.p)}</p>`).join('')}
      </details>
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

  $app.querySelectorAll('[data-accion]').forEach((b) => b.addEventListener('click', async () => {
    const clave = b.dataset.modulo;
    const modulo = MODULOS.find((m) => m.clave === clave);
    if (b.dataset.accion === 'retirar') {
      if (!confirm(`¿Retirar el permiso para "${modulo.titulo}"? Dejarás de poder usarlo hasta que lo actives de nuevo.`)) return;
    } else {
      const quien = porRep ? `Yo, ${estado.paciente.representante}, representante legal, autorizo` : 'Autorizo';
      if (!confirm(`${quien} "${modulo.titulo}".\n\n${modulo.texto}`)) return;
    }
    ocupado(b, true);
    const { error } = b.dataset.accion === 'retirar'
      ? await sb.rpc('revocar_consentimiento', { p_modulo: clave })
      : await otorgar(clave, porRep).then(() => ({}), (err) => ({ error: err }));
    if (error) { ocupado(b, false); return aviso(mensajeDe(error)); }
    await cargarConsentimientos();
    pantallaPrivacidad();
  }));
}

// Derecho de acceso y portabilidad (arts. 13 y 17): todo lo que la base
// guarda del paciente y que él puede leer, en un archivo.
async function descargarMisDatos() {
  const [{ data: ficha }, { data: uso }] = await Promise.all([
    sb.from('pacientes').select('nombre_visible, menor_de_15, representante, creado_en').maybeSingle(),
    sb.from('uso_diario').select('fecha, modulo, eventos, minutos').order('fecha'),
  ]);
  const { data: { user } } = await sb.auth.getUser();
  const paquete = {
    generado_en: new Date().toISOString(),
    responsable: 'EJE Procesos de Cambio Humano',
    cuenta: { correo: user?.email },
    ficha,
    consentimientos: estado.consentimientos,
    uso_de_la_app: uso || [],
    nota: 'El diario y las conversaciones con Dafne no están aquí porque EJE no los guarda en claro: viven cifrados en tu dispositivo.',
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(paquete, null, 2)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'mis-datos-dafne.json' });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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

// ════════════════════════════════════════════════════════════════════════════
// Dafne · conexión con la base (Supabase)
// ════════════════════════════════════════════════════════════════════════════
//
// Etapas 2 y 3 de PLAN_DAFNE_SUPABASE.md:
//   · inicio de sesión: correo + contraseña + código TOTP (sin enlace mágico),
//     solo cuentas de terapeuta, cierre por inactividad;
//   · el caso vive en la base: "Mis pacientes", autoguardado, conflicto de
//     versión, indicador de estado;
//   · nada clínico en el disco del equipo: el caso está solo en memoria.
//
// Reglas que este archivo respeta (ver el plan):
//   · RUMBO, MAPA y GPS: desde el 14 dic (db/47) `guardar_caso` sí los
//     escribe. El paciente los responde en consulta, por enlace o en su app;
//     el GPS que ya respondió nunca se borra desde Dafne.
//   · Un guardado nunca pisa en silencio: si la versión cambió, se avisa.
//   · La sesión de acceso persiste en el navegador (localStorage) para no pedir
//     la contraseña y el código cada vez que se abre Dafne. Lo que caduca es la
//     INACTIVIDAD: pasado el plazo sin usar Dafne, hay que entrar otra vez. Lo
//     único que queda en el disco es el token de acceso y el id del último caso
//     abierto; ningún dato clínico.
//
// Depende de: vendor/supabase-js (global `supabase`), dafne-config.js y de
// funciones globales de index.html (`state`, `buildCaseJSON`,
// `loadCaseFromJSON`, `newCase`, `toast`, `updatePatientQuick`, `renderAll`…).
// ════════════════════════════════════════════════════════════════════════════

(function () {
  'use strict';

  var CFG = window.DAFNE_CONFIG || {};
  var INACTIVIDAD_MS = (CFG.inactividadMin || 120) * 60 * 1000;
  var AUTOGUARDADO_MS = (CFG.autoguardadoSeg || 5) * 1000;
  var REINTENTOS_MS = [5000, 15000, 30000, 60000];
  var CLAVE_ULTIMO = 'dafne_ultimo_caso';   // localStorage: solo ids opacos, sin datos clínicos
  var CLAVE_ACTIVIDAD = 'dafne_ultima_actividad';   // localStorage: marca de tiempo del último uso

  var S = {
    sb: null,
    perfil: null,          // fila de mi_perfil()
    activa: false,         // sesión completa (aal2) y app desbloqueada
    recuperando: false,    // llegó por el enlace de "olvidé mi contraseña"
    enlaceFallido: false,  // el enlace del correo venció o ya se usó
    caso: null,            // { id, pacienteId, version, nombre } — el caso abierto en la base
    estado: 'ninguno',     // ninguno | guardado | pendiente | guardando | sinred | error | conflicto
    detalle: '',
    ultimoGuardado: null,
    ediciones: 0,          // contador de cambios: detecta cambios ocurridos durante un guardado
    guardando: false,
    timer: null,
    reintento: 0,
    ultimaActividad: Date.now(),
    vigilante: null,
    prefs: { config: {}, biblioteca: null, cargadas: false },
    prefsTimer: null,
  };

  // ── Utilidades ────────────────────────────────────────────────────────────

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function aviso(m) { if (typeof toast === 'function') toast(m); }

  function traducirError(e) {
    var m = (e && (e.message || e.error_description)) || String(e || '');
    var code = e && (e.code || e.error_code);
    if (/invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
    if (/email not confirmed/i.test(m)) return 'Esta cuenta aún no confirmó su correo.';
    var seg = /after (\d+) seconds?/i.exec(m);
    if (seg && (code === 'over_email_send_rate_limit' || (e && e.status === 429)))
      return 'Ya te enviamos un correo hace poco. Espera ' + seg[1] + ' segundos antes de pedir otro.';
    if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || /rate limit|too many/i.test(m) || (e && e.status === 429))
      return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
    if (/invalid.*(totp|code)|code.*(invalid|expired)|mfa.*verif/i.test(m) || code === 'mfa_verification_failed')
      return 'Código incorrecto o vencido. Escribe el que muestra tu app ahora.';
    if (/same password|different from the old/i.test(m)) return 'La contraseña nueva debe ser distinta de la anterior.';
    if (/password.*(weak|short|least|known|pwned|compromis)|weak_password/i.test(m) || code === 'weak_password')
      return 'Esa contraseña no es aceptable: usa al menos 10 caracteres y que no sea una contraseña conocida.';
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(m)) return 'Sin conexión con el servidor.';
    return m || 'Ocurrió un error inesperado.';
  }
  function esRed(e) {
    if (!e) return false;
    if (e.status === 0 || e.status === 502 || e.status === 503 || e.status === 504) return true;
    // Un error con código (Postgres/PostgREST: 57014 statement timeout, 42501…) llegó
    // del servidor: la red funcionó, y decir "sin conexión" despistaría.
    if (e.code) return false;
    var m = e.message || '';
    return e.name === 'TypeError' || /failed to fetch|networkerror|load failed|network request failed|aborted/i.test(m);
  }
  function esSesion(e) {
    var m = (e && e.message) || '';
    return (e && (e.status === 401 || e.code === 'PGRST301' || e.code === 'PGRST303')) || /jwt|not authenticated|refresh token/i.test(m);
  }

  // ── Cliente ───────────────────────────────────────────────────────────────

  function cliente() {
    if (S.sb) return S.sb;
    if (typeof supabase === 'undefined' || !supabase.createClient) throw new Error('No se cargó la librería de Supabase.');
    // El enlace de "olvidé mi contraseña" se reconoce ANTES de arrancar: si no, el
    // arranque puede cerrar esa sesión por inactividad antes de mostrar el formulario.
    var enUrl = (location.hash || '') + '&' + (location.search || '');
    if (/type=recovery/.test(enUrl)) S.recuperando = true;
    if (/error_code=|error=access_denied/.test(enUrl)) S.enlaceFallido = true;
    var almacen;
    try { almacen = window.localStorage; almacen.getItem('x'); } catch (e) { almacen = undefined; }
    S.sb = supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
      auth: {
        storage: almacen,           // persiste entre cierres; la inactividad la corta (ver revisarInactividad)
        persistSession: true, autoRefreshToken: true, detectSessionInUrl: true,
        storageKey: 'dafne-auth',
      },
    });
    S.sb.auth.onAuthStateChange(function (evento) {
      // Sin `await` de llamadas a supabase dentro del callback (bloquea el cliente).
      if (evento === 'PASSWORD_RECOVERY') S.recuperando = true;
      setTimeout(function () {
        if (evento === 'PASSWORD_RECOVERY') mostrarNuevaClave();
        else if (evento === 'SIGNED_OUT' && S.activa === true) { sesionPerdida('Tu sesión venció.'); }
      }, 0);
    });
    return S.sb;
  }

  // ── Superposición de acceso ──────────────────────────────────────────────

  function raiz() {
    var el = $('nube-login');
    if (!el) {
      el = document.createElement('div');
      el.id = 'nube-login';
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Acceso a Dafne');
      document.body.appendChild(el);
    }
    return el;
  }
  function mostrarAcceso() { raiz().classList.add('visible'); }
  function ocultarAcceso() { raiz().classList.remove('visible'); raiz().innerHTML = ''; }

  function mensaje(tipo, texto) {
    var m = $('nube-msg');
    if (!m) return;
    m.className = 'nube-msg' + (texto ? ' ' + tipo : '');
    m.textContent = texto || '';
  }
  function ocupado(btn, si, textoBusy) {
    if (!btn) return;
    if (si) { btn.dataset.txt = btn.textContent; btn.textContent = textoBusy || 'Un momento…'; btn.disabled = true; }
    else { btn.textContent = btn.dataset.txt || btn.textContent; btn.disabled = false; }
  }

  function tarjeta(titulo, sub, cuerpo) {
    var entorno = CFG.entorno === 'produccion' ? '' : '<div class="nube-entorno">Entorno de ' + esc(CFG.entorno || 'pruebas') + '</div>';
    return '<div class="nube-card">' + entorno + '<h2>' + esc(titulo) + '</h2>' +
      (sub ? '<p class="nube-sub">' + sub + '</p>' : '') + cuerpo + '<div id="nube-msg" class="nube-msg" role="alert"></div></div>';
  }

  function pantalla(nombre, datos) {
    datos = datos || {};
    var r = raiz();
    mostrarAcceso();
    var html = '', enlazar = function () {};

    if (nombre === 'ingreso') {
      html = tarjeta('DAFNE', datos.nota ? esc(datos.nota) : 'EJE — Procesos de Cambio Humano. Ingresa con tu cuenta de terapeuta.<br><br><strong>¿Primera vez?</strong> Todavía no tienes contraseña: ábrela desde el enlace del correo de invitación. Si el enlace venció, pide a un administrador que te reenvíe la invitación.',
        '<form id="nube-f" autocomplete="on">' +
        '<label for="nube-correo">Correo</label><input id="nube-correo" type="email" autocomplete="username" required value="' + esc(datos.correo || '') + '">' +
        '<label for="nube-clave">Contraseña</label><input id="nube-clave" type="password" autocomplete="current-password" required>' +
        '<button class="nube-btn" type="submit">Continuar</button></form>' +
        '<p style="margin:14px 0 0;text-align:center"><button class="nube-link" id="nube-olvide" type="button">Olvidé mi contraseña</button></p>' +
        (datos.copia ? '<button class="nube-btn sec" id="nube-copia" type="button">Descargar copia del caso en pantalla (.json)</button>' : ''));
      enlazar = function () {
        $('nube-f').addEventListener('submit', function (ev) { ev.preventDefault(); ingresar(); });
        $('nube-olvide').addEventListener('click', function () { pantalla('recuperar', { correo: $('nube-correo').value }); });
        if ($('nube-copia')) $('nube-copia').addEventListener('click', descargarCopia);
        (datos.correo ? $('nube-clave') : $('nube-correo')).focus();
      };
    } else if (nombre === 'recuperar') {
      html = tarjeta('Recuperar contraseña', 'Te enviaremos un enlace al correo de tu cuenta. Ábrelo en este mismo navegador. Si eres nuevo/a y nunca elegiste contraseña, mejor pide a un administrador que te reenvíe la invitación.',
        '<form id="nube-f"><label for="nube-correo">Correo</label><input id="nube-correo" type="email" required value="' + esc(datos.correo || '') + '">' +
        '<button class="nube-btn" type="submit">Enviar enlace</button></form>' +
        '<button class="nube-btn sec" id="nube-volver" type="button">Volver</button>');
      enlazar = function () {
        $('nube-f').addEventListener('submit', function (ev) { ev.preventDefault(); enviarRecuperacion(); });
        $('nube-volver').addEventListener('click', function () { pantalla('ingreso', { correo: $('nube-correo').value }); });
        $('nube-correo').focus();
      };
    } else if (nombre === 'nueva-clave') {
      html = tarjeta('Elige tu contraseña', 'Mínimo 10 caracteres. Úsala solo para Dafne.',
        '<form id="nube-f"><label for="nube-c1">Contraseña nueva</label><input id="nube-c1" type="password" autocomplete="new-password" minlength="10" required>' +
        '<label for="nube-c2">Repítela</label><input id="nube-c2" type="password" autocomplete="new-password" minlength="10" required>' +
        (datos.factorId ? '<label for="nube-cod">Código de 6 dígitos de tu app de autenticación</label>' +
          '<input id="nube-cod" class="nube-codigo" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required>' : '') +
        '<button class="nube-btn" type="submit">Guardar contraseña</button></form>');
      enlazar = function () {
        $('nube-f').addEventListener('submit', function (ev) { ev.preventDefault(); guardarClaveNueva(datos.factorId); });
        if ($('nube-cod')) $('nube-cod').addEventListener('input', function () { this.value = this.value.replace(/\D/g, ''); });
        $('nube-c1').focus();
      };
    } else if (nombre === 'confidencialidad') {
      var parrafos = (CFG.textoConfidencialidad && CFG.textoConfidencialidad.length) ? CFG.textoConfidencialidad : TEXTO_CONFIDENCIALIDAD;
      html = tarjeta('Compromiso de confidencialidad', 'Antes de entrar a Dafne, lee y firma. Se firma una sola vez.',
        '<div class="nube-contrato">' + parrafos.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') +
        (CFG.entorno === 'produccion' ? '' : '<p class="nube-sub">Texto de prueba: se reemplaza por el contrato definitivo de EJE antes de producción.</p>') + '</div>' +
        '<form id="nube-f"><label for="nube-firma">Escribe tu nombre completo para firmar</label>' +
        '<input id="nube-firma" type="text" autocomplete="name" required minlength="3" value="' + esc((datos.perfil && datos.perfil.nombre) || '') + '">' +
        '<label class="nube-chk"><input id="nube-acepto" type="checkbox" required> He leído este compromiso y lo acepto.</label>' +
        '<button class="nube-btn" type="submit">Firmar y entrar</button></form>' +
        '<button class="nube-btn sec" id="nube-salir" type="button">Salir</button>');
      enlazar = function () {
        $('nube-f').addEventListener('submit', function (ev) { ev.preventDefault(); firmarConfidencialidad(datos.perfil); });
        $('nube-salir').addEventListener('click', function () { cerrarSesion(true); });
        $('nube-firma').focus();
      };
    } else if (nombre === 'mfa-verificar') {
      html = tarjeta('Código de verificación', 'Abre tu app de autenticación y escribe el código de 6 dígitos de Dafne.',
        '<form id="nube-f"><input id="nube-cod" class="nube-codigo" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required aria-label="Código de 6 dígitos">' +
        '<button class="nube-btn" type="submit">Verificar</button></form>' +
        '<button class="nube-btn sec" id="nube-salir" type="button">Salir</button>');
      enlazar = function () {
        $('nube-f').addEventListener('submit', function (ev) { ev.preventDefault(); verificarCodigo(datos.factorId, false); });
        $('nube-cod').addEventListener('input', function () { this.value = this.value.replace(/\D/g, ''); if (this.value.length === 6) verificarCodigo(datos.factorId, false); });
        $('nube-salir').addEventListener('click', function () { cerrarSesion(true); });
        $('nube-cod').focus();
      };
    } else if (nombre === 'mfa-inscribir') {
      html = tarjeta(datos.respaldo ? 'Agregar dispositivo de respaldo' : 'Activa la verificación en dos pasos',
        datos.respaldo ? 'Si pierdes tu teléfono no hay códigos de recuperación: un segundo dispositivo evita que quedes fuera.' :
        'Tu cuenta maneja información clínica. Además de la contraseña, Dafne pide un código de tu teléfono.',
        '<ol class="nube-pasos"><li>Instala una app de autenticación (Google Authenticator, Authy, 1Password…).</li>' +
        '<li>Escanea este código o escribe la clave a mano.</li><li>Escribe aquí el código de 6 dígitos que muestre.</li></ol>' +
        '<img class="nube-qr" alt="Código QR para la app de autenticación" src="' + esc(datos.qr) + '">' +
        '<div class="nube-secreto" aria-label="Clave manual">' + esc(datos.secreto) + '</div>' +
        '<form id="nube-f"><label for="nube-cod">Código de 6 dígitos</label>' +
        '<input id="nube-cod" class="nube-codigo" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required>' +
        '<button class="nube-btn" type="submit">Activar</button></form>' +
        '<button class="nube-btn sec" id="nube-salir" type="button">' + (datos.respaldo ? 'Cancelar' : 'Salir') + '</button>');
      enlazar = function () {
        $('nube-f').addEventListener('submit', function (ev) { ev.preventDefault(); verificarCodigo(datos.factorId, !!datos.respaldo); });
        $('nube-cod').addEventListener('input', function () { this.value = this.value.replace(/\D/g, ''); });
        $('nube-salir').addEventListener('click', function () {
          if (datos.respaldo) { S.sb.auth.mfa.unenroll({ factorId: datos.factorId }); ocultarAcceso(); }
          else cerrarSesion(true);
        });
        $('nube-cod').focus();
      };
    } else if (nombre === 'mensaje') {
      html = tarjeta(datos.titulo || 'Dafne', datos.texto || '',
        '<button class="nube-btn" id="nube-ok" type="button">' + esc(datos.boton || 'Entendido') + '</button>');
      enlazar = function () { $('nube-ok').addEventListener('click', datos.alAceptar || function () { pantalla('ingreso'); }); };
    }

    r.innerHTML = html;
    enlazar();
    if (datos.error) mensaje('error', datos.error);
  }

  // ── Flujo de acceso ──────────────────────────────────────────────────────

  async function ingresar() {
    var btn = document.querySelector('#nube-f .nube-btn');
    var correo = $('nube-correo').value.trim();
    var clave = $('nube-clave').value;
    mensaje('', ''); ocupado(btn, true, 'Entrando…');
    try {
      var r = await cliente().auth.signInWithPassword({ email: correo, password: clave });
      if (r.error) throw r.error;
      await continuar();
    } catch (e) {
      ocupado(btn, false);
      mensaje('error', traducirError(e));
    }
  }

  async function enviarRecuperacion() {
    var btn = document.querySelector('#nube-f .nube-btn');
    var correo = $('nube-correo').value.trim();
    mensaje('', ''); ocupado(btn, true, 'Enviando…');
    try {
      var destino = location.origin + location.pathname;
      var r = await cliente().auth.resetPasswordForEmail(correo, { redirectTo: destino });
      if (r.error) throw r.error;
      ocupado(btn, false);
      // Mensaje idéntico exista o no la cuenta: no revela quién tiene cuenta.
      mensaje('info', 'Si ese correo pertenece a una cuenta, recibirás un enlace en unos minutos. Revisa también el spam.');
    } catch (e) {
      ocupado(btn, false);
      mensaje('error', traducirError(e));
    }
  }

  // Con segundo factor, Supabase solo deja cambiar la contraseña tras el código.
  async function mostrarNuevaClave() {
    var factorId = null;
    try {
      var sb = cliente();
      var aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!aal.error && aal.data.currentLevel !== 'aal2') {
        var f = await sb.auth.mfa.listFactors();
        var v = ((f.data && f.data.totp) || []).filter(function (x) { return x.status === 'verified'; });
        if (v.length) factorId = v[0].id;
      }
    } catch (e) {}
    pantalla('nueva-clave', { factorId: factorId });
  }

  async function guardarClaveNueva(factorId) {
    var btn = document.querySelector('#nube-f .nube-btn');
    var c1 = $('nube-c1').value, c2 = $('nube-c2').value;
    if (c1.length < 10) return mensaje('error', 'Usa al menos 10 caracteres.');
    if (c1 !== c2) return mensaje('error', 'Las dos contraseñas no coinciden.');
    var codigo = factorId ? ($('nube-cod').value || '').trim() : '';
    if (factorId && !/^\d{6}$/.test(codigo)) return mensaje('error', 'Escribe los 6 dígitos de tu app de autenticación.');
    mensaje('', ''); ocupado(btn, true, 'Guardando…');
    try {
      if (factorId) {
        var v = await cliente().auth.mfa.challengeAndVerify({ factorId: factorId, code: codigo });
        if (v.error) throw v.error;
      }
      var r = await cliente().auth.updateUser({ password: c1 });
      if (r.error) throw r.error;
      S.recuperando = false;
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      await continuar();
    } catch (e) {
      ocupado(btn, false);
      mensaje('error', traducirError(e));
    }
  }

  // Tras cualquier paso de acceso: ¿qué falta?
  async function continuar() {
    var sb = cliente();
    var ses = await sb.auth.getSession();
    if (!ses.data.session) return pantalla('ingreso');

    var p = await sb.rpc('mi_perfil');
    if (p.error) {
      if (esRed(p.error)) return pantalla('ingreso', { error: 'Sin conexión con el servidor.' });
      await sb.auth.signOut();
      return pantalla('ingreso', { error: 'No se pudo leer tu perfil: ' + traducirError(p.error) });
    }
    var perfil = Array.isArray(p.data) ? p.data[0] : p.data;
    if (!perfil) {
      // Cuenta válida pero no es de terapeuta (p. ej. un paciente): no se le pide MFA ni entra.
      await sb.auth.signOut();
      return pantalla('mensaje', { titulo: 'Esta cuenta no puede usar Dafne',
        texto: 'Dafne es la herramienta de los terapeutas. Si eres paciente, usa la app del paciente. Si eres terapeuta y ves este mensaje, pide a un administrador que revise tu cuenta.' });
    }
    if (!perfil.activo) {
      await sb.auth.signOut();
      return pantalla('mensaje', { titulo: 'Cuenta desactivada', texto: 'Tu cuenta de terapeuta está desactivada. Contacta a un administrador.' });
    }
    S.perfilPendiente = perfil;

    var aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.error) return pantalla('ingreso', { error: traducirError(aal.error) });
    if (aal.data.currentLevel === 'aal2') return entrar(perfil);

    var f = await sb.auth.mfa.listFactors();
    if (f.error) return pantalla('ingreso', { error: traducirError(f.error) });
    var verificados = (f.data.totp || []).filter(function (x) { return x.status === 'verified'; });
    if (verificados.length) return pantalla('mfa-verificar', { factorId: verificados[0].id });
    return inscribir(false);
  }

  async function inscribir(respaldo) {
    var sb = cliente();
    // Un intento anterior abandonado deja un factor sin verificar que estorba.
    var f = await sb.auth.mfa.listFactors();
    var sobras = ((f.data && f.data.all) || []).filter(function (x) { return x.factor_type === 'totp' && x.status !== 'verified'; });
    for (var i = 0; i < sobras.length; i++) await sb.auth.mfa.unenroll({ factorId: sobras[i].id });

    var r = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Dafne ' + new Date().toISOString().slice(0, 16).replace('T', ' ') });
    if (r.error) return pantalla('ingreso', { error: traducirError(r.error) });
    pantalla('mfa-inscribir', { factorId: r.data.id, qr: r.data.totp.qr_code, secreto: r.data.totp.secret, respaldo: respaldo });
  }

  async function verificarCodigo(factorId, respaldo) {
    var codigo = ($('nube-cod').value || '').trim();
    if (!/^\d{6}$/.test(codigo)) return mensaje('error', 'Escribe los 6 dígitos.');
    var btn = document.querySelector('#nube-f .nube-btn');
    mensaje('', ''); ocupado(btn, true, 'Verificando…');
    try {
      var r = await cliente().auth.mfa.challengeAndVerify({ factorId: factorId, code: codigo });
      if (r.error) throw r.error;
      if (respaldo) { ocultarAcceso(); aviso('Dispositivo de respaldo activado ✓'); return; }
      await continuar();
    } catch (e) {
      ocupado(btn, false);
      mensaje('error', traducirError(e));
      var c = $('nube-cod'); if (c) { c.value = ''; c.focus(); }
    }
  }

  // ── Entrada y salida ─────────────────────────────────────────────────────

  async function entrar(perfil) {
    // Sin la confidencialidad firmada la base no deja crear pacientes: se firma antes de entrar.
    if (!perfil.confidencialidad_firmada) { S.perfilPendiente = perfil; return pantalla('confidencialidad', { perfil: perfil }); }
    var reingreso = S.activa === 'reingreso';
    if (reingreso && S.perfil && S.perfil.id !== perfil.id) {
      // Otra persona entró en un equipo con el caso de la anterior en memoria.
      location.reload();
      return;
    }
    S.perfil = perfil; S.activa = true; S.perfilPendiente = null;
    ocultarAcceso();
    document.body.classList.add('nube-activa');
    pintarUsuario();
    iniciarVigilante();
    contarAlertas();
    clearInterval(S.sondeoAlertas);
    S.sondeoAlertas = setInterval(contarAlertas, 5 * 60 * 1000);
    if (reingreso) {
      aviso('Sesión reanudada');
      if (state.dirty) programarGuardado(0);
      return;
    }
    await cargarPreferencias();
    if (typeof updateWelcomeLsCount === 'function') updateWelcomeLsCount();
    // Si se recargó la página con un caso abierto, se reabre.
    var u = null;
    try { u = JSON.parse(localStorage.getItem(CLAVE_ULTIMO) || 'null'); } catch (e) {}
    if (u && u.casoId) {
      // La bienvenida solo se oculta si el caso realmente abre (lo hace abrirCaso).
      await abrirCaso(u.casoId, u.pacienteId, u.nombre, { silencioso: true, sinConfirmar: true });
    }
  }

  function sesionPerdida(texto) {
    // La sesión de acceso se perdió con un caso abierto: el caso sigue en memoria
    // (tapado por la pantalla de acceso) y se guarda al volver a entrar.
    S.activa = 'reingreso';
    clearInterval(S.vigilante);
    pantalla('ingreso', {
      nota: texto + ' Tus cambios siguen en pantalla y se guardarán al volver a entrar.',
      correo: S.perfil ? S.perfil.correo : '',
      copia: !!S.caso && state.dirty,
    });
  }

  function descargarCopia() {
    try {
      var blob = new Blob([buildCaseJSON()], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'copia-' + (S.caso ? S.caso.id.slice(0, 8) : 'caso') + '.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    } catch (e) { alert('No se pudo generar la copia: ' + e.message); }
  }

  async function cerrarSesion(forzar) {
    if (!forzar && S.caso && state.dirty) {
      var ok = await guardar({ manual: true });
      if (!ok && !confirm('No se pudo guardar el último cambio. Si sales, se pierde.\n\n¿Salir de todos modos?')) return;
    }
    clearInterval(S.vigilante);
    S.activa = false;      // el SIGNED_OUT que sigue no debe abrir la pantalla de "sesión vencida"
    state.dirty = false;   // para que beforeunload no proteste: ya se decidió
    try { localStorage.removeItem(CLAVE_ULTIMO); localStorage.removeItem(CLAVE_ACTIVIDAD); } catch (e) {}
    try { await cliente().auth.signOut(); } catch (e) {}
    location.reload();     // vacía la memoria: el caso no queda en la pestaña
  }

  // ── Inactividad ──────────────────────────────────────────────────────────

  // La marca de actividad se comparte entre pestañas y sobrevive al cierre del
  // navegador: así, "dos horas sin usar Dafne" cuenta aunque se cierre y se reabra.
  function leerActividad() {
    try { return Number(localStorage.getItem(CLAVE_ACTIVIDAD)) || 0; } catch (e) { return 0; }
  }
  function anotarActividad(forzar) {
    var ahora = Date.now();
    S.ultimaActividad = ahora;
    if (forzar || ahora - (anotarActividad.ultima || 0) > 30000) {
      anotarActividad.ultima = ahora;
      try { localStorage.setItem(CLAVE_ACTIVIDAD, String(ahora)); } catch (e) {}
    }
  }

  function iniciarVigilante() {
    anotarActividad(true);
    clearInterval(S.vigilante);
    S.vigilante = setInterval(revisarInactividad, 20000);
    if (!iniciarVigilante.enlazado) {
      iniciarVigilante.enlazado = true;
      ['pointerdown', 'keydown', 'wheel', 'touchstart', 'mousemove'].forEach(function (ev) {
        document.addEventListener(ev, function () { if (S.activa === true) anotarActividad(false); }, { passive: true, capture: true });
      });
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') revisarInactividad();
        else if (S.caso && state.dirty) guardar({});   // al ocultar la pestaña, guarda ya
      });
      window.addEventListener('pagehide', function () { if (S.caso && state.dirty) guardar({}); });
      window.addEventListener('online', function () { if (S.caso && state.dirty) programarGuardado(0); });
    }
  }

  async function revisarInactividad() {
    if (S.activa !== true) return;
    // Cuenta el uso en cualquier pestaña de Dafne, no solo en esta.
    if (Date.now() - Math.max(S.ultimaActividad, leerActividad()) < INACTIVIDAD_MS) return;
    // Primero se intenta guardar; solo se vacía la pantalla si quedó a salvo.
    var ok = true;
    if (S.caso && state.dirty) ok = await guardar({ manual: true });
    if (ok) return cerrarSesion(true);
    S.activa = 'reingreso';
    clearInterval(S.vigilante);
    try { await cliente().auth.signOut({ scope: 'local' }); } catch (e) {}
    sesionPerdida('Cerré tu sesión por inactividad, pero el último cambio no se pudo guardar.');
  }

  // ── Encabezado: usuario e indicador de estado ────────────────────────────

  function pintarUsuario() {
    var cont = $('nube-usuario');
    if (!cont) {
      cont = document.createElement('span');
      cont.id = 'nube-usuario';
      var ref = $('patient-quick');
      if (ref && ref.parentNode) ref.parentNode.insertBefore(cont, ref.nextSibling);
    }
    cont.innerHTML = '<button class="hdr-btn nube-alerta-btn" id="nube-btn-alertas" style="display:none"></button> ' +
      (S.perfil.rol === 'admin' ? '<button class="hdr-btn ghost" id="nube-btn-equipo" title="Equipo: invitar y administrar terapeutas">Equipo</button> ' : '') +
      '<span class="nube-nombre-u">' + esc(S.perfil.nombre || S.perfil.correo) + '</span>' +
      ' <button class="hdr-btn ghost" id="nube-btn-respaldo" title="Agregar otro dispositivo de verificación">🔐</button>' +
      ' <button class="hdr-btn ghost" id="nube-btn-salir" title="Cerrar sesión">Salir</button>';
    $('nube-btn-salir').onclick = function () { cerrarSesion(false); };
    $('nube-btn-alertas').onclick = function () { abrirAlertas(null); };
    if ($('nube-btn-equipo')) $('nube-btn-equipo').onclick = function () { abrirEquipo(); };
    $('nube-btn-respaldo').onclick = function () { inscribir(true); };
    pintarEstado();
  }

  var TEXTOS = {
    ninguno:   function () { return 'Sin caso en la base'; },
    guardado:  function () { return '✓ Guardado' + (S.ultimoGuardado ? ' · ' + hora(S.ultimoGuardado) : ''); },
    pendiente: function () { return '● Cambios sin guardar…'; },
    guardando: function () { return 'Guardando…'; },
    sinred:    function () { return '⚠ Sin conexión — reintentando. No cierres esta pestaña'; },
    error:     function () { return '⚠ No se pudo guardar' + (S.detalle ? ': ' + S.detalle : ''); },
    conflicto: function () { return '⚠ Conflicto de versión'; },
  };
  function hora(d) { return d.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }); }

  function fijarEstado(est, detalle) {
    S.estado = est; S.detalle = detalle || '';
    pintarEstado();
  }
  function pintarEstado() {
    var el = $('save-status');
    if (!el) {
      el = document.createElement('span');
      el.id = 'save-status';
      el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
      var ref = $('patient-quick');
      if (ref && ref.parentNode) ref.parentNode.insertBefore(el, ref);
    }
    el.className = S.estado;
    el.textContent = TEXTOS[S.estado]();
    el.title = S.detalle || '';
    pintarSinCaso();
    if (typeof window.pintarEstadoSesion === 'function') window.pintarEstadoSesion();
  }

  // Con sesión abierta y sin paciente, nada se guarda: se avisa en la cabecera
  // (antes solo lo delataba el indicador chico "Sin caso").
  function pintarSinCaso() {
    var hdr = $('header');
    if (!hdr) return;
    var b = $('nube-sin-caso');
    if (!S.perfil || S.caso) { if (b) b.remove(); return; }
    var hay = typeof hasSavableContent === 'function' && hasSavableContent();
    var clave = hay ? 'hay' : 'vacio';
    if (b && b.dataset.clave === clave) return;
    if (!b) { b = document.createElement('div'); b.id = 'nube-sin-caso'; b.setAttribute('role', 'status'); hdr.appendChild(b); }
    b.dataset.clave = clave;
    b.innerHTML = '<span><strong>No hay un paciente abierto.</strong> ' +
      (hay ? 'Lo que hiciste aquí todavía no se guarda en ningún lado.' : 'Lo que escribas aquí no se guardará.') + '</span>' +
      (hay ? '<button type="button" class="nube-btn mini" id="nube-sc-subir">Guardarlo en un paciente</button>' : '') +
      '<button type="button" class="nube-btn mini' + (hay ? ' sec' : '') + '" id="nube-sc-abrir">Abrir Mis pacientes</button>';
    $('nube-sc-abrir').onclick = abrirPacientes;
    if (hay) $('nube-sc-subir').onclick = importarActual;
  }

  // ── Guardado ─────────────────────────────────────────────────────────────

  // La llama markDirty() de index.html en cada cambio.
  function marcar() {
    if (!S.caso) { pintarSinCaso(); return; }
    if (S.activa === false) return;
    S.ediciones++;
    if (S.estado === 'conflicto') return;          // no se sigue intentando sobre una versión vencida
    fijarEstado('pendiente');
    programarGuardado(AUTOGUARDADO_MS);
  }

  function programarGuardado(ms) {
    clearTimeout(S.timer);
    S.timer = setTimeout(function () { guardar({}); }, ms);
  }

  // Devuelve true si el caso quedó guardado en la base.
  async function guardar(op) {
    op = op || {};
    if (!S.caso) return false;
    if (S.activa === 'reingreso') return false;
    if (S.estado === 'conflicto') { mostrarConflicto(); return false; }
    if (S.guardando) {
      // Ya hay un guardado en vuelo: se espera y, si quedó algo nuevo, se guarda otra vez.
      try { await S.promesa; } catch (e) {}
      if (!state.dirty) return S.estado === 'guardado';
      return guardar(op);
    }
    clearTimeout(S.timer);

    var caso = S.caso;   // por si, durante el guardado, se abre otro caso o un archivo
    var edicionesAlEnviar = S.ediciones;
    var carga;
    try { carga = JSON.parse(buildCaseJSON()); }
    catch (e) { fijarEstado('error', 'no se pudo preparar el caso (' + e.message + ')'); return false; }

    S.guardando = true; fijarEstado('guardando');
    var terminar; S.promesa = new Promise(function (res) { terminar = res; });
    try {
      var r = await cliente().rpc('guardar_caso', { p_caso: caso.id, p_json: carga, p_version: caso.version });
      if (r.error) throw r.error;
      caso.version = r.data;
      if (S.caso !== caso) return true;   // se cambió de caso mientras tanto: ya no toca la pantalla
      S.ultimoGuardado = new Date(); S.reintento = 0;
      if (S.ediciones === edicionesAlEnviar) {
        state.dirty = false;
        fijarEstado('guardado');
        if (typeof updatePatientQuick === 'function') updatePatientQuick();
      } else {
        // Se editó mientras se guardaba: lo nuevo aún no está en la base.
        fijarEstado('pendiente');
        programarGuardado(1000);
      }
      return true;
    } catch (e) {
      if (S.caso !== caso) return false;
      if (e && e.code === 'P0409') { fijarEstado('conflicto'); mostrarConflicto(); return false; }
      if (esSesion(e)) {
        var rr = await cliente().auth.refreshSession();
        if (!rr.error && rr.data && rr.data.session) { programarGuardado(500); fijarEstado('pendiente'); return false; }
        sesionPerdida('Tu sesión venció.');
        return false;
      }
      var red = esRed(e);
      fijarEstado(red ? 'sinred' : 'error', red ? '' : traducirError(e));
      var espera = REINTENTOS_MS[Math.min(S.reintento, REINTENTOS_MS.length - 1)];
      S.reintento++;
      programarGuardado(espera);
      return false;
    } finally {
      S.guardando = false;
      terminar();
    }
  }

  function mostrarConflicto() {
    var p = panel();
    p.innerHTML = '<div class="nube-panel-card" role="alertdialog" aria-label="Conflicto de versión">' +
      '<h3>Este caso cambió en otro lugar</h3>' +
      '<p class="nube-sub">Otra pestaña, otro equipo o la app del paciente guardaron una versión más nueva que la que tú abriste. ' +
      'No guardé nada para no borrar lo de allá.</p>' +
      '<div class="nube-barra" style="flex-direction:column;align-items:stretch">' +
      '<button class="nube-btn" id="nube-c-recargar">Cargar la versión de la base (descarta lo que cambié aquí)</button>' +
      '<button class="nube-btn sec" id="nube-c-copia">Primero descargar mi versión (.json)</button>' +
      '<button class="nube-btn sec" id="nube-c-cerrar">Seguir viendo mi versión sin guardar</button></div></div>';
    mostrarPanel();
    $('nube-c-copia').onclick = descargarCopia;
    $('nube-c-cerrar').onclick = ocultarPanel;
    $('nube-c-recargar').onclick = async function () {
      state.dirty = false;
      var c = S.caso;
      S.estado = 'ninguno';
      await abrirCaso(c.id, c.pacienteId, c.nombre, { sinConfirmar: true });
      ocultarPanel();
    };
  }

  // ── Abrir, crear e importar casos ────────────────────────────────────────

  async function abrirCaso(casoId, pacienteId, nombre, op) {
    op = op || {};
    if (!op.sinConfirmar && state.dirty) {
      var ok = S.caso ? await guardar({ manual: true }) : false;
      if (!ok && !confirm('Hay cambios sin guardar en el caso abierto. ¿Descartarlos y abrir otro?')) return false;
    }
    try {
      var r = await cliente().rpc('cargar_caso', { p_caso: casoId });
      if (r.error) throw r.error;
      cargarEnPantalla(r.data.caso);
      S.caso = { id: casoId, pacienteId: pacienteId, version: r.data.version, nombre: nombre || '' };
      // El código del paciente (seudónimo) es lo que viaja a la IA en lugar de su nombre.
      try {
        var ps = await cliente().from('pacientes').select('seudonimo').eq('id', pacienteId).maybeSingle();
        S.caso.seudonimo = (ps.data && ps.data.seudonimo) || '';
      } catch (e) { S.caso.seudonimo = ''; }
      S.ediciones = 0; S.reintento = 0; S.ultimoGuardado = new Date();
      clearTimeout(S.timer);
      state.dirty = false;
      fijarEstado('guardado');
      try { localStorage.setItem(CLAVE_ULTIMO, JSON.stringify({ casoId: casoId, pacienteId: pacienteId, nombre: nombre })); } catch (e) {}
      if (typeof updatePatientQuick === 'function') updatePatientQuick();
      ocultarPanel();
      var ws = $('welcome-screen'); if (ws) ws.style.display = 'none';
      if (!op.silencioso) { aviso('Caso abierto: ' + (nombre || 'sin nombre')); if (typeof switchTab === 'function') switchTab('caso'); }
      return true;
    } catch (e) {
      if (esSesion(e)) { sesionPerdida('Tu sesión venció.'); return false; }
      var msg = 'No se pudo abrir el caso: ' + traducirError(e);
      if (op.silencioso) { try { localStorage.removeItem(CLAVE_ULTIMO); } catch (x) {} aviso(msg); } else alert(msg);
      return false;
    }
  }

  function cargarEnPantalla(caso) {
    loadCaseFromJSON(JSON.stringify(caso), null, null);
    state.lsCaseId = null;
  }

  // Caso vacío para un paciente nuevo. Se arma aparte, SIN tocar lo que hay en
  // pantalla: si la creación falla, el caso abierto sigue intacto y no se puede
  // sobrescribir con uno en blanco.
  function casoEnBlanco(nombre) {
    return {
      version: DAFNE_SCHEMA_VERSION, app: 'DAFNE', exported_at: new Date().toISOString(),
      patient: { name: nombre || '', age: '', modality: '', therapist: '', reason: '', notes: '' },
      nodes: [], edges: [], mainCycle: [], eemm: {},
      formulation: { modelTemplate: '', model: '', development: '', maintenance: '', strengths: '', goals: '', questions: '', objectives: [] },
      caseProtocols: {}, sessions: [], measureLinks: [], historia: {}, pbat: [], mapa: [], compuertas: [], arfVersions: [], sessionNotes: [],
    };
  }

  // Crea el caso (fila en `casos`) de un paciente que aún no lo tiene.
  // `jsonStr` = caso a importar; si no viene, se parte de uno en blanco.
  async function crearCaso(pacienteId, nombre, jsonStr) {
    var carga = jsonStr ? JSON.parse(jsonStr) : casoEnBlanco(nombre);
    var r = await cliente().rpc('importar_caso', { p_paciente: pacienteId, p_json: carga });
    if (r.error) throw r.error;
    return r.data;   // id del caso
  }

  async function nuevoPaciente(datos) {
    var r = await cliente().rpc('crear_paciente', {
      p_nombre_visible: datos.nombre, p_seudonimo: datos.seudonimo,
      p_menor_de_15: !!datos.menor, p_representante: datos.menor ? datos.representante : null,
    });
    if (r.error) throw r.error;
    return r.data;   // id del paciente
  }

  // ── Panel genérico ───────────────────────────────────────────────────────

  function panel() {
    var p = $('nube-panel');
    if (!p) {
      p = document.createElement('div');
      p.id = 'nube-panel';
      p.addEventListener('mousedown', function (ev) { if (ev.target === p && p.dataset.cerrable === '1') ocultarPanel(); });
      document.body.appendChild(p);
    }
    return p;
  }
  function mostrarPanel(cerrable) { var p = panel(); p.dataset.cerrable = cerrable ? '1' : ''; p.classList.add('visible'); }
  function ocultarPanel() { var p = panel(); p.classList.remove('visible'); p.innerHTML = ''; }

  async function listarPacientes() {
    var r = await cliente().from('pacientes')
      .select('id,nombre_visible,seudonimo,menor_de_15,activo,usuario_id,estado,estado_desde,estado_nota,' +
              'casos(id,version,actualizado_en,creado_en,activo,nombre_caso),' +
              'invitaciones(id,creada_en,expira_en,usada_en),alertas(id,estado),consentimientos(modulo,revocado_en)')
      .eq('activo', true).order('nombre_visible', { ascending: true });
    if (r.error) throw r.error;
    // Último día con actividad en el diario (la app solo cuenta uso del diario, no del resto). Es contexto: si falla, no se pierde la lista.
    var ultimo = {};
    try {
      var u = await cliente().from('uso_diario').select('paciente_id,fecha').order('fecha', { ascending: false }).limit(2000);
      (u.data || []).forEach(function (x) { if (!ultimo[x.paciente_id]) ultimo[x.paciente_id] = x.fecha; });
    } catch (e) {}
    var ahora = Date.now();
    return (r.data || []).map(function (p) {
      var casos = (p.casos || []).filter(function (c) { return c.activo; })
        .sort(function (a, b) { return String(b.actualizado_en || b.creado_en).localeCompare(String(a.actualizado_en || a.creado_en)); });
      var invs = (p.invitaciones || []).filter(function (v) { return !v.usada_en; })
        .sort(function (a, b) { return String(b.creada_en).localeCompare(String(a.creada_en)); });
      var inv = invs[0] || null;
      var invitacion = p.usuario_id ? 'activa' : !inv ? 'sin' : (new Date(inv.expira_en).getTime() > ahora ? 'pendiente' : 'vencida');
      return {
        id: p.id, nombre: p.nombre_visible, seudonimo: p.seudonimo, menor: p.menor_de_15, app: !!p.usuario_id,
        estado: p.estado || 'activo', estadoDesde: p.estado_desde, estadoNota: p.estado_nota,
        caso: casos[0] || null,
        invitacion: invitacion, invVence: inv ? inv.expira_en : null,
        alertasNuevas: (p.alertas || []).filter(function (a) { return a.estado === 'nueva'; }).length,
        // "Usa la app" = alguno de los cuatro módulos de la app vigente (no cuentan terapia ni grabación).
        consiente: (p.consentimientos || []).some(function (c) { return !c.revocado_en && ['evaluaciones', 'tareas', 'diario', 'chat'].indexOf(c.modulo) >= 0; }),
        graba: (p.consentimientos || []).some(function (c) { return !c.revocado_en && c.modulo === 'grabacion'; }),
        terapia: (p.consentimientos || []).some(function (c) { return !c.revocado_en && c.modulo === 'terapia'; }),
        ultimoUso: ultimo[p.id] || null,
      };
    });
  }

  function fechaCorta(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  async function abrirPacientes() {
    var p = panel();
    p.innerHTML = '<div class="nube-panel-card"><h3>Mis pacientes</h3><p class="nube-sub">Cargando…</p></div>';
    mostrarPanel(true);
    var lista;
    try { lista = await listarPacientes(); }
    catch (e) {
      if (esSesion(e)) return sesionPerdida('Tu sesión venció.');
      p.innerHTML = '<div class="nube-panel-card"><h3>Mis pacientes</h3><div class="nube-msg error">' + esc(traducirError(e)) +
        '</div><div class="nube-barra"><button class="nube-btn mini" id="nube-reint">Reintentar</button><button class="nube-btn mini sec" id="nube-x">Cerrar</button></div></div>';
      $('nube-reint').onclick = abrirPacientes; $('nube-x').onclick = ocultarPanel;
      return;
    }
    pintarLista(lista, '');
  }

  function pintarLista(lista, filtro) {
    var p = panel();
    var f = filtro.trim().toLowerCase();
    var vista = S.vistaEstado || 'activo';
    var cuenta = { activo: 0, pausa: 0, alta: 0, baja: 0 };
    lista.forEach(function (x) { cuenta[x.estado || 'activo']++; });
    // Buscando se mira en todos los estados; sin buscar, solo en la pestaña elegida.
    var vis = lista.filter(function (x) {
      var coincide = !f || x.nombre.toLowerCase().indexOf(f) >= 0 || (x.seudonimo || '').toLowerCase().indexOf(f) >= 0;
      return coincide && (f || (x.estado || 'activo') === vista);
    });
    var pestanas = ['activo', 'pausa', 'alta', 'baja'].map(function (k) {
      return '<button type="button" data-vista="' + k + '" class="' + (vista === k ? 'activa' : '') + '">' + ETQ_ESTADO[k].titulo + ' (' + cuenta[k] + ')</button>';
    }).join('');
    var filas = vis.map(function (x) {
      var activo = S.caso && x.caso && S.caso.id === x.caso.id;
      var etiquetas = (activo ? '<span class="nube-etiqueta">abierto</span>' : '') +
        (x.app ? '<span class="nube-etiqueta ok">app activada</span>' + (x.consiente ? '' : '<span class="nube-etiqueta aviso">sin consentimiento vigente</span>')
               : x.invitacion === 'pendiente' ? '<span class="nube-etiqueta aviso">invitación pendiente · vence ' + esc(fechaDia(x.invVence)) + '</span>'
               : x.invitacion === 'vencida' ? '<span class="nube-etiqueta aviso">invitación vencida</span>'
               : '<span class="nube-etiqueta">sin invitar</span>') +
        (x.estado !== 'activo' ? '<span class="nube-etiqueta aviso">' + esc(ETQ_ESTADO[x.estado].titulo) + ' desde ' + esc(fechaDia(x.estadoDesde)) + '</span>' : '') +
        (x.alertasNuevas ? '<span class="nube-etiqueta rojo">⚠ ' + x.alertasNuevas + (x.alertasNuevas === 1 ? ' alerta nueva' : ' alertas nuevas') + '</span>' : '');
      var meta = esc(x.seudonimo || '') + (x.caso ? ' · caso actualizado ' + esc(fechaCorta(x.caso.actualizado_en || x.caso.creado_en)) : ' · sin caso todavía') +
        (x.ultimoUso ? ' · último registro en su diario: ' + esc(fechaDia(x.ultimoUso)) : '');
      return '<div class="nube-fila' + (activo ? ' activa' : '') + '"><div class="nube-fila-txt">' +
        '<div class="nube-nombre">' + esc(x.nombre) + '</div><div class="nube-etiquetas">' + etiquetas + '</div>' +
        '<div class="nube-meta">' + meta + '</div></div><div class="nube-acciones">' +
        (x.caso ? '<button class="nube-btn mini" data-abrir="' + esc(x.id) + '">Abrir</button>'
                : '<button class="nube-btn mini" data-crear="' + esc(x.id) + '">Crear caso</button>') +
        (x.app ? '' : '<button class="nube-btn mini sec" data-invitar="' + esc(x.id) + '">' + (x.invitacion === 'sin' ? 'Invitar a la app' : 'Nueva invitación') + '</button>') +
        (x.alertasNuevas ? '<button class="nube-btn mini rojo" data-alertas="' + esc(x.id) + '">Ver alertas</button>' : '') +
        '<button class="nube-btn mini sec" data-estado="' + esc(x.id) + '">Estado</button>' +
        '</div></div>';
    }).join('');
    p.innerHTML = '<div class="nube-panel-card"><h3>Mis pacientes</h3>' +
      '<p class="nube-sub">Solo ves a los pacientes que atiendes tú. El caso se guarda solo, en la base, mientras trabajas.</p>' +
      '<div class="enviar-pestanas" role="tablist">' + pestanas + '</div>' +
      '<input type="search" id="nube-buscar" placeholder="Buscar por nombre o seudónimo (en todos los estados)…" aria-label="Buscar paciente" value="' + esc(filtro) + '">' +
      '<div class="nube-lista">' + (filas || '<div class="nube-vacio">' + (lista.length ? (f ? 'Ningún paciente coincide.' : 'Nadie en este estado.') : 'Aún no tienes pacientes. Crea el primero.') + '</div>') + '</div>' +
      '<div class="nube-barra"><button class="nube-btn mini" id="nube-nuevo">＋ Nuevo paciente</button>' +
      '<button class="nube-btn mini sec" id="nube-x">Cerrar</button></div></div>';
    var b = $('nube-buscar'); b.oninput = function () { var pos = b.selectionStart; pintarLista(lista, b.value); var n = $('nube-buscar'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} };
    $('nube-x').onclick = ocultarPanel;
    $('nube-nuevo').onclick = function () { formularioPaciente(function (id, nombre) { return crearYAbrir(id, nombre); }); };
    p.querySelectorAll('[data-abrir]').forEach(function (btn) {
      btn.onclick = function () {
        var x = lista.filter(function (y) { return y.id === btn.dataset.abrir; })[0];
        abrirCaso(x.caso.id, x.id, x.nombre);
      };
    });
    p.querySelectorAll('[data-crear]').forEach(function (btn) {
      btn.onclick = function () {
        var x = lista.filter(function (y) { return y.id === btn.dataset.crear; })[0];
        crearYAbrir(x.id, x.nombre);
      };
    });
    p.querySelectorAll('[data-invitar]').forEach(function (btn) {
      btn.onclick = function () { invitar(lista.filter(function (y) { return y.id === btn.dataset.invitar; })[0]); };
    });
    p.querySelectorAll('[data-alertas]').forEach(function (btn) {
      btn.onclick = function () { abrirAlertas(btn.dataset.alertas); };
    });
    p.querySelectorAll('[data-vista]').forEach(function (btn) {
      btn.onclick = function () { S.vistaEstado = btn.dataset.vista; pintarLista(lista, $('nube-buscar').value); };
    });
    p.querySelectorAll('[data-estado]').forEach(function (btn) {
      btn.onclick = function () { cambiarEstado(lista.filter(function (y) { return y.id === btn.dataset.estado; })[0]); };
    });
  }

  // ── Estado del paciente: activo, en pausa, alta, baja ─────────────────────
  var ETQ_ESTADO = {
    activo: { titulo: 'Activos',  uno: 'Activo',   desc: 'En atención.' },
    pausa:  { titulo: 'En pausa', uno: 'En pausa', desc: 'Se detiene por un tiempo. Para el paciente todo sigue igual.' },
    alta:   { titulo: 'Alta',     uno: 'Alta',     desc: 'Ya no necesita Dafne. No se le envían más tareas ni avisos.' },
    baja:   { titulo: 'Baja',     uno: 'Baja',     desc: 'Ya no ha vuelto. No se le envían más tareas ni avisos.' },
  };

  function cambiarEstado(x) {
    var p = panel();
    var opciones = ['activo', 'pausa', 'alta', 'baja'].map(function (k) {
      return '<label class="enviar-mat"><input type="radio" name="nube-est" value="' + k + '"' + (x.estado === k ? ' checked' : '') + '><span><strong>' +
        esc(ETQ_ESTADO[k].uno) + '</strong><span class="nube-meta" style="display:block">' + esc(ETQ_ESTADO[k].desc) + '</span></span></label>';
    }).join('');
    p.innerHTML = '<div class="nube-panel-card"><h3>Estado de ' + esc(x.nombre) + '</h3>' +
      '<p class="nube-sub">Nada se borra: el caso, la historia y lo que el paciente hizo siguen ahí. Las alertas de riesgo siguen llegando en cualquier estado.</p>' +
      '<div class="nube-lista enviar-mats">' + opciones + '</div>' +
      '<label for="nube-est-nota">Motivo (opcional, sin datos clínicos)</label>' +
      '<input type="text" id="nube-est-nota" maxlength="500" placeholder="Ej.: cumplió sus objetivos · viaja dos meses · no responde desde septiembre" value="' + esc(x.estadoNota || '') + '">' +
      '<div id="nube-msg" class="nube-msg" role="alert"></div>' +
      '<div class="nube-barra"><button class="nube-btn mini" id="nube-est-ok">Guardar</button>' +
      '<button class="nube-btn mini sec" id="nube-x">Cancelar</button></div></div>';
    $('nube-x').onclick = function () { abrirPacientes(); };
    $('nube-est-ok').onclick = async function () {
      var sel = p.querySelector('input[name="nube-est"]:checked');
      var nuevo = sel ? sel.value : x.estado;
      if (nuevo === x.estado && ($('nube-est-nota').value || '') === (x.estadoNota || '')) return abrirPacientes();
      if ((nuevo === 'alta' || nuevo === 'baja') && !confirm('¿Dar de ' + nuevo + ' a ' + x.nombre + '?\n\nYa no podrás enviarle tareas ni se le mandarán avisos. Puedes volver a ponerlo en activo cuando quieras.')) return;
      var btn = $('nube-est-ok'); ocupado(btn, true, 'Guardando…');
      var r = await cliente().rpc('cambiar_estado_paciente', { p_paciente: x.id, p_estado: nuevo, p_nota: $('nube-est-nota').value || null });
      if (r.error) { ocupado(btn, false); return mensaje('error', traducirError(r.error)); }
      S.vistaEstado = nuevo;
      aviso(x.nombre + ': ' + ETQ_ESTADO[nuevo].uno.toLowerCase());
      abrirPacientes();
    };
  }

  // ── Invitar a la app del paciente ─────────────────────────────────────────

  function fechaDia(iso) {
    if (!iso) return '';
    return new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('es-EC', { day: 'numeric', month: 'short' });
  }

  function copiar(texto, btn) {
    var listo = function () { if (btn) { var t = btn.textContent; btn.textContent = 'Copiado ✓'; setTimeout(function () { btn.textContent = t; }, 1800); } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(listo, function () { alert('No se pudo copiar. Selecciona el enlace y cópialo a mano.'); });
    else { var c = $('nube-enlace'); if (c) { c.select(); try { document.execCommand('copy'); listo(); } catch (e) {} } }
  }

  // Genera el enlace de invitación. La base devuelve el token EN CLARO una sola
  // vez (solo guarda su hash): si no se copia ahora, hay que generar otro, y eso
  // anula el anterior.
  function invitar(x) {
    var p = panel();
    var url = CFG.urlPaciente;
    var aviso1 = x.invitacion === 'pendiente'
      ? '<div class="nube-msg info" style="display:block">Ya hay una invitación pendiente. Si generas otra, la anterior deja de servir.</div>' : '';
    p.innerHTML = '<div class="nube-panel-card"><h3>Invitar a ' + esc(x.nombre) + '</h3>' +
      '<p class="nube-sub">Se genera un enlace personal para abrir la app de Dafne en su teléfono. Vence en 7 días y solo sirve una vez.</p>' +
      aviso1 +
      (url ? '' : '<div class="nube-msg error" style="display:block">Falta <code>urlPaciente</code> en dafne-config.js: no sé a qué dirección apuntar el enlace.</div>') +
      '<div id="nube-inv-cuerpo"></div>' +
      '<div class="nube-barra"><button class="nube-btn mini" id="nube-gen"' + (url ? '' : ' disabled') + '>Generar enlace</button>' +
      '<button class="nube-btn mini sec" id="nube-x">Volver</button></div></div>';
    mostrarPanel(false);
    $('nube-x').onclick = abrirPacientes;
    $('nube-gen').onclick = async function () {
      var btn = this; ocupado(btn, true, 'Generando…');
      try {
        var r = await cliente().rpc('crear_invitacion', { p_paciente: x.id });
        if (r.error) throw r.error;
        var enlace = url + '#i=' + r.data;
        $('nube-inv-cuerpo').innerHTML =
          '<label for="nube-enlace">Enlace para ' + esc(x.nombre) + '</label>' +
          '<input type="text" id="nube-enlace" readonly value="' + esc(enlace) + '" onfocus="this.select()">' +
          '<div class="nube-barra" style="justify-content:flex-start"><button class="nube-btn mini" id="nube-copiar">Copiar enlace</button>' +
          (navigator.share ? '<button class="nube-btn mini sec" id="nube-compartir">Compartir…</button>' : '') + '</div>' +
          '<ul class="nube-pasos"><li><strong>Esta es la única vez que se muestra.</strong> Si lo pierdes, genera otro.</li>' +
          '<li>Envíalo solo a esa persona, por un canal privado (mensaje directo o correo). No lo publiques en un grupo.</li>' +
          '<li>Que lo abra en el teléfono donde usará Dafne: ahí escribirá su correo y recibirá el acceso.</li></ul>';
        btn.style.display = 'none';
        $('nube-x').textContent = 'Listo';
        $('nube-copiar').onclick = function () { copiar(enlace, this); };
        if ($('nube-compartir')) $('nube-compartir').onclick = function () { navigator.share({ title: 'Dafne', text: 'Tu enlace para entrar a Dafne:', url: enlace }).catch(function () {}); };
        $('nube-enlace').select();
      } catch (e) {
        ocupado(btn, false);
        $('nube-inv-cuerpo').innerHTML = '<div class="nube-msg error" style="display:block">' + esc(traducirError(e)) + '</div>';
      }
    };
  }

  // ── Alertas de riesgo ─────────────────────────────────────────────────────
  // Nacen del diario o del chat del paciente SIN contenido: el terapeuta sabe
  // que hubo una señal y cuándo, no qué se escribió. Se atienden con
  // atender_alerta(); no hay UPDATE directo.

  var ORIGENES = { diario: 'su diario', chat: 'el chat con Dafne', evaluacion: 'una evaluación' };

  async function contarAlertas() {
    if (S.activa !== true) return;
    try {
      var r = await cliente().from('alertas').select('id').eq('estado', 'nueva');
      if (r.error) return;
      S.alertasNuevas = (r.data || []).length;
      pintarAlertas();
    } catch (e) {}
  }

  function pintarAlertas() {
    var b = $('nube-btn-alertas');
    if (!b) return;
    var n = S.alertasNuevas || 0;
    b.style.display = n ? '' : 'none';
    b.textContent = '⚠ ' + n + (n === 1 ? ' alerta' : ' alertas');
    b.title = 'Alertas de riesgo sin revisar';
  }

  // ¿Se te avisó por correo de esta alerta? (db/31: el aviso sale al momento, sin contenido)
  function chipCorreo(a) {
    var av = Array.isArray(a.avisos_alerta) ? a.avisos_alerta[0] : a.avisos_alerta;
    if (!av) return '';
    if (av.estado === 'enviado') return '<span class="nube-etiqueta ok">te avisé por correo a las ' + esc(hora(new Date(av.enviado_en))) + '</span>';
    if (av.estado === 'pendiente') return '<span class="nube-etiqueta aviso">aviso por correo en camino</span>';
    if (av.estado === 'error') return '<span class="nube-etiqueta rojo">no pude enviarte el correo: revisa esta alerta tú</span>';
    return '';
  }

  async function abrirAlertas(pacienteId, conAtendidas) {
    var p = panel();
    p.innerHTML = '<div class="nube-panel-card"><h3>Alertas de riesgo</h3><p class="nube-sub">Cargando…</p></div>';
    mostrarPanel(true);
    var q = cliente().from('alertas').select('id,paciente_id,origen,nivel,estado,creada_en,detalle,pacientes(nombre_visible),avisos_alerta(estado,enviado_en)')
      .order('creada_en', { ascending: false }).limit(200);
    if (pacienteId) q = q.eq('paciente_id', pacienteId);
    var r = await q;
    if (r.error) { p.innerHTML = '<div class="nube-panel-card"><h3>Alertas de riesgo</h3><div class="nube-msg error" style="display:block">' + esc(traducirError(r.error)) + '</div><div class="nube-barra"><button class="nube-btn mini sec" id="nube-x">Cerrar</button></div></div>'; $('nube-x').onclick = ocultarPanel; return; }
    var todas = r.data || [];
    var lista = todas.filter(function (a) { return conAtendidas || a.estado !== 'atendida'; });
    var filas = lista.map(function (a) {
      var nombre = (a.pacientes && a.pacientes.nombre_visible) || 'Paciente';
      return '<div class="nube-fila' + (a.estado === 'nueva' ? ' alerta' : '') + '"><div class="nube-fila-txt">' +
        '<div class="nube-nombre">' + esc(nombre) + '</div>' +
        '<div class="nube-meta">Señal de riesgo (nivel ' + esc(a.nivel) + ' de 3) en ' + esc(ORIGENES[a.origen] || a.origen) + ' · ' + esc(fechaCorta(a.creada_en)) +
        (a.detalle ? ' · ' + esc(a.detalle) : '') + '</div>' +
        '<div class="nube-etiquetas"><span class="nube-etiqueta ' + (a.estado === 'nueva' ? 'rojo' : a.estado === 'vista' ? 'aviso' : 'ok') + '">' + esc(a.estado) + '</span>' + chipCorreo(a) + '</div></div>' +
        '<div class="nube-acciones">' +
        (a.estado === 'nueva' ? '<button class="nube-btn mini sec" data-al="' + esc(a.id) + '" data-st="vista">Marcar vista</button>' : '') +
        (a.estado !== 'atendida' ? '<button class="nube-btn mini" data-al="' + esc(a.id) + '" data-st="atendida">Marcar atendida</button>' : '') +
        '</div></div>';
    }).join('');
    p.innerHTML = '<div class="nube-panel-card"><h3>Alertas de riesgo</h3>' +
      '<p class="nube-sub"><strong>Sin contenido:</strong> el diario y el chat son privados del paciente; solo sabes que hubo una señal y cuándo. ' +
      'Te llega también un correo al momento, pero una alerta no es una llamada de emergencia. Si te preocupa, contacta al paciente. ' +
      '<strong>Vista</strong>: ya la viste. <strong>Atendida</strong>: ya actuaste; queda registrado quién y cuándo.</p>' +
      '<div class="nube-lista">' + (filas || '<div class="nube-vacio">No hay alertas pendientes.</div>') + '</div>' +
      '<div class="nube-barra"><label class="nube-chk" style="margin:0"><input type="checkbox" id="nube-ver-atendidas"' + (conAtendidas ? ' checked' : '') + '> Mostrar también las atendidas</label>' +
      '<button class="nube-btn mini sec" id="nube-x">Cerrar</button></div></div>';
    $('nube-x').onclick = ocultarPanel;
    $('nube-ver-atendidas').onchange = function () { abrirAlertas(pacienteId, this.checked); };
    p.querySelectorAll('[data-al]').forEach(function (btn) {
      btn.onclick = async function () {
        ocupado(btn, true, '…');
        var rr = await cliente().rpc('atender_alerta', { p_alerta: btn.dataset.al, p_estado: btn.dataset.st });
        if (rr.error) { ocupado(btn, false); alert('No se pudo actualizar: ' + traducirError(rr.error)); return; }
        contarAlertas();
        abrirAlertas(pacienteId, conAtendidas);
      };
    });
  }

  async function crearYAbrir(pacienteId, nombre, jsonStr) {
    if (state.dirty && S.caso) {
      var ok = await guardar({ manual: true });
      if (!ok && !confirm('Hay cambios sin guardar en el caso abierto. ¿Descartarlos?')) return false;
    }
    try {
      var casoId = await crearCaso(pacienteId, nombre, jsonStr);
      return await abrirCaso(casoId, pacienteId, nombre, { sinConfirmar: true });
    } catch (e) {
      if (esSesion(e)) { sesionPerdida('Tu sesión venció.'); return false; }
      alert('No se pudo crear el caso: ' + traducirError(e));
      return false;
    }
  }

  // Formulario de paciente nuevo. `alCrear(id, nombre)` se llama al éxito.
  function formularioPaciente(alCrear) {
    var p = panel();
    p.innerHTML = '<div class="nube-panel-card"><h3>Nuevo paciente</h3>' +
      '<p class="nube-sub">El <strong>seudónimo</strong> es lo único que verá la IA; nunca el nombre. Usa algo que solo tú puedas ligar a la persona (p. ej. una clave).</p>' +
      '<form id="nube-fp"><label for="np-nombre">Nombre (lo ves solo tú)</label><input type="text" id="np-nombre" required maxlength="120" autocomplete="off">' +
      '<label for="np-seud">Seudónimo</label><input type="text" id="np-seud" required maxlength="60" autocomplete="off">' +
      '<label class="nube-chk"><input type="checkbox" id="np-menor"> Es menor de 15 años</label>' +
      '<div id="np-rep-bloque" style="display:none"><label for="np-rep">Nombre del representante legal</label><input type="text" id="np-rep" maxlength="120" autocomplete="off"></div>' +
      '<div id="nube-msg" class="nube-msg" role="alert"></div>' +
      '<div class="nube-barra"><button class="nube-btn mini" type="submit">Crear</button><button class="nube-btn mini sec" type="button" id="np-cancelar">Cancelar</button></div></form></div>';
    mostrarPanel(false);
    $('np-menor').onchange = function () { $('np-rep-bloque').style.display = this.checked ? '' : 'none'; };
    $('np-cancelar').onclick = abrirPacientes;
    $('np-nombre').focus();
    $('nube-fp').onsubmit = async function (ev) {
      ev.preventDefault();
      var btn = document.querySelector('#nube-fp button[type=submit]');
      var d = { nombre: $('np-nombre').value.trim(), seudonimo: $('np-seud').value.trim(), menor: $('np-menor').checked, representante: $('np-rep').value.trim() };
      if (!d.nombre || !d.seudonimo) return mensaje('error', 'Faltan el nombre y el seudónimo.');
      if (d.menor && !d.representante) return mensaje('error', 'Para un menor de 15 años hace falta el representante legal.');
      mensaje('', ''); ocupado(btn, true, 'Creando…');
      try {
        var id = await nuevoPaciente(d);
        await alCrear(id, d.nombre);
      } catch (e) {
        ocupado(btn, false);
        mensaje('error', traducirError(e));
      }
    };
  }

  // ── Importar un caso ya cargado (archivo .json) o guardado en el equipo ──

  // Elige a qué paciente va un caso que viene de fuera: uno sin caso, o uno nuevo.
  async function elegirDestino(titulo, alElegir) {
    var p = panel();
    p.innerHTML = '<div class="nube-panel-card"><h3>' + esc(titulo) + '</h3><p class="nube-sub">Cargando pacientes…</p></div>';
    mostrarPanel(true);
    var lista;
    try { lista = (await listarPacientes()); } catch (e) { p.innerHTML = '<div class="nube-panel-card"><div class="nube-msg error">' + esc(traducirError(e)) + '</div></div>'; return; }
    var libres = lista.filter(function (x) { return !x.caso; });
    var filas = libres.map(function (x) {
      return '<div class="nube-fila"><div class="nube-fila-txt"><div class="nube-nombre">' + esc(x.nombre) + '</div><div class="nube-meta">' + esc(x.seudonimo || '') + ' · sin caso</div></div>' +
        '<button class="nube-btn mini" data-dest="' + esc(x.id) + '">Elegir</button></div>';
    }).join('');
    p.innerHTML = '<div class="nube-panel-card"><h3>' + esc(titulo) + '</h3>' +
      '<p class="nube-sub">Elige el paciente al que pertenece este caso. Solo aparecen los que todavía no tienen caso; si es una persona nueva, créala.</p>' +
      '<div class="nube-lista">' + (filas || '<div class="nube-vacio">No tienes pacientes sin caso.</div>') + '</div>' +
      '<div class="nube-barra"><button class="nube-btn mini" id="nube-nuevo">＋ Paciente nuevo</button><button class="nube-btn mini sec" id="nube-x">Cancelar</button></div></div>';
    $('nube-x').onclick = ocultarPanel;
    $('nube-nuevo').onclick = function () { formularioPaciente(function (id, nombre) { return alElegir(id, nombre); }); };
    p.querySelectorAll('[data-dest]').forEach(function (btn) {
      btn.onclick = function () {
        var x = libres.filter(function (y) { return y.id === btn.dataset.dest; })[0];
        alElegir(x.id, x.nombre);
      };
    });
  }

  // El caso que está en pantalla vino de un archivo: súbelo a un paciente.
  function importarActual() {
    if (S.caso) { aviso('Este caso ya está en la base.'); return; }
    if (!hasSavableContent()) { aviso('No hay nada que subir todavía.'); return; }
    var nombreCaso = (state.patient && state.patient.name) || 'este caso';
    elegirDestino('¿De quién es "' + nombreCaso + '"?', async function (pid, nombre) {
      var ok = await crearYAbrir(pid, nombre, buildCaseJSON());
      if (ok) aviso('Caso subido a la base ✓');
    });
  }

  // ── Casos que versiones anteriores dejaron en el navegador ───────────────

  function contarLocales() {
    return (typeof lsGetCaseList === 'function') ? lsGetCaseList().length : 0;
  }

  function resumenCaso(j) {
    var n = function (a) { return Array.isArray(a) ? a.length : 0; };
    return { nodos: n(j.nodes), aristas: n(j.edges), sesiones: n(j.sessions), rumbo: n(j.pbat), mapa: n(j.mapa),
             compuertas: n(j.compuertas), versionesARF: n(j.arfVersions), vinculos: n(j.measureLinks),
             historia: j.historia ? Object.keys(j.historia).length : 0 };
  }

  function abrirLocales() {
    var lista = lsGetCaseList();
    var p = panel();
    var filas = lista.map(function (c) {
      return '<div class="nube-fila"><div class="nube-fila-txt"><div class="nube-nombre">' + esc(c.name) + '</div>' +
        '<div class="nube-meta">' + esc(fechaCorta(c.date)) + ' · ' + Math.round(c.size / 1024) + ' KB</div></div>' +
        '<button class="nube-btn mini" data-subir="' + esc(c.id) + '">Subir a la base</button>' +
        '<button class="nube-btn mini sec" data-borrar="' + esc(c.id) + '" title="Borrar esta copia del equipo">✕</button></div>';
    }).join('');
    p.innerHTML = '<div class="nube-panel-card"><h3>Casos guardados antes en este equipo</h3>' +
      '<p class="nube-sub">Versiones anteriores de Dafne guardaban los casos en el navegador. Sube cada uno a la base; después de comprobar que llegó completo podrás borrar la copia del equipo. Nada se borra sin que lo confirmes.</p>' +
      '<div class="nube-lista">' + (filas || '<div class="nube-vacio">No queda ningún caso guardado en este equipo.</div>') + '</div>' +
      '<div class="nube-barra"><span></span><button class="nube-btn mini sec" id="nube-x">Cerrar</button></div></div>';
    mostrarPanel(true);
    $('nube-x').onclick = ocultarPanel;
    p.querySelectorAll('[data-subir]').forEach(function (btn) { btn.onclick = function () { subirLocal(btn.dataset.subir); }; });
    p.querySelectorAll('[data-borrar]').forEach(function (btn) {
      btn.onclick = function () {
        var c = lista.filter(function (y) { return y.id === btn.dataset.borrar; })[0];
        if (!confirm('¿Borrar del equipo la copia de "' + (c ? c.name : '') + '"?\n\nSolo hazlo si ya la subiste a la base o la exportaste. No se puede deshacer.')) return;
        lsDeleteCase(btn.dataset.borrar);
        if (state.lsCaseId === btn.dataset.borrar) state.lsCaseId = null;
        try { if (lsGetActiveCaseId() === btn.dataset.borrar) lsSetActiveCaseId(null); } catch (e) {}
        if (typeof updateWelcomeLsCount === 'function') updateWelcomeLsCount();
        abrirLocales();
      };
    });
  }

  // Las copias antiguas pueden traer valores que la app de hoy ya normaliza al
  // abrir (p. ej. "Selección" con tilde) pero que la base rechaza como enum.
  // Se les aplica la misma normalización que hace el cargador, sin tocar la
  // pantalla, antes de mandarlas.
  function normalizarParaBase(j) {
    (j.nodes || []).forEach(function (n) { n.process = normalizeProcessKey(n.process); });
    (j.edges || []).forEach(function (e) { e.w = Math.min(3, Math.max(1, Math.round(Number(e.w) || 1))); });
    sanearReferencias(j);   // aristas, ciclo y vínculos de medida que apuntan a nodos borrados
    // Formato antiguo: solo `sessionNotes` (lista de textos). La base guarda `sessions`;
    // sin esto las notas de esas sesiones se perderían en silencio al importar.
    if (!(Array.isArray(j.sessions) && j.sessions.length) && Array.isArray(j.sessionNotes) && j.sessionNotes.length) {
      j.sessions = j.sessionNotes.map(function (t, i) {
        return { id: i + 1, date: '', tipo: '', status: 'realizada', notes: t || '', taskCompliance: null, sessionRating: null,
                 measures: [], flags: [], aiSummary: null, supervisionNotes: null, advice: null,
                 gps: { escuchado: null, importante: null, relacion: null, avance: null, llevo: '', semana: '' } };
      });
    }
    return j;
  }

  function subirLocal(id) {
    var texto = lsLoadCase(id), original;
    try { original = normalizarParaBase(JSON.parse(texto)); } catch (e) { alert('Esta copia local está dañada y no se puede leer.'); return; }
    texto = JSON.stringify(original);
    var etiqueta = (original.patient && original.patient.name) || 'este caso';
    elegirDestino('¿De quién es "' + etiqueta + '"?', async function (pid, nombre) {
      try {
        var casoId = await crearCaso(pid, nombre, texto);
        // Comprobación: se vuelve a leer de la base y se cuentan las piezas.
        var r = await cliente().rpc('cargar_caso', { p_caso: casoId });
        if (r.error) throw r.error;
        var a = resumenCaso(original), b = resumenCaso(r.data.caso);
        var dif = Object.keys(a).filter(function (k) { return a[k] !== b[k]; })
          .map(function (k) { return k + ': archivo ' + a[k] + ' → base ' + b[k]; });
        if (dif.length) {
          alert('El caso se subió, pero NO coincide con la copia local. No borres nada.\n\n' + dif.join('\n'));
          return abrirCaso(casoId, pid, nombre);
        }
        await abrirCaso(casoId, pid, nombre, { sinConfirmar: true });
        aviso('Subido y verificado ✓');
        if (confirm('"' + nombre + '" quedó en la base y coincide con la copia local (' +
            a.nodos + ' nodos, ' + a.sesiones + ' sesiones, ' + a.rumbo + ' RUMBO, ' + a.mapa + ' MAPA).\n\n¿Borrar la copia de este equipo ahora?')) {
          lsDeleteCase(id);
          if (typeof updateWelcomeLsCount === 'function') updateWelcomeLsCount();
        }
      } catch (e) {
        if (esSesion(e)) return sesionPerdida('Tu sesión venció.');
        alert('No se pudo subir: ' + traducirError(e));
      }
    });
  }

  // ── Preferencias del terapeuta (antes en localStorage) ───────────────────

  async function cargarPreferencias() {
    try {
      var r = await cliente().from('terapeuta_preferencias').select('config,biblioteca_kernels').eq('terapeuta_id', S.perfil.id).maybeSingle();
      if (r.error) throw r.error;
      if (r.data) { S.prefs.config = r.data.config || {}; S.prefs.biblioteca = r.data.biblioteca_kernels || null; }
      S.prefs.cargadas = true;
      await migrarPreferenciasLocales(!r.data);
    } catch (e) {
      S.prefs.cargadas = false;
      aviso('No pude cargar tus preferencias: ' + traducirError(e));
    }
    if (typeof onPreferenciasCargadas === 'function') onPreferenciasCargadas();
  }

  // Lo que quedó en este navegador de versiones anteriores (datos del terapeuta,
  // no clínicos) se sube una vez a la cuenta de quien entra y se borra de aquí.
  async function migrarPreferenciasLocales(sinFila) {
    var cfg = null, lib = null;
    try { cfg = JSON.parse(localStorage.getItem('dafne_config_v1') || 'null'); } catch (e) {}
    try { lib = JSON.parse(localStorage.getItem('dafne_global_kernel_library_v1') || 'null'); } catch (e) {}
    if (!cfg && !lib) return;
    if (sinFila) {
      if (cfg && typeof cfg === 'object') S.prefs.config = cfg;
      if (Array.isArray(lib) && lib.length) S.prefs.biblioteca = lib;
      var ok = await volcarPreferencias();
      if (!ok) return;    // no se borra lo local si no llegó
    }
    try { localStorage.removeItem('dafne_config_v1'); localStorage.removeItem('dafne_global_kernel_library_v1'); } catch (e) {}
  }

  async function volcarPreferencias() {
    try {
      var r = await cliente().from('terapeuta_preferencias').upsert({
        terapeuta_id: S.perfil.id, config: S.prefs.config || {}, biblioteca_kernels: S.prefs.biblioteca,
        actualizado_en: new Date().toISOString(),
      });
      if (r.error) throw r.error;
      return true;
    } catch (e) { aviso('No se pudieron guardar tus preferencias: ' + traducirError(e)); return false; }
  }
  function programarPreferencias() { clearTimeout(S.prefsTimer); S.prefsTimer = setTimeout(volcarPreferencias, 800); }

  // ── Iniciar ──────────────────────────────────────────────────────────────

  async function iniciar() {
    try { cliente(); }
    catch (e) { pantalla('mensaje', { titulo: 'No se pudo iniciar', texto: esc(e.message), boton: 'Reintentar', alAceptar: function () { location.reload(); } }); return; }
    // Si llegó por el enlace de recuperación, onAuthStateChange muestra el formulario.
    var ses = await S.sb.auth.getSession();
    if ((S.enlaceFallido || S.recuperando) && !ses.data.session) {
      S.recuperando = false;
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
      return pantalla('ingreso', { error: 'El enlace del correo venció o ya se usó. Pide otro con «Olvidé mi contraseña».' });
    }
    if (S.recuperando) { if (ses.data.session) mostrarNuevaClave(); return; }
    if (ses.data.session) {
      // Sesión que quedó guardada de otro día: si pasó el plazo sin uso, se cierra.
      var ultima = leerActividad();
      if (ultima && Date.now() - ultima > INACTIVIDAD_MS) {
        try { localStorage.removeItem(CLAVE_ULTIMO); } catch (e) {}
        await S.sb.auth.signOut();
        return pantalla('ingreso', { nota: 'Por seguridad cerré tu sesión después de un rato sin usar Dafne.' });
      }
      await continuar();
    } else pantalla('ingreso');
  }


  // ── Confidencialidad ─────────────────────────────────────────────────────
  var TEXTO_CONFIDENCIALIDAD = [
    'Todo lo que veo en Dafne (datos de pacientes, notas, evaluaciones, alertas) es confidencial. Lo uso solo para atender a las personas que tengo asignadas.',
    'No copio, comparto ni saco información de pacientes fuera de Dafne, salvo lo que la ley o el consentimiento de la persona permitan.',
    'No comparto mi cuenta ni mi código de verificación. Si pierdo mi teléfono o sospecho que alguien entró con mi cuenta, aviso de inmediato.',
    'Cuando uso inteligencia artificial lo hago desde Dafne, que no envía el nombre del paciente. No pego datos identificables en otras herramientas.',
    'Este compromiso sigue vigente aunque deje de colaborar con EJE.',
  ];

  async function firmarConfidencialidad(perfil) {
    var btn = document.querySelector('#nube-f .nube-btn');
    var nombre = ($('nube-firma').value || '').trim();
    if (nombre.length < 3) return mensaje('error', 'Escribe tu nombre completo.');
    mensaje('', ''); ocupado(btn, true, 'Firmando…');
    try {
      var r = await cliente().rpc('firmar_confidencialidad', { p_nombre: nombre });
      if (r.error) throw r.error;
      perfil.confidencialidad_firmada = true;
      await entrar(perfil);
    } catch (e) {
      ocupado(btn, false);
      mensaje('error', traducirError(e));
    }
  }

  // ── Equipo (solo admin): ver, invitar, reenviar, activar/desactivar ───────
  async function llamarAlta(correo, nombre) {
    var ses = await cliente().auth.getSession();
    var token = ses.data.session ? ses.data.session.access_token : '';
    var resp = await fetch(CFG.supabaseUrl + '/functions/v1/alta-terapeuta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, apikey: CFG.supabaseKey },
      body: JSON.stringify({ accion: 'alta', correo: correo, nombre: nombre }),
    });
    var j = await resp.json().catch(function () { return {}; });
    if (!resp.ok) throw new Error((j.error && j.error.message) || ('Error ' + resp.status));
    return j;
  }

  function etiquetaEquipo(t) {
    var e = [];
    if (t.rol === 'admin') e.push('<span class="nube-etiqueta">admin</span>');
    e.push(t.activo ? '<span class="nube-etiqueta ok">activo</span>' : '<span class="nube-etiqueta rojo">desactivado</span>');
    e.push(t.confidencialidad_firmada ? '<span class="nube-etiqueta ok">firmó confidencialidad</span>' : '<span class="nube-etiqueta aviso">sin firmar</span>');
    return e.join(' ');
  }

  // Reasignar un paciente (solo admin): a otro terapeuta activo que firmó la confidencialidad.
  function reasignar(x, equipo) {
    var p = panel();
    var candidatos = equipo.filter(function (t) { return t.activo && t.confidencialidad_firmada && t.id !== x.principal_id; });
    p.innerHTML = '<div class="nube-panel-card"><h3>Reasignar a ' + esc(x.nombre_visible) + '</h3>' +
      '<p class="nube-sub">Ahora lo lleva <b>' + esc(x.principal_nombre || 'nadie') + '</b>. Quien lo reciba verá su caso completo; quien lo deja deja de verlo, salvo que lo conserves como coterapeuta.</p>' +
      (candidatos.length
        ? '<label for="nube-re-nuevo">Pasa a</label><select id="nube-re-nuevo">' +
          candidatos.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.nombre) + '</option>'; }).join('') + '</select>' +
          (x.principal_id ? '<label class="nube-chk"><input type="checkbox" id="nube-re-co"> Dejar a ' + esc(x.principal_nombre) + ' como coterapeuta</label>' : '') +
          '<label for="nube-re-motivo">Motivo (opcional)</label><input type="text" id="nube-re-motivo" maxlength="500" placeholder="Ej.: se muda de ciudad · cambio de horario">'
        : '<div class="nube-vacio">No hay otro terapeuta activo con la confidencialidad firmada.</div>') +
      '<div id="nube-msg" class="nube-msg" role="alert"></div>' +
      '<div class="nube-barra">' + (candidatos.length ? '<button class="nube-btn mini" id="nube-re-ok">Reasignar</button>' : '<span></span>') +
      '<button class="nube-btn mini sec" id="nube-x">Cancelar</button></div></div>';
    $('nube-x').onclick = function () { abrirEquipo(); };
    if (!candidatos.length) return;
    $('nube-re-ok').onclick = async function () {
      var nuevo = $('nube-re-nuevo').value;
      var nom = candidatos.filter(function (t) { return t.id === nuevo; })[0].nombre;
      if (!confirm('¿Pasar a ' + x.nombre_visible + ' a ' + nom + '?\n\n' + nom + ' verá su caso completo. Queda registrado quién lo hizo y cuándo.')) return;
      var btn = $('nube-re-ok'); ocupado(btn, true, 'Reasignando…');
      var res = await cliente().rpc('reasignar_paciente', {
        p_paciente: x.id, p_nuevo: nuevo,
        p_conservar_anterior: !!($('nube-re-co') && $('nube-re-co').checked),
        p_motivo: $('nube-re-motivo').value || null,
      });
      if (res.error) { ocupado(btn, false); return mensaje('error', traducirError(res.error)); }
      abrirEquipo(x.nombre_visible + ' ahora lo lleva ' + nom + ' (reasignado).');
    };
  }

  async function abrirEquipo(nota) {
    var p = panel();
    p.innerHTML = '<div class="nube-panel-card"><h3>Equipo</h3><p class="nube-sub">Cargando…</p></div>';
    mostrarPanel(true);
    var r = await cliente().rpc('listar_equipo');
    if (r.error) {
      p.innerHTML = '<div class="nube-panel-card"><h3>Equipo</h3><div class="nube-msg error" style="display:block">' + esc(traducirError(r.error)) + '</div>' +
        '<div class="nube-barra"><span></span><button class="nube-btn mini sec" id="nube-x">Cerrar</button></div></div>';
      $('nube-x').onclick = ocultarPanel; return;
    }
    var rp = await cliente().rpc('listar_pacientes_equipo');
    var pacs = rp.error ? [] : (rp.data || []);
    var filasPac = pacs.map(function (x) {
      return '<div class="nube-fila"><div class="nube-fila-txt"><div class="nube-nombre">' + esc(x.nombre_visible) + '</div>' +
        '<div class="nube-meta">Lo lleva: ' + esc(x.principal_nombre || 'nadie') +
        (x.coterapeutas ? ' · ' + x.coterapeutas + (x.coterapeutas === 1 ? ' coterapeuta' : ' coterapeutas') : '') + '</div>' +
        (x.estado !== 'activo' ? '<div style="margin-top:4px"><span class="nube-etiqueta aviso">' + esc(ETQ_ESTADO[x.estado].uno) + '</span></div>' : '') + '</div>' +
        '<button class="nube-btn mini sec" data-reasignar="' + esc(x.id) + '">Reasignar</button></div>';
    }).join('');
    var filas = (r.data || []).map(function (t) {
      var yo = S.perfil && t.id === S.perfil.id;
      return '<div class="nube-fila"><div class="nube-fila-txt"><div class="nube-nombre">' + esc(t.nombre) + (yo ? ' (tú)' : '') + '</div>' +
        '<div class="nube-meta">' + esc(t.correo) + ' · ' + t.pacientes + ' paciente' + (t.pacientes === 1 ? '' : 's') +
        (t.origen_alta === 'emparejador' ? ' · vino del emparejador' : '') + '</div>' +
        '<div style="margin-top:4px">' + etiquetaEquipo(t) + '</div></div>' +
        (!t.confidencialidad_firmada && t.activo ? '<button class="nube-btn mini sec" data-reenviar="' + esc(t.id) + '">Reenviar invitación</button>' : '') +
        (yo ? '' : '<button class="nube-btn mini sec" data-activo="' + esc(t.id) + '" data-valor="' + (t.activo ? '0' : '1') + '">' + (t.activo ? 'Desactivar' : 'Activar') + '</button>') +
        '</div>';
    }).join('');
    p.innerHTML = '<div class="nube-panel-card"><h3>Equipo</h3>' +
      '<p class="nube-sub">Quien invitas recibe un correo para elegir su contraseña, activar su código de 6 dígitos y firmar la confidencialidad. Los terapeutas que das de alta en el emparejador llegan aquí solos.</p>' +
      (nota ? '<div class="nube-msg info" style="display:block">' + esc(nota) + '</div>' : '') +
      '<div class="nube-lista">' + (filas || '<div class="nube-vacio">Sin equipo.</div>') + '</div>' +
      '<details class="nube-detalles"' + (nota && /reasign/i.test(nota) ? ' open' : '') + '><summary>Pacientes y reasignación (' + pacs.length + ')</summary>' +
      '<p class="nube-sub" style="margin:8px 0">Cambias quién lleva a cada paciente, de uno en uno. No ves su caso: solo su nombre y quién lo atiende.</p>' +
      '<div class="nube-lista">' + (filasPac || '<div class="nube-vacio">Sin pacientes.</div>') + '</div></details>' +
      '<form id="nube-inv"><label for="nube-inv-correo">Invitar a un terapeuta</label>' +
      '<input id="nube-inv-correo" type="email" placeholder="correo@ejemplo.com" required>' +
      '<input id="nube-inv-nombre" type="text" placeholder="Nombre completo" required minlength="3" style="margin-top:6px">' +
      '<button class="nube-btn" type="submit" style="margin-top:8px">Enviar invitación</button></form>' +
      '<div id="nube-msg" class="nube-msg" role="alert"></div>' +
      '<div class="nube-barra"><span></span><button class="nube-btn mini sec" id="nube-x">Cerrar</button></div></div>';
    $('nube-x').onclick = ocultarPanel;
    var porId = {}; (r.data || []).forEach(function (t) { porId[t.id] = t; });
    $('nube-inv').onsubmit = async function (ev) {
      ev.preventDefault();
      var btn = ev.target.querySelector('button'); ocupado(btn, true, 'Enviando…');
      try {
        var j = await llamarAlta($('nube-inv-correo').value, $('nube-inv-nombre').value);
        await abrirEquipo(j.correo_enviado ? 'Invitación enviada.' : 'La cuenta quedó creada, pero el correo no salió (' + (j.detalle || 'sin detalle') + '). Usa "Reenviar invitación".');
      } catch (e) { ocupado(btn, false); mensaje('error', e.message); }
    };
    p.querySelectorAll('[data-reasignar]').forEach(function (b) {
      b.onclick = function () {
        reasignar(pacs.filter(function (y) { return y.id === b.dataset.reasignar; })[0], r.data || []);
      };
    });
    p.querySelectorAll('[data-reenviar]').forEach(function (b) {
      b.onclick = async function () {
        var t = porId[b.dataset.reenviar]; ocupado(b, true, 'Enviando…');
        try {
          var j = await llamarAlta(t.correo, t.nombre);
          await abrirEquipo(j.correo_enviado ? 'Invitación reenviada a ' + t.nombre + '.' : 'El correo no salió (' + (j.detalle || 'sin detalle') + ').');
        } catch (e) { ocupado(b, false); mensaje('error', e.message); }
      };
    });
    p.querySelectorAll('[data-activo]').forEach(function (b) {
      b.onclick = async function () {
        var t = porId[b.dataset.activo], activar = b.dataset.valor === '1';
        if (!activar && !confirm('¿Desactivar a ' + t.nombre + '?\n\nYa no podrá entrar a Dafne.' +
          (t.pacientes ? ' Tiene ' + t.pacientes + ' paciente' + (t.pacientes === 1 ? '' : 's') + ' asignado' + (t.pacientes === 1 ? '' : 's') + ': antes conviene reasignarlos.' : '') +
          '\n\nNo se borra nada; puedes volver a activarlo.')) return;
        ocupado(b, true, 'Un momento…');
        var x = await cliente().rpc('cambiar_activo_terapeuta', { p_id: t.id, p_activo: activar });
        if (x.error) { ocupado(b, false); return mensaje('error', traducirError(x.error)); }
        await abrirEquipo(t.nombre + (activar ? ' quedó activo.' : ' quedó desactivado.'));
      };
    });
  }

  // Al abrir un archivo con un paciente de la base en pantalla: ¿combinar o reemplazar?
  // Devuelve 'combinar' | 'aparte' | null (cancelar).
  function preguntarImportacion(nombreArchivo, nombrePac) {
    return new Promise(function (resolve) {
      var p = panel();
      p.innerHTML = '<div class="nube-panel-card"><h3>Abrir "' + esc(nombreArchivo) + '"</h3>' +
        '<p class="nube-sub">Ahora tienes abierto a <b>' + esc(nombrePac || 'un paciente') + '</b>. ¿Qué hago con el archivo?</p>' +
        '<button class="nube-btn" id="nube-imp-comb">Combinar con este paciente</button>' +
        '<p class="nube-sub" style="margin:6px 0 14px">Recomendado. Conserva sus datos personales, su historia clínica y las notas que ya escribiste. Del archivo toma el análisis (red, plan, formulación) y rellena lo que esté vacío. Antes guarda una versión del ARF actual.</p>' +
        '<button class="nube-btn sec" id="nube-imp-aparte">Abrir aparte</button>' +
        '<p class="nube-sub" style="margin:6px 0 14px">Reemplaza todo lo que ves por el contenido del archivo y lo suelta de este paciente. Úsalo solo para un caso distinto.</p>' +
        '<div class="nube-barra"><span></span><button class="nube-btn mini sec" id="nube-imp-x">Cancelar</button></div></div>';
      mostrarPanel(false);
      var fin = function (r) { ocultarPanel(); resolve(r); };
      $('nube-imp-comb').onclick = function () { fin('combinar'); };
      $('nube-imp-aparte').onclick = function () { fin('aparte'); };
      $('nube-imp-x').onclick = function () { fin(null); };
    });
  }

  window.Nube = {
    iniciar: iniciar,
    marcar: marcar,
    // ¿Hay un caso abierto que vive en la base?
    enNube: function () { return !!S.caso; },
    guardarAhora: function () { return guardar({ manual: true }); },
    abrirPacientes: abrirPacientes,
    abrirAlertas: function () { return abrirAlertas(null); },
    nuevoPaciente: function () { formularioPaciente(function (id, nombre) { return crearYAbrir(id, nombre); }); },
    // Token de la sesión del terapeuta (para la función de IA de Supabase); '' si no hay sesión.
    tokenAcceso: async function () {
      try { var r = await cliente().auth.getSession(); return (r.data && r.data.session && r.data.session.access_token) || ''; }
      catch (e) { return ''; }
    },
    importarActual: importarActual,
    preguntarImportacion: preguntarImportacion,
    abrirEquipo: abrirEquipo,
    abrirLocales: abrirLocales,
    contarLocales: contarLocales,
    cerrarSesion: function () { return cerrarSesion(false); },
    // Para enmascarar al paciente antes de hablar con la IA (crearMascara en index.html)
    codigoPaciente: function () { return (S.caso && S.caso.seudonimo) || ''; },
    nombrePaciente: function () { return (S.caso && S.caso.nombre) || ''; },
    // El caso en pantalla deja de estar ligado a la base (p. ej. se abrió un archivo).
    desvincular: function () {
      clearTimeout(S.timer); S.caso = null; S.ediciones = 0; S.reintento = 0;
      try { localStorage.removeItem(CLAVE_ULTIMO); } catch (e) {}
      fijarEstado('ninguno');
    },
    descargarCopia: descargarCopia,
    // Preferencias del terapeuta (sustituyen a localStorage)
    getConfig: function () { return S.prefs.config || {}; },
    setConfig: function (c) { S.prefs.config = c || {}; programarPreferencias(); return true; },
    getBiblioteca: function () { return S.prefs.biblioteca; },
    setBiblioteca: function (lib) { S.prefs.biblioteca = lib; programarPreferencias(); return true; },
    // Para los módulos que se apoyan en esta sesión (dafne-enviar.js)
    api: {
      S: S, cliente: cliente, panel: panel, mostrarPanel: mostrarPanel, ocultarPanel: ocultarPanel, esc: esc,
      traducirError: traducirError, aviso: aviso, ocupado: ocupado, guardar: guardar, invitar: invitar,
      listarPacientes: listarPacientes, fechaDia: fechaDia, fechaCorta: fechaCorta, mensaje: mensaje,
      abrirPacientes: abrirPacientes, esSesion: esSesion, sesionPerdida: sesionPerdida,
    },
    // Solo para pruebas
    _S: S,
  };
})();

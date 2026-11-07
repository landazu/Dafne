// ════════════════════════════════════════════════════════════════════════════
// Documentos para el paciente: certificados (window.Documentos)
// ════════════════════════════════════════════════════════════════════════════
//
// Genera un certificado imprimible o en PDF (el navegador lo guarda como PDF) a
// partir de lo que ya hay en el caso: el nombre, las fechas de las sesiones
// realizadas y cuántas fueron. Tres modelos:
//   · Asistencia a psicoterapia   · Alta terapéutica   · Proceso en curso
//
// Reglas (decisión de seguridad, no de estilo):
//   · NO lleva diagnóstico ni contenido de las sesiones. El texto adicional es
//     libre, pero la pantalla avisa que solo se escriba lo que el paciente pida.
//   · El documento de identidad se escribe a mano para cada certificado y NO se
//     guarda en ningún lado.
//   · Los datos del profesional (título, registro, ciudad, contacto) se guardan
//     en las preferencias del terapeuta para no repetirlos.
//
// La historia clínica se exporta con «🖨 Imprimir / PDF» en su propia pestaña.
// ════════════════════════════════════════════════════════════════════════════

(function () {
  'use strict';
  var N = window.Nube;
  if (!N || !N.api) return;
  var A = N.api;
  var esc = A.esc;
  function $(id) { return document.getElementById(id); }

  var MODELOS = {
    asistencia: { titulo: 'Certificado de atención psicológica', etiqueta: 'Asistencia a psicoterapia' },
    alta:       { titulo: 'Certificado de alta terapéutica',      etiqueta: 'Alta terapéutica' },
    curso:      { titulo: 'Constancia de proceso terapéutico',    etiqueta: 'Proceso en curso' },
  };
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  function larga(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? Number(m[3]) + ' de ' + MESES[Number(m[2]) - 1] + ' de ' + m[1] : '';
  }
  function hoyISO() { return new Date().toISOString().slice(0, 10); }

  // Lo que el caso ya sabe: sesiones realizadas, primera y última fecha.
  function datosDelCaso() {
    var ss = (typeof state !== 'undefined' && state.sessions) ? state.sessions.filter(function (s) { return s.status === 'realizada'; }) : [];
    var fechas = ss.map(function (s) { return s.date; }).filter(Boolean).sort();
    return {
      nombre: (typeof state !== 'undefined' && state.patient && state.patient.name) || (N.nombrePaciente && N.nombrePaciente()) || '',
      sesiones: ss.length,
      inicio: fechas[0] || '',
      ultima: fechas[fechas.length - 1] || '',
      tipoAtencion: (typeof state !== 'undefined' && state.historia && state.historia.tipoAtencion) || 'Individual',
      formato: (typeof state !== 'undefined' && state.historia && state.historia.formatoSesion) || '',
    };
  }

  function misDatos() {
    var c = (N.getConfig && N.getConfig()) || {};
    var d = c.certificado || {};
    var perfil = A.S.perfil || {};
    return {
      profesional: d.profesional || perfil.nombre || '',
      titulo: d.titulo || 'Psicólogo/a clínico/a',
      registro: d.registro || '',
      ciudad: d.ciudad || '',
      contacto: d.contacto || '',
    };
  }
  function guardarMisDatos(d) {
    var c = (N.getConfig && N.getConfig()) || {};
    c.certificado = d;
    try { N.setConfig(c); } catch (e) { /* si no se guarda, se vuelve a escribir la próxima vez */ }
  }

  // ── Formulario ────────────────────────────────────────────────────────────
  function certificado() {
    if (!A.S.caso && !(typeof state !== 'undefined' && state.patient && state.patient.name)) {
      return A.aviso('Abre el caso de un paciente primero.');
    }
    var c = datosDelCaso(), yo = misDatos();
    var p = A.panel();
    var modalidad = c.tipoAtencion + (c.formato ? ' · ' + c.formato : '');
    p.innerHTML = '<div class="nube-panel-card"><h3>Certificado</h3>' +
      '<p class="nube-sub">Se arma con lo que ya está en el caso. Revisa cada dato antes de imprimir: es un documento firmado por ti.</p>' +
      '<label for="doc-modelo">Tipo</label><select id="doc-modelo">' +
      Object.keys(MODELOS).map(function (k) { return '<option value="' + k + '">' + esc(MODELOS[k].etiqueta) + '</option>'; }).join('') + '</select>' +
      '<label for="doc-nombre">Nombre completo del paciente</label><input type="text" id="doc-nombre" value="' + esc(c.nombre) + '">' +
      '<label for="doc-cedula">Documento de identidad (no se guarda)</label><input type="text" id="doc-cedula" placeholder="Cédula o pasaporte" autocomplete="off">' +
      '<div class="enviar-dos"><div><label for="doc-inicio">Desde</label><input type="date" id="doc-inicio" value="' + esc(c.inicio) + '"></div>' +
      '<div><label for="doc-corte">Hasta</label><input type="date" id="doc-corte" value="' + esc(c.ultima || hoyISO()) + '"></div></div>' +
      '<div class="enviar-dos"><div><label for="doc-n">Sesiones atendidas</label><input type="text" id="doc-n" inputmode="numeric" value="' + c.sesiones + '"></div>' +
      '<div><label for="doc-mod">Modalidad</label><input type="text" id="doc-mod" value="' + esc(modalidad) + '"></div></div>' +
      '<label for="doc-extra">Texto adicional (opcional)</label>' +
      '<textarea id="doc-extra" rows="2" maxlength="600" placeholder="Solo lo que la persona haya pedido por escrito. No diagnósticos ni contenido de las sesiones."></textarea>' +
      '<details class="nube-detalles"><summary>Mis datos de firma</summary>' +
      '<label for="doc-prof">Nombre del profesional</label><input type="text" id="doc-prof" value="' + esc(yo.profesional) + '">' +
      '<label for="doc-titulo">Título</label><input type="text" id="doc-titulo" value="' + esc(yo.titulo) + '">' +
      '<label for="doc-reg">Registro profesional (SENESCYT u otro)</label><input type="text" id="doc-reg" value="' + esc(yo.registro) + '" placeholder="Ej.: 1234-2020-2200000">' +
      '<label for="doc-ciudad">Ciudad</label><input type="text" id="doc-ciudad" value="' + esc(yo.ciudad) + '">' +
      '<label for="doc-cont">Contacto (opcional)</label><input type="text" id="doc-cont" value="' + esc(yo.contacto) + '" placeholder="Correo o teléfono"></details>' +
      '<div id="nube-msg" class="nube-msg" role="alert"></div>' +
      '<div class="nube-barra"><button class="nube-btn mini" id="doc-ok">Vista previa e imprimir</button>' +
      '<button class="nube-btn mini sec" id="nube-x">Cancelar</button></div></div>';
    A.mostrarPanel(false);
    $('nube-x').onclick = function () { A.ocultarPanel(); };
    $('doc-ok').onclick = function () {
      var v = {
        modelo: $('doc-modelo').value, nombre: $('doc-nombre').value.trim(), cedula: $('doc-cedula').value.trim(),
        inicio: $('doc-inicio').value, corte: $('doc-corte').value, n: parseInt($('doc-n').value, 10), mod: $('doc-mod').value.trim(),
        extra: $('doc-extra').value.trim(),
      };
      var mis = { profesional: $('doc-prof').value.trim(), titulo: $('doc-titulo').value.trim(), registro: $('doc-reg').value.trim(),
                  ciudad: $('doc-ciudad').value.trim(), contacto: $('doc-cont').value.trim() };
      if (v.nombre.length < 3) return A.mensaje('error', 'Escribe el nombre completo del paciente.');
      if (!v.cedula) return A.mensaje('error', 'Escribe el documento de identidad: el certificado lo necesita.');
      if (!v.inicio || !v.corte) return A.mensaje('error', 'Faltan las fechas.');
      if (v.corte < v.inicio) return A.mensaje('error', 'La fecha final es anterior a la inicial.');
      if (!(v.n >= 1)) return A.mensaje('error', 'Indica cuántas sesiones fueron (al menos una).');
      if (!mis.profesional) return A.mensaje('error', 'Falta tu nombre en «Mis datos de firma».');
      guardarMisDatos(mis);
      imprimir(v, mis);
    };
  }

  // ── Documento ─────────────────────────────────────────────────────────────
  function cuerpo(v) {
    var ses = v.n + (v.n === 1 ? ' sesión' : ' sesiones');
    var mod = v.mod ? ' ' + v.mod.replace(/\s*·\s*/g, ', ').toLowerCase() : '';
    var quien = '<strong>' + esc(v.nombre) + '</strong>, con documento de identidad N.º ' + esc(v.cedula);
    if (v.modelo === 'alta') {
      return 'Por medio de la presente certifico que ' + quien + ', ha concluido su proceso de psicoterapia' + esc(mod) + ' conmigo, ' +
        'con ' + ses + ' entre el ' + larga(v.inicio) + ' y el ' + larga(v.corte) + ', y se le otorga el alta terapéutica.';
    }
    if (v.modelo === 'curso') {
      return 'Por medio de la presente certifico que ' + quien + ', se encuentra en proceso de psicoterapia' + esc(mod) + ' conmigo desde el ' +
        larga(v.inicio) + ', con ' + ses + ' realizadas hasta el ' + larga(v.corte) + '.';
    }
    return 'Por medio de la presente certifico que ' + quien + ', ha asistido a ' + ses + ' de psicoterapia' + esc(mod) +
      ', entre el ' + larga(v.inicio) + ' y el ' + larga(v.corte) + '.';
  }

  function htmlDocumento(v, mis) {
    var m = MODELOS[v.modelo];
    return '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>' + esc(m.titulo) + '</title><style>' +
      '@page { size: A4; margin: 28mm 24mm; }' +
      'body { font-family: Georgia, "Times New Roman", serif; color: #222; line-height: 1.7; font-size: 12.5pt; margin: 0; }' +
      '.cab { text-align: center; border-bottom: 1px solid #4A5C52; padding-bottom: 10px; margin-bottom: 36px; }' +
      '.cab .marca { font-size: 11pt; letter-spacing: .08em; color: #4A5C52; text-transform: uppercase; }' +
      'h1 { text-align: center; font-size: 16pt; margin: 0 0 30px; letter-spacing: .02em; }' +
      'p { margin: 0 0 16px; text-align: justify; }' +
      '.firma { margin-top: 78px; text-align: center; }' +
      '.firma .linea { width: 62%; margin: 0 auto 6px; border-top: 1px solid #222; }' +
      '.firma div { font-size: 11.5pt; line-height: 1.45; }' +
      '.lugar { margin-top: 34px; }' +
      '.nota { margin-top: 44px; font-size: 9.5pt; color: #666; text-align: center; }' +
      '.barra { position: fixed; top: 0; left: 0; right: 0; background: #4A5C52; color: #fff; padding: 8px 14px; font: 13px system-ui, sans-serif; display: flex; gap: 10px; align-items: center; }' +
      '.barra button { padding: 6px 14px; border: 0; border-radius: 6px; cursor: pointer; font: 13px system-ui, sans-serif; }' +
      '@media screen { body { max-width: 170mm; margin: 70px auto 40px; } }' +
      '@media print { .barra { display: none; } }' +
      '</style></head><body>' +
      '<div class="barra"><span>Vista previa: revísalo antes de imprimir.</span><button onclick="window.print()">Imprimir o guardar PDF</button><button onclick="window.close()">Cerrar</button></div>' +
      '<div class="cab"><div class="marca">EJE — Procesos de Cambio Humano</div></div>' +
      '<h1>' + esc(m.titulo.toUpperCase()) + '</h1>' +
      '<p>' + cuerpo(v) + '</p>' +
      '<p>Se extiende el presente documento a petición de la persona interesada, para los fines que estime convenientes.</p>' +
      (v.extra ? '<p>' + esc(v.extra).replace(/\n/g, '<br>') + '</p>' : '') +
      '<p class="lugar">' + (mis.ciudad ? esc(mis.ciudad) + ', ' : '') + larga(hoyISO()) + '.</p>' +
      '<div class="firma"><div class="linea"></div><div><strong>' + esc(mis.profesional) + '</strong></div>' +
      '<div>' + esc(mis.titulo) + '</div>' + (mis.registro ? '<div>Registro profesional N.º ' + esc(mis.registro) + '</div>' : '') +
      (mis.contacto ? '<div>' + esc(mis.contacto) + '</div>' : '') + '</div>' +
      '<div class="nota">Este documento no contiene diagnósticos ni el contenido de las sesiones, que son confidenciales.</div>' +
      '</body></html>';
  }

  function imprimir(v, mis) {
    var w = window.open('', '_blank');
    if (!w) return A.mensaje('error', 'El navegador bloqueó la ventana. Permite ventanas emergentes para este sitio e inténtalo otra vez.');
    w.document.open(); w.document.write(htmlDocumento(v, mis)); w.document.close();
    A.ocultarPanel();
  }

  window.Documentos = { certificado: certificado, _html: htmlDocumento };
})();

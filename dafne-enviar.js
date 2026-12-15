// ════════════════════════════════════════════════════════════════════════════
// Dafne · pestaña "Enviar al paciente"
// ════════════════════════════════════════════════════════════════════════════
//
// El terapeuta usa Dafne para comunicar a su paciente lo de la terapia: tareas,
// resumen de sesión y evaluaciones. Esta pestaña es el lugar desde donde se
// envía. Hoy hace tareas; el resumen y las evaluaciones llegan en los
// siguientes pasos.
//
// Tareas (db/13_tareas.sql): el terapeuta inserta en `tareas` apuntando a un
// material. El material sale del catálogo EJE, de los propios o de una guía
// hecha a partir de un kernel de la biblioteca. El paciente la ve en su app;
// lo que entrega lo lee el terapeuta aquí, y solo cuando está entregado.
//
// Todo sale de la base con los permisos del terapeuta (RLS): este archivo no
// concede nada, solo usa lo que dejan las políticas.
// ════════════════════════════════════════════════════════════════════════════

(function () {
  'use strict';
  var N = window.Nube;
  if (!N || !N.api) return;
  var A = N.api;
  var esc = A.esc;
  function $(id) { return document.getElementById(id); }

  var ESTADOS = {
    pendiente: ['Pendiente', 'aviso'], entregada: ['Entregada · por leer', 'rojo'],
    revisada: ['Revisada', 'ok'], omitida: ['Retirada', ''],
  };
  var TIPOS = { hoja: 'Hoja de trabajo', lectura: 'Lectura', registro: 'Registro', cuestionario: 'Cuestionario', recurso: 'Recurso interactivo' };
  var MAPA_PARTES = ['mapa_mpfi24', 'mapa_cfq7', 'mapa_vq', 'mapa_who5'];   // la batería MAPA se envía y se lee completa

  var cache = { materiales: null };

  // ── Pantalla ──────────────────────────────────────────────────────────────

  async function abrir() {
    var cont = $('enviar-contenido');
    if (!cont) return;
    var S = A.S;
    if (!S.caso) {
      cont.innerHTML = '<h2>Enviar al paciente</h2>' +
        '<p class="enviar-sub">Aquí le envías a tu paciente lo de la terapia: tareas, el resumen de la sesión y evaluaciones. ' +
        'Primero abre el caso de un paciente.</p>' +
        '<button class="nube-btn mini" id="enviar-abrir">👥 Mis pacientes</button>';
      $('enviar-abrir').onclick = function () { A.abrirPacientes(); };
      return;
    }
    cont.innerHTML = '<h2>Enviar al paciente</h2><p class="enviar-sub">Cargando…</p>';
    try {
      var r = await Promise.all([A.listarPacientes(), cargarTareas(S.caso.pacienteId)]);
      var pac = r[0].filter(function (x) { return x.id === S.caso.pacienteId; })[0] || { nombre: S.caso.nombre, app: false, invitacion: 'sin', consiente: false };
      pintar(pac, r[1]);
    } catch (e) {
      if (A.esSesion(e)) return A.sesionPerdida('Tu sesión venció.');
      cont.innerHTML = '<h2>Enviar al paciente</h2><div class="nube-msg error" style="display:block">' + esc(A.traducirError(e)) +
        '</div><button class="nube-btn mini" id="enviar-reint">Reintentar</button>';
      $('enviar-reint').onclick = abrir;
    }
  }

  async function cargarTareas(pid) {
    var r = await A.cliente().from('tareas')
      .select('id,estado,vence,instrucciones,asignada_en,entregada_en,revisada_en,nodo_id,' +
              'material:materiales(id,clave,titulo,tipo,campos,recurso),respuesta:tarea_respuestas(respuestas,entregada_en,puntaje)')
      .eq('paciente_id', pid).order('asignada_en', { ascending: false });
    if (r.error) throw r.error;
    return (r.data || []).map(function (t) {
      var resp = Array.isArray(t.respuesta) ? t.respuesta[0] : t.respuesta;
      return Object.assign({}, t, { respuesta: resp || null });
    });
  }

  function estadoApp(p) {
    if (p.app) return '<span class="nube-etiqueta ok">app activada</span>' +
      (p.consiente ? '' : '<span class="nube-etiqueta aviso">sin consentimiento vigente: no podrá guardar tareas</span>') +
      (p.graba ? '<span class="nube-etiqueta ok">autoriza grabar y transcribir</span>' : '<span class="nube-etiqueta aviso">sin autorización para grabar</span>');
    if (p.invitacion === 'pendiente') return '<span class="nube-etiqueta aviso">invitación pendiente: aún no entra a la app</span>';
    if (p.invitacion === 'vencida') return '<span class="nube-etiqueta aviso">invitación vencida</span>';
    return '<span class="nube-etiqueta aviso">todavía no tiene la app</span>';
  }

  function filaTarea(t) {
    var est = ESTADOS[t.estado] || [t.estado, ''];
    var m = t.material || {};
    var meta = (TIPOS[m.tipo] || '') + (t.respuesta && t.respuesta.puntaje != null ? ' · puntaje ' + t.respuesta.puntaje : '') + (t.vence ? ' · para el ' + A.fechaDia(t.vence) : '') +
      ' · asignada el ' + A.fechaDia(t.asignada_en) + (t.entregada_en ? ' · entregada el ' + A.fechaDia(t.entregada_en) : '');
    var acc = '';
    if (t.estado === 'entregada' || t.estado === 'revisada') acc += '<button class="nube-btn mini" data-leer="' + esc(t.id) + '">Leer lo entregado</button>';
    if (t.estado === 'pendiente') acc += '<button class="nube-btn mini sec" data-retirar="' + esc(t.id) + '">Retirar</button>';
    if (t.estado === 'omitida') acc += '<button class="nube-btn mini sec" data-reactivar="' + esc(t.id) + '">Reactivar</button>';
    if (t.estado === 'pendiente' || t.estado === 'omitida') acc += '<button class="nube-btn mini sec" data-borrar="' + esc(t.id) + '" title="Eliminar">✕</button>';
    return '<div class="nube-fila' + (t.estado === 'entregada' ? ' alerta' : '') + '"><div class="nube-fila-txt">' +
      '<div class="nube-nombre">' + esc(m.titulo || 'Tarea') + '</div>' +
      '<div class="nube-etiquetas"><span class="nube-etiqueta ' + est[1] + '">' + esc(est[0]) + '</span></div>' +
      '<div class="nube-meta">' + esc(meta) + '</div></div><div class="nube-acciones">' + acc + '</div></div>';
  }

  function pintar(pac, tareas) {
    var cont = $('enviar-contenido');
    var porLeer = tareas.filter(function (t) { return t.estado === 'entregada'; }).length;
    cont.innerHTML =
      '<h2>Enviar a ' + esc(pac.nombre) + '</h2>' +
      '<div class="nube-etiquetas">' + estadoApp(pac) + '</div>' +
      (pac.app ? '' : '<p class="enviar-sub">Lo que asignes quedará esperando y se verá cuando la persona entre a la app. ' +
        '<button class="nube-link" id="enviar-invitar" type="button">Invitar a la app</button></p>') +
      '<p class="enviar-sub">No se envía ningún aviso: lo nuevo se ve la próxima vez que se abre Dafne.</p>' +

      '<section class="enviar-seccion"><div class="enviar-cab"><h3>Tareas' + (porLeer ? ' <span class="nube-etiqueta rojo">' + porLeer + ' por leer</span>' : '') + '</h3>' +
      '<button class="nube-btn mini" id="enviar-asignar">＋ Asignar tarea</button></div>' +
      (tareas.length ? '<div class="enviar-lista">' + tareas.map(filaTarea).join('') + '</div>'
                     : '<p class="enviar-sub">Aún no le has asignado nada. Puedes enviarle una hoja de trabajo del catálogo, un registro o una guía hecha a partir de un kernel.</p>') +
      '</section>' +

      htmlResumen() +

      '<section class="enviar-seccion" id="enviar-mapa"><div class="enviar-cab"><h3>Mi mapa (ARF para el paciente)</h3>' +
      '<button class="nube-btn mini" id="enviar-mapa-nuevo">＋ Compartir un mapa</button></div>' +
      '<p class="enviar-sub">No se envía la red completa: se comparte solo su bucle principal y lo que lo frena, en palabras sencillas y sin tus hipótesis. Cada mapa es una foto fija; si cambia, compartes uno nuevo y el paciente ve qué cambió.</p>' +
      '<div id="enviar-mapas"><p class="enviar-sub">Cargando…</p></div></section>' +

      '<section class="enviar-seccion"><div class="enviar-cab"><h3>Evaluaciones</h3>' +
      '<button class="nube-btn mini" id="enviar-enlace">📲 Evaluar por enlace o en consulta</button></div>' +
      '<p class="enviar-sub">Tres caminos, el mismo registro: <strong>en consulta</strong> (en tu teléfono o tablet), con un <strong>enlace por WhatsApp</strong> (un solo uso, sin app ni contraseña) o <strong>en su app</strong> (Asignar tarea → Catálogo EJE). ' +
      'De los tests ves el puntaje y su severidad; RUMBO, MAPA y GPS pasan al caso y alimentan Evaluar.</p></section>';

    enlazarResumen(pac);
    enlazarMapa(pac);
    if ($('enviar-invitar')) $('enviar-invitar').onclick = function () { A.invitar(pac); };
    $('enviar-asignar').onclick = function () { asignar(pac); };
    $('enviar-enlace').onclick = function () { abrirEnlace(); };
    cont.querySelectorAll('[data-leer]').forEach(function (b) { b.onclick = function () { leer(tareas.filter(function (t) { return t.id === b.dataset.leer; })[0], tareas); }; });
    cont.querySelectorAll('[data-retirar]').forEach(function (b) { b.onclick = function () { cambiarEstado(b.dataset.retirar, 'omitida'); }; });
    cont.querySelectorAll('[data-reactivar]').forEach(function (b) { b.onclick = function () { cambiarEstado(b.dataset.reactivar, 'pendiente'); }; });
    cont.querySelectorAll('[data-borrar]').forEach(function (b) {
      b.onclick = async function () {
        if (!confirm('¿Eliminar esta tarea? Solo se puede eliminar lo que el paciente no entregó.')) return;
        var r = await A.cliente().from('tareas').delete().eq('id', b.dataset.borrar);
        if (r.error) return alert('No se pudo eliminar: ' + A.traducirError(r.error));
        abrir();
      };
    });
  }

  async function cambiarEstado(id, estado) {
    var r = await A.cliente().from('tareas').update({ estado: estado }).eq('id', id);
    if (r.error) return alert('No se pudo cambiar: ' + A.traducirError(r.error));
    abrir();
  }

  // ── Leer lo que entregó el paciente ───────────────────────────────────────

  // Texto legible de una respuesta, según el tipo de pregunta (formulario.js
  // de la app del paciente define los tipos).
  function legible(paso, v) {
    if (v == null || v === '') return '';
    switch (paso.tipo) {
      case 'texto': return String(v);
      case 'emocion':
        return [v.palabras && v.palabras.length ? 'Emoción: ' + v.palabras.join(', ') : '', v.propia ? 'En sus palabras: ' + v.propia : '',
                v.intensidad != null ? 'Intensidad: ' + v.intensidad : '', v.cuerpo ? 'En el cuerpo: ' + v.cuerpo : ''].filter(Boolean).join('\n');
      case 'marcas': return [].concat(v.opciones || [], v.otro ? [v.otro] : []).join(', ');
      case 'eleccion': return String(v);
      case 'escala': return v + (paso.max ? ' de ' + paso.max : '');
      case 'filas': return (Array.isArray(v) ? v : []).map(function (f) {
        return (paso.columnas || []).map(function (c) { return (f[c.clave] != null && f[c.clave] !== '') ? c.etiqueta + ': ' + f[c.clave] : ''; }).filter(Boolean).join(' · ');
      }).filter(Boolean).join('\n');
      default: return typeof v === 'object' ? JSON.stringify(v) : String(v);
    }
  }

  // Cortes de los instrumentos (sumas de ítems 0-3). Fuente: validación original de cada escala.
  var CORTES = {
    phq9: [[0, 'mínima'], [5, 'leve'], [10, 'moderada'], [15, 'moderadamente grave'], [20, 'grave']],
    gad7: [[0, 'mínima'], [5, 'leve'], [10, 'moderada'], [15, 'grave']],
  };
  function banda(clave, puntaje) {
    var c = CORTES[clave]; if (!c || puntaje == null) return '';
    var e = ''; c.forEach(function (x) { if (puntaje >= x[0]) e = x[1]; });
    return e;
  }

  // ── Resúmenes de los tests de libre acceso (solo los ve el terapeuta) ─────
  // Fuentes y condiciones de cada uno: diseno/TESTS_LIBRES_VERIFICACION.md. Donde la
  // fuente no da puntos de corte (AAQ-II, DASS-21, Rosenberg, SCS) no se inventan.
  function serieNum(r, pre, ns) {
    var a = [];
    for (var i = 0; i < ns.length; i++) { var v = r[pre + ns[i]]; if (v == null || v === '' || isNaN(Number(v))) return null; a.push(Number(v)); }
    return a;
  }
  function rango1(n) { var a = []; for (var i = 1; i <= n; i++) a.push(i); return a; }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function media(a) { return a.length ? sum(a) / a.length : null; }
  function redondea(x) { return Math.round(x * 100) / 100; }
  function caja(valor, etiqueta, nota) {
    return '<div class="enviar-puntaje"><strong>' + esc(valor) + '</strong><span>' + esc(etiqueta) + '</span></div>' + (nota ? '<p class="enviar-sub">' + nota + '</p>' : '');
  }
  var SWLS_BANDAS = [[30, 'muy alta (muy satisfecho/a)'], [25, 'alta'], [20, 'promedio'], [15, 'ligeramente por debajo del promedio'], [10, 'baja (insatisfecho/a)'], [5, 'muy baja (extremadamente insatisfecho/a)']];
  var DASS_SUB = { 'Depresión': [3, 5, 10, 13, 16, 17, 21], 'Ansiedad': [2, 4, 7, 9, 15, 19, 20], 'Estrés': [1, 6, 8, 11, 12, 14, 18] };
  var SCS_SUB = { 'Amabilidad conmigo': [5, 12, 19, 23, 26], 'Humanidad común': [3, 7, 10, 15], 'Atención plena': [9, 14, 17, 22],
                  'Autojuicio (invertida)': [1, 8, 11, 16, 21], 'Aislamiento (invertida)': [4, 13, 18, 25], 'Sobreidentificación (invertida)': [2, 6, 20, 24] };
  var RESUMEN = {
    aaq2: function (r) {
      var a = serieNum(r, 'aaq', rango1(7)); if (!a) return null;
      return caja(sum(a) + ' / 49', 'inflexibilidad psicológica', 'Suma de 7 a 49: más puntos, más inflexibilidad psicológica. Las fuentes consultadas no traen un punto de corte validado.');
    },
    swls: function (r) {
      var a = serieNum(r, 'swls', rango1(5)); if (!a) return null; var s = sum(a), b = '';
      for (var k = 0; k < SWLS_BANDAS.length; k++) { if (s >= SWLS_BANDAS[k][0]) { b = SWLS_BANDAS[k][1]; break; } }   // de mayor a menor: la primera que alcanza
      return caja(s + ' / 35', 'satisfacción con la vida: ' + b, 'Bandas de Diener («Understanding SWLS scores»).');
    },
    pcl5: function (r) {
      var a = serieNum(r, 'pcl', rango1(20)); if (!a) return null; var s = sum(a);
      var g = { B: a.slice(0, 5), C: a.slice(5, 7), D: a.slice(7, 14), E: a.slice(14, 20) };
      var n2 = function (x) { return x.filter(function (v) { return v >= 2; }).length; };
      var prov = n2(g.B) >= 1 && n2(g.C) >= 1 && n2(g.D) >= 2 && n2(g.E) >= 2;
      return caja(s + ' / 80', s >= 31 ? 'en o sobre el corte orientativo (31 a 33)' : 'bajo el corte orientativo (31 a 33)',
        'Grupos del DSM-5: B (recuerdos) ' + sum(g.B) + '/20 · C (evitación) ' + sum(g.C) + '/8 · D (ánimo y creencias) ' + sum(g.D) + '/28 · E (activación) ' + sum(g.E) + '/24.<br>' +
        'Criterio provisional del DSM-5 (ítems con 2 o más: B≥1, C≥1, D≥2, E≥2): <strong>' + (prov ? 'se cumple' : 'no se cumple') + '</strong>. ' +
        'El corte viene de muestras en inglés; es una orientación y no sustituye la entrevista clínica. Una reducción de 10 puntos entre aplicaciones se considera cambio.');
    },
    dass21: function (r) {
      var out = [], ok = true;
      Object.keys(DASS_SUB).forEach(function (k) {
        var a = serieNum(r, 'dass', DASS_SUB[k]); if (!a) { ok = false; return; } out.push(k + ' <strong>' + (sum(a) * 2) + '</strong>');
      });
      if (!ok) return null;
      return caja(out.join(' · '), 'cada subescala de 0 a 42 (suma × 2)',
        'La fuente no trae puntos de corte de gravedad (solo el manual de pago), así que no se etiquetan. <strong>No le muestres estos puntajes al paciente</strong> (condición de uso del DASS-21).');
    },
    rosenberg: function (r) {
      var a = serieNum(r, 'ros', rango1(10)); if (!a) return null;
      var inv = { 2: 1, 5: 1, 8: 1, 9: 1, 10: 1 }, tot = 0;
      a.forEach(function (v, i) { tot += inv[i + 1] ? 5 - v : v; });
      return caja(tot + ' / 40', 'autoestima global', 'Ítems 2, 5, 8, 9 y 10 invertidos. Más puntos, mayor autoestima. Sin puntos de corte confirmados en la fuente.');
    },
    scs: function (r) {
      var partes = [], medias = [], ok = true;
      Object.keys(SCS_SUB).forEach(function (k) {
        var a = serieNum(r, 'scs', SCS_SUB[k]); if (!a) { ok = false; return; }
        if (/invertida/.test(k)) a = a.map(function (v) { return 6 - v; });
        var m = media(a); medias.push(m); partes.push(k.replace(' (invertida)', '') + ' ' + redondea(m));
      });
      if (!ok) return null;
      return caja(redondea(media(medias)) + ' / 5', 'autocompasión total',
        'Cada subescala es la media de sus ítems; el total es la media de las seis tras invertir las tres negativas. ' + esc(partes.join(' · ')) + '. Sin puntos de corte en la fuente.');
    },
  };
  // Ítems que conviene explorar en sesión aunque no generen alerta (el DASS-21 y el PCL-5 no tienen ítem de riesgo).
  var EXPLORAR = { dass21: { dass10: 2, dass21: 2 }, pcl5: { pcl16: 2 } };

  // Lo entregado de un cuestionario: puntaje, banda, cada respuesta y las anteriores.
  function cuerpoCuestionario(t, todas) {
    var def = (t.material.campos || [])[0] || {};
    var r = (t.respuesta && t.respuesta.respuestas) || {};
    var puntaje = t.respuesta ? t.respuesta.puntaje : null;
    var opc = {}; (def.opciones || []).forEach(function (o) { opc[o.v] = o.t; });
    var anteriores = todas.filter(function (x) {
      return x.id !== t.id && x.material && x.material.clave === t.material.clave && x.respuesta && x.respuesta.puntaje != null && x.respuesta.entregada_en &&
             x.respuesta.entregada_en < (t.respuesta.entregada_en || '9999');
    }).sort(function (a, b) { return a.respuesta.entregada_en.localeCompare(b.respuesta.entregada_en); });
    var riesgoItem = def.riesgo && def.riesgo.item;
    var filas = (def.items || []).map(function (it) {
      var v = r[it.clave], ex = (EXPLORAR[t.material.clave] || {})[it.clave];
      var marcado = (it.clave === riesgoItem && Number(v) >= 1) || (ex != null && Number(v) >= ex);
      return '<div class="enviar-resp' + (marcado ? ' enviar-riesgo' : '') + '"><div class="enviar-preg">' + esc(it.texto) + '</div>' +
        '<div class="enviar-txt">' + (v != null ? esc(opc[v] != null ? opc[v] + ' (' + v + ')' : (def.rango ? v + ' de ' + def.rango.max : v)) : '<em>sin responder</em>') + (marcado ? (it.clave === riesgoItem ? ' · ⚠ ítem de riesgo' : ' · ⚠ conviene explorarlo en sesión') : '') + '</div></div>';
    }).join('');
    var dif = def.dificultad && r[def.dificultad.clave];
    var b = banda(t.material.clave, puntaje);
    if (RESUMEN[t.material.clave]) {
      // Tests de libre acceso: resumen propio, el aviso de la fuente y de dónde sale el texto.
      var res = RESUMEN[t.material.clave](r);
      return (res || '<p class="enviar-sub">Faltan respuestas para calcular el resumen.</p>') +
        (anteriores.length ? '<p class="enviar-sub">Anteriores: ' + anteriores.map(function (x) { return x.respuesta.puntaje; }).join(' → ') + ' → <strong>' + puntaje + '</strong></p>' : '') +
        (def.aviso ? '<p class="enviar-sub" style="color:#8c1d18"><strong>Ojo:</strong> ' + esc(def.aviso) + '</p>' : '') +
        filas + (def.fuente ? '<p class="enviar-sub" style="margin-top:10px">Fuente: ' + esc(def.fuente) + '</p>' : '');
    }
    if (def.puntaje === 'ninguno') {
      // Instrumentos propios (RUMBO, MAPA): sin suma; los índices se calculan al pasarlos al caso.
      var resumen = '';
      if (t.material.clave === 'rumbo' && typeof pbatFlex === 'function') {
        var items = {}; Object.keys(r).forEach(function (k) { items[k] = Number(r[k]); });
        var ipa = pbatFlex({ items: items }), ipm = pbatInflex({ items: items });
        resumen = '<div class="enviar-puntaje"><strong>' + (ipa != null ? Math.round(ipa) : '—') + ' / ' + (ipm != null ? Math.round(ipm) : '—') +
          '</strong><span>procesos adaptativos / no adaptativos (0 a 100)</span></div>';
      }
      return resumen + (def.rango ? '<p class="enviar-sub">Escala de ' + def.rango.min + ' a ' + def.rango.max + ' (' +
        esc((def.rango.extremos || []).join(' → ')) + '). Usa «Pasar al caso» para que entre a las gráficas y a las compuertas.</p>' : '') + filas;
    }
    return '<div class="enviar-puntaje"><strong>' + (puntaje != null ? puntaje : '—') + '</strong><span>' + (b ? 'severidad ' + esc(b) : 'puntaje') + '</span></div>' +
      (anteriores.length ? '<p class="enviar-sub">Anteriores: ' + anteriores.map(function (x) { return x.respuesta.puntaje; }).join(' → ') + ' → <strong>' + puntaje + '</strong></p>' : '') +
      '<p class="enviar-sub">El puntaje es una orientación, no un diagnóstico. Las alertas por el ítem de riesgo llegan por separado (botón ⚠ del encabezado).</p>' +
      filas + (dif ? '<div class="enviar-resp"><div class="enviar-preg">' + esc(def.dificultad.texto) + '</div><div class="enviar-txt">' + esc(dif) + '</div></div>' : '');
  }

  // ── Pasar lo entregado al caso (RUMBO y MAPA) ─────────────────────────────
  // Las evaluaciones las responde el paciente en su app; esto copia sus respuestas
  // al caso del terapeuta (state.pbat / state.mapa) para las gráficas y las compuertas.
  // No se duplica: si ya está, lo dice.

  function esPasable(t) {
    var c = t.material && t.material.clave;
    return (t.estado === 'entregada' || t.estado === 'revisada') && (c === 'rumbo' || MAPA_PARTES.indexOf(c) >= 0);
  }
  function serie(r, prefijo, n) {
    var a = [];
    for (var i = 1; i <= n; i++) { var v = r[prefijo + i]; if (v == null || v === '' || isNaN(Number(v))) return null; a.push(Number(v)); }
    return a;
  }
  function dia(t) { return String((t.respuesta && t.respuesta.entregada_en) || t.entregada_en || '').slice(0, 10) || new Date().toISOString().slice(0, 10); }
  function refrescarEvaluaciones() {
    if (typeof markDirty === 'function') markDirty();
    if (typeof renderEJE === 'function') { try { renderEJE(); } catch (e) {} }
  }

  // silencioso: lo llama la espera del enlace; no cierra el panel ni avisa, y
  // devuelve true si pasó algo al caso.
  function pasarAlCaso(t, todas, silencioso) {
    var avisar = silencioso ? function () { return false; } : A.aviso;
    if (typeof state === 'undefined' || !A.S.caso) return avisar('Abre el caso del paciente primero.');
    var clave = t.material.clave;
    if (clave === 'rumbo') {
      var items = {};
      for (var i = 1; i <= 18; i++) {
        var v = (t.respuesta.respuestas || {})['pbat' + i];
        if (v == null || isNaN(Number(v))) return avisar('Al RUMBO le faltan respuestas.');
        items['pbat' + i] = Number(v);
      }
      var repetido = (state.pbat || []).some(function (x) { return Object.keys(items).every(function (k) { return x.items && Number(x.items[k]) === items[k]; }); });
      if (repetido) return avisar('Este RUMBO ya está en el caso.');
      if (!state.pbat) state.pbat = [];
      state.pbat.push({ id: _pbatSeq++, date: dia(t), session: (realizedSessions().length || null), items: items });
      state.pbat.sort(function (a, b) { return (a.date || '').localeCompare(b.date || ''); });
      refrescarEvaluaciones();
      if (!silencioso) { A.ocultarPanel(); A.aviso('RUMBO pasado al caso ✓ Mira Progreso → Evaluaciones.'); }
      return true;
    }
    // MAPA: la entrega más reciente de cada una de las cuatro partes
    var ultimas = {};
    todas.forEach(function (x) {
      var c = x.material && x.material.clave;
      if (MAPA_PARTES.indexOf(c) < 0 || !x.respuesta || !x.respuesta.entregada_en || (x.estado !== 'entregada' && x.estado !== 'revisada')) return;
      if (!ultimas[c] || x.respuesta.entregada_en > ultimas[c].respuesta.entregada_en) ultimas[c] = x;
    });
    var faltan = MAPA_PARTES.filter(function (c) { return !ultimas[c]; });
    if (faltan.length) return avisar('Faltan partes de MAPA por entregar (' + faltan.length + ' de 4). Pásala cuando estén las cuatro.');
    var resp = {
      mpfi: serie(ultimas.mapa_mpfi24.respuesta.respuestas || {}, 'mpfi', 24), cfq: serie(ultimas.mapa_cfq7.respuesta.respuestas || {}, 'cfq', 7),
      vq: serie(ultimas.mapa_vq.respuesta.respuestas || {}, 'vq', 10), who5: serie(ultimas.mapa_who5.respuesta.respuestas || {}, 'who', 5),
    };
    if (!resp.mpfi || !resp.cfq || !resp.vq || !resp.who5) return avisar('A alguna parte de MAPA le faltan respuestas.');
    var fechas = MAPA_PARTES.map(function (c) { return new Date(ultimas[c].respuesta.entregada_en).getTime(); });
    if (!silencioso && Math.max.apply(null, fechas) - Math.min.apply(null, fechas) > 7 * 86400000 &&
        !confirm('Las cuatro partes de MAPA se entregaron con más de una semana de diferencia.\n\n¿Pasarlas juntas de todas formas?')) return;
    var igual = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };
    if ((state.mapa || []).some(function (m) { var q = m.respuestas || {}; return igual(q.mpfi, resp.mpfi) && igual(q.cfq, resp.cfq) && igual(q.vq, resp.vq) && igual(q.who5, resp.who5); })) {
      return avisar('Esta batería MAPA ya está en el caso.');
    }
    if (!state.mapa) state.mapa = [];
    var esBasal = !state.mapa.some(function (m) { return m.tipo === 'basal'; });
    var dMax = new Date(Math.max.apply(null, fechas)).toISOString().slice(0, 10);
    state.mapa.push({
      id: _mapaSeq++, date: dMax, session: (realizedSessions().length || null), tipo: esBasal ? 'basal' : 'seguimiento',
      registro: null, source: 'remoto', scores: scoreMapaBattery(resp), respuestas: resp,
    });
    state.mapa.sort(function (a, b) { return (a.date || '').localeCompare(b.date || ''); });
    if (esBasal && state.nodes.length && !(state.arfVersions || []).length && typeof snapshotARF === 'function') snapshotARF('Basal (MAPA ' + dMax + ')');
    refrescarEvaluaciones();
    if (!silencioso) { A.ocultarPanel(); A.aviso('Batería MAPA pasada al caso ✓ Mira Progreso → Evaluaciones.'); }
    return true;
  }

  function leer(t, todas) {
    var p = A.panel();
    var campos = (t.material && t.material.campos) || [];
    var r = (t.respuesta && t.respuesta.respuestas) || {};
    var esCuestionario = t.material && t.material.tipo === 'cuestionario';
    var cuerpo = esCuestionario ? cuerpoCuestionario(t, todas || []) : campos.filter(function (c) { return c.tipo !== 'pausa'; }).map(function (c) {
      var txt = legible(c, r[c.clave]);
      return '<div class="enviar-resp"><div class="enviar-preg">' + esc(c.pregunta) + '</div>' +
        '<div class="enviar-txt">' + (txt ? esc(txt).replace(/\n/g, '<br>') : '<em>sin responder</em>') + '</div></div>';
    }).join('');
    p.innerHTML = '<div class="nube-panel-card"><h3>' + esc(t.material.titulo) + '</h3>' +
      '<p class="nube-sub">Entregada el ' + esc(A.fechaCorta(t.entregada_en)) + (t.estado === 'revisada' ? ' · ya la marcaste como revisada' : '') + '</p>' +
      '<div class="nube-lista">' + (cuerpo || '<div class="nube-vacio">No hay respuestas.</div>') + '</div>' +
      '<div class="nube-barra"><span>' + (t.estado === 'entregada' ? '<button class="nube-btn mini" id="enviar-revisada">Marcar como revisada</button> ' : '') +
      (esPasable(t) ? '<button class="nube-btn mini sec" id="enviar-alcaso">' + (t.material.clave === 'rumbo' ? 'Pasar al caso (RUMBO)' : 'Pasar la batería MAPA al caso') + '</button>' : '') + '</span>' +
      '<button class="nube-btn mini sec" id="nube-x">Cerrar</button></div></div>';
    A.mostrarPanel(true);
    $('nube-x').onclick = function () { A.ocultarPanel(); };
    if ($('enviar-alcaso')) $('enviar-alcaso').onclick = function () { pasarAlCaso(t, todas || []); };
    if ($('enviar-revisada')) $('enviar-revisada').onclick = async function () {
      var rr = await A.cliente().from('tareas').update({ estado: 'revisada' }).eq('id', t.id);
      if (rr.error) return alert('No se pudo marcar: ' + A.traducirError(rr.error));
      A.ocultarPanel(); abrir();
    };
  }

  // ── Asignar una tarea ─────────────────────────────────────────────────────

  async function materiales() {
    if (cache.materiales) return cache.materiales;
    var r = await A.cliente().from('materiales').select('id,clave,creado_por,tipo,titulo,enfoque,intro,recurso').eq('activo', true).order('titulo');
    if (r.error) throw r.error;
    cache.materiales = r.data || [];
    return cache.materiales;
  }

  function biblioteca() {
    return (typeof state !== 'undefined' && Array.isArray(state.kernelLibrary)) ? state.kernelLibrary : [];
  }

  // Borrador de la guía a partir de un kernel. El texto del kernel está escrito
  // para clínicos: se entrega como punto de partida y el terapeuta lo edita.
  function borradorDeKernel(k) {
    return 'Para qué sirve\n' + (k.desc || '') + '\n\nCómo se practica\n' + (k.procedure || '') +
      (k.example ? '\n\nUn ejemplo\n' + k.example : '');
  }

  // ── Redactar la guía con IA ──────────────────────────────────────────────
  // A la IA solo viaja la ficha del kernel y lo que el terapeuta pide: nada del
  // paciente (ni nombre ni caso). Sale por el servidor de EJE (claude-proxy).
  var SISTEMA_GUIA = [
    'Eres un asistente de un psicoterapeuta de EJE — Procesos de Cambio Humano.',
    'Conviertes la ficha clínica de una técnica terapéutica (un kernel) en una guía breve y cálida que una persona pueda leer y practicar sola entre sesiones.',
    'Reglas:',
    '- Español neutro, trato de "tú", cercano y sin condescendencia.',
    '- Sin jerga clínica. Si un término técnico es indispensable, explícalo en una frase.',
    '- No diagnostiques, no prometas resultados y no sustituyas a la terapia.',
    '- Estructura exacta, con estos tres títulos en su propia línea: "Para qué sirve", "Cómo se practica" y "Un ejemplo".',
    '- "Cómo se practica": pasos numerados, cortos y accionables (máximo 6).',
    '- "Un ejemplo": breve, con un personaje inventado y sin nombre propio.',
    '- Entre 250 y 400 palabras. Sin emojis, sin saludos y sin dirigirte a nadie por su nombre.',
    '- Termina con esta frase: "Si algo de esto te resulta difícil o te remueve mucho, anótalo y lo vemos juntos en sesión."',
    'Devuelve únicamente el texto de la guía, sin comentarios ni explicaciones.',
  ].join('\n');

  async function redactarGuia(k, extra) {
    if (typeof callClaudeAPI !== 'function') throw new Error('La IA no está disponible en esta pantalla.');
    var ficha = 'Kernel: ' + k.name + '\nDimensión: ' + k.dim + '\nQué es: ' + (k.desc || '') +
      '\nIndicaciones (para el terapeuta): ' + (k.indications || '') + '\nProcedimiento clínico:\n' + (k.procedure || '') +
      '\nEjemplo clínico: ' + (k.example || '') +
      (extra ? '\n\nIndicaciones adicionales del terapeuta: ' + extra : '');
    var texto = await callClaudeAPI({ system: SISTEMA_GUIA, messages: [{ role: 'user', content: ficha }], max_tokens: 1500, model: 'claude-haiku-4-5' });
    return String(texto || '').trim();
  }

  async function asignar(pac) {
    var p = A.panel();
    if (pac.estado === 'alta' || pac.estado === 'baja') {
      p.innerHTML = '<div class="nube-panel-card"><h3>' + esc(pac.nombre) + ' está de ' + esc(pac.estado) + '</h3>' +
        '<p class="nube-sub">A quien está de alta o de baja no se le asignan tareas. Si vuelve a consulta, ponlo en activo desde «Mis pacientes → Estado».</p>' +
        '<div class="nube-barra"><span></span><button class="nube-btn mini sec" id="nube-x">Cerrar</button></div></div>';
      A.mostrarPanel(true); $('nube-x').onclick = function () { A.ocultarPanel(); };
      return;
    }
    p.innerHTML = '<div class="nube-panel-card"><h3>Asignar tarea a ' + esc(pac.nombre) + '</h3><p class="nube-sub">Cargando…</p></div>';
    A.mostrarPanel(false);
    var lista;
    try { lista = await materiales(); } catch (e) { p.innerHTML = '<div class="nube-panel-card"><div class="nube-msg error" style="display:block">' + esc(A.traducirError(e)) + '</div></div>'; return; }
    var yo = A.S.perfil && A.S.perfil.id;
    var st = { fuente: 'catalogo', materialId: null, kernel: null };

    var nodos = (typeof state !== 'undefined' ? state.nodes : []).map(function (n) {
      return '<option value="' + esc(n.id) + '">' + esc(String(n.label || '').replace(/\n/g, ' ')) + '</option>';
    }).join('');

    p.innerHTML = '<div class="nube-panel-card"><h3>Asignar tarea a ' + esc(pac.nombre) + '</h3>' +
      '<div class="enviar-pestanas" role="tablist">' +
      '<button type="button" data-f="catalogo" class="activa">Catálogo EJE</button>' +
      '<button type="button" data-f="mios">Mis materiales</button>' +
      '<button type="button" data-f="kernel">Guía desde un kernel</button></div>' +
      '<div id="enviar-fuente"></div>' +
      '<div id="enviar-detalles" style="display:none">' +
      '<label for="enviar-instr">Mensaje para ' + esc(pac.nombre.split(' ')[0]) + ' (opcional)</label>' +
      '<textarea id="enviar-instr" rows="3" maxlength="2000" placeholder="Lo que quieres que tenga en mente al hacerla…"></textarea>' +
      '<div class="enviar-dos"><div><label for="enviar-vence">Para el día (opcional)</label><input type="date" id="enviar-vence"></div>' +
      '<div><label for="enviar-nodo">Apoya este nodo del ARF (opcional)</label><select id="enviar-nodo"><option value="">— ninguno —</option>' + nodos + '</select></div></div>' +
      '</div>' +
      '<div id="nube-msg" class="nube-msg" role="alert"></div>' +
      '<div class="nube-barra"><button class="nube-btn mini" id="enviar-enviar" disabled>Enviar al paciente</button>' +
      '<button class="nube-btn mini sec" id="nube-x">Cancelar</button></div></div>';
    $('nube-x').onclick = function () { A.ocultarPanel(); };

    // Catálogo con buscador y filtros por enfoque y tipo. Las cuatro partes de MAPA
    // se ofrecen juntas como «Batería MAPA»: se envía y se lee completa.
    function sinTildes(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
    function enfoqueBase(m) { return String(m.enfoque || '').split(/ [·(]/)[0].trim(); }
    function itemsCatalogo(esMio) {
      var items = lista.filter(function (m) { return esMio ? m.creado_por === yo : !m.creado_por; });
      if (!esMio && items.some(function (m) { return MAPA_PARTES.indexOf(m.clave) >= 0; })) {
        items = items.filter(function (m) { return MAPA_PARTES.indexOf(m.clave) < 0; });
        items.unshift({ id: '__mapa__', tipo: 'cuestionario', titulo: 'Batería MAPA (4 cuestionarios)', enfoque: 'Evaluación · MAPA',
          intro: 'Flexibilidad psicológica (MPFI-24), fusión (CFQ-7), valores (VQ) y bienestar (WHO-5). Se envían juntos: son unas 46 preguntas en total.' });
      }
      return items;
    }
    function listaMateriales(esMio) {
      var items = itemsCatalogo(esMio);
      if (!items.length) return '<div class="nube-vacio">' + (esMio ? 'Todavía no tienes materiales propios. Al enviar una guía desde un kernel se guarda aquí.' : 'El catálogo está vacío.') + '</div>';
      var q = sinTildes(st.q || '');
      var vis = items.filter(function (m) {
        return (!q || sinTildes(m.titulo + ' ' + (m.enfoque || '') + ' ' + (m.intro || '')).indexOf(q) >= 0) &&
               (!st.enf || enfoqueBase(m) === st.enf) && (!st.tipo || m.tipo === st.tipo);
      });
      return vis.length ? '<div class="nube-lista enviar-mats">' + vis.map(function (m) {
        return '<label class="enviar-mat"><input type="radio" name="enviar-mat" value="' + esc(m.id) + '"' + (st.materialId === m.id ? ' checked' : '') + '><span><strong>' + esc(m.titulo) + '</strong>' +
          '<span class="nube-meta"> ' + esc(TIPOS[m.tipo] || m.tipo) + (m.enfoque ? ' · ' + esc(m.enfoque) : '') + '</span>' +
          (m.intro ? '<span class="nube-meta" style="display:block">' + esc(String(m.intro).slice(0, 140)) + (m.intro.length > 140 ? '…' : '') + '</span>' : '') + '</span></label>';
      }).join('') + '</div>' : '<div class="nube-vacio">Nada coincide con ese filtro.</div>';
    }
    function controlesCatalogo(esMio) {
      var items = itemsCatalogo(esMio);
      var enfs = {}, tipos = {};
      items.forEach(function (m) { if (enfoqueBase(m)) enfs[enfoqueBase(m)] = 1; tipos[m.tipo] = 1; });
      var opt = function (k, sel, etq) { return '<option value="' + esc(k) + '"' + (sel === k ? ' selected' : '') + '>' + esc(etq || k) + '</option>'; };
      return '<div class="enviar-filtros"><input type="search" id="enviar-q" placeholder="Buscar por título o tema…" aria-label="Buscar en el catálogo" value="' + esc(st.q || '') + '">' +
        '<select id="enviar-enf" aria-label="Filtrar por enfoque"><option value="">Todos los enfoques</option>' +
        Object.keys(enfs).sort().map(function (k) { return opt(k, st.enf); }).join('') + '</select>' +
        '<select id="enviar-tipo" aria-label="Filtrar por tipo"><option value="">Todos los tipos</option>' +
        Object.keys(tipos).sort().map(function (k) { return opt(k, st.tipo, TIPOS[k] || k); }).join('') + '</select></div>' +
        '<div id="enviar-mats-lista">' + listaMateriales(esMio) + '</div>';
    }
    function enlazarMats(f, esMio) {
      var ligar = function () {
        f.querySelectorAll('input[name=enviar-mat]').forEach(function (r) {
          r.onchange = function () { st.materialId = r.value; $('enviar-detalles').style.display = ''; $('enviar-enviar').disabled = false; };
        });
      };
      var repintar = function () { $('enviar-mats-lista').innerHTML = listaMateriales(esMio); ligar(); };
      $('enviar-q').oninput = function () { st.q = this.value; repintar(); };
      $('enviar-enf').onchange = function () { st.enf = this.value; repintar(); };
      $('enviar-tipo').onchange = function () { st.tipo = this.value; repintar(); };
      ligar();
    }

    function pintarFuente() {
      var f = $('enviar-fuente');
      st.materialId = null; st.kernel = null;
      $('enviar-detalles').style.display = 'none'; $('enviar-enviar').disabled = true;
      if (st.fuente === 'kernel') {
        f.innerHTML = '<p class="nube-sub">Elige un kernel de tu biblioteca. Su texto está escrito para clínicos: pide a la IA que lo redacte para el paciente, o edítalo tú. A la IA solo viaja la ficha del kernel, nada del paciente.</p>' +
          '<input type="search" id="enviar-buscar" placeholder="Buscar kernel por nombre o dimensión…" aria-label="Buscar kernel">' +
          '<div class="nube-lista enviar-mats" id="enviar-kernels"></div><div id="enviar-editor"></div>';
        var pintarK = function () {
          var q = ($('enviar-buscar').value || '').toLowerCase();
          var ks = biblioteca().filter(function (k) { return !q || (k.name + ' ' + k.dim).toLowerCase().indexOf(q) >= 0; }).slice(0, 40);
          $('enviar-kernels').innerHTML = ks.length ? ks.map(function (k, i) {
            return '<label class="enviar-mat"><input type="radio" name="enviar-k" value="' + esc(k.name) + '"><span><strong>' + esc(k.name) + '</strong><span class="nube-meta"> ' + esc(k.dim) + '</span>' +
              '<span class="nube-meta" style="display:block">' + esc(String(k.desc || '').slice(0, 120)) + '</span></span></label>';
          }).join('') : '<div class="nube-vacio">Ningún kernel coincide.</div>';
          $('enviar-kernels').querySelectorAll('input').forEach(function (r) {
            r.onchange = function () {
              st.kernel = biblioteca().filter(function (k) { return k.name === r.value; })[0];
              $('enviar-editor').innerHTML = '<label for="enviar-titulo">Título que verá el paciente</label>' +
                '<input type="text" id="enviar-titulo" maxlength="200" value="' + esc(st.kernel.name) + '">' +
                '<label for="enviar-extra">Indicaciones para la IA (opcional)</label>' +
                '<input type="text" id="enviar-extra" maxlength="300" placeholder="Ej.: usa metáforas de aviación; que sea más breve; para una persona con poca energía">' +
                '<div class="nube-barra" style="justify-content:flex-start;margin:8px 0 0"><button type="button" class="nube-btn mini" id="enviar-ia">✨ Redactar para el paciente con IA</button>' +
                '<button type="button" class="nube-btn mini sec" id="enviar-deshacer" style="display:none">Volver a mi texto</button></div>' +
                '<label for="enviar-texto">Texto de la guía (revísalo y edítalo con tus palabras)</label>' +
                '<textarea id="enviar-texto" rows="12"></textarea>' +
                '<p class="nube-sub">Al entregarla, el paciente responderá: «¿Qué notaste al leerlo o practicarlo?». Se guarda en "Mis materiales" para reusarla.</p>';
              $('enviar-texto').value = borradorDeKernel(st.kernel);
              $('enviar-ia').onclick = async function () {
                var btn = this, previo = $('enviar-texto').value;
                A.mensaje('', ''); A.ocupado(btn, true, 'Redactando…');
                try {
                  var nuevo = await redactarGuia(st.kernel, ($('enviar-extra').value || '').trim());
                  if (!nuevo) throw new Error('La IA no devolvió texto. Reintenta.');
                  $('enviar-texto').value = nuevo;
                  $('enviar-deshacer').style.display = '';
                  $('enviar-deshacer').onclick = function () { $('enviar-texto').value = previo; this.style.display = 'none'; };
                  A.mensaje('info', 'Texto redactado por IA. Léelo completo antes de enviarlo: puede equivocarse o sonar distinto a ti.');
                } catch (e) {
                  A.mensaje('error', (e && e.message) || A.traducirError(e));
                } finally { A.ocupado(btn, false); }
              };
              $('enviar-detalles').style.display = ''; $('enviar-enviar').disabled = false;
            };
          });
        };
        $('enviar-buscar').oninput = pintarK; pintarK();
      } else {
        f.innerHTML = controlesCatalogo(st.fuente === 'mios');
        enlazarMats(f, st.fuente === 'mios');
      }
    }
    p.querySelectorAll('.enviar-pestanas button').forEach(function (b) {
      b.onclick = function () {
        p.querySelectorAll('.enviar-pestanas button').forEach(function (x) { x.classList.toggle('activa', x === b); });
        st.fuente = b.dataset.f; pintarFuente();
      };
    });
    pintarFuente();

    $('enviar-enviar').onclick = async function () {
      var btn = this; A.mensaje('', ''); A.ocupado(btn, true, 'Enviando…');
      try {
        var cli = A.cliente(), S = A.S;
        var materialId = st.materialId;
        if (st.fuente === 'kernel') {
          var titulo = ($('enviar-titulo').value || '').trim(), texto = ($('enviar-texto').value || '').trim();
          if (titulo.length < 2) throw new Error('Ponle un título a la guía.');
          if (!texto) throw new Error('La guía no tiene texto.');
          var ya = await cli.from('materiales').select('id').eq('creado_por', S.perfil.id).eq('titulo', titulo).eq('intro', texto).eq('tipo', 'lectura').eq('activo', true).limit(1);
          if (ya.data && ya.data[0]) materialId = ya.data[0].id;
          else {
            var m = await cli.from('materiales').insert({
              creado_por: S.perfil.id, tipo: 'lectura', titulo: titulo, enfoque: 'Kernel: ' + st.kernel.name, intro: texto,
              campos: [{ tipo: 'texto', clave: 'reflexion', pregunta: '¿Qué notaste al leerlo o practicarlo?', ayuda: 'Escribe lo que quieras compartir con tu terapeuta.', filas: 4 }],
            }).select('id').single();
            if (m.error) throw m.error;
            materialId = m.data.id; cache.materiales = null;
          }
        }
        var nodoId = null, nodoLocal = $('enviar-nodo').value;
        if (nodoLocal) {
          // El nodo tiene que estar ya en la base: se guarda el caso y se busca su id.
          if (state.dirty && !(await A.guardar({ manual: true }))) throw new Error('No pude guardar el caso antes de ligar el nodo. Reintenta cuando diga ✓ Guardado.');
          var nd = await cli.from('nodos').select('id').eq('caso_id', S.caso.id).eq('id_local', Number(nodoLocal)).limit(1);
          if (nd.error) throw nd.error;
          if (!nd.data || !nd.data[0]) throw new Error('Ese nodo todavía no está en la base. Espera el ✓ Guardado y vuelve a intentar.');
          nodoId = nd.data[0].id;
        }
        var instr = ($('enviar-instr').value || '').trim();
        var ids = [materialId];
        if (materialId === '__mapa__') {
          ids = MAPA_PARTES.map(function (c) { var m = lista.filter(function (x) { return x.clave === c; })[0]; return m && m.id; });
          if (ids.some(function (i) { return !i; })) throw new Error('Falta alguna parte de MAPA en el catálogo.');
        }
        var t = await cli.from('tareas').insert(ids.map(function (mid) {
          return { paciente_id: S.caso.pacienteId, material_id: mid, nodo_id: nodoId,
                   instrucciones: instr || null, vence: $('enviar-vence').value || null };
        }));
        if (t.error) throw t.error;
        A.ocultarPanel(); A.aviso(ids.length > 1 ? 'Batería MAPA enviada ✓ (' + ids.length + ' cuestionarios)' : 'Tarea enviada ✓'); abrir();
      } catch (e) {
        A.ocupado(btn, false);
        A.mensaje('error', e && e.message && !e.code ? e.message : A.traducirError(e));
      }
    };
  }


  // ── Resumen de sesión y acuerdos ──────────────────────────────────────────
  // Flujo: la transcripción vive en Progreso → Notas de sesión. Aquí se redacta el
  // resumen para el paciente (con IA, que lee la transcripción SIN nombres), se
  // revisa, se guarda como borrador y se FIRMA. Solo lo firmado llega al paciente,
  // y desde ese momento ya no se edita (lo impone la base). Al firmar, el paciente
  // recibe el aviso discreto por correo (db/19).

  var R = { idLocal: null, parteId: null };

  var SISTEMA_RESUMEN = [
    'Eres un asistente de un psicoterapeuta de EJE — Procesos de Cambio Humano.',
    'A partir de la transcripción de una sesión, redactas el RESUMEN que el terapeuta le entregará a la persona que consulta y los ACUERDOS de la sesión.',
    'Reglas:',
    '- Dirígete a la persona de "tú", en español neutro, con calidez y sin jerga clínica.',
    '- Resumen: entre 120 y 220 palabras, en 2 o 3 párrafos cortos: qué trabajaron, qué descubrió o nombró la persona (con sus propias palabras cuando ayude) y qué idea o herramienta quedó.',
    '- No diagnostiques, no interpretes más allá de lo dicho, no incluyas riesgos ni juicios clínicos y no des detalles que identifiquen a terceros.',
    '- Acuerdos: de 2 a 5 acciones concretas, pequeñas y posibles, que se acordaron o que se desprenden con claridad de la sesión. Cada una en una frase corta que empiece con un verbo. Si la sesión no los deja claros, propón solo los evidentes: no inventes.',
    '- Deja los códigos y marcas como [PERSONA_1] exactamente como aparecen.',
    'Devuelve únicamente un JSON válido, sin texto antes ni después: {"resumen": "...", "acuerdos": ["...", "..."]}. Separa los párrafos del resumen con una línea en blanco (\\n\\n).',
  ].join('\n');

  function htmlResumen() {
    var ss = (typeof state !== 'undefined' ? state.sessions : []) || [];
    var conNotas = ss.map(function (x, i) { return (x.notes || '').trim() ? i : -1; }).filter(function (i) { return i >= 0; });
    var porDefecto = conNotas.length ? conNotas[conNotas.length - 1] : ss.length - 1;
    var opciones = ss.map(function (x, i) {
      return '<option value="' + esc(x.id) + '"' + (i === porDefecto ? ' selected' : '') + '>Sesión ' + (i + 1) +
        (x.date ? ' · ' + esc(A.fechaDia(x.date)) : '') + ((x.notes || '').trim() ? '' : ' (sin notas)') + '</option>';
    }).join('');
    return '<section class="enviar-seccion" id="enviar-resumen"><h3>Resumen de sesión y acuerdos</h3>' +
      '<p class="enviar-sub">Lo que firmes aquí lo recibe el paciente en su app, junto con sus acuerdos para ir marcándolos. Mientras es un borrador, solo lo ves tú.</p>' +
      '<label for="enviar-sesion">Sesión</label><select id="enviar-sesion">' + opciones + '</select>' +
      '<div id="enviar-parte"></div></section>';
  }

  async function sesionEnBase(idLocal, guardarAntes) {
    if (guardarAntes && state.dirty && !(await A.guardar({ manual: true }))) throw new Error('No pude guardar el caso primero. Espera el ✓ Guardado e inténtalo de nuevo.');
    var r = await A.cliente().from('sesiones').select('id,gps_escuchado').eq('caso_id', A.S.caso.id).eq('id_local', Number(idLocal)).limit(1);
    if (r.error) throw r.error;
    if (!r.data || !r.data[0]) throw new Error('Esta sesión todavía no está en la base. Espera el ✓ Guardado del encabezado.');
    return r.data[0];
  }

  // true / false; null si no se pudo comprobar (sin conexión). Lo usa "Eliminar sesión".
  async function parteFirmado(idLocal) {
    try {
      var r = await A.cliente().from('sesiones').select('id').eq('caso_id', A.S.caso.id).eq('id_local', Number(idLocal)).limit(1);
      if (r.error) throw r.error;
      if (!r.data || !r.data[0]) return false;
      var p = await A.cliente().from('partes_sesion').select('id').eq('sesion_id', r.data[0].id).eq('estado', 'firmado').limit(1);
      if (p.error) throw p.error;
      return !!(p.data && p.data[0]);
    } catch (e) { return null; }
  }

  function parrafosHtml(t) {
    return String(t || '').split(/\n\s*\n/).filter(function (x) { return x.trim(); })
      .map(function (x) { return '<p>' + esc(x.trim()).replace(/\n/g, '<br>') + '</p>'; }).join('');
  }

  async function cargarParte() {
    var cont = $('enviar-parte'), sel = $('enviar-sesion');
    if (!cont || !sel) return;
    R.idLocal = Number(sel.value); R.parteId = null;
    cont.innerHTML = '<p class="enviar-sub">Cargando…</p>';
    var sd, parte = null;
    try {
      sd = await sesionEnBase(R.idLocal, false);
      var r = await A.cliente().from('partes_sesion').select('id,estado,resumen,acuerdos,firmado_en,visto_en').eq('sesion_id', sd.id).limit(1);
      if (r.error) throw r.error;
      parte = (r.data && r.data[0]) || null;
    } catch (e) {
      cont.innerHTML = '<div class="nube-msg info" style="display:block">' + esc(e && e.message && !e.code ? e.message : A.traducirError(e)) + '</div>';
      return;
    }
    if (parte && parte.estado === 'firmado') {
      cont.innerHTML = '<div class="enviar-firmado">' + parrafosHtml(parte.resumen) +
        ((parte.acuerdos || []).length ? '<p class="enviar-preg">Acuerdos</p><ul>' + parte.acuerdos.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '') + '</div>' +
        '<div class="nube-etiquetas"><span class="nube-etiqueta ok">firmado el ' + esc(A.fechaCorta(parte.firmado_en)) + '</span>' +
        (parte.visto_en ? '<span class="nube-etiqueta ok">el paciente lo abrió el ' + esc(A.fechaDia(parte.visto_en)) + '</span>' : '<span class="nube-etiqueta aviso">el paciente aún no lo abre</span>') +
        (sd.gps_escuchado != null ? '<span class="nube-etiqueta ok">GPS respondido</span>' : '<span class="nube-etiqueta aviso">GPS pendiente</span>') + '</div>' +
        '<p class="enviar-sub">Un resumen firmado ya no se edita: el paciente lo recibió. Si hay un error, se corrige en la próxima sesión.</p>';
      return;
    }
    R.parteId = parte ? parte.id : null;
    cont.innerHTML =
      '<label for="enviar-res">Resumen para el paciente</label>' +
      '<textarea id="enviar-res" rows="9" maxlength="6000" placeholder="Lo que trabajaron hoy, escrito para él o ella, en un lenguaje sencillo…"></textarea>' +
      '<label for="enviar-acu">Acuerdos (uno por línea)</label>' +
      '<textarea id="enviar-acu" rows="5" maxlength="2000" placeholder="Practicar la respiración 5-7 tres veces esta semana"></textarea>' +
      '<details class="enviar-priv"><summary>✨ Redactar con IA</summary>' +
      '<p class="enviar-sub">La IA lee la transcripción de esta sesión (la de Sesiones) y propone el resumen y los acuerdos. ' +
      '<strong>Antes de enviarla, el nombre del paciente se cambia por su código</strong> y viaja a Anthropic a través del servidor de EJE; al volver, se restituye aquí. ' +
      'Agrega abajo los demás nombres que aparecen (familia, pareja, trabajo, colegio, lugares) para que también se oculten.</p>' +
      '<label for="enviar-ocultar">Otros nombres a ocultar (separados por coma)</label><input type="text" id="enviar-ocultar" placeholder="Ej.: Teresa, Lucho, Aerolínea X">' +
      '<label for="enviar-ind">Indicaciones para la IA (opcional)</label><input type="text" id="enviar-ind" maxlength="300" placeholder="Ej.: enfócate en la técnica de respiración; que sea más breve">' +
      '<div class="nube-barra" style="justify-content:flex-start"><button type="button" class="nube-btn mini" id="enviar-ia-res">✨ Redactar resumen y acuerdos</button>' +
      '<button type="button" class="nube-btn mini sec" id="enviar-ver-salida">Ver lo que sale hacia la IA</button></div>' +
      '<pre class="enviar-salida" id="enviar-salida" style="display:none"></pre></details>' +
      '<div id="enviar-msg-parte" class="nube-msg" role="alert"></div>' +
      '<div class="nube-barra"><button class="nube-btn mini sec" id="enviar-borrador">Guardar borrador</button>' +
      '<button class="nube-btn mini" id="enviar-firmar">Firmar y enviar al paciente</button></div>';
    if (parte) { $('enviar-res').value = parte.resumen || ''; $('enviar-acu').value = (parte.acuerdos || []).join('\n'); }
    enlazarEditor();
  }

  function mensajeParte(tipo, texto) {
    var m = $('enviar-msg-parte');
    if (m) { m.className = 'nube-msg' + (texto ? ' ' + tipo : ''); m.textContent = texto || ''; }
  }

  function leerEditor() {
    return {
      resumen: ($('enviar-res').value || '').trim(),
      acuerdos: ($('enviar-acu').value || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 10),
    };
  }

  function extrasDeOcultar() {
    return (($('enviar-ocultar') && $('enviar-ocultar').value) || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  }

  function sesionActual() {
    return (state.sessions || []).filter(function (x) { return Number(x.id) === R.idLocal; })[0];
  }

  function parsearResumen(t) {
    var limpio = String(t || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    var ini = limpio.indexOf('{'), fin = limpio.lastIndexOf('}');
    try {
      var j = JSON.parse(ini >= 0 && fin > ini ? limpio.slice(ini, fin + 1) : limpio);
      return { resumen: String(j.resumen || '').trim(), acuerdos: (Array.isArray(j.acuerdos) ? j.acuerdos : []).map(function (x) { return String(x).trim(); }).filter(Boolean).slice(0, 10) };
    } catch (e) { return { resumen: limpio, acuerdos: [] }; }
  }

  async function guardarParte(firmar) {
    var d = leerEditor();
    if (firmar && !d.resumen) throw new Error('El resumen no puede estar vacío.');
    var sd = await sesionEnBase(R.idLocal, true);
    var cli = A.cliente();
    var estado = firmar ? 'firmado' : 'borrador';
    if (R.parteId) {
      var u = await cli.from('partes_sesion').update({ resumen: d.resumen || null, acuerdos: d.acuerdos, estado: estado }).eq('id', R.parteId);
      if (u.error) throw u.error;
    } else {
      var i = await cli.from('partes_sesion').insert({ sesion_id: sd.id, resumen: d.resumen || null, acuerdos: d.acuerdos, estado: estado }).select('id').single();
      if (i.error) throw i.error;
      R.parteId = i.data.id;
    }
  }

  function enlazarEditor() {
    var puro = function (e) { return (e && e.message && !e.code) ? e.message : A.traducirError(e); };
    $('enviar-borrador').onclick = async function () {
      var b = this; mensajeParte('', ''); A.ocupado(b, true, 'Guardando…');
      try { await guardarParte(false); mensajeParte('info', 'Borrador guardado. El paciente todavía no lo ve.'); }
      catch (e) { mensajeParte('error', puro(e)); } finally { A.ocupado(b, false); }
    };
    $('enviar-firmar').onclick = async function () {
      var b = this; mensajeParte('', '');
      var d = leerEditor();
      if (!d.resumen) return mensajeParte('error', 'Escribe el resumen antes de firmar.');
      if (!confirm('Vas a FIRMAR este resumen.\n\nEl paciente lo recibirá en su app' + (d.acuerdos.length ? ' con ' + d.acuerdos.length + ' acuerdo(s)' : '') +
          ' y le llegará un aviso por correo. Después de firmar ya no se puede editar.\n\n¿Firmar y enviar?')) return;
      A.ocupado(b, true, 'Firmando…');
      try { await guardarParte(true); A.aviso('Resumen firmado ✓ El paciente lo verá al abrir la app'); cargarParte(); }
      catch (e) { mensajeParte('error', puro(e)); A.ocupado(b, false); }
    };
    $('enviar-ver-salida').onclick = function () {
      var s = sesionActual(), salida = $('enviar-salida');
      var m = crearMascara(extrasDeOcultar());
      var txt = m.enmascarar(((s && s.notes) || '').trim());
      salida.style.display = '';
      salida.textContent = 'Se ocultan ' + m.terminos + ' nombre(s). El paciente sale como «' + m.codigo + '».\n\n' + (txt.slice(0, 1800) || '(esta sesión no tiene texto)') + (txt.length > 1800 ? '\n\n… (' + (txt.length - 1800) + ' caracteres más)' : '');
    };
    $('enviar-ia-res').onclick = async function () {
      var b = this; mensajeParte('', '');
      var s = sesionActual(), notas = ((s && s.notes) || '').trim();
      if (notas.length < 200) return mensajeParte('error', 'Esta sesión tiene muy poco texto. Pega la transcripción en Sesiones.');
      if (typeof callClaudeAPI !== 'function') return mensajeParte('error', 'La IA no está disponible en esta pantalla.');
      A.ocupado(b, true, 'Redactando…');
      try {
        var ind = ($('enviar-ind').value || '').trim();
        var t = await callClaudeAPI({
          system: SISTEMA_RESUMEN, max_tokens: 1500, model: 'claude-haiku-4-5', mascara: crearMascara(extrasDeOcultar()),
          messages: [{ role: 'user', content: 'Transcripción de la sesión:\n\n' + notas + (ind ? '\n\nIndicaciones del terapeuta: ' + ind : '') }],
        });
        var r = parsearResumen(t);
        if (!r.resumen) throw new Error('La IA no devolvió un resumen. Reintenta.');
        $('enviar-res').value = r.resumen; $('enviar-acu').value = r.acuerdos.join('\n');
        mensajeParte('info', 'Borrador redactado por IA. Léelo completo, edítalo con tus palabras y verifica que no haya datos que no quieras compartir antes de firmar.');
      } catch (e) { mensajeParte('error', (e && e.message) || A.traducirError(e)); }
      finally { A.ocupado(b, false); }
    };
  }

  function enlazarResumen() {
    var sel = $('enviar-sesion');
    if (!sel) return;
    sel.onchange = cargarParte;
    cargarParte();
  }


  // ── Compartir el mapa (ARF) con el paciente ───────────────────────────────
  // db/25_mapa_compartido.sql: el terapeuta arma una versión para el paciente y
  // la COMPARTE. Es una foto fija: no se edita; si cambia, se comparte otra, y
  // el paciente ve qué cambió.
  //
  // Qué se comparte (decisión de David, 15 dic 2026): SOLO el bucle principal
  // (el del plan de tratamiento) y lo que lo frena. Nada de hipótesis: una
  // relación marcada como hipótesis no se dibuja ni da pie a un freno. Al
  // paciente nunca se le dice "ciclo": es su bucle.
  //
  // Forma (versión 2). Las claves de la base siguen siendo las de db/25 para no
  // tocar la validación: "ciclo" = los pasos del bucle, en orden; cada paso
  // lleva "enlace" hacia el siguiente ('normal', 'frena' o null = sin flecha);
  // "protege" = lo que frena el bucle, cada uno con "paso" (el índice del paso
  // que frena). Ya no se manda "rumbo".

  var SISTEMA_MAPA = [
    'Eres un asistente de un psicoterapeuta de EJE — Procesos de Cambio Humano.',
    'Conviertes partes del mapa clínico de un paciente (su red funcional) en la versión que él o ella leerá en su app, con palabras sencillas y suyas.',
    'Recibes dos listas: "ciclo" (los pasos de su bucle: lo que pasa, paso a paso, y se repite) y "protege" (lo que frena ese bucle: lo corta o lo suaviza). Cada elemento trae una etiqueta clínica, una descripción y su función.',
    'Para cada elemento devuelve:',
    '- "nombre": una frase corta (hasta 8 palabras) en primera persona, como la diría la persona ("Pienso que me van a dejar", "Me enojo y reclamo"). Si recibes frases suyas de la sesión, úsalas.',
    '- "descripcion": 1 o 2 frases en segunda persona ("tú"), cálidas y sin juicio, que expliquen qué pasa y por qué tiene sentido, sin jerga clínica, sin diagnosticar y sin culpar.',
    'Si necesitas nombrar lo que se repite, di "bucle", nunca "ciclo".',
    'Mantén el mismo orden y la misma cantidad de elementos en cada lista. Deja códigos como [PERSONA_1] exactamente como aparecen.',
    'Devuelve únicamente un JSON válido, sin texto antes ni después: {"ciclo":[{"nombre":"...","descripcion":"..."}],"protege":[...]}',
  ].join('\n');

  var M = { ciclo: [], protege: [], nota: '' };

  function limpiarEtiqueta(n) { return String(n.label || '').replace(/\n/g, ' ').trim(); }

  // Una relación "frena" si su tipo es de signo negativo (inhibe, protege).
  function relFrena(e) {
    var t = (typeof EDGE_TYPE_BY_KEY !== 'undefined') && EDGE_TYPE_BY_KEY[e.type || 'aumenta'];
    return !!(t && t.sign === 'negative');
  }

  // Cómo se dibuja la flecha de un paso del bucle al siguiente.
  function enlaceEntre(a, b) {
    var es = ((state.edges) || []).filter(function (e) { return (e.s === a && e.t === b) || (e.bidir && e.s === b && e.t === a); });
    if (!es.length) return { enlace: null, motivo: 'sin' };
    var vis = es.filter(function (e) { return !e.hipotesis; });
    if (!vis.length) return { enlace: null, motivo: 'hipotesis' };
    return { enlace: vis.some(relFrena) ? 'frena' : 'normal', motivo: '' };
  }

  // Punto de partida a partir del ARF: el bucle principal en orden y lo que lo
  // frena. Los nombres son los clínicos: el terapeuta (o la IA) los pasa a las
  // palabras del paciente.
  function mapaDesdeArf() {
    var nodes = (typeof state !== 'undefined' && state.nodes) || [];
    var bucle = ((typeof state !== 'undefined' && state.mainCycle) || []).filter(function (id) { return nodes.some(function (x) { return x.id === id; }); });
    var item = function (n) {
      return { nodoLocal: n.id, nombre: limpiarEtiqueta(n), descripcion: '', ficha: { etiqueta: limpiarEtiqueta(n), descripcion: n.desc || '', funcion: n.fn || '' } };
    };
    var nodo = function (id) { return nodes.filter(function (x) { return x.id === id; })[0]; };
    var m = { ciclo: [], protege: [], nota: '' };
    bucle.forEach(function (id, i) {
      var x = item(nodo(id));
      var r = bucle.length > 1 ? enlaceEntre(id, bucle[(i + 1) % bucle.length]) : { enlace: null, motivo: 'sin' };
      x.enlace = r.enlace; x.motivo = r.motivo;
      m.ciclo.push(x);
    });
    var posicion = {}; bucle.forEach(function (id, i) { posicion[id] = i; });
    var usados = {};
    ((state.edges) || []).forEach(function (e) {
      if (e.hipotesis || !relFrena(e)) return;
      var desde = null, hacia = null;
      if (posicion[e.t] != null && posicion[e.s] == null) { desde = e.s; hacia = e.t; }
      else if (e.bidir && posicion[e.s] != null && posicion[e.t] == null) { desde = e.t; hacia = e.s; }
      if (desde == null || usados[desde]) return;
      var n = nodo(desde); if (!n) return;
      var x = item(n); x.paso = posicion[hacia];
      m.protege.push(x); usados[desde] = true;
    });
    m.ciclo = m.ciclo.slice(0, 8);
    m.protege = m.protege.slice(0, 8);
    return m;
  }

  var GRUPOS = [
    ['ciclo', 'Su bucle', 'El bucle principal, el del plan de tratamiento, en orden. Viene del Mapa: para cambiar sus pasos, cámbialo allá. Aquí solo lo pasas a sus palabras.'],
    ['protege', 'Lo que frena su bucle', 'Lo que corta o suaviza el bucle (relaciones que frenan, sin hipótesis). Cada uno dice qué paso frena.'],
  ];

  var MOTIVO_ENLACE = {
    normal: 'flecha normal',
    frena: 'línea de guiones: frena',
    hipotesis: 'sin flecha: esa relación es una hipótesis y el paciente no la ve',
    sin: 'sin flecha: no hay relación en el Mapa',
  };

  async function cargarMapas(pac) {
    var cont = $('enviar-mapas'); if (!cont) return;
    var r = await A.cliente().from('mapas_compartidos').select('id,compartido_en,visto_en,nota,contenido').eq('paciente_id', pac.id).order('compartido_en', { ascending: false });
    if (r.error) { cont.innerHTML = '<div class="nube-msg error" style="display:block">' + esc(A.traducirError(r.error)) + '</div>'; return; }
    var lista = r.data || [];
    cont.innerHTML = lista.length ? lista.map(function (m) {
      var c = m.contenido || {};
      return '<div class="nube-fila"><div class="nube-fila-txt"><div class="nube-nombre">Mapa del ' + esc(A.fechaCorta(m.compartido_en)) + '</div>' +
        '<div class="nube-etiquetas">' + (m.visto_en ? '<span class="nube-etiqueta ok">lo abrió el ' + esc(A.fechaDia(m.visto_en)) + '</span>' : '<span class="nube-etiqueta aviso">aún no lo abre</span>') + '</div>' +
        '<div class="nube-meta">' + esc((c.ciclo || []).map(function (x) { return x.nombre; }).join(' → ')) + '</div></div>' +
        '<div class="nube-acciones"><button class="nube-btn mini sec" data-mapa-retirar="' + esc(m.id) + '">Retirar</button></div></div>';
    }).join('') : '<p class="enviar-sub">Aún no has compartido ningún mapa.</p>';
    cont.querySelectorAll('[data-mapa-retirar]').forEach(function (b) {
      b.onclick = async function () {
        if (!confirm('¿Retirar este mapa? El paciente deja de verlo en su app. Los mapas siguientes no cambian.')) return;
        var d = await A.cliente().from('mapas_compartidos').delete().eq('id', b.dataset.mapaRetirar);
        if (d.error) return alert('No se pudo retirar: ' + A.traducirError(d.error));
        cargarMapas(pac);
      };
    });
  }

  function enlazarMapa(pac) {
    var b = $('enviar-mapa-nuevo'); if (!b) return;
    b.onclick = function () { abrirMapa(pac); };
    cargarMapas(pac);
  }

  // Lee de la pantalla lo que el terapeuta escribió (antes de volver a pintar).
  function leerMapaDom() {
    GRUPOS.forEach(function (g) {
      M[g[0]].forEach(function (x, i) {
        var n = $('mp-' + g[0] + '-n-' + i), d = $('mp-' + g[0] + '-d-' + i), s = $('mp-' + g[0] + '-p-' + i);
        if (n) x.nombre = n.value; if (d) x.descripcion = d.value;
        if (s) x.paso = s.value === '' ? null : Number(s.value);
      });
    });
    var nota = $('mp-nota'); if (nota) M.nota = nota.value;
  }

  // Nombre corto de un paso del bucle (lo escrito o, si falta, el clínico).
  function nombrePaso(i) { var x = M.ciclo[i]; return x ? ((x.nombre || '').trim() || 'Paso ' + (i + 1)) : ''; }

  function pintarMapa(pac) {
    var p = A.panel();
    var grupo = function (g) {
      var k = g[0], items = M[k], esBucle = k === 'ciclo';
      return '<div class="mp-grupo"><h4>' + esc(g[1]) + '</h4><p class="nube-sub">' + esc(g[2]) + '</p>' +
        (items.length ? items.map(function (x, i) {
          var extra = '';
          if (esBucle && items.length > 1) {
            extra = '<p class="nube-meta">→ ' + esc(nombrePaso((i + 1) % items.length)) + ' · ' + esc(MOTIVO_ENLACE[x.enlace || x.motivo || 'sin']) + '</p>';
          } else if (!esBucle) {
            extra = '<label class="nube-meta" for="mp-protege-p-' + i + '">Frena el paso</label> <select id="mp-protege-p-' + i + '">' +
              '<option value="">(ninguno en particular)</option>' +
              M.ciclo.map(function (_, j) { return '<option value="' + j + '"' + (x.paso === j ? ' selected' : '') + '>' + (j + 1) + '. ' + esc(nombrePaso(j)) + '</option>'; }).join('') +
              '</select>';
          }
          return '<div class="mp-item"><div class="mp-cab">' +
            '<input type="text" id="mp-' + k + '-n-' + i + '" maxlength="120" placeholder="Nombre, en sus palabras" value="' + esc(x.nombre) + '">' +
            (esBucle ? '' :
              '<button type="button" class="nube-btn mini sec" data-mp="sube" data-k="' + k + '" data-i="' + i + '" title="Subir"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
              '<button type="button" class="nube-btn mini sec" data-mp="baja" data-k="' + k + '" data-i="' + i + '" title="Bajar"' + (i === items.length - 1 ? ' disabled' : '') + '>↓</button>' +
              '<button type="button" class="nube-btn mini sec" data-mp="quita" data-k="' + k + '" data-i="' + i + '" title="Quitar">✕</button>') + '</div>' +
            '<textarea id="mp-' + k + '-d-' + i + '" rows="2" maxlength="1000" placeholder="Descripción corta, en segunda persona">' + esc(x.descripcion) + '</textarea>' + extra + '</div>';
        }).join('') : '<p class="nube-sub"><em>' + (esBucle ? 'Sin bucle principal' : 'Nada frena este bucle en el Mapa (sin contar hipótesis). Puedes agregar algo a mano.') + '</em></p>') +
        (!esBucle && items.length < 8 ? '<button type="button" class="nube-btn mini sec" data-mp="agrega" data-k="' + k + '">＋ Agregar</button>' : '') + '</div>';
    };
    p.innerHTML = '<div class="nube-panel-card"><h3>Compartir el mapa con ' + esc(pac.nombre) + '</h3>' +
      '<p class="nube-sub">Partimos de tu ARF. Se comparte <strong>solo su bucle principal y lo que lo frena</strong>, en sus palabras: ni la red completa ni tus hipótesis.</p>' +
      '<div class="nube-barra" style="justify-content:flex-start"><button type="button" class="nube-btn mini" id="mp-ia">✨ Redactar con palabras sencillas</button>' +
      '<button type="button" class="nube-btn mini sec" id="mp-prev">Vista previa</button></div>' +
      '<details class="enviar-priv"><summary>Opciones de la IA y privacidad</summary>' +
      '<p class="nube-sub">A la IA viaja la etiqueta, la descripción y la función de cada nodo, con el nombre del paciente cambiado por su código. Agrega abajo otros nombres que aparezcan.</p>' +
      '<label for="mp-ocultar">Otros nombres a ocultar (coma)</label><input type="text" id="mp-ocultar" placeholder="Ej.: Teresa, Lucho">' +
      '<label class="nube-chk"><input type="checkbox" id="mp-frases"> Usar frases de la última sesión para sus palabras (más lento)</label></details>' +
      GRUPOS.map(grupo).join('') +
      '<label for="mp-nota">Unas palabras tuyas para el paciente (opcional)</label>' +
      '<textarea id="mp-nota" rows="2" maxlength="1000" placeholder="Ej.: Lo armamos juntos hoy. Mira cómo se repite tu bucle y qué lo frena."></textarea>' +
      '<div id="mp-vista" style="display:none"></div>' +
      '<div id="nube-msg" class="nube-msg" role="alert"></div>' +
      '<div class="nube-barra"><button class="nube-btn mini" id="mp-compartir">Compartir con el paciente</button><button class="nube-btn mini sec" id="nube-x">Cancelar</button></div></div>';
    A.mostrarPanel(false);
    $('mp-nota').value = M.nota || '';
    $('nube-x').onclick = function () { A.ocultarPanel(); };
    p.querySelectorAll('[data-mp]').forEach(function (b) {
      b.onclick = function () {
        leerMapaDom();
        var k = b.dataset.k, i = Number(b.dataset.i), l = M[k], a = b.dataset.mp;
        if (a === 'agrega') l.push({ nodoLocal: null, nombre: '', descripcion: '', ficha: null, paso: null });
        else if (a === 'quita') l.splice(i, 1);
        else if (a === 'sube' && i > 0) { var t = l[i - 1]; l[i - 1] = l[i]; l[i] = t; }
        else if (a === 'baja' && i < l.length - 1) { var u = l[i + 1]; l[i + 1] = l[i]; l[i] = u; }
        var ocultar = $('mp-ocultar').value, fr = $('mp-frases').checked;
        pintarMapa(pac); $('mp-ocultar').value = ocultar; $('mp-frases').checked = fr;
      };
    });
    $('mp-prev').onclick = function () { leerMapaDom(); vistaMapa(); };
    $('mp-ia').onclick = function () { redactarMapa(pac, this); };
    $('mp-compartir').onclick = function () { compartirMapa(pac, this); };
  }

  function vistaMapa() {
    var v = $('mp-vista'); v.style.display = '';
    var n = M.ciclo.length;
    var bucle = '<h4>Tu bucle</h4><ol>' + M.ciclo.map(function (x, i) {
      var fl = n > 1 && x.enlace ? '<br><span class="nube-meta">' + (x.enlace === 'frena' ? '⇣ frena ' : '↓ lleva a ') + esc(nombrePaso((i + 1) % n)) + '</span>' : '';
      return '<li><strong>' + esc(x.nombre) + '</strong>' + (x.descripcion ? '<br><span class="nube-meta">' + esc(x.descripcion) + '</span>' : '') + fl + '</li>';
    }).join('') + '</ol><p class="nube-meta">↺ y vuelve a empezar</p>';
    var fr = M.protege.filter(function (x) { return (x.nombre || '').trim(); });
    var frenos = fr.length ? '<h4>Lo que frena tu bucle</h4><ul>' + fr.map(function (x) {
      return '<li><strong>' + esc(x.nombre) + '</strong>' + (x.paso != null && M.ciclo[x.paso] ? ' <span class="nube-meta">⇢ frena «' + esc(nombrePaso(x.paso)) + '»</span>' : '') +
        (x.descripcion ? '<br><span class="nube-meta">' + esc(x.descripcion) + '</span>' : '') + '</li>';
    }).join('') + '</ul>' : '';
    v.innerHTML = '<div class="enviar-firmado"><p class="enviar-preg">Así lo verá el paciente</p>' + (M.nota ? '<p><em>' + esc(M.nota) + '</em></p>' : '') + bucle + frenos + '</div>';
  }

  function mapaAbrirNuevo(pac) { M = mapaDesdeArf(); pintarMapa(pac); }

  async function abrirMapa(pac) {
    var tieneArf = typeof state !== 'undefined' && (state.nodes || []).length;
    if (!tieneArf) return alert('Este caso todavía no tiene red (ARF). Arma la red antes de compartir un mapa.');
    if (!((state.mainCycle || []).length)) return alert('Primero elige el bucle principal en el Mapa (Mapa → Elegir bucle). Es lo que se comparte con el paciente.');
    mapaAbrirNuevo(pac);
  }

  function parsearMapa(t) {
    var limpio = String(t || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    var ini = limpio.indexOf('{'), fin = limpio.lastIndexOf('}');
    return JSON.parse(ini >= 0 && fin > ini ? limpio.slice(ini, fin + 1) : limpio);
  }

  async function redactarMapa(pac, btn) {
    leerMapaDom(); A.mensaje('', '');
    if (typeof callClaudeAPI !== 'function') return A.mensaje('error', 'La IA no está disponible en esta pantalla.');
    var carga = {};
    GRUPOS.forEach(function (g) {
      carga[g[0]] = M[g[0]].map(function (x) { return x.ficha ? { etiqueta: x.ficha.etiqueta, descripcion: x.ficha.descripcion, funcion: x.ficha.funcion } : { etiqueta: x.nombre, descripcion: x.descripcion }; });
    });
    var contenido = JSON.stringify(carga, null, 1);
    if ($('mp-frases').checked) {
      var ss = state.sessions || [], conNotas = ss.filter(function (x) { return (x.notes || '').trim(); });
      var u = conNotas[conNotas.length - 1];
      if (u) contenido += '\n\nFrases de la persona en su última sesión (para usar sus palabras):\n' + String(u.notes).trim().slice(-10000);
    }
    A.ocupado(btn, true, 'Redactando…');
    try {
      var extras = ($('mp-ocultar').value || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      var txt = await callClaudeAPI({ system: SISTEMA_MAPA, max_tokens: 3000, model: 'claude-haiku-4-5', mascara: crearMascara(extras), messages: [{ role: 'user', content: contenido }] });
      var j = parsearMapa(txt);
      GRUPOS.forEach(function (g) {
        var k = g[0], nuevos = Array.isArray(j[k]) ? j[k] : [];
        M[k].forEach(function (x, i) {
          if (nuevos[i] && String(nuevos[i].nombre || '').trim()) { x.nombre = String(nuevos[i].nombre).trim().slice(0, 120); x.descripcion = String(nuevos[i].descripcion || '').trim().slice(0, 1000); }
        });
      });
      var ocultar = $('mp-ocultar').value, fr = $('mp-frases').checked;
      pintarMapa(pac); $('mp-ocultar').value = ocultar; $('mp-frases').checked = fr;
      A.mensaje('info', 'Redactado por IA. Léelo con calma y ajusta cada frase: es lo que verá el paciente.');
    } catch (e) { A.ocupado(btn, false); A.mensaje('error', (e && e.message) || A.traducirError(e)); }
  }

  async function compartirMapa(pac, btn) {
    leerMapaDom(); A.mensaje('', '');
    var cont = {}, aviso = '';
    // Los pasos del bucle no se filtran: cada flecha apunta al paso siguiente.
    if (!M.ciclo.length) return A.mensaje('error', 'Falta el bucle principal: elígelo en el Mapa.');
    if (M.ciclo.some(function (x) { return !(x.nombre || '').trim(); })) return A.mensaje('error', 'Cada paso del bucle necesita un nombre.');
    cont.ciclo = M.ciclo;
    cont.protege = M.protege.filter(function (x) { return (x.nombre || '').trim(); });
    if (cont.ciclo.length > 6) aviso = '\n\nOjo: un bucle de más de 6 pasos puede ser difícil de leer.';
    if (!confirm('Vas a compartir este mapa con ' + pac.nombre + '.\n\nSe verá como una foto fija en su app: no se puede editar (si cambia, compartes uno nuevo) y le llegará un aviso por correo. Podrás retirarlo después.' + aviso + '\n\n¿Compartir?')) return;
    A.ocupado(btn, true, 'Compartiendo…');
    try {
      var S = A.S, cli = A.cliente(), locales = [];
      GRUPOS.forEach(function (g) { cont[g[0]].forEach(function (x) { if (x.nodoLocal != null && locales.indexOf(x.nodoLocal) < 0) locales.push(x.nodoLocal); }); });
      var ids = {};
      if (locales.length) {
        if (state.dirty && !(await A.guardar({ manual: true }))) throw new Error('No pude guardar el caso antes de ligar los nodos. Espera el ✓ Guardado e inténtalo de nuevo.');
        var nd = await cli.from('nodos').select('id,id_local').eq('caso_id', S.caso.id).in('id_local', locales);
        if (nd.error) throw nd.error;
        (nd.data || []).forEach(function (n) { ids[n.id_local] = n.id; });
      }
      var contenido = { version: 2 };
      GRUPOS.forEach(function (g) {
        contenido[g[0]] = cont[g[0]].map(function (x) {
          var o = { nombre: x.nombre.trim().slice(0, 120), descripcion: (x.descripcion || '').trim().slice(0, 1000) };
          if (x.nodoLocal != null && ids[x.nodoLocal]) o.nodo_id = ids[x.nodoLocal];
          if (g[0] === 'ciclo') o.enlace = cont.ciclo.length > 1 && (x.enlace === 'frena' || x.enlace === 'normal') ? x.enlace : null;
          else o.paso = (x.paso != null && x.paso >= 0 && x.paso < cont.ciclo.length) ? x.paso : null;
          return o;
        });
      });
      var ins = await cli.from('mapas_compartidos').insert({ paciente_id: pac.id, caso_id: S.caso.id, contenido: contenido, nota: (M.nota || '').trim() || null });
      if (ins.error) throw ins.error;
      A.ocultarPanel(); A.aviso('Mapa compartido ✓ El paciente lo verá al abrir la app'); abrir();
    } catch (e) { A.ocupado(btn, false); A.mensaje('error', (e && e.message && !e.code) ? e.message : A.traducirError(e)); }
  }

  // ── Evaluar por enlace o en consulta (db/47, 14 dic 2026) ─────────────────
  // Se genera un enlace de un solo uso para un paciente: vence a los 30
  // minutos (90 si es en consulta) y sirve aunque no tenga la app. Lo que
  // responde llega como tarea entregada (mismo puntaje y alerta que en la app)
  // y, mientras este panel espera, RUMBO, MAPA y GPS se pasan solos al caso.

  var EVALS = [
    { id: 'rumbo', claves: ['rumbo'], titulo: 'RUMBO', nota: '18 frases · unos 5 minutos' },
    { id: 'mapa', claves: MAPA_PARTES, titulo: 'Batería MAPA', nota: '4 cuestionarios, 46 frases · 10 a 15 minutos' },
    { id: 'gps', claves: ['gps'], titulo: 'GPS', nota: '' },
    { id: 'phq9', claves: ['phq9'], titulo: 'PHQ-9 · ánimo' },
    { id: 'gad7', claves: ['gad7'], titulo: 'GAD-7 · ansiedad' },
    { id: 'aaq2', claves: ['aaq2'], titulo: 'AAQ-II · evitación experiencial' },
    { id: 'dass21', claves: ['dass21'], titulo: 'DASS-21' },
    { id: 'pcl5', claves: ['pcl5'], titulo: 'PCL-5 · trauma' },
    { id: 'swls', claves: ['swls'], titulo: 'SWLS · satisfacción con la vida' },
    { id: 'rosenberg', claves: ['rosenberg'], titulo: 'Rosenberg · autoestima' },
    { id: 'scs', claves: ['scs'], titulo: 'SCS · autocompasión' },
  ];
  var espera = null;   // { id, caso, timer, pasados:{}, gpsSesion }

  function urlEvaluar() {
    var u = (window.DAFNE_CONFIG || {}).urlPaciente || '';
    return u ? u.replace(/\/?$/, '/') + 'evaluar.html' : '';
  }
  function sesionGPS() {
    try { return typeof currentSession === 'function' ? currentSession() : null; } catch (e) { return null; }
  }
  // WhatsApp: si la ficha tiene teléfono, el chat se abre con esa persona.
  function telefonoWA() {
    var t = String((typeof state !== 'undefined' && state.patient && (state.patient.telefono || state.patient.celular)) || '').replace(/\D/g, '');
    if (/^09\d{8}$/.test(t)) return '593' + t.slice(1);
    if (/^5939\d{8}$/.test(t)) return t;
    return '';
  }

  function abrirEnlace(pre) {
    var S = A.S;
    if (!S.caso) return A.aviso('Abre el caso del paciente desde Mis pacientes: el enlace necesita que el caso esté en la base.');
    if (!urlEvaluar()) return A.aviso('Falta urlPaciente en dafne-config.js: no sé a qué dirección apuntar el enlace.');
    if (espera && espera.caso === S.caso.id) return pintarEspera();
    var ses = sesionGPS();
    var elegidos = Array.isArray(pre) ? pre : (pre ? [pre] : []);
    var p = A.panel();
    p.innerHTML = '<div class="nube-panel-card"><h3>Evaluar a ' + esc(S.caso.nombre || 'tu paciente') + '</h3>' +
      '<p class="nube-sub">Elige qué va a responder. Puede hacerlo en tu teléfono o tablet, ahora en consulta, o en el suyo con un enlace por WhatsApp. No necesita la app ni contraseña.</p>' +
      '<div class="enlace-opciones">' + EVALS.map(function (e) {
        var nota = e.id === 'gps' ? (ses ? 'Sesión ' + (state.currentSessionIdx + 1) + (ses.date ? ' · ' + ses.date : '') : 'Abre una sesión en Notas') : (e.nota || '');
        return '<label class="enlace-op"><input type="checkbox" value="' + e.id + '"' + (elegidos.indexOf(e.id) >= 0 ? ' checked' : '') +
          (e.id === 'gps' && !ses ? ' disabled' : '') + '><span><strong>' + esc(e.titulo) + '</strong>' +
          (nota ? '<small>' + esc(nota) + '</small>' : '') + '</span></label>';
      }).join('') + '</div>' +
      '<div class="nube-msg error" id="enlace-error" style="display:none"></div>' +
      '<div class="nube-barra"><span>' +
      '<button class="nube-btn mini" id="enlace-consulta">🖥 Responder aquí, en consulta</button> ' +
      '<button class="nube-btn mini" id="enlace-wa">📲 Enviar enlace</button></span>' +
      '<button class="nube-btn mini sec" id="nube-x">Cerrar</button></div></div>';
    A.mostrarPanel(true);
    $('nube-x').onclick = function () { A.ocultarPanel(); };
    $('enlace-consulta').onclick = function () { crearEnlace('consulta', this); };
    $('enlace-wa').onclick = function () { crearEnlace('enlace', this); };
  }

  async function crearEnlace(canal, btn) {
    var S = A.S, caso = S.caso;
    var ids = [].slice.call(document.querySelectorAll('.enlace-op input:checked')).map(function (x) { return x.value; });
    var err = $('enlace-error');
    if (!ids.length) { err.textContent = 'Marca al menos una evaluación.'; err.style.display = 'block'; return; }
    var claves = [];
    EVALS.forEach(function (e) { if (ids.indexOf(e.id) >= 0) claves = claves.concat(e.claves); });
    // En consulta la página se abre en otra pestaña. Se abre ya (el navegador
    // bloquea las ventanas que no nacen de un clic) y luego se le da la dirección.
    var ventana = canal === 'consulta' ? window.open('', '_blank') : null;
    A.ocupado(btn, true, 'Generando…');
    try {
      var ses = ids.indexOf('gps') >= 0 ? sesionGPS() : null;
      if (ses && state.dirty && !(await A.guardar({ manual: true }))) throw new Error('No pude guardar el caso antes de crear el GPS. Espera el ✓ Guardado e inténtalo de nuevo.');
      var r = await A.cliente().rpc('crear_enlace_evaluacion', {
        p_paciente: caso.pacienteId, p_claves: claves, p_caso: caso.id,
        p_sesion_local: ses ? ses.id : null, p_canal: canal,
      });
      if (r.error) throw r.error;
      var enlace = urlEvaluar() + '#e=' + r.data.token;
      var titulos = EVALS.filter(function (e) { return ids.indexOf(e.id) >= 0; }).map(function (e) { return e.titulo; });
      espera = { id: r.data.id, caso: caso.id, canal: canal, enlace: enlace, titulos: titulos, expira: r.data.expira_en,
                 pasados: {}, gpsSesion: ses ? ses.id : null, estado: null, timer: null };
      if (ventana) { try { ventana.opener = null; ventana.location.href = enlace; } catch (e) {} }
      pintarEspera();
      vigilar();
    } catch (e) {
      if (ventana) ventana.close();
      A.ocupado(btn, false);
      err.textContent = (e && e.message && !e.code) ? e.message : A.traducirError(e); err.style.display = 'block';
    }
  }

  function mensajeWA() {
    var nombre = String((A.S.caso && A.S.caso.nombre) || '').trim().split(/\s+/)[0] || '';
    return 'Hola' + (nombre ? ' ' + nombre : '') + '. Te envío el enlace para responder ' + espera.titulos.join(', ') +
      '. Es personal, no necesitas la app y vence en 30 minutos: ' + espera.enlace;
  }

  function pintarEspera() {
    var e = espera; if (!e) return;
    var p = A.panel();
    var tel = telefonoWA();
    var wa = 'https://wa.me/' + tel + '?text=' + encodeURIComponent(mensajeWA());
    p.innerHTML = '<div class="nube-panel-card"><h3>' + (e.canal === 'consulta' ? 'Evaluación en consulta' : 'Enlace listo') + '</h3>' +
      (e.canal === 'consulta'
        ? '<p class="nube-sub">Se abrió en otra pestaña. Entrégale el teléfono o la tablet. Si no se abrió, usa el botón.</p>' +
          '<div class="nube-barra" style="justify-content:flex-start"><a class="nube-btn mini" href="' + esc(e.enlace) + '" target="_blank" rel="noopener">Abrir la evaluación</a></div>'
        : '<p class="nube-sub">Un solo uso. Vence en 30 minutos; cuando lo abra, tiene una hora para terminar.</p>' +
          '<input type="text" id="enlace-url" readonly value="' + esc(e.enlace) + '" onfocus="this.select()">' +
          '<div class="nube-barra" style="justify-content:flex-start"><a class="nube-btn mini" href="' + esc(wa) + '" target="_blank" rel="noopener">WhatsApp' + (tel ? '' : ' (eliges el chat)') + '</a> ' +
          '<button class="nube-btn mini sec" id="enlace-copiar">Copiar enlace</button></div>') +
      '<div class="enlace-espera" id="enlace-estado">' + htmlEstado() + '</div>' +
      '<div class="nube-barra"><button class="nube-btn mini sec" id="enlace-cancelar">Cancelar el enlace</button>' +
      '<button class="nube-btn mini sec" id="nube-x">Cerrar (sigo esperando)</button></div></div>';
    A.mostrarPanel(true);
    $('nube-x').onclick = function () { A.ocultarPanel(); };
    if ($('enlace-copiar')) $('enlace-copiar').onclick = function () {
      var b = this;
      (navigator.clipboard ? navigator.clipboard.writeText(e.enlace) : Promise.reject()).then(function () { b.textContent = 'Copiado ✓'; })
        .catch(function () { $('enlace-url').select(); try { document.execCommand('copy'); b.textContent = 'Copiado ✓'; } catch (x) {} });
    };
    $('enlace-cancelar').onclick = async function () {
      if (!confirm('¿Cancelar este enlace? Lo que no haya respondido se retira.')) return;
      var r = await A.cliente().rpc('cancelar_enlace_evaluacion', { p_enlace: e.id });
      if (r.error) return alert('No se pudo cancelar: ' + A.traducirError(r.error));
      terminarEspera('Enlace cancelado.');
    };
  }

  var ETIQ = { rumbo: 'RUMBO', mapa_mpfi24: 'MAPA 1 · flexibilidad', mapa_cfq7: 'MAPA 2 · fusión', mapa_vq: 'MAPA 3 · valores', mapa_who5: 'MAPA 4 · bienestar' };
  function htmlEstado() {
    var e = espera; if (!e) return '';
    if (!e.estado) return '<p class="nube-sub">Esperando a que lo abra…</p>';
    var filas = e.estado.tareas.map(function (t) {
      var c = t.material && t.material.clave;
      var ok = t.estado === 'entregada' || t.estado === 'revisada';
      return '<li class="' + (ok ? 'ok' : '') + '">' + (ok ? '✓ ' : '· ') + esc(ETIQ[c] || (t.material && t.material.titulo) || c) +
        (ok && t.respuesta && t.respuesta.puntaje != null && !ETIQ[c] ? ' · puntaje ' + t.respuesta.puntaje : '') + '</li>';
    });
    if (e.gpsSesion != null) filas.push('<li class="' + (e.estado.gps ? 'ok' : '') + '">' + (e.estado.gps ? '✓ ' : '· ') + 'GPS</li>');
    var cab = e.estado.fin ? '<p><strong>Listo.</strong> ' + (e.estado.pasado ? 'Ya está en el caso: míralo en Evaluar.' : 'Lo ves en Enviar → Tareas, con su puntaje.') + '</p>'
      : (e.estado.abierto ? '<p class="nube-sub">Lo abrió y está respondiendo…</p>' : '<p class="nube-sub">Esperando a que lo abra…</p>');
    return cab + '<ul class="enlace-lista">' + filas.join('') + '</ul>';
  }

  function terminarEspera(msg) {
    if (espera && espera.timer) clearTimeout(espera.timer);
    espera = null;
    A.ocultarPanel();
    if (msg) A.aviso(msg);
  }

  // Cada 4 s: ¿qué entregó? RUMBO, MAPA y GPS pasan al caso en cuanto llegan.
  async function vigilar() {
    var e = espera; if (!e) return;
    if (!A.S.caso || A.S.caso.id !== e.caso) { espera = null; return; }   // se cambió de caso
    try {
      var cli = A.cliente();
      var en = await cli.from('enlaces_evaluacion').select('tareas,sesion_id,consentido_en,terminado_en,cancelado_en,expira_en').eq('id', e.id).single();
      if (en.error) throw en.error;
      var todas = await cargarTareas(A.S.caso.pacienteId);
      var mias = todas.filter(function (t) { return (en.data.tareas || []).indexOf(t.id) >= 0; });
      var gps = null;
      if (en.data.sesion_id) {
        var sg = await cli.from('sesiones').select('gps_escuchado,gps_importante,gps_relacion,gps_avance,gps_llevo,gps_semana').eq('id', en.data.sesion_id).single();
        if (!sg.error && sg.data.gps_escuchado != null) gps = sg.data;
      }
      if (espera !== e) return;
      var pasado = e.estado && e.estado.pasado;
      // RUMBO
      mias.forEach(function (t) {
        var c = t.material && t.material.clave;
        if (c === 'rumbo' && t.respuesta && t.respuesta.entregada_en && !e.pasados[t.id]) {
          e.pasados[t.id] = true; if (pasarAlCaso(t, todas, true)) pasado = true;
        }
      });
      // MAPA: cuando estén las cuatro partes de este enlace
      var partes = mias.filter(function (t) { return MAPA_PARTES.indexOf(t.material && t.material.clave) >= 0; });
      if (partes.length === 4 && partes.every(function (t) { return t.respuesta && t.respuesta.entregada_en; }) && !e.pasados.mapa) {
        e.pasados.mapa = true; if (pasarAlCaso(partes[0], mias, true)) pasado = true;
      }
      // GPS a la sesión de Dafne
      if (gps && !e.pasados.gps) {
        e.pasados.gps = true;
        var s = (state.sessions || []).filter(function (x) { return x.id === e.gpsSesion; })[0];
        if (s) {
          s.gps = { escuchado: gps.gps_escuchado, importante: gps.gps_importante, relacion: gps.gps_relacion, avance: gps.gps_avance,
                    llevo: gps.gps_llevo || '', semana: gps.gps_semana || '' };
          refrescarEvaluaciones(); pasado = true;
        }
      }
      var fin = !!en.data.terminado_en;
      e.estado = { tareas: mias, gps: !!gps, abierto: !!en.data.consentido_en || mias.some(function (t) { return t.estado !== 'pendiente'; }) || !!gps,
                   fin: fin, pasado: pasado };
      var box = $('enlace-estado'); if (box) box.innerHTML = htmlEstado();
      if (fin) { if (!box) A.aviso('La evaluación por enlace llegó ✓'); espera = null; return; }
      if (en.data.cancelado_en) { espera = null; return; }
      if (new Date(en.data.expira_en) < new Date()) {
        if (box) box.innerHTML = htmlEstado() + '<p class="nube-sub"><strong>El enlace venció.</strong> Lo que respondió ya está guardado; si falta algo, genera otro.</p>';
        espera = null; return;
      }
    } catch (err) {
      if (A.esSesion(err)) { espera = null; return A.sesionPerdida('Tu sesión venció.'); }
      // un fallo de red no corta la espera
    }
    if (espera === e) e.timer = setTimeout(vigilar, 4000);
  }

  window.Enviar = { enlace: abrirEnlace, abrir: abrir, parteFirmado: parteFirmado, _legible: legible, _borrador: borradorDeKernel, _parsear: parsearResumen };
})();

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
  var TIPOS = { hoja: 'Hoja de trabajo', lectura: 'Lectura', registro: 'Registro' };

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
              'material:materiales(id,titulo,tipo,campos),respuesta:tarea_respuestas(respuestas,entregada_en)')
      .eq('paciente_id', pid).order('asignada_en', { ascending: false });
    if (r.error) throw r.error;
    return (r.data || []).map(function (t) {
      var resp = Array.isArray(t.respuesta) ? t.respuesta[0] : t.respuesta;
      return Object.assign({}, t, { respuesta: resp || null });
    });
  }

  function estadoApp(p) {
    if (p.app) return '<span class="nube-etiqueta ok">app activada</span>' +
      (p.consiente ? '' : '<span class="nube-etiqueta aviso">sin consentimiento vigente: no podrá guardar tareas</span>');
    if (p.invitacion === 'pendiente') return '<span class="nube-etiqueta aviso">invitación pendiente: aún no entra a la app</span>';
    if (p.invitacion === 'vencida') return '<span class="nube-etiqueta aviso">invitación vencida</span>';
    return '<span class="nube-etiqueta aviso">todavía no tiene la app</span>';
  }

  function filaTarea(t) {
    var est = ESTADOS[t.estado] || [t.estado, ''];
    var m = t.material || {};
    var meta = (TIPOS[m.tipo] || '') + (t.vence ? ' · para el ' + A.fechaDia(t.vence) : '') +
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

      '<section class="enviar-seccion"><h3>Resumen de sesión y acuerdos</h3>' +
      '<p class="enviar-sub">Próximo paso: transcribir la sesión, redactar el resumen con IA, revisarlo y firmarlo para que el paciente lo reciba junto con sus acuerdos. Mientras tanto, la transcripción y el análisis siguen en Progreso → Notas de sesión.</p></section>' +

      '<section class="enviar-seccion"><h3>Evaluaciones</h3>' +
      '<p class="enviar-sub">Próximo paso: elegir un instrumento (RUMBO, MAPA, PHQ-9, GAD-7…), enviarlo y ver el resultado graficado en Progreso → Evaluaciones. Hoy el paciente solo responde el GPS, después de recibir su resumen.</p></section>';

    if ($('enviar-invitar')) $('enviar-invitar').onclick = function () { A.invitar(pac); };
    $('enviar-asignar').onclick = function () { asignar(pac); };
    cont.querySelectorAll('[data-leer]').forEach(function (b) { b.onclick = function () { leer(tareas.filter(function (t) { return t.id === b.dataset.leer; })[0]); }; });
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

  function leer(t) {
    var p = A.panel();
    var campos = (t.material && t.material.campos) || [];
    var r = (t.respuesta && t.respuesta.respuestas) || {};
    var cuerpo = campos.filter(function (c) { return c.tipo !== 'pausa'; }).map(function (c) {
      var txt = legible(c, r[c.clave]);
      return '<div class="enviar-resp"><div class="enviar-preg">' + esc(c.pregunta) + '</div>' +
        '<div class="enviar-txt">' + (txt ? esc(txt).replace(/\n/g, '<br>') : '<em>sin responder</em>') + '</div></div>';
    }).join('');
    p.innerHTML = '<div class="nube-panel-card"><h3>' + esc(t.material.titulo) + '</h3>' +
      '<p class="nube-sub">Entregada el ' + esc(A.fechaCorta(t.entregada_en)) + (t.estado === 'revisada' ? ' · ya la marcaste como revisada' : '') + '</p>' +
      '<div class="nube-lista">' + (cuerpo || '<div class="nube-vacio">No hay respuestas.</div>') + '</div>' +
      '<div class="nube-barra">' + (t.estado === 'entregada' ? '<button class="nube-btn mini" id="enviar-revisada">Marcar como revisada</button>' : '<span></span>') +
      '<button class="nube-btn mini sec" id="nube-x">Cerrar</button></div></div>';
    A.mostrarPanel(true);
    $('nube-x').onclick = function () { A.ocultarPanel(); };
    if ($('enviar-revisada')) $('enviar-revisada').onclick = async function () {
      var rr = await A.cliente().from('tareas').update({ estado: 'revisada' }).eq('id', t.id);
      if (rr.error) return alert('No se pudo marcar: ' + A.traducirError(rr.error));
      A.ocultarPanel(); abrir();
    };
  }

  // ── Asignar una tarea ─────────────────────────────────────────────────────

  async function materiales() {
    if (cache.materiales) return cache.materiales;
    var r = await A.cliente().from('materiales').select('id,clave,creado_por,tipo,titulo,enfoque,intro').eq('activo', true).order('titulo');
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

    function listaMateriales(esMio) {
      var items = lista.filter(function (m) { return esMio ? m.creado_por === yo : !m.creado_por; });
      if (!items.length) return '<div class="nube-vacio">' + (esMio ? 'Todavía no tienes materiales propios. Al enviar una guía desde un kernel se guarda aquí.' : 'El catálogo está vacío.') + '</div>';
      return '<div class="nube-lista enviar-mats">' + items.map(function (m) {
        return '<label class="enviar-mat"><input type="radio" name="enviar-mat" value="' + esc(m.id) + '"><span><strong>' + esc(m.titulo) + '</strong>' +
          '<span class="nube-meta"> ' + esc(TIPOS[m.tipo] || m.tipo) + (m.enfoque ? ' · ' + esc(m.enfoque) : '') + '</span>' +
          (m.intro ? '<span class="nube-meta" style="display:block">' + esc(String(m.intro).slice(0, 140)) + (m.intro.length > 140 ? '…' : '') + '</span>' : '') + '</span></label>';
      }).join('') + '</div>';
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
        f.innerHTML = listaMateriales(st.fuente === 'mios');
        f.querySelectorAll('input[name=enviar-mat]').forEach(function (r) {
          r.onchange = function () { st.materialId = r.value; $('enviar-detalles').style.display = ''; $('enviar-enviar').disabled = false; };
        });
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
        var t = await cli.from('tareas').insert({
          paciente_id: S.caso.pacienteId, material_id: materialId, nodo_id: nodoId,
          instrucciones: instr || null, vence: $('enviar-vence').value || null,
        });
        if (t.error) throw t.error;
        A.ocultarPanel(); A.aviso('Tarea enviada ✓'); abrir();
      } catch (e) {
        A.ocupado(btn, false);
        A.mensaje('error', e && e.message && !e.code ? e.message : A.traducirError(e));
      }
    };
  }

  window.Enviar = { abrir: abrir, _legible: legible, _borrador: borradorDeKernel };
})();

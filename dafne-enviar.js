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

      htmlResumen() +

      '<section class="enviar-seccion"><h3>Evaluaciones</h3>' +
      '<p class="enviar-sub">Próximo paso: elegir un instrumento (RUMBO, MAPA, PHQ-9, GAD-7…), enviarlo y ver el resultado graficado en Progreso → Evaluaciones. Hoy el paciente solo responde el GPS, después de recibir su resumen.</p></section>';

    enlazarResumen(pac);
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
      '<p class="enviar-sub">La IA lee la transcripción de esta sesión (la de Progreso → Notas de sesión) y propone el resumen y los acuerdos. ' +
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
      if (notas.length < 200) return mensajeParte('error', 'Esta sesión tiene muy poco texto. Pega la transcripción en Progreso → Notas de sesión.');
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

  window.Enviar = { abrir: abrir, parteFirmado: parteFirmado, _legible: legible, _borrador: borradorDeKernel, _parsear: parsearResumen };
})();

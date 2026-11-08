// Tareas entre sesiones: las hojas que asigna el terapeuta (db/13_tareas.sql).
//
// El paciente las hace una pregunta por pantalla, con el mismo motor que el
// diario (formulario.js). Mientras la hace es un BORRADOR que se guarda en el
// servidor (puede seguir en otro momento o en otro teléfono) y que el
// terapeuta no ve. Antes de entregar, la revisa entera: sabe exactamente qué va
// a leer su terapeuta. Entregada, no se edita.
//
// Se crea con las utilidades de app.js, igual que el diario:
//   const tareas = crearTareas({ sb, pintar, ... });

import { crearFormulario } from './formulario.js';
import { nivelDeRiesgo, RIESGO } from './riesgo.js';
import { progreso } from './ui.js';
import { RECURSOS } from './recursos.js';

// Una tarea puede ser un RECURSO de la app (7 nov, contrato con Dafne-terapeuta,
// db/37+): material.tipo === 'recurso' y material.recurso = la clave de RECURSOS.
// El paciente lo abre desde la tarea, vuelve, y responde la hoja de reflexión
// (`campos`) como cualquier tarea. Si la clave ya no existe, es una hoja normal.

export function crearTareas(ctx) {
  const {
    sb, pintar, esc, cabecera, barraCrisis, aviso, ocupado, mensajeDe,
    estado, volverAlInicio, pantallaCrisis, primerNombre, abrirRecurso,
  } = ctx;
  const recursoDe = (t) => (t.material?.tipo === 'recurso' && RECURSOS.find((x) => x.clave === t.material.recurso)) || null;
  const { renderPaso, enlazarPaso, leerPaso, tieneContenido, textoDe, bloqueLectura } = crearFormulario({ esc });

  // Textos largos con párrafos y saltos de línea (una guía, un mensaje del
  // terapeuta). Sin esto, todo se junta en un solo bloque.
  const textoLargo = (texto) => String(texto || '').split(/\n\s*\n/).filter((x) => x.trim())
    .map((x) => `<p>${esc(x.trim()).replace(/\n/g, '<br>')}</p>`).join('');

  async function cargar() {
    const { data, error } = await sb.rpc('mis_tareas');
    if (error) throw error;
    estado.tareas = data || [];
  }
  // Los cuestionarios (PHQ-9, GAD-7) llegan como tareas pero se responden en
  // el chat, con su propio botón (Tests). "Tareas" son las hojas y registros.
  const esCuestionario = (t) => t.material?.tipo === 'cuestionario';
  const pendientes = () => estado.tareas.filter((t) => t.estado === 'pendiente' && !esCuestionario(t));
  const cuestionariosPendientes = () => estado.tareas.filter((t) => t.estado === 'pendiente' && esCuestionario(t));
  const terapeutaDe = (t) => primerNombre(t.terapeuta) || 'tu terapeuta';

  const hoy = () => new Date().toLocaleDateString('en-CA');   // AAAA-MM-DD, hora local
  const diaCorto = (f) => new Date(f + 'T12:00:00').toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric' });
  // Sin regaños: si ya pasó la fecha, se dice sin más y se puede hacer igual.
  const cuando = (t) => {
    if (!t.vence) return '';
    return t.vence < hoy() ? `Era para el ${diaCorto(t.vence)}` : `Para el ${diaCorto(t.vence)}`;
  };
  const estadoTexto = (t) => ({
    pendiente: t.respuestas && Object.keys(t.respuestas).length ? 'Empezada' : 'Sin empezar',
    entregada: 'Entregada',
    revisada: `${terapeutaDe(t)} ya la revisó`,
  }[t.estado] || '');

  // Una fila para listas (inicio, mis tareas, la sesión).
  const fila = (t) => `
    <li><button type="button" class="fila-tarea" data-tarea="${t.id}">
      <strong>${esc(t.material.titulo)}</strong>
      <span class="suave">${esc([cuando(t), estadoTexto(t)].filter(Boolean).join(' · '))}</span>
    </button></li>`;

  function enlazarFilas(volver) {
    document.querySelectorAll('[data-tarea]').forEach((b) => b.addEventListener('click', () => {
      const t = estado.tareas.find((x) => x.id === b.dataset.tarea);
      if (t) abrir(t, volver);
    }));
  }

  function abrir(t, volver = volverAlInicio) {
    return t.estado === 'pendiente' ? pantallaHacer(t, volver) : pantallaVer(t, volver);
  }

  // ── Hacer la tarea ────────────────────────────────────────────────────────

  function pantallaHacer(t, volver) {
    const r = { ...(t.respuestas || {}) };
    const pasos = t.material.campos || [];
    const terapeuta = terapeutaDe(t);
    let pasoActual = -1;

    // Guarda el borrador en el servidor. En silencio: si falla, lo escrito
    // sigue en pantalla y se reintenta en el siguiente paso.
    let guardando = Promise.resolve();
    const guardarBorrador = () => {
      guardando = guardando.then(async () => {
        const { error } = await sb.rpc('guardar_tarea', { p_tarea: t.id, p_respuestas: r, p_entregar: false });
        if (!error) { t.respuestas = { ...r }; t.guardada_en = new Date().toISOString(); }
        return error;
      });
      return guardando;
    };
    const alOcultar = () => {
      if (document.visibilityState !== 'hidden' || !document.getElementById('f-tarea')) return;
      leerPaso(pasos[pasoActual], r);
      guardarBorrador();
    };
    document.addEventListener('visibilitychange', alOcultar);
    const salir = async () => {
      document.removeEventListener('visibilitychange', alOcultar);
      if (tieneContenido(r)) await guardarBorrador();
      volver();
    };

    const mostrar = (i) => {
      pasoActual = i;
      if (i < 0) {
        const empezada = tieneContenido(r);
        const rec = recursoDe(t);
        pintar(`
          ${cabecera('<button class="enlace" id="t-salir" type="button">Volver</button>')}
          <main>
            <p class="etiqueta-pequena">${esc(cuando(t) || 'Tarea')}</p>
            <h1 tabindex="-1">${esc(t.material.titulo)}</h1>
            ${t.instrucciones ? `<section class="tarjeta destacada">
              <p class="etiqueta-pequena">${esc(terapeuta)} te dice</p>
              <div class="cita-terapeuta">${textoLargo(t.instrucciones)}</div></section>` : ''}
            ${t.material.intro ? `<div class="intro-material">${textoLargo(t.material.intro)}</div>` : ''}
            ${rec ? `<section class="tarjeta tarea-recurso">
              <p class="etiqueta-pequena">Primero, practícalo</p>
              <p><strong>${esc(rec.titulo)}</strong></p>
              <p class="suave">${esc(rec.para)}</p>
              <button class="boton secundario" id="t-recurso" type="button">${rec.tipo === 'audio' ? 'Escuchar la meditación' : 'Abrir el recurso'}</button>
              <p class="nota">Después vuelve aquí y responde unas preguntas cortas.</p>
            </section>` : ''}
            <p class="aviso aviso-info">Mientras la haces, es un borrador que solo ves tú. Cuando la entregues, la lee ${esc(terapeuta)}.</p>
            <button class="boton" id="t-empezar" type="button">${empezada ? 'Seguir donde quedé' : rec ? 'Responder las preguntas' : 'Empezar'}</button>
          </main>
          ${barraCrisis}`);
        document.getElementById('t-salir').addEventListener('click', salir);
        document.getElementById('t-empezar').addEventListener('click', () => mostrar(empezada ? primerPasoSinResponder() : 0));
        // Al recurso y de vuelta a esta tarea (con el borrador guardado).
        document.getElementById('t-recurso')?.addEventListener('click', async () => {
          document.removeEventListener('visibilitychange', alOcultar);
          if (tieneContenido(r)) await guardarBorrador();
          abrirRecurso(rec.clave, () => pantallaHacer(t, volver));
        });
        return;
      }
      if (i >= pasos.length) return revisar();

      const paso = pasos[i];
      pintar(`
        ${cabecera('<button class="enlace" id="t-salir" type="button">Salir</button>')}
        <main class="centro">
          ${progreso(i + 1, pasos.length, t.material.titulo)}
          <form id="f-tarea" novalidate>
            ${renderPaso(paso, r[paso.clave])}
            <div data-aviso hidden></div>
            <div class="botones-paso">
              <button class="boton secundario" id="t-atras" type="button">Atrás</button>
              <button class="boton" type="submit">${i === pasos.length - 1 ? 'Revisar' : 'Siguiente'}</button>
            </div>
          </form>
        </main>
        ${barraCrisis}`, paso.tipo === 'texto' ? 'textarea' : undefined);
      enlazarPaso(paso);
      document.getElementById('t-salir').addEventListener('click', () => { leerPaso(paso, r); salir(); });
      document.getElementById('t-atras').addEventListener('click', () => { leerPaso(paso, r); mostrar(i - 1); });
      document.getElementById('f-tarea').addEventListener('submit', (e) => {
        e.preventDefault();
        leerPaso(paso, r);
        if (tieneContenido(r)) guardarBorrador();
        mostrar(i + 1);
      });
    };

    // Al volver a una tarea empezada, se sigue en la primera pregunta vacía;
    // en un registro, en el registro: se vuelve a él cada día a agregar.
    const primerPasoSinResponder = () => {
      const registro = pasos.findIndex((p) => p.tipo === 'filas');
      if (registro >= 0) return registro;
      const k = pasos.findIndex((p) => p.tipo !== 'pausa' && !tieneContenido({ x: r[p.clave] }));
      return k < 0 ? pasos.length : k;
    };

    // Antes de entregar, todo junto: exactamente lo que va a leer el terapeuta.
    function revisar() {
      const escrito = pasos.map((p) => bloqueLectura(p, r[p.clave])).join('');
      pintar(`
        ${cabecera('<button class="enlace" id="t-salir" type="button">Salir</button>')}
        <main>
          <h1 tabindex="-1">Revisa antes de entregar</h1>
          <p class="suave">Esto es lo que va a leer ${esc(terapeuta)}.</p>
          <section class="tarjeta resumen">${escrito || '<p class="suave">Todavía no escribiste nada.</p>'}</section>
          <div data-aviso hidden></div>
          <button class="boton" id="t-entregar" type="button" ${escrito ? '' : 'disabled'}>Entregar a ${esc(terapeuta)}</button>
          <button class="boton secundario" id="t-editar" type="button">Cambiar algo</button>
          <button class="enlace" id="t-despues" type="button">Guardar y terminar después</button>
        </main>
        ${barraCrisis}`);
      document.getElementById('t-salir').addEventListener('click', salir);
      document.getElementById('t-despues').addEventListener('click', salir);
      document.getElementById('t-editar').addEventListener('click', () => mostrar(0));
      document.getElementById('t-entregar').addEventListener('click', async (e) => {
        const boton = e.currentTarget; ocupado(boton, true); aviso('');
        await guardando;
        const { error } = await sb.rpc('guardar_tarea', { p_tarea: t.id, p_respuestas: r, p_entregar: true });
        if (error) { ocupado(boton, false); return aviso(mensajeDe(error)); }
        document.removeEventListener('visibilitychange', alOcultar);
        Object.assign(t, { respuestas: { ...r }, estado: 'entregada', entregada_en: new Date().toISOString() });
        const listo = () => pantallaEntregada(t, volver);
        // Lo entregado lo lee el terapeuta, pero no ahora: si hay una señal
        // clara, primero a quién llamar.
        if (nivelDeRiesgo(textoDe(r)) === RIESGO.CLARO) {
          return pantallaCrisis({
            alContinuar: listo,
            nota: `${terapeuta} va a leer lo que entregaste en su horario de trabajo: no es una respuesta inmediata. Si necesitas ayuda ahora, llama.`,
          });
        }
        listo();
      });
    }

    mostrar(-1);
  }

  function pantallaEntregada(t, volver) {
    pintar(`
      ${cabecera()}
      <main class="centro estado-vacio">
        <div class="hecho grande" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5"/><path d="M7 12.5l3.3 3.3L17 9"/></svg></div>
        <h1 tabindex="-1">Entregada</h1>
        <p>${esc(terapeutaDe(t))} la va a leer antes de tu próxima sesión.</p>
        <p class="suave">Hacerla ya es parte del trabajo, salga como salga.</p>
        <button class="boton" id="t-volver" type="button">Listo</button>
      </main>
      ${barraCrisis}`);
    document.getElementById('t-volver').addEventListener('click', volver);
  }

  // ── Ver una tarea entregada ───────────────────────────────────────────────

  function pantallaVer(t, volver) {
    const r = t.respuestas || {};
    const entregada = t.entregada_en
      ? new Date(t.entregada_en).toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
    pintar(`
      ${cabecera('<button class="enlace" id="t-volver" type="button">Volver</button>')}
      <main>
        <h1 tabindex="-1">${esc(t.material.titulo)}</h1>
        <p class="suave">${esc([entregada && `Entregada el ${entregada}`, t.estado === 'revisada' ? `${terapeutaDe(t)} ya la revisó` : ''].filter(Boolean).join(' · '))}</p>
        <section class="tarjeta resumen">${(t.material.campos || []).map((p) => bloqueLectura(p, r[p.clave])).join('')}</section>
      </main>
      ${barraCrisis}`);
    document.getElementById('t-volver').addEventListener('click', volver);
  }

  // ── Mis tareas ────────────────────────────────────────────────────────────

  function pantallaLista() {
    const hechas = estado.tareas.filter((t) => t.estado !== 'pendiente' && !esCuestionario(t));
    pintar(`
      ${cabecera('<button class="enlace" id="t-volver" type="button">Volver</button>')}
      <main>
        <h1 tabindex="-1">Mis tareas</h1>
        <h2 class="subtitulo">Por hacer</h2>
        ${pendientes().length ? `<ul class="lista-sesiones">${pendientes().map(fila).join('')}</ul>`
          : '<p class="suave">Nada pendiente por ahora.</p>'}
        ${hechas.length ? `<h2 class="subtitulo">Entregadas</h2><ul class="lista-sesiones">${hechas.map(fila).join('')}</ul>` : ''}
      </main>
      ${barraCrisis}`);
    document.getElementById('t-volver').addEventListener('click', volverAlInicio);
    enlazarFilas(pantallaLista);
  }

  // ── Plan de crisis a mano ─────────────────────────────────────────────────
  // Si el paciente escribió su plan de crisis (entregado o en borrador), la
  // pantalla de crisis se lo muestra: lo escribió en calma para leerlo ahí.

  function planDeCrisis() {
    const t = estado.tareas?.find((x) => x.material?.clave === 'plan_crisis' && x.respuestas);
    if (!t) return '';
    const bloques = (t.material.campos || []).filter((p) => p.clave !== 'notas')
      .map((p) => bloqueLectura(p, t.respuestas[p.clave])).join('');
    return bloques ? `<section class="tarjeta plan-crisis" aria-label="Tu plan de crisis">
      <h2>Tu plan de crisis</h2>${bloques}</section>` : '';
  }

  return { cargar, pendientes, cuestionariosPendientes, esCuestionario, cuando, fila, enlazarFilas, abrir, pantallaLista, planDeCrisis };
}

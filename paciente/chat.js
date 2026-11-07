// Dafne: la conversación que guía al paciente. Es el inicio de la app.
//
// Decisión de David (28 sep): la app se siente como WhatsApp. Al abrir, Dafne
// cuenta lo que hay pendiente y el paciente elige por dónde empezar (resumen y
// GPS, tareas, diario). La primera vez, Dafne se presenta, explica cómo se usa
// el chat y recorre el consentimiento por partes (decisión de David, 21 oct:
// "ni bien abrí me comenzó a hacer preguntas"). El botón Menú, siempre visible,
// lleva a todo: lo pendiente, sesiones, tareas, diario, privacidad y el
// tutorial otra vez.
//
// Cada mensaje de Dafne está escrito aquí y depende de lo que hay (parte
// nuevo, GPS pendiente, tareas, borrador del diario). La IA entra en un solo
// lugar (paso 1, David, 22 oct): cuando el paciente escribe sin que Dafne
// pregunte, la IA entiende QUÉ QUIERE HACER y Dafne lo lleva ahí con estos
// mismos guiones (ia.js, entenderMensaje). La IA no conversa de terapia. Si no
// hay IA (sin clave, sin conexión), Dafne ofrece guardarlo en el diario.
//
// El hilo vive solo en memoria mientras la app está abierta: al volver de otra
// pantalla sigue donde estaba; al abrir la app de nuevo, Dafne saluda otra vez.
// Nada del hilo se guarda en el servidor.

import { DIARIOS, CIERRES } from './plantillas.js';
import { crearFormulario } from './formulario.js';
import { nivelDeRiesgo, RIESGO } from './riesgo.js';
import { respuestaDeDafne, entenderMensaje } from './ia.js';
import { htmlNivel2, htmlNivel3 } from './crisis.js';
import { icono, saludo, caraDafne, PISTA_DICTAR, firma } from './ui.js';
import { diaLocal } from './historial.js';

export function crearChat(ctx) {
  const {
    sb, esc, pintar, estado, GPS, diario, tareas, cargarTodo, primerNombre, fechaSesion,
    gpsPendiente, acuerdosMarcables, enlazarAcuerdos, parrafos, mensajeDe,
    pantallaSesiones, pantallaPrivacidad, pantallaCrisis, pantallaRecursos,
    TERAPIA, GRABACION, APP, datosFirma, documentoHTML, otorgar, falta, irAPortada, mapaNuevo, irAMapa,
  } = ctx;
  const { renderPaso, enlazarPaso, leerPaso, tieneContenido, textoDe, resumenCorto, bloqueLectura } = crearFormulario({ esc });

  const historial = [];      // HTML de las burbujas ya mostradas (solo en memoria)
  let esperandoTexto = null; // resolver de una pregunta abierta
  let ocupada = false;       // Dafne está en medio de un guion
  let conMenu = true;        // antes del consentimiento no hay menú: solo Ayuda
  let cara = 'neutral';      // la cara de Dafne en la cabecera (ui.js, caraDafne)
  // Dafne cambia de cara según el momento; la cabecera se actualiza al vuelo.
  const ponerCara = (nombre) => {
    cara = nombre;
    const img = document.getElementById('c-cara');
    if (img && !img.src.endsWith(caraDafne(nombre))) {
      img.onerror = () => { img.onerror = null; img.src = caraDafne('neutral'); };   // sin AVIF
      img.src = caraDafne(nombre);
      img.classList.remove('cambia'); void img.offsetWidth; img.classList.add('cambia');
    }
  };
  const lento = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pausa = (ms) => new Promise((r) => setTimeout(r, lento ? ms : 0));

  const $hilo = () => document.getElementById('hilo');
  const bajar = () => { const h = $hilo(); if (h) h.scrollTop = h.scrollHeight; };
  const terapeutaDe = (x) => primerNombre(x?.terapeuta) || 'tu terapeuta';

  // ── La pantalla ───────────────────────────────────────────────────────────

  function pintarChat() {
    pintar(`
      <div class="chat">
        <header class="chat-cabecera">
          ${conMenu ? '<button class="chat-volver" type="button" id="c-volver" aria-label="Volver al inicio">‹</button>' : ''}
          <img src="${caraDafne(cara)}" alt="" width="38" height="38" class="chat-avatar" id="c-cara">
          <div class="chat-quien">
            <h1 tabindex="-1">Dafne</h1>
            <p>es una IA</p>
          </div>
          <a class="chat-urgente" href="#" id="c-urgente" aria-label="Ayuda urgente">${icono('telefono')}<span>Ayuda</span></a>
          ${conMenu ? `<button type="button" class="chat-boton-menu" id="c-menu" aria-haspopup="dialog">${icono('menu')}<span>Menú</span></button>` : ''}
        </header>
        <div id="hilo" class="hilo" role="log" aria-live="polite">${historial.join('')}</div>
        <div id="rapidas" class="respuestas-rapidas"></div>
        <div id="menu-panel" class="menu-panel" hidden></div>
        <p class="pista-dictar pista-chat" id="pista-dictar" hidden>${esc(PISTA_DICTAR)}</p>
        <form id="compositor" class="compositor" novalidate>
          <button class="dictar" type="button" id="c-dictar" aria-label="Dictar">${icono('micro')}</button>
          <label for="mensaje" class="solo-lector">Mensaje para Dafne</label>
          <textarea id="mensaje" rows="1" maxlength="20000" placeholder="Escribe o dicta…"></textarea>
          <button class="enviar" type="submit" aria-label="Enviar">${icono('enviar')}</button>
        </form>
      </div>`);
    bajar();
    // Los acuerdos del hilo se repintan desde el historial: se ponen al día.
    document.querySelectorAll('#hilo [data-acuerdo]').forEach((c) => { c.checked = estado.hechos.has(c.dataset.acuerdo); });
    enlazarAcuerdos($hilo());
    document.getElementById('c-urgente').addEventListener('click', (e) => {
      e.preventDefault();
      pantallaCrisis({ manual: true, alContinuar: volverAlChat });
    });
    // "Qué hacer mientras tanto", en los mensajes de crisis y de apoyo: el kit
    // de crisis. Delegado en el hilo, para que siga andando al repintarlo.
    $hilo()?.addEventListener('click', (e) => {
      if (!e.target.closest('[data-kit]')) return;
      interrumpir();
      ocupada = false;
      pantallaCrisis({ manual: true, alContinuar: volverAlChat });
    });
    document.getElementById('c-menu')?.addEventListener('click', abrirMenu);
    document.getElementById('c-volver')?.addEventListener('click', () => { interrumpir(); irAPortada(); });
    const campo = document.getElementById('mensaje');
    // Dictar: abre el teclado y dice dónde está su micrófono (ui.js).
    let pistaHasta = null;
    document.getElementById('c-dictar').addEventListener('click', () => {
      const pista = document.getElementById('pista-dictar');
      campo.focus();
      pista.hidden = false;
      bajar();
      clearTimeout(pistaHasta);
      pistaHasta = setTimeout(() => { pista.hidden = true; }, 9000);
    });
    const crecer = () => { campo.style.height = 'auto'; campo.style.height = Math.min(campo.scrollHeight, 160) + 'px'; };
    campo.addEventListener('input', crecer);
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); document.getElementById('compositor').requestSubmit(); }
    });
    document.getElementById('compositor').addEventListener('submit', (e) => {
      e.preventDefault();
      const texto = campo.value.trim();
      if (!texto) return;
      campo.value = ''; crecer();
      if (esperandoTexto) { const r = esperandoTexto; esperandoTexto = null; limpiarRapidas(); yo(texto); r(texto); return; }
      if (!ocupada) escribioLibre(texto);
    });
  }

  // ── Burbujas ──────────────────────────────────────────────────────────────

  // Devuelve la posición en el historial (para reemplazar un control ya usado).
  function agregar(html) {
    historial.push(html);
    const h = $hilo();
    if (h) {
      h.insertAdjacentHTML('beforeend', html);
      h.lastElementChild?.classList.add('nueva');   // solo lo nuevo entra animado
    }
    bajar();
    return historial.length - 1;
  }

  async function dafne(texto, { html = false, clase = '' } = {}) {
    const h = $hilo();
    if (h && lento) {
      h.insertAdjacentHTML('beforeend', '<div class="burbuja de-dafne escribiendo" aria-hidden="true"><span></span><span></span><span></span></div>');
      bajar();
      await pausa(Math.min(350 + (html ? 200 : texto.length * 9), 1100));
      h.querySelector('.escribiendo')?.remove();
    }
    agregar(`<div class="burbuja de-dafne ${clase}">${html ? texto : esc(texto)}</div>`);
  }

  // Algo terminado (entregado, enviado, guardado): Dafne contenta y una marca
  // de "hecho" que se dibuja. Sin confeti: reconoce el paso, no lo festeja.
  async function celebrar(texto, carita = 'feliz') {
    ponerCara(carita);
    await dafne(`<div class="hecho"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5"/><path d="M7 12.5l3.3 3.3L17 9"/></svg><p>${esc(texto)}</p></div>`, { html: true, clase: 'celebra' });
  }

  const yo = (texto) => agregar(`<div class="burbuja mia">${esc(texto)}</div>`);

  // ── Respuestas del paciente ───────────────────────────────────────────────

  const limpiarRapidas = () => { const r = document.getElementById('rapidas'); if (r) r.innerHTML = ''; };

  // Botones de respuesta rápida. Devuelve el valor elegido; lo elegido queda
  // en el hilo como burbuja del paciente.
  function opciones(lista) {
    return new Promise((resolver) => {
      const r = document.getElementById('rapidas');
      r.innerHTML = lista.map((o, i) => `<button type="button" data-i="${i}" style="--i:${i}">${esc(typeof o === 'object' ? o.etiqueta : o)}</button>`).join('');
      bajar();
      r.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        const o = lista[Number(b.dataset.i)];
        limpiarRapidas();
        const objeto = o !== null && typeof o === 'object';
        yo(objeto ? o.etiqueta : o);
        resolver(objeto ? o.valor : o);   // valor puede ser null ("Después")
      }));
    });
  }

  // Una pregunta abierta: se responde con el compositor (escrito o dictado).
  // Con `saltar`, un botón para no responder (devuelve '').
  function escribir({ placeholder, saltar = false } = {}) {
    return new Promise((resolver) => {
      const campo = document.getElementById('mensaje');
      if (placeholder) campo.placeholder = placeholder;
      esperandoTexto = (t) => { campo.placeholder = 'Escribe o dicta…'; resolver(t); };
      if (saltar) {
        const r = document.getElementById('rapidas');
        r.innerHTML = '<button type="button" id="saltar">Saltar esta</button>';
        r.querySelector('#saltar').addEventListener('click', () => {
          esperandoTexto = null; limpiarRapidas(); yo('(la salto)');
          campo.placeholder = 'Escribe o dicta…';
          resolver('');
        });
      }
      campo.focus({ preventScroll: true });
      bajar();
    });
  }

  // Un control dentro de la burbuja de Dafne (deslizador, mapa de emociones,
  // opciones). "Listo" lo cierra: queda la pregunta, y la respuesta pasa a
  // burbuja del paciente.
  function control(pregunta, cuerpo, { enlazar, leer, resumir, saltar = true, listoDeshabilitado = false }) {
    return new Promise((resolver) => {
      const id = 'c' + historial.length;
      const pos = agregar(`<div class="burbuja de-dafne control" id="${id}">
        <form class="f-chat" novalidate>
          ${cuerpo}
          <div class="botones-control">
            ${saltar ? '<button class="enlace" type="button" data-saltar>Saltar</button>' : ''}
            <button class="boton pequeno" type="submit" ${listoDeshabilitado ? 'disabled' : ''}>Listo</button>
          </div>
        </form></div>`);
      const nodo = document.getElementById(id);
      enlazar?.(nodo);
      const cerrar = (valor) => {
        const final = `<div class="burbuja de-dafne">${esc(pregunta)}</div>`;
        nodo.outerHTML = final;
        historial[pos] = final;
        const texto = valor == null ? '(la salto)' : resumir(valor);
        if (texto) yo(texto);
        resolver(valor);
      };
      nodo.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); cerrar(leer(nodo)); });
      nodo.querySelector('[data-saltar]')?.addEventListener('click', () => cerrar(null));
    });
  }

  // Un paso del motor de formularios (plantillas del diario), en el chat.
  async function preguntar(paso, valor) {
    if (paso.tipo === 'texto') {
      await dafne(paso.pregunta);
      if (paso.ayuda) await dafne(paso.ayuda, { clase: 'suave' });
      if (paso.pistas) {
        await dafne(`<details class="pistas"><summary>Preguntas que ayudan</summary><ul>${paso.pistas.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>`, { html: true });
      }
      return escribir({ saltar: true });
    }
    if (paso.tipo === 'pausa') {
      ponerCara('tranquila');
      await dafne(`<p class="afirmacion">${esc(paso.pregunta)}</p><p>${esc(paso.texto)}</p><div class="respira" aria-hidden="true"></div>`, { html: true, clase: 'control' });
      await opciones(['Listo, sigo']);
      return null;
    }
    const r = {};
    return control(paso.pregunta, renderPaso(paso, valor), {
      enlazar: () => enlazarPaso(paso),
      leer: () => { leerPaso(paso, r); return r[paso.clave]; },
      resumir: (v) => resumenCorto(paso, v) || '(nada)',
    });
  }

  // ── Lo pendiente ──────────────────────────────────────────────────────────
  // Lo que el paciente tiene por hacer, en orden. Cada cosa sabe cómo se
  // presenta (en la lista de Dafne y en el menú) y qué hacer al elegirla.

  async function pendientes() {
    const lista = [];
    const ultimo = estado.partes[0];
    if (ultimo && !ultimo.visto) {
      lista.push({ linea: `El resumen de tu sesión del ${fechaSesion(ultimo.fecha)}`, boton: 'Ver el resumen',
        hacer: () => verResumen(ultimo) });
    } else if (ultimo && gpsPendiente(ultimo)) {
      lista.push({ linea: `Contarle a ${terapeutaDe(ultimo)} cómo te fue en tu sesión del ${fechaSesion(ultimo.fecha)}`,
        boton: 'Contar cómo me fue', hacer: () => gps(ultimo) });
    }
    if (mapaNuevo()) {
      lista.push({ linea: 'Tu terapeuta compartió tu mapa', boton: 'Ver mi mapa',
        hacer: () => { ocupada = false; irAMapa(); throw SALIR; } });
    }
    for (const t of tareas.pendientes()) {
      lista.push({ linea: `Tarea: «${t.material.titulo}»${t.vence ? ' · ' + tareas.cuando(t).toLowerCase() : ''}`,
        boton: `Hacer «${t.material.titulo}»`,
        hacer: () => { ocupada = false; tareas.abrir(t, volverAlChat); throw SALIR; } });
    }
    for (const t of tareas.cuestionariosPendientes()) {
      lista.push({ linea: `Cuestionario: «${t.material.titulo}»${t.vence ? ' · ' + tareas.cuando(t).toLowerCase() : ''}`,
        boton: `Responder «${t.material.titulo}»`, hacer: () => cuestionario(t) });
    }
    const borrador = await leerBorradorSeguro();
    if (borrador) {
      const p = DIARIOS.find((d) => d.clave === borrador.tipo);
      lista.push({ linea: `Una entrada de tu diario sin terminar («${p.titulo}»)`, boton: 'Seguir mi diario',
        hacer: () => diarioGuiado(p, borrador) });
    }
    return lista;
  }

  // Dafne pregunta qué quiere hacer y ofrece un menú corto y siempre igual
  // (David, 22 oct: la lista de pendientes al entrar abrumaba). Lo pendiente
  // no se enumera: se marca en la opción ("· nuevo", el número) y aparece al
  // elegirla. `saludar`: al abrir la app; `listar`: es el comienzo (al abrir y
  // tras la bienvenida). Si no, después de terminar algo, "¿Qué más?".
  async function agenda({ saludar: conSaludo = false, listar = conSaludo } = {}) {
    ponerCara(conSaludo ? 'contenta' : listar ? 'pensativa' : 'neutral');
    if (conSaludo) {
      const nombre = primerNombre(estado.paciente.nombre_visible);
      await dafne(`${saludo()}${nombre ? ', ' + nombre : ''}.`);
    }
    await dafne(listar ? '¿Qué quieres hacer? Toca una opción o escríbemelo.' : '¿Qué más quieres hacer?');
    ocupada = false;
    const ultimo = estado.partes[0];
    const sesionNueva = ultimo && !ultimo.visto;
    const nTareas = tareas.pendientes().length + tareas.cuestionariosPendientes().length;
    const eleccion = await opciones([
      { etiqueta: `Ver mis sesiones${sesionNueva ? ' · nuevo' : ''}`, valor: verSesiones },
      { etiqueta: `Ver mis tareas${nTareas ? ` (${nTareas})` : ''}`, valor: verTareas },
      { etiqueta: 'Escribir en mi diario', valor: escribirDiario },
      ...(estado.mapas?.length ? [{ etiqueta: `Ver mi mapa${mapaNuevo() ? ' · nuevo' : ''}`, valor: verMapa }] : []),
      { etiqueta: 'Nada por ahora', valor: 'nada' },
    ]);
    if (eleccion === 'nada') {
      return dafne('Aquí estaré. Puedes escribirme cuando quieras, o tocar Menú, arriba, para ver todo lo tuyo.');
    }
    correr(eleccion);
  }

  // Las sesiones: si hay un resumen sin ver, ese primero; si no, la última y
  // la próxima, y desde ahí el resumen, el GPS o la lista completa.
  async function verSesiones() {
    const ultimo = estado.partes[0];
    if (!ultimo) {
      return dafne(estado.proxima
        ? `Todavía no hay resúmenes de sesión. Tu próxima sesión es el ${fechaSesion(estado.proxima)}.`
        : 'Todavía no hay resúmenes de sesión. Aparecen aquí cuando tu terapeuta los firma.');
    }
    if (!ultimo.visto) return verResumen(ultimo);
    await dafne(`Tu última sesión fue el ${fechaSesion(ultimo.fecha)}.${estado.proxima ? ` La próxima es el ${fechaSesion(estado.proxima)}.` : ''}`);
    const que = await opciones([
      { etiqueta: 'Ver el resumen', valor: 'resumen' },
      ...(gpsPendiente(ultimo) ? [{ etiqueta: 'Contar cómo me fue', valor: 'gps' }] : []),
      ...(estado.partes.length > 1 ? [{ etiqueta: 'Ver todas mis sesiones', valor: 'todas' }] : []),
      { etiqueta: 'Volver', valor: null },
    ]);
    if (que === 'resumen') return verResumen(ultimo);
    if (que === 'gps') return gps(ultimo);
    if (que === 'todas') { ocupada = false; pantallaSesiones(); throw SALIR; }
  }

  // Tareas y cuestionarios juntos: una línea y un botón por cada uno.
  async function verTareas() {
    const hojas = tareas.pendientes();
    const tests = tareas.cuestionariosPendientes();
    const n = hojas.length + tests.length;
    if (!n) return dafne('No tienes tareas pendientes. Las que entregaste están en Menú → Mis tareas.');
    await dafne(n === 1 ? 'Tienes una tarea pendiente. ¿La hacemos?' : `Tienes ${n} tareas pendientes. ¿Cuál quieres hacer?`);
    const t = await opciones([
      ...hojas.map((x) => ({ etiqueta: `«${x.material.titulo}»${x.vence ? ' · ' + tareas.cuando(x).toLowerCase() : ''}`, valor: x })),
      ...tests.map((x) => ({ etiqueta: `«${x.material.titulo}»`, valor: x })),
      { etiqueta: 'Después', valor: null },
    ]);
    if (!t) return;
    if (tareas.esCuestionario(t)) return cuestionario(t);
    ocupada = false; tareas.abrir(t, volverAlChat); throw SALIR;
  }

  // El diario: si quedó una entrada a medias, Dafne pregunta si la sigue.
  async function escribirDiario() {
    const borrador = await leerBorradorSeguro();
    if (borrador) {
      const p = DIARIOS.find((d) => d.clave === borrador.tipo);
      await dafne(`Tienes una entrada sin terminar («${p.titulo}»). ¿La sigues? Si empiezas una nueva, esa se descarta.`);
      if ((await opciones([{ etiqueta: 'Seguirla', valor: 'si' }, { etiqueta: 'Empezar una nueva', valor: 'no' }])) === 'si') {
        return diarioGuiado(p, borrador);
      }
      diario.descartarBorrador();
    }
    return elegirDiario();
  }

  function verMapa() { ocupada = false; irAMapa(); throw SALIR; }

  // Desde una parte del mapa, o cuando el paciente dice sobre qué escribir.
  async function diarioSobre(tema) {
    await dafne(`Escribamos sobre «${tema}». Puede ser algo que pasó, o lo que notas en ti cuando lo piensas.`);
    await elegirDiario();
  }

  async function verResumen(p) {
    await dafne(`${terapeutaDe(p)} te dejó el resumen de tu sesión del ${fechaSesion(p.fecha)}:`);
    await tarjetaParte(p);
    sb.rpc('marcar_parte_visto', { p_parte: p.id }).then(({ error }) => { if (!error) p.visto = true; });
    if (p.acuerdos?.length) await dafne('Esos son los acuerdos de la sesión. Cuando cumplas uno, márcalo: solo tú ves lo que marcas.');
    if (gpsPendiente(p)) {
      await dafne(`¿Me cuentas qué te pareció esta sesión? Son cuatro frases para marcar y dos preguntas cortas. Esto sí lo lee ${terapeutaDe(p)}.`);
      if ((await opciones([{ etiqueta: 'Te cuento', valor: 'si' }, { etiqueta: 'Más tarde', valor: 'no' }])) === 'si') await gps(p);
      else await dafne('Está bien. Te lo vuelvo a ofrecer la próxima vez.');
    }
  }

  async function tarjetaParte(p) {
    await dafne(`
      <p class="etiqueta-pequena">Sesión ${esc(p.numero)} · ${esc(fechaSesion(p.fecha))}</p>
      <div class="resumen">${parrafos(p.resumen)}</div>
      ${p.acuerdos?.length ? `<p class="sub">Lo que acordaron</p>${acuerdosMarcables(p)}` : ''}
      ${firma(p.terapeuta, esc, 'Lo revisó y firmó')}`,
    { html: true, clase: 'tarjeta-parte' });
    enlazarAcuerdos($hilo().lastElementChild);
  }

  // Corre un guion y al terminar vuelve a lo pendiente. SALIR corta sin volver
  // (se abrió otra pantalla).
  const SALIR = Symbol('salir');
  let tras911 = false;   // tras un nivel 3 de crisis, Dafne no vuelve al menú
  async function correr(guion) {
    ocupada = true;
    ponerCara('neutral');
    try { await guion(); } catch (e) {
      if (e === SALIR) return;
      await dafne(`No pude completar eso: ${mensajeDe(e)}`);
    }
    if (tras911) { tras911 = false; ocupada = false; return; }
    agenda();
  }

  // Al elegir algo del menú en medio de otra cosa: lo de antes queda
  // congelado (sus botones ya no responden) y empieza lo nuevo.
  function interrumpir() {
    esperandoTexto = null;
    limpiarRapidas();
    document.querySelectorAll('#hilo .burbuja.control').forEach((b) => {
      b.querySelectorAll('button, input, textarea').forEach((x) => { x.disabled = true; });
    });
  }

  // ── El menú ───────────────────────────────────────────────────────────────

  async function abrirMenu() {
    const panelMenu = document.getElementById('menu-panel');
    const lista = await pendientes();
    panelMenu.innerHTML = `
      <div class="menu-hoja" role="dialog" aria-modal="true" aria-labelledby="menu-titulo">
        <div class="menu-cabeza"><h2 id="menu-titulo">Menú</h2>
          <button type="button" class="enlace" data-menu="cerrar">Cerrar</button></div>
        <p class="etiqueta-pequena">Por hacer</p>
        ${lista.length ? `<ul class="menu-lista">${lista.map((x, i) => `<li><button type="button" data-pendiente="${i}">${esc(x.linea)}</button></li>`).join('')}</ul>`
          : '<p class="suave">Nada pendiente.</p>'}
        <p class="etiqueta-pequena">Lo tuyo</p>
        <ul class="menu-lista">
          <li><button type="button" data-menu="mapa">Mi mapa</button></li>
          <li><button type="button" data-menu="sesiones">Mis sesiones</button></li>
          <li><button type="button" data-menu="tareas">Mis tareas</button></li>
          <li><button type="button" data-menu="diario">Mi diario</button></li>
          <li><button type="button" data-menu="escribir">Escribir en mi diario</button></li>
        </ul>
        <p class="etiqueta-pequena">Ayuda</p>
        <ul class="menu-lista">
          <li><button type="button" data-menu="tutorial">Cómo funciona Dafne</button></li>
          <li><button type="button" data-menu="privacidad">Mi privacidad y mi consentimiento</button></li>
          <li><button type="button" data-menu="urgente" class="menu-urgente">Ayuda urgente: 171 y 911</button></li>
        </ul>
      </div>`;
    panelMenu.hidden = false;
    panelMenu.querySelector('button').focus();
    const cerrar = () => { panelMenu.hidden = true; panelMenu.innerHTML = ''; document.removeEventListener('keydown', alEscape); };
    const alEscape = (e) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('keydown', alEscape);
    panelMenu.addEventListener('click', (e) => { if (e.target === panelMenu) cerrar(); });
    panelMenu.querySelectorAll('[data-pendiente]').forEach((b) => b.addEventListener('click', () => {
      cerrar(); interrumpir(); correr(lista[Number(b.dataset.pendiente)].hacer);
    }));
    panelMenu.querySelectorAll('[data-menu]').forEach((b) => b.addEventListener('click', () => {
      const que = b.dataset.menu;
      cerrar();
      if (que === 'cerrar') return;
      if (que === 'escribir') { interrumpir(); return correr(elegirDiario); }
      if (que === 'tutorial') { interrumpir(); return correr(async () => { await comoFunciona(); await queHayAqui(); }); }
      ({
        mapa: irAMapa, sesiones: pantallaSesiones, tareas: tareas.pantallaLista, diario: diario.abrir, privacidad: pantallaPrivacidad,
        urgente: () => pantallaCrisis({ manual: true, alContinuar: volverAlChat }),
      })[que]();
    }));
  }

  // ── La primera vez: quién es Dafne, cómo se usa y el consentimiento ───────

  async function comoFunciona() {
    await dafne('Así funciona esto: yo te escribo y tú me respondes con los botones que aparecen abajo, o escribiendo. También puedes dictar con el micrófono de tu teclado.');
    await opciones(['Entendido']);
    await dafne('Si en algún momento estás en peligro, arriba está el botón Ayuda, con la línea 171 y el ECU 911. Siempre está ahí.');
    await opciones(['Entendido']);
  }

  async function queHayAqui() {
    await dafne('Esto es lo que vas a encontrar conmigo:');
    await dafne(`<ul class="lista-chat">
      <li><strong>Después de cada sesión</strong>, el resumen y los acuerdos que firma tu terapeuta, y te pregunto cómo te fue.</li>
      <li><strong>Las tareas</strong> que te deje tu terapeuta, para hacerlas a tu ritmo.</li>
      <li><strong>Tu diario</strong>: privado, solo tú lo lees. Puedes escribirme aquí cuando quieras y lo guardo ahí.</li>
    </ul>`, { html: true });
    await dafne('Arriba, el botón Menú te lleva a todo: lo pendiente, tus sesiones, tus tareas, tu diario y tu privacidad.');
    await opciones(['Entendido']);
  }

  // Un documento, conversado: el texto completo de textos.js, por partes y sin
  // cambiar una palabra (es lo que se guarda con su huella). Devuelve true si
  // lo acepta. Con `opcional` (la grabación) se puede decir que no y seguir.
  async function presentar(doc, { opcional = false } = {}) {
    const p = estado.paciente;
    await dafne(`<p class="sub">${esc(doc.titulo)}</p>${doc.subtitulo ? `<p class="suave">${esc(doc.subtitulo)}</p>` : ''}
      ${doc.declaracion ? `<p>${esc(doc.declaracion(datosFirma()))}</p>` : ''}${doc.acepto ? `<p>${esc(doc.acepto)}</p>` : ''}`,
    { html: true, clase: 'consentimiento' });
    let deUnaVez = (await opciones([{ etiqueta: 'Entendido, sigue', valor: 'sigue' }, { etiqueta: 'Muéstramelo todo de una vez', valor: 'todo' }])) === 'todo';
    for (const sec of doc.secciones) {
      await dafne(`<p class="sub">${sec.n}. ${esc(sec.t)}</p>${parrafos(sec.p)}`, { html: true, clase: 'consentimiento' });
      if (!deUnaVez && sec !== doc.secciones.at(-1)) {
        deUnaVez = (await opciones([{ etiqueta: 'Entendido, sigue', valor: 'sigue' }, { etiqueta: 'El resto de una vez', valor: 'todo' }])) === 'todo';
      }
    }
    await dafne(doc.cierre, { clase: 'consentimiento' });
    for (;;) {
      const quien = p.menor_de_15 ? `${p.representante}, como representante legal, ` : '';
      await dafne(opcional ? `${quien}¿lo autorizas?` : `${quien}¿lo aceptas?`);
      const r = await opciones([
        { etiqueta: opcional ? 'Sí, autorizo' : 'Sí, acepto', valor: 'si' },
        ...(opcional ? [{ etiqueta: 'No autorizo', valor: 'nunca' }] : []),
        { etiqueta: 'Volver a leerlo completo', valor: 'leer' },
        ...(opcional ? [] : [{ etiqueta: 'Todavía no', valor: 'no' }]),
      ]);
      if (r === 'leer') { await dafne(documentoHTML(doc), { html: true, clase: 'consentimiento' }); continue; }
      if (r === 'nunca') {
        await dafne('Está bien: tus sesiones no se graban y tu terapia sigue igual. Si cambias de idea, lo puedes autorizar en Menú → Mi privacidad.');
        return false;
      }
      if (r === 'no') {
        await dafne('Está bien, no hay apuro. Si tienes dudas, conversa con tu terapeuta. Cuando lo hayas pensado, aquí estoy.');
        await opciones(['Ya lo pensé']);
        continue;
      }
      try { await otorgar(doc, p.menor_de_15); } catch (e) {
        await dafne(`No se pudo guardar: ${mensajeDe(e)} Probemos otra vez.`);
        continue;
      }
      await dafne(`Listo, quedó guardado (versión ${doc.version}).`);
      return true;
    }
  }

  // La bienvenida: quién es Dafne y los consentimientos que falten, en orden:
  // terapia (y, con ella, la pregunta por la grabación) y la app.
  async function consentimientos({ retirado = false, actualizado = false } = {}) {
    const p = estado.paciente;
    const nombre = primerNombre(p.nombre_visible);
    if (retirado) {
      await dafne('Retiraste tu consentimiento para usar Dafne. Para volver a usarla, te lo cuento otra vez y decides.');
    } else if (actualizado) {
      await dafne(`Hola${nombre ? ', ' + nombre : ''}. Antes de seguir: tus consentimientos cambiaron. Ahora son tres, separados: el de tu terapia, el permiso para grabar las sesiones y el de esta app. Te los cuento y decides.`);
    } else {
      await dafne(`Hola${nombre ? ', ' + nombre : ''}. Soy Dafne.`);
      await dafne('Te voy a acompañar entre tus sesiones de terapia: te muestro lo que acordaron, te recuerdo tus tareas y te ofrezco un diario privado. No soy tu terapeuta ni lo reemplazo.');
      await dafne('Antes de empezar, dos cosas: cómo funciono y tus consentimientos.');
      await opciones(['Empecemos']);
      await comoFunciona();
    }
    if (p.menor_de_15) {
      await dafne(`Como tienes menos de 15 años, los consentimientos los da tu representante legal, ${p.representante} (art. 21 de la Ley de Protección de Datos). Léanlos juntos.`);
    }
    const conTerapia = falta.terapia();
    if (conTerapia) {
      await dafne('Primero, el consentimiento informado de tu terapia en EJE. Te lo cuento por partes; si algo no te queda claro, pregúntalo a tu terapeuta.');
      await presentar(TERAPIA);
      await dafne('Ahora, una pregunta aparte: si tus sesiones se pueden grabar. Es voluntario.');
      await presentar(GRABACION, { opcional: true });
    }
    if (falta.app()) {
      await dafne(`${conTerapia ? 'Por último, el' : 'Este es el'} consentimiento para usar esta app: qué ve tu terapeuta, tu diario y cómo se cuidan tus datos.`);
      await presentar(APP);
    }
    await dafne('Los puedes leer otra vez cuando quieras en Menú → Mi privacidad.');
  }

  // Sin consentimiento vigente: hilo nuevo, sin menú, y la bienvenida.
  async function bienvenida({ retirado = false, actualizado = false } = {}) {
    historial.length = 0;
    conMenu = false;
    pintarChat();
    ocupada = true;
    try {
      try { await cargarTodo(); } catch { /* el nombre del terapeuta es opcional */ }
      await consentimientos({ retirado, actualizado });
      await cargarTodo();
      conMenu = true;
      pintarChat();
      if (!retirado && !actualizado) await queHayAqui();
      await dafne('Empecemos.');
      agenda({ listar: true });
    } catch (e) {
      await dafne(`Algo salió mal: ${mensajeDe(e)}`);
    }
  }

  // ── GPS conversado ────────────────────────────────────────────────────────
  // Las cuatro frases del Cuaderno, una por mensaje, con el deslizador en la
  // burbuja. Arranca sin valor: cuenta solo si el paciente lo toca.

  async function gps(parte) {
    const terapeuta = terapeutaDe(parte);
    await dafne(`Esto sí lo lee ${terapeuta}. Puedes ser sincero o sincera, también si algo no funcionó: le sirve para acompañarte mejor.`);
    const r = {};
    for (const a of GPS.afirmaciones) {
      const v = await control(a.texto, `
        <p class="afirmacion">${esc(a.texto)}</p>
        <div class="deslizador">
          <output class="valor pendiente">Desliza o toca la línea</output>
          <input type="range" min="0" max="100" step="1" value="50" class="sin-tocar" aria-label="${esc(a.texto)}" aria-valuetext="sin responder">
          <div class="marcas" aria-hidden="true">${GPS.marcas.map((m) => `<span>${m}</span>`).join('')}</div>
          <div class="extremos" aria-hidden="true"><span>${GPS.extremos[0]}</span><span>${GPS.extremos[1]}</span></div>
        </div>`, {
        saltar: false, listoDeshabilitado: true,
        enlazar: (nodo) => {
          const rango = nodo.querySelector('input[type=range]');
          const salida = nodo.querySelector('output');
          const marcar = () => {
            rango.classList.remove('sin-tocar'); rango.dataset.tocado = 'true';
            rango.setAttribute('aria-valuetext', `${rango.value} de 100`);
            salida.textContent = rango.value; salida.classList.remove('pendiente');
            nodo.querySelector('[type=submit]').disabled = false;
          };
          ['input', 'change', 'pointerup', 'keyup'].forEach((ev) => rango.addEventListener(ev, marcar));
        },
        leer: (nodo) => Number(nodo.querySelector('input[type=range]').value),
        resumir: (x) => `${x} de 100`,
      });
      r[a.clave] = v;
    }
    for (const a of GPS.abiertas) {
      await dafne(a.texto);
      r[a.clave] = (await escribir({ saltar: true })).trim();
    }
    const { error } = await sb.rpc('responder_gps', {
      p_parte: parte.id,
      p_escuchado: r.escuchado, p_importante: r.importante, p_relacion: r.relacion, p_avance: r.avance,
      p_llevo: r.llevo || null, p_semana: r.semana || null,
    });
    if (error) return dafne(`No se pudo enviar: ${mensajeDe(error)}`);
    parte.gps = { ...r };
    await celebrar(`Gracias. Esto le llega a ${terapeuta}.`);
  }

  // ── Diario guiado ─────────────────────────────────────────────────────────

  async function leerBorradorSeguro() {
    try { return (await diario.prepararClave()) === 'lista' ? await diario.leerBorrador() : null; }
    catch { return null; }
  }

  async function asegurarDiario() {
    const estadoClave = await diario.prepararClave();
    if (estadoClave === 'lista') return true;
    await dafne('Tu diario está cifrado. Para abrirlo en este teléfono necesito tu código de recuperación, el que guardaste al empezar.');
    if ((await opciones([{ etiqueta: 'Escribir mi código', valor: 'si' }, { etiqueta: 'Después', valor: 'no' }])) === 'si') {
      ocupada = false; diario.abrir(); throw SALIR;
    }
    return false;
  }

  async function elegirDiario() {
    if (!(await asegurarDiario())) return;
    await dafne('¿Cómo quieres escribir hoy?');
    const clave = await opciones([
      { etiqueta: 'Libre, como me salga', valor: 'abierto' },
      ...DIARIOS.filter((d) => d.clave !== 'abierto').map((d) => ({ etiqueta: d.titulo, valor: d.clave })),
    ]);
    await diarioGuiado(DIARIOS.find((d) => d.clave === clave));
  }

  // La primera vez que escribe en el diario, Dafne le cuenta que puede dictar.
  function yaSabeDictar() {
    try {
      if (localStorage.getItem('dafne-dictar-visto')) return true;
      localStorage.setItem('dafne-dictar-visto', '1');
    } catch { /* sin almacenamiento: se lo dice cada vez */ }
    return false;
  }

  async function diarioGuiado(p, borrador = null) {
    if (!(await asegurarDiario())) return;
    const r = borrador?.respuestas || {};
    const inicio = borrador?.inicio || Date.now();
    if (!borrador && p.intro) await dafne(p.intro);
    await dafne('Solo tú vas a leer esto.', { clase: 'suave' });
    if (!yaSabeDictar()) await dafne('Si prefieres hablar en vez de escribir, toca el micrófono que está junto a la caja de texto.', { clase: 'suave' });
    for (let i = borrador?.paso ?? 0; i < p.pasos.length; i += 1) {
      const paso = p.pasos[i];
      const v = await preguntar(paso, r[paso.clave]);
      if (v != null && v !== '') r[paso.clave] = v;
      if (tieneContenido(r)) {
        await diario.guardarBorrador({ tipo: p.clave, paso: i + 1, respuestas: r, inicio, guardado_en: new Date().toISOString() });
      }
    }
    if (!tieneContenido(r)) { diario.descartarBorrador(); return dafne('No guardé nada: no escribiste nada esta vez. Está bien.'); }
    await guardarEnDiario(p, r, inicio);
  }

  // `yaAvisado`: la señal de riesgo ya se atendió al escribir; no se repite.
  async function guardarEnDiario(p, r, inicio, { yaAvisado = false } = {}) {
    let entrada;
    try { entrada = await diario.insertarEntrada(p.clave, r, inicio); }
    catch (err) { return dafne(`No lo pude guardar: ${mensajeDe(err)} Lo que escribiste sigue a salvo en este teléfono.`); }
    const nivel = nivelDeRiesgo(textoDe(r));
    if (!yaAvisado && nivel === RIESGO.CLARO) {
      if ((await crisisPorNiveles('diario')) === 'nivel3') return dafne('Tu entrada quedó guardada, solo para ti.', { clase: 'suave' });
    } else if (!yaAvisado && nivel === RIESGO.POSIBLE) {
      await apoyoEnChat();
    }
    if (nivel === RIESGO.NINGUNO) ponerCara('contenta');
    const nombradas = Object.values(r).filter((v) => v && typeof v === 'object' && Array.isArray(v.palabras))
      .flatMap((v) => [...v.palabras, v.propia].filter(Boolean));
    const cierre = `Guardado en tu diario. ${nombradas.length ? `Hoy le pusiste nombre a: ${nombradas.join(', ')}. ` : ''}${CIERRES[Math.floor(Math.random() * CIERRES.length)]}`;
    if (nivel === RIESGO.NINGUNO) await celebrar(cierre, 'contenta'); else await dafne(cierre);
    if (p.cierre) await dafne(p.cierre, { clase: 'suave' });
    const respuesta = await respuestaDeDafne(entrada);   // lugar reservado para la IA
    if (respuesta) await dafne(respuesta);
    if (diario.codigoPendiente() && nivel !== RIESGO.CLARO) {
      await dafne('Un paso más, solo esta vez: guarda tu código de recuperación. Sin él no vas a poder abrir tu diario en otro teléfono.');
      if ((await opciones([{ etiqueta: 'Ver mi código', valor: 'si' }, { etiqueta: 'Después', valor: 'no' }])) === 'si') {
        ocupada = false; diario.pantallaCodigo(volverAlChat); throw SALIR;
      }
    }
  }

  // ── Lo que el paciente escribe sin que Dafne pregunte ────────────────────
  // Primero, el riesgo, en el teléfono (riesgo.js): si hay señal, la ayuda y
  // nada de IA. Si no, la IA entiende qué quiere hacer y Dafne lo lleva ahí.
  // Si no hay IA, o lo que escribió no pide nada, ofrece guardarlo en el diario.

  function escribioLibre(texto) {
    limpiarRapidas();   // el menú que estaba abierto ya no responde
    yo(texto);
    correr(async () => {
      const nivel = nivelDeRiesgo(texto);
      if (nivel === RIESGO.CLARO) {
        if ((await crisisPorNiveles('chat')) === 'nivel3') return;
        return ofrecerGuardar(texto, nivel);
      }
      if (nivel === RIESGO.POSIBLE) {
        await apoyoEnChat();
        return ofrecerGuardar(texto, nivel);
      }
      const r = await pensando(() => entenderMensaje(sb, texto));
      if (r?.senal_riesgo) {
        await apoyoEnChat();
        return ofrecerGuardar(texto, RIESGO.POSIBLE);
      }
      const guion = r && guionDe(r);
      // El diario con tema ya se presenta solo ("Escribamos sobre…").
      if (r?.respuesta && !(guion && r.accion === 'escribir_diario' && r.tema)) await dafne(r.respuesta);
      if (guion) return guion();
      return ofrecerGuardar(texto, nivel);
    });
  }

  // Los puntos de "escribiendo…" mientras la IA piensa.
  async function pensando(fn) {
    $hilo()?.insertAdjacentHTML('beforeend', '<div class="burbuja de-dafne escribiendo" id="pensando" aria-hidden="true"><span></span><span></span><span></span></div>');
    bajar();
    try { return await fn(); } finally { document.getElementById('pensando')?.remove(); }
  }

  // De la acción que eligió la IA al guion de la app. null: no pide nada.
  function guionDe({ accion, fecha, tema }) {
    const ultimo = estado.partes[0];
    const salirA = (pantalla) => () => { ocupada = false; pantalla(); throw SALIR; };
    switch (accion) {
      case 'ver_sesiones': return verSesiones;
      case 'ver_resumen': return ultimo ? () => verResumen(ultimo) : verSesiones;
      case 'contar_gps': return ultimo && gpsPendiente(ultimo) ? () => gps(ultimo) : verSesiones;
      case 'ver_dia': return fecha ? () => verDia(fecha) : verSesiones;
      case 'ver_tareas': return verTareas;
      case 'escribir_diario': return tema ? () => diarioSobre(tema) : escribirDiario;
      case 'ver_mapa': return estado.mapas?.length ? verMapa
        : () => dafne('Todavía no hay un mapa compartido. Cuando lo armen en sesión, tu terapeuta lo va a compartir aquí.');
      case 'recursos': return salirA(pantallaRecursos);
      case 'ayuda_urgente': return salirA(() => pantallaCrisis({ manual: true, alContinuar: volverAlChat }));
      case 'privacidad': return salirA(pantallaPrivacidad);
      case 'como_funciona': return async () => { await comoFunciona(); await queHayAqui(); };
      default: return null;
    }
  }

  async function ofrecerGuardar(texto, nivel) {
    await dafne('¿Quieres que lo guarde en tu diario? Solo tú lo vas a poder leer.');
    if ((await opciones([{ etiqueta: 'Guárdalo', valor: 'si' }, { etiqueta: 'No, gracias', valor: 'no' }])) !== 'si') {
      return dafne('Está bien, no lo guardé.');
    }
    if (!(await asegurarDiario())) return;
    const p = DIARIOS.find((d) => d.clave === 'abierto');
    const r = { [p.pasos[0].clave]: texto };
    const pasoEmocion = p.pasos.find((x) => x.tipo === 'emocion');
    if (pasoEmocion) {
      await dafne('¿Le quieres poner nombre a lo que sientes?');
      if ((await opciones([{ etiqueta: 'Sí', valor: 'si' }, { etiqueta: 'Así está bien', valor: 'no' }])) === 'si') {
        const v = await preguntar(pasoEmocion);
        if (v != null) r[pasoEmocion.clave] = v;
      }
    }
    await guardarEnDiario(p, r, Date.now(), { yaAvisado: nivel !== RIESGO.NINGUNO });
  }

  // ── Riesgo, dentro de la conversación ─────────────────────────────────────

  // ── Crisis, por niveles (protocolo de crisis, David, 5 nov) ──────────────
  // Paso 0, triaje, con el 911 visible en el mismo mensaje: en peligro, nivel
  // 3 directo. Si no: nivel 1 (contención breve), nivel 2 (una persona) y
  // nivel 3 (ECU 911), subiendo solo si la intensidad no baja. Todo lo que
  // Dafne dice aquí es texto fijo: en una crisis no hay IA.
  // `origen` 'chat' | 'diario' = hubo una señal clara: aviso al terapeuta
  // (nivel 2; nivel 3 si llega al 911). Sin `origen`, lo pidió la persona.
  // Devuelve 'cierre' o 'nivel3'.
  const AVISO = 'Tu terapeuta va a recibir un aviso de que pasó algo, sin nada de lo que escribiste. Lo verá en su horario de trabajo: no es una respuesta inmediata.';

  async function crisisPorNiveles(origen = null) {
    ponerCara('serena');
    if (origen) sb.rpc('registrar_alerta_privada', { p_origen: origen, p_nivel: 2 });
    await dafne(`<p>${origen ? 'Gracias por contármelo.' : 'Estoy aquí contigo.'} Antes de seguir, quiero saber algo importante: <strong>¿estás a salvo en este momento?</strong></p>
      <a class="boton boton-urgente" href="tel:911">${icono('telefono')} Llamar al ECU 911 · 24 horas</a>`, { html: true, clase: 'crisis-chat' });
    let r = await opciones([{ etiqueta: 'Estoy a salvo', valor: 'salvo' }, { etiqueta: 'No estoy seguro/a', valor: 'duda' }, { etiqueta: 'Estoy en peligro', valor: 'peligro' }]);
    if (r === 'duda') {
      await dafne('¿Estás pensando en hacerte daño ahora, o tienes cerca algo con lo que podrías hacerlo?');
      r = await opciones([{ etiqueta: 'Sí', valor: 'peligro' }, { etiqueta: 'No', valor: 'salvo' }]);
    }
    if (r === 'peligro') return nivel3(origen);
    return contencion(origen);
  }

  // Niveles 1 → 2 → 3, sin triaje (ya se respondió, o lo pidió la persona).
  async function contencion(origen = null) {
    ponerCara('serena');
    if (await nivel1()) return cierreCrisis(origen);
    if (await nivel2()) return cierreCrisis(origen);
    return nivel3(origen);
  }

  // Nivel 1: validar, medir, anclar, recordar el plan, volver a medir. true
  // si bajó y quedó por debajo de 7.
  async function nivel1() {
    await dafne('Lo que sientes es muy intenso, y está bien pedir ayuda. Vamos paso a paso.');
    const antes = await preguntar({ tipo: 'escala', clave: 'antes', max: 10, pregunta: '¿Qué tan intenso está, de 0 a 10?' });
    await dafne('Elige una cosa para hacer conmigo ahora:');
    const a = await opciones([
      { etiqueta: 'Respirar juntos un minuto', valor: 'respirar' },
      { etiqueta: 'Volver al presente con los sentidos', valor: 'sentidos' },
      { etiqueta: 'Agua fría en la cara', valor: 'agua' },
    ]);
    if (a === 'respirar') {
      ponerCara('tranquila');
      await preguntar({ tipo: 'pausa', clave: 'respira', pregunta: 'Respira conmigo',
        texto: 'Sigue el círculo: inhala mientras crece y suelta el aire despacio mientras se achica, un poco más largo que al inhalar. Quédate así un minuto.' });
    } else if (a === 'sentidos') {
      for (const paso of ['Nombra, en voz baja, 5 cosas que ves.', '4 cosas que puedes tocar.', '3 cosas que oyes.', '2 cosas que hueles.', '1 cosa que saboreas.']) {
        await dafne(paso);
        await opciones(['Listo']);
      }
    } else {
      await dafne('Ve a echarte agua fría en la cara o en las muñecas, unos 30 segundos. Aquí te espero.');
      await opciones(['Ya está']);
    }
    ponerCara('serena');
    const plan = tareas.planDeCrisis();
    if (plan) {
      await dafne('Esto es lo que preparaste en tu plan de crisis:');
      await dafne(plan, { html: true, clase: 'tarjeta-parte' });
    }
    const despues = await preguntar({ tipo: 'escala', clave: 'despues', max: 10, pregunta: '¿Y ahora, de 0 a 10?' });
    if (despues == null || antes == null) {
      await dafne('¿Te ayudó?');
      return (await opciones([{ etiqueta: 'Sí, estoy mejor', valor: true }, { etiqueta: 'No mucho', valor: false }]));
    }
    return despues < 7 && despues < antes;
  }

  // Nivel 2: hablar con una persona. true si después está mejor.
  async function nivel2() {
    await dafne(htmlNivel2(esc), { html: true, clase: 'apoyo' });
    await dafne('Tómate el tiempo que necesites. ¿Cómo estás ahora?');
    return opciones([{ etiqueta: 'Mejor, me quedo con esto', valor: true }, { etiqueta: 'Sigo igual o peor', valor: false }]);
  }

  async function nivel3(origen) {
    ponerCara('serena');
    sb.rpc('registrar_alerta_privada', { p_origen: origen || 'chat', p_nivel: 3 });
    tras911 = true;
    await dafne(`${htmlNivel3()}<p class="nota">${esc(AVISO)} Si necesitas ayuda ahora, llama.</p>`, { html: true, clase: 'crisis-chat' });
    return 'nivel3';
  }

  async function cierreCrisis(origen) {
    ponerCara('serena');
    await dafne('Bien. Puedes volver aquí cuando lo necesites: el botón de Ayuda siempre está arriba.');
    if (origen) await dafne(AVISO, { clase: 'suave' });
    return 'cierre';
  }

  // Posible riesgo: apoyo sin alarma y, si quiere, la contención (sin aviso).
  async function apoyoEnChat() {
    ponerCara('serena');
    await dafne(`
      <p>Lo que escribes suena pesado. Si en algún momento sientes que no puedes estar a salvo, el ECU 911 atiende a cualquier hora.</p>
      <a class="boton secundario" href="tel:911">${icono('telefono')} ECU 911 · 24 horas</a>`, { html: true, clase: 'apoyo' });
    await dafne('¿Quieres que hagamos una pausa juntos?');
    if ((await opciones([{ etiqueta: 'Sí, una pausa', valor: 'si' }, { etiqueta: 'Estoy bien, sigo', valor: 'no' }])) === 'si') await contencion();
  }

  // ── Tareas y tests, desde los botones de la portada ──────────────────────

  async function mostrarTareas() {
    const lista = tareas.pendientes();
    if (!lista.length) {
      await dafne('No tienes tareas pendientes. Las que entregaste están en Menú → Mis tareas.');
      return;
    }
    await dafne(lista.length === 1 ? 'Tienes una tarea pendiente:' : `Tienes ${lista.length} tareas pendientes:`);
    await dafne(`<ul class="lista-chat">${lista.map((t) => `<li><strong>${esc(t.material.titulo)}</strong>${t.vence ? ` <span class="suave">· ${esc(tareas.cuando(t).toLowerCase())}</span>` : ''}</li>`).join('')}</ul>`, { html: true });
    const eleccion = await opciones([
      ...lista.map((t) => ({ etiqueta: `Hacer «${t.material.titulo}»`, valor: t.id })),
      { etiqueta: 'Después', valor: null },
    ]);
    if (eleccion) { ocupada = false; tareas.abrir(lista.find((t) => t.id === eleccion), volverAlChat); throw SALIR; }
  }

  async function mostrarTests() {
    const lista = tareas.cuestionariosPendientes();
    if (!lista.length) {
      await dafne('No tienes cuestionarios pendientes. Cuando tu terapeuta te envíe uno, aparecerá aquí.');
      return;
    }
    await dafne(lista.length === 1 ? 'Tienes un cuestionario pendiente:' : `Tienes ${lista.length} cuestionarios pendientes:`);
    await dafne(`<ul class="lista-chat">${lista.map((t) => `<li><strong>${esc(t.material.titulo)}</strong></li>`).join('')}</ul>`, { html: true });
    const eleccion = await opciones([
      ...lista.map((t) => ({ etiqueta: `Responder «${t.material.titulo}»`, valor: t.id })),
      { etiqueta: 'Después', valor: null },
    ]);
    if (eleccion) await cuestionario(lista.find((t) => t.id === eleccion));
  }

  // ── Cuestionarios (PHQ-9, GAD-7) ──────────────────────────────────────────
  // Una pregunta por mensaje y las opciones como botones. Las palabras son las
  // del instrumento (con "usted"): un cuestionario validado no se reescribe.
  // Cada respuesta se guarda como borrador; al final, el paciente revisa y
  // envía. El puntaje y el aviso de riesgo los calcula la base (db/23).

  async function cuestionario(t) {
    const def = t.material.campos[0];
    const terapeuta = terapeutaDe(t);
    const r = { ...(t.respuestas || {}) };
    const empezado = def.items.some((i) => r[i.clave] != null);
    await dafne(empezado ? `Sigamos con «${t.material.titulo}» donde lo dejaste.` : `«${t.material.titulo}». ${t.material.intro}`);
    if (!empezado) await dafne(`Tus respuestas le llegan a ${terapeuta}.`, { clase: 'suave' });
    await dafne(def.instruccion);
    const guardarBorrador = () => sb.rpc('guardar_tarea', { p_tarea: t.id, p_respuestas: r, p_entregar: false })
      .then(({ error }) => { if (!error) t.respuestas = { ...r }; });
    for (let i = 0; i < def.items.length; i += 1) {
      const item = def.items[i];
      if (r[item.clave] != null) continue;
      await dafne(`${i + 1} de ${def.items.length}. ${item.texto}`);
      r[item.clave] = await opciones(def.opciones.map((o) => ({ etiqueta: o.t, valor: o.v })));
      guardarBorrador();
      if (def.riesgo?.item === item.clave && r[item.clave] >= 1) await riesgoEnCuestionario(terapeuta, r[item.clave]);
    }
    if (def.dificultad && r[def.dificultad.clave] == null) {
      await dafne(def.dificultad.texto);
      r[def.dificultad.clave] = await opciones(def.dificultad.opciones);
      guardarBorrador();
    }
    for (;;) {
      await dafne(`Listo. ¿Se lo envío a ${terapeuta}?`);
      const accion = await opciones([
        { etiqueta: 'Enviar', valor: 'enviar' },
        { etiqueta: 'Ver mis respuestas', valor: 'ver' },
        { etiqueta: 'Después', valor: 'despues' },
      ]);
      if (accion === 'ver') {
        await dafne(respuestasCuestionarioHTML(def, r), { html: true });
        continue;
      }
      if (accion === 'despues') return dafne('Está bien. Quedó guardado y lo puedes enviar cuando quieras.');
      const { error } = await sb.rpc('guardar_tarea', { p_tarea: t.id, p_respuestas: r, p_entregar: true });
      if (error) { await dafne(`No se pudo enviar: ${mensajeDe(error)}`); continue; }
      Object.assign(t, { estado: 'entregada', entregada_en: new Date().toISOString(), respuestas: { ...r } });
      return celebrar(`Enviado. ${terapeuta} lo va a ver antes de tu próxima sesión. Gracias por responderlo.`);
    }
  }

  function respuestasCuestionarioHTML(def, r) {
    const texto = (v) => def.opciones.find((o) => o.v === v)?.t ?? '';
    return `<ol class="lista-chat">${def.items.map((i) => `<li>${esc(i.texto)}: <strong>${esc(texto(r[i.clave]))}</strong></li>`).join('')}</ol>
      ${def.dificultad && r[def.dificultad.clave] ? `<p class="suave">${esc(r[def.dificultad.clave])}</p>` : ''}`;
  }

  // El ítem de riesgo (PHQ-9, 9): la ayuda primero, en el momento. El aviso al
  // terapeuta, con la respuesta, lo crea la base al enviar.
  async function riesgoEnCuestionario(terapeuta, valor) {
    ponerCara('serena');
    await dafne(`
      <p>Gracias por responder esto con sinceridad. Si piensas en hacerte daño, no tienes que sostenerlo en soledad.</p>
      <a class="boton" href="tel:911">Llamar al ECU 911 · 24 horas</a>
      <a class="boton secundario" href="tel:171">Línea 171 · opción 6 · apoyo psicológico</a>
      ${tareas.planDeCrisis()}
      <p class="nota">Cuando envíes el cuestionario, ${esc(terapeuta)} recibirá un aviso con esta respuesta. Lo verá en su horario de trabajo: no es una respuesta inmediata. Si necesitas ayuda ahora, llama.</p>`,
    { html: true, clase: 'crisis-chat' });
    await opciones(['Sigo con el cuestionario']);
  }

  // ── Un día del historial ──────────────────────────────────────────────────

  async function verDia(fecha, filtro = 'todo') {
    const quiero = (tipo) => filtro === 'todo' || filtro === tipo;
    const partes = quiero('sesion') ? estado.partes.filter((p) => p.fecha === fecha) : [];
    const entregadas = quiero('tarea') ? estado.tareas.filter((t) => t.entregada_en && diaLocal(t.entregada_en) === fecha) : [];
    let entradas = [];
    if (quiero('diario')) {
      try { if ((await diario.prepararClave()) === 'lista') entradas = diario.entradas().filter((e) => diaLocal(e.creado_en) === fecha); } catch { /* sin diario */ }
    }
    const nombre = new Date(fecha + 'T12:00:00').toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' });
    if (!partes.length && !entregadas.length && !entradas.length) return dafne(`El ${nombre} no tengo nada guardado.`);
    await dafne(`Esto es lo del ${nombre}:`);
    for (const p of partes) {
      await tarjetaParte(p);
      if (p.gps) {
        await dafne(`<p class="sub">Cómo te fue (GPS)</p><ul class="lista-chat">
          ${GPS.afirmaciones.map((a) => `<li>${esc(a.texto)} <strong>${esc(p.gps[a.clave])}</strong></li>`).join('')}
          ${GPS.abiertas.filter((a) => p.gps[a.clave]).map((a) => `<li>${esc(a.texto)} <em>${esc(p.gps[a.clave])}</em></li>`).join('')}</ul>`, { html: true });
      }
    }
    for (const e of entradas) {
      const pl = DIARIOS.find((d) => d.clave === e.tipo);
      const hora = new Date(e.creado_en).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
      const cuerpo = e.contenido ? (pl?.pasos || []).map((x) => bloqueLectura(x, e.contenido.respuestas?.[x.clave])).join('') : '<p>No se pudo leer con tu código.</p>';
      await dafne(`<p class="etiqueta-pequena">Tu diario · ${esc(pl?.titulo || 'Entrada')} · ${esc(hora)} · solo tú</p>${cuerpo}`, { html: true, clase: 'tarjeta-parte' });
    }
    for (const t of entregadas) {
      const cuerpo = tareas.esCuestionario(t)
        ? respuestasCuestionarioHTML(t.material.campos[0], t.respuestas || {})
        : (t.material.campos || []).map((x) => bloqueLectura(x, t.respuestas?.[x.clave])).join('');
      await dafne(`<p class="etiqueta-pequena">Entregaste «${esc(t.material.titulo)}»</p>${cuerpo}`, { html: true, clase: 'tarjeta-parte' });
    }
  }

  // ── Entrar y volver ───────────────────────────────────────────────────────

  // Desde la portada. `intencion`: 'agenda' (tocar a Dafne o un globo),
  // 'diario', 'tareas', 'tests' o 'dia' (con `fecha`, desde el historial).
  // La primera vez en la sesión, Dafne saluda; después sigue el mismo hilo.
  async function abrir({ intencion = 'agenda', fecha, filtro, tema, plantilla } = {}) {
    await cargarTodo();
    const primeraVez = !historial.length;
    interrumpir();
    conMenu = true;
    pintarChat();
    ocupada = true;
    if (intencion === 'agenda') return agenda({ saludar: primeraVez, listar: true });
    // Desde "Ayuda ahora", "lo estoy pasando muy mal": la contención, sin triaje.
    if (intencion === 'contencion') return correr(async () => {
      if ((await contencion()) === 'cierre') {
        await dafne('¿Quieres anotar en tu diario lo que pasó, para llevarlo a sesión?');
        if ((await opciones([{ etiqueta: 'Sí', valor: 'si' }, { etiqueta: 'Ahora no', valor: 'no' }])) === 'si') await diarioSobre('lo que pasó hoy');
      }
    });
    if (primeraVez) {
      const nombre = primerNombre(estado.paciente.nombre_visible);
      await dafne(`${saludo()}${nombre ? ', ' + nombre : ''}.`);
    }
    const conPlantilla = DIARIOS.find((d) => d.clave === plantilla);
    const guion = { diario: conPlantilla ? () => diarioGuiado(conPlantilla) : tema ? () => diarioSobre(tema) : elegirDiario, tareas: mostrarTareas, tests: mostrarTests, dia: () => verDia(fecha, filtro) }[intencion];
    correr(guion || (() => {}));
  }

  // Al volver de otra pantalla: el hilo sigue, se actualiza lo pendiente y
  // Dafne pregunta si siguen (sin volver a saludar).
  async function volverAlChat() {
    if (!historial.length) return abrir();
    try { await cargarTodo(); } catch { /* con lo que hay en memoria */ }
    esperandoTexto = null;   // lo que quedó a medias en otra pantalla no sigue
    conMenu = true;
    pintarChat();
    ocupada = true;
    agenda();
  }

  async function contarGps(parte) {
    if (!historial.length) await cargarTodo();
    pintarChat();
    correr(() => gps(parte));
  }

  return { abrir, volverAlChat, contarGps, bienvenida };
}

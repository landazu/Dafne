// Dafne: la conversación que guía al paciente. Es el inicio de la app.
//
// Decisión de David (28 sep): la app se siente como WhatsApp. Al abrir, Dafne
// guía: el resumen de la sesión y el GPS, las tareas pendientes y el diario,
// que se escribe o se dicta aquí mismo. Los módulos (sesiones, tareas, diario,
// privacidad) siguen existiendo: Dafne los abre.
//
// Todavía SIN IA. Cada mensaje de Dafne está escrito aquí y depende de lo que
// hay (parte nuevo, GPS pendiente, tareas, borrador del diario). Lo que el
// paciente escribe libremente se le ofrece guardar en su diario: no hay nadie
// "leyendo" al otro lado y Dafne no finge responder. Cuando llegue la IA
// (ia.js), entra en estos mismos lugares.
//
// El hilo vive solo en memoria mientras la app está abierta: al volver de otra
// pantalla sigue donde estaba; al abrir la app de nuevo, Dafne saluda otra vez.
// Nada del hilo se guarda en el servidor.

import { DIARIOS, CIERRES } from './plantillas.js';
import { crearFormulario } from './formulario.js';
import { nivelDeRiesgo, RIESGO } from './riesgo.js';
import { respuestaDeDafne } from './ia.js';
import { icono, saludo } from './ui.js';

export function crearChat(ctx) {
  const {
    sb, esc, pintar, estado, GPS, diario, tareas, cargarTodo, primerNombre, fechaSesion,
    gpsPendiente, acuerdosMarcables, enlazarAcuerdos, parrafos, mensajeDe,
    pantallaSesiones, pantallaPrivacidad, pantallaCrisis,
  } = ctx;
  const { renderPaso, enlazarPaso, leerPaso, tieneContenido, textoDe, resumenCorto } = crearFormulario({ esc });

  const historial = [];      // HTML de las burbujas ya mostradas (solo en memoria)
  let esperandoTexto = null; // resolver de una pregunta abierta
  let ocupada = false;       // Dafne está en medio de un guion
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
          <img src="anillo.png" alt="" width="38" height="38" class="chat-avatar">
          <div class="chat-quien">
            <h1 tabindex="-1">Dafne</h1>
            <p>te acompaña entre sesiones · es una IA</p>
          </div>
          <a class="chat-urgente" href="#" id="c-urgente" aria-label="Ayuda urgente">${icono('telefono')}<span>Ayuda</span></a>
          <details class="chat-menu">
            <summary aria-label="Más opciones"><span aria-hidden="true">⋯</span></summary>
            <nav>
              <button type="button" data-ir="sesiones">Mis sesiones</button>
              <button type="button" data-ir="tareas">Mis tareas</button>
              <button type="button" data-ir="diario">Mi diario</button>
              <button type="button" data-ir="privacidad">Mi privacidad</button>
            </nav>
          </details>
        </header>
        <div id="hilo" class="hilo" role="log" aria-live="polite">${historial.join('')}</div>
        <div id="rapidas" class="respuestas-rapidas"></div>
        <form id="compositor" class="compositor" novalidate>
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
    document.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', () => {
      ({ sesiones: pantallaSesiones, tareas: tareas.pantallaLista, diario: diario.abrir, privacidad: pantallaPrivacidad })[b.dataset.ir]();
    }));
    const campo = document.getElementById('mensaje');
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
    $hilo()?.insertAdjacentHTML('beforeend', html);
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

  const yo = (texto) => agregar(`<div class="burbuja mia">${esc(texto)}</div>`);

  // ── Respuestas del paciente ───────────────────────────────────────────────

  const limpiarRapidas = () => { const r = document.getElementById('rapidas'); if (r) r.innerHTML = ''; };

  // Botones de respuesta rápida. Devuelve el valor elegido; lo elegido queda
  // en el hilo como burbuja del paciente.
  function opciones(lista) {
    return new Promise((resolver) => {
      const r = document.getElementById('rapidas');
      r.innerHTML = lista.map((o, i) => `<button type="button" data-i="${i}">${esc(typeof o === 'object' ? o.etiqueta : o)}</button>`).join('');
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

  // ── El guion al abrir ─────────────────────────────────────────────────────

  async function saludar() {
    const nombre = primerNombre(estado.paciente.nombre_visible);
    await dafne(`${saludo()}${nombre ? ', ' + nombre : ''}.`);

    const ultimo = estado.partes[0];
    if (ultimo && !ultimo.visto) {
      await dafne(`${terapeutaDe(ultimo)} te dejó el resumen de tu sesión del ${fechaSesion(ultimo.fecha)}:`);
      await tarjetaParte(ultimo);
      sb.rpc('marcar_parte_visto', { p_parte: ultimo.id }).then(({ error }) => { if (!error) ultimo.visto = true; });
      if (gpsPendiente(ultimo)) {
        await dafne('¿Qué te pareció esta sesión?');
        if ((await opciones([{ etiqueta: 'Te cuento', valor: 'si' }, { etiqueta: 'Más tarde', valor: 'no' }])) === 'si') await gps(ultimo);
        else await dafne('Está bien. Me lo puedes contar cuando quieras.');
      }
    } else if (ultimo && gpsPendiente(ultimo)) {
      await dafne(`Todavía me puedes contar qué te pareció tu sesión del ${fechaSesion(ultimo.fecha)}.`);
      if ((await opciones([{ etiqueta: 'Te cuento', valor: 'si' }, { etiqueta: 'Ahora no', valor: 'no' }])) === 'si') await gps(ultimo);
    }

    await ofrecerTareas();
    await ofrecerDiario();
    if (estado.proxima) await dafne(`Tu próxima sesión es el ${fechaSesion(estado.proxima)}.`);
  }

  async function tarjetaParte(p) {
    await dafne(`
      <p class="etiqueta-pequena">Sesión ${esc(p.numero)} · ${esc(fechaSesion(p.fecha))}</p>
      <div class="resumen">${parrafos(p.resumen)}</div>
      ${p.acuerdos?.length ? `<p class="sub">Lo que acordaron</p>${acuerdosMarcables(p)}<p class="nota">Márcalos cuando los hagas. Solo tú ves lo que marcas.</p>` : ''}`,
    { html: true, clase: 'tarjeta-parte' });
    enlazarAcuerdos($hilo().lastElementChild);
  }

  async function ofrecerTareas() {
    const pendientes = tareas.pendientes();
    if (!pendientes.length) return;
    if (pendientes.length === 1) {
      const t = pendientes[0];
      await dafne(`También tienes una tarea pendiente: «${t.material.titulo}»${t.vence ? ', ' + tareas.cuando(t).toLowerCase() : ''}.`);
    } else {
      await dafne(`También tienes ${pendientes.length} tareas pendientes:`);
      await dafne(`<ul class="lista-chat">${pendientes.map((t) => `<li><strong>${esc(t.material.titulo)}</strong>${t.vence ? ` <span class="suave">· ${esc(tareas.cuando(t).toLowerCase())}</span>` : ''}</li>`).join('')}</ul>`, { html: true });
    }
    const eleccion = await opciones([
      ...pendientes.map((t) => ({ etiqueta: pendientes.length === 1 ? 'Hacerla ahora' : `Hacer «${t.material.titulo}»`, valor: t.id })),
      { etiqueta: 'Después', valor: null },
    ]);
    if (eleccion) { ocupada = false; tareas.abrir(estado.tareas.find((t) => t.id === eleccion), volverAlChat); throw SALIR; }
  }

  async function ofrecerDiario() {
    const borrador = await leerBorradorSeguro();
    if (borrador) {
      const p = DIARIOS.find((d) => d.clave === borrador.tipo);
      await dafne(`Dejaste a medias una entrada de tu diario («${p.titulo}»). ¿Seguimos?`);
      const r = await opciones([{ etiqueta: 'Sigamos', valor: 'seguir' }, { etiqueta: 'Descartarla', valor: 'descartar' }, { etiqueta: 'Después', valor: 'despues' }]);
      if (r === 'seguir') return diarioGuiado(p, borrador);
      if (r === 'descartar') { diario.descartarBorrador(); await dafne('Listo, la descarté.'); }
      return;
    }
    await dafne('Cuando quieras, cuéntame cómo estás. Lo que me escribas lo puedo guardar en tu diario: es privado, solo tú lo lees. Puedes escribirlo o dictarlo.');
  }

  // El menú de siempre, al final de cada conversación.
  function menu() {
    opciones([
      { etiqueta: 'Escribir en mi diario', valor: 'diario' },
      ...(tareas.pendientes().length ? [{ etiqueta: 'Mis tareas', valor: 'tareas' }] : []),
      ...(estado.partes.length ? [{ etiqueta: 'Mis sesiones', valor: 'sesiones' }] : []),
    ]).then(async (v) => {
      if (v === 'diario') return correr(() => elegirDiario());
      if (v === 'tareas') return tareas.pantallaLista();
      if (v === 'sesiones') return pantallaSesiones();
    });
  }

  // Corre un guion y al terminar vuelve al menú. SALIR corta sin volver
  // (se abrió otra pantalla).
  const SALIR = Symbol('salir');
  async function correr(guion) {
    ocupada = true;
    try { await guion(); } catch (e) {
      if (e === SALIR) return;
      await dafne(`No pude completar eso: ${mensajeDe(e)}`);
    }
    ocupada = false;
    menu();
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
    await dafne(`Gracias. Esto le llega a ${terapeuta}.`);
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

  async function diarioGuiado(p, borrador = null) {
    if (!(await asegurarDiario())) return;
    const r = borrador?.respuestas || {};
    const inicio = borrador?.inicio || Date.now();
    if (!borrador && p.intro) await dafne(p.intro);
    await dafne('Solo tú vas a leer esto.', { clase: 'suave' });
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
      sb.rpc('registrar_alerta_privada', { p_origen: 'diario', p_nivel: 3 });
      await crisisEnChat();
    } else if (!yaAvisado && nivel === RIESGO.POSIBLE) {
      await apoyoEnChat();
    }
    const nombradas = Object.values(r).filter((v) => v && typeof v === 'object' && Array.isArray(v.palabras))
      .flatMap((v) => [...v.palabras, v.propia].filter(Boolean));
    await dafne(`Guardado en tu diario. ${nombradas.length ? `Hoy le pusiste nombre a: ${nombradas.join(', ')}. ` : ''}${CIERRES[Math.floor(Math.random() * CIERRES.length)]}`);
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
  // Sin IA, Dafne no inventa respuestas: ofrece guardarlo en el diario. Si hay
  // una señal de riesgo, primero la ayuda.

  function escribioLibre(texto) {
    yo(texto);
    correr(async () => {
      const nivel = nivelDeRiesgo(texto);
      if (nivel === RIESGO.CLARO) {
        sb.rpc('registrar_alerta_privada', { p_origen: 'chat', p_nivel: 3 });
        await crisisEnChat();
      } else if (nivel === RIESGO.POSIBLE) {
        await apoyoEnChat();
      }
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
    });
  }

  // ── Riesgo, dentro de la conversación ─────────────────────────────────────

  async function crisisEnChat() {
    await dafne(`
      <p><strong>Esto que me cuentas es muy importante.</strong> Suena a que estás pasando por algo muy difícil. No tienes que sostenerlo en soledad.</p>
      <a class="boton" href="tel:171">Llamar a la línea 171 · opción 6</a>
      <a class="boton" href="tel:911">Llamar al ECU 911</a>
      <p class="suave">Si puedes, busca a alguien de confianza para que te acompañe ahora.</p>
      ${tareas.planDeCrisis()}
      <p class="nota">Tu terapeuta va a recibir un aviso de que pasó algo, sin nada de lo que escribiste. Lo verá en su horario de trabajo: no es una respuesta inmediata. Si necesitas ayuda ahora, llama.</p>`,
    { html: true, clase: 'crisis-chat' });
  }

  async function apoyoEnChat() {
    await dafne(`
      <p>Lo que escribes suena pesado. Si en algún momento sientes que no puedes estar a salvo, no lo sostengas en soledad: hay alguien al otro lado, a cualquier hora.</p>
      <a class="boton secundario" href="tel:171">${icono('telefono')} Línea 171, opción 6</a>
      <p class="nota">Si quieres, llévalo a tu próxima sesión.</p>`, { html: true, clase: 'apoyo' });
  }

  // ── Entrar y volver ───────────────────────────────────────────────────────

  async function abrir() {
    await cargarTodo();
    pintarChat();
    correr(saludar);
  }

  // Al volver de otra pantalla: el hilo sigue, se actualiza lo pendiente y
  // Dafne ofrece el menú (sin volver a saludar).
  async function volverAlChat() {
    if (!historial.length) return abrir();
    try { await cargarTodo(); } catch { /* con lo que hay en memoria */ }
    esperandoTexto = null;   // lo que quedó a medias en otra pantalla no sigue
    pintarChat();
    ocupada = false;
    menu();
  }

  async function contarGps(parte) {
    if (!historial.length) await cargarTodo();
    pintarChat();
    correr(() => gps(parte));
  }

  return { abrir, volverAlChat, contarGps };
}

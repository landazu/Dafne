// Diario del paciente (v1, sin IA).
//
// Privado de verdad: se cifra en el teléfono antes de salir (cifrado.js) y
// nadie más puede leerlo, tampoco el terapeuta (db/11_diario.sql).
// Cuatro formas de escribir (plantillas.js): abierto, TCC, CFT y EFT, con los
// textos de los formatos de David. Ayuda a nombrar lo que se siente, no lo
// pone. No resuelve nada: al guardar, una línea de contención escrita por
// personas. Los lugares para la IA quedan reservados (ia.js).
//
// Se crea con las utilidades de app.js para no duplicarlas:
//   const diario = crearDiario({ sb, pintar, ... });  diario.abrir();

import { DIARIOS, CIERRES } from './plantillas.js';
import { crearFormulario } from './formulario.js';
import {
  generarCodigo, normalizarCodigo, claveDesdeCodigo, cifrar, descifrar,
  crearVerificador, codigoCorrecto,
} from './cifrado.js';
import { nivelDeRiesgo, RIESGO } from './riesgo.js';
import { respuestaDeDafne } from './ia.js';
import { icono, progreso } from './ui.js';

const CLAVE_CODIGO = 'dafne-diario-codigo';
const CLAVE_CONFIRMADO = 'dafne-diario-codigo-guardado';   // el paciente dijo que lo guardó
const CLAVE_BORRADOR = 'dafne-diario-borrador';            // entrada a medias, cifrada

export function crearDiario(ctx) {
  const {
    sb, pintar, esc, cabecera, barraCrisis, aviso, ocupado, mensajeDe,
    almacen, estado, volverAlInicio, pantallaCrisis,
  } = ctx;
  const $app = document.getElementById('app');
  const { renderPaso, enlazarPaso, leerPaso, tieneContenido: conContenido, textoDe, bloqueLectura } = crearFormulario({ esc });
  let clave = null;          // CryptoKey, solo en memoria
  let entradas = [];         // descifradas, solo en memoria

  const plantilla = (tipo) => DIARIOS.find((d) => d.clave === tipo);
  const fechaHora = (iso) => new Date(iso).toLocaleString('es-EC',
    { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  // ── Abrir: desbloquear o crear el código ──────────────────────────────────

  // Deja la clave lista para escribir, sin pintar nada (lo usa también la
  // conversación con Dafne). Devuelve 'lista', o 'recuperar' si en este
  // teléfono falta el código. Si el paciente no tiene diario, lo crea.
  let verificador = null;
  async function prepararClave() {
    if (clave) return 'lista';
    const { data: ver, error } = await sb.from('diario_claves').select('verificador, iv').maybeSingle();
    if (error) throw error;
    if (!ver) { await crearClaveNueva(); return 'lista'; }
    verificador = ver;
    const guardado = almacen.getItem(CLAVE_CODIGO);
    if (!guardado) return 'recuperar';
    const k = await claveDesdeCodigo(guardado);
    // Si el código guardado ya no abre el diario (lo reiniciaron desde otro
    // teléfono), se descarta y se pide el nuevo.
    if (!(await codigoCorrecto(k, { cifrado: ver.verificador, iv: ver.iv }))) {
      almacen.removeItem(CLAVE_CODIGO);
      return 'recuperar';
    }
    clave = k;
    await cargarEntradas();
    return 'lista';
  }

  async function abrir() {
    pintar(`${cabecera()}<main class="centro"><p class="suave" role="status">Abriendo tu diario…</p></main>${barraCrisis}`);
    try {
      if ((await prepararClave()) === 'recuperar') return pantallaRecuperar(verificador);
      pantallaLista();
    } catch (err) {
      pintar(`${cabecera(volver())}<main class="centro"><h1 tabindex="-1">No pudimos abrir tu diario</h1>
        <p>${esc(mensajeDe(err))}</p></main>${barraCrisis}`);
      enlazarVolver();
    }
  }

  const volver = (texto = 'Volver') => `<button class="enlace" id="diario-volver" type="button">${texto}</button>`;
  const enlazarVolver = (destino = volverAlInicio) =>
    document.getElementById('diario-volver')?.addEventListener('click', destino);

  // El diario se crea sin pedir nada: quien toca "Escribir" viene a
  // escribir, a veces en un mal momento (QA del 25 sep). El código de
  // recuperación se genera y queda en este teléfono; se le pide guardarlo
  // después de su primera entrada, y el diario se lo recuerda hasta que lo haga.
  async function crearClaveNueva() {
    const codigo = generarCodigo();
    const k = await claveDesdeCodigo(codigo);
    const v = await crearVerificador(k);
    const { error } = await sb.from('diario_claves')
      .insert({ paciente_id: estado.paciente.id, verificador: v.cifrado, iv: v.iv });
    if (error) throw error;
    almacen.setItem(CLAVE_CODIGO, codigo);
    almacen.removeItem(CLAVE_CONFIRMADO);
    clave = k; entradas = [];
  }

  const codigoConfirmado = () => almacen.getItem(CLAVE_CONFIRMADO) === '1';

  // El código y la casilla "lo guardé". Sirve dentro de otra pantalla (después
  // de la primera entrada) o sola (desde la lista).
  const bloqueCodigo = (codigo) => `
    <p>Tu diario se cifra en este teléfono con un <strong>código de recuperación</strong>. Lo vas a necesitar si cambias de teléfono o borras la app.</p>
    <p class="codigo-recuperacion" aria-label="Tu código de recuperación">${esc(codigo)}</p>
    <button class="boton secundario" id="copiar" type="button">Copiar el código</button>
    <p class="aviso aviso-info">Guárdalo donde guardas tus claves. Si lo pierdes, nadie puede recuperar tu diario, tampoco nosotros.</p>
    ${codigoConfirmado() ? '' : `<label class="confirmar">
      <input type="checkbox" id="guardado">
      <span>Guardé mi código en un lugar seguro.</span>
    </label>`}`;

  function enlazarCodigo(codigo, alConfirmar) {
    document.getElementById('copiar').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(codigo); aviso('Código copiado.', 'info'); }
      catch { aviso('No se pudo copiar. Anótalo a mano.', 'info'); }
    });
    document.getElementById('listo')?.addEventListener('click', () => {
      const casilla = document.getElementById('guardado');
      if (casilla && !casilla.checked) return aviso('Marca la casilla cuando lo hayas guardado.');
      if (casilla) almacen.setItem(CLAVE_CONFIRMADO, '1');
      alConfirmar();
    });
  }

  function pantallaCodigo(destino = pantallaLista) {
    if (typeof destino !== 'function') destino = pantallaLista;   // si llega un evento de clic
    const codigo = almacen.getItem(CLAVE_CODIGO);
    pintar(`
      ${cabecera(volver())}
      <main>
        <h1 tabindex="-1">Tu código de recuperación</h1>
        ${codigo ? bloqueCodigo(codigo) : `
          <p>Tu código no está en este teléfono. Se guardó en el teléfono o navegador donde escribiste por primera vez en tu diario: ábrelo ahí y entra aquí mismo para verlo.</p>
          <p>Si ya no tienes ese teléfono, puedes escribir tu código o empezar un diario nuevo.</p>
          <button class="boton" id="abrir-diario" type="button">Abrir mi diario</button>`}
        <div data-aviso hidden></div>
        ${codigo ? `<button class="boton" id="listo" type="button">${codigoConfirmado() ? 'Volver' : 'Listo'}</button>` : ''}
      </main>
      ${barraCrisis}`);
    enlazarVolver(destino);
    if (codigo) enlazarCodigo(codigo, destino);
    else document.getElementById('abrir-diario').addEventListener('click', abrir);
  }

  function pantallaRecuperar(ver) {
    pintar(`
      ${cabecera(volver())}
      <main>
        <h1 tabindex="-1">Abre tu diario</h1>
        <p>Tu diario está cifrado. En este teléfono necesitas tu código de recuperación, el que guardaste al empezar.</p>
        <form id="f-codigo-diario" novalidate>
          <label for="codigo-diario">Código de recuperación</label>
          <input id="codigo-diario" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false"
                 placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX">
          <div data-aviso hidden></div>
          <button class="boton" type="submit">Abrir</button>
        </form>
        <p class="nota"><button class="enlace" id="perdi" type="button">Perdí mi código</button></p>
      </main>
      ${barraCrisis}`, '#codigo-diario');
    enlazarVolver();
    document.getElementById('f-codigo-diario').addEventListener('submit', async (e) => {
      e.preventDefault();
      const boton = e.submitter; ocupado(boton, true); aviso('');
      try {
        const codigo = normalizarCodigo(document.getElementById('codigo-diario').value);
        const k = await claveDesdeCodigo(codigo);
        if (!(await codigoCorrecto(k, { cifrado: ver.verificador, iv: ver.iv }))) {
          ocupado(boton, false);
          return aviso('Ese código no abre tu diario. Revísalo con calma.');
        }
        almacen.setItem(CLAVE_CODIGO, codigo);
        almacen.setItem(CLAVE_CONFIRMADO, '1');   // si lo escribió, lo tiene
        clave = k;
        await cargarEntradas();
        pantallaLista();
      } catch (err) {
        ocupado(boton, false);
        aviso(err.message || mensajeDe(err));
      }
    });
    document.getElementById('perdi').addEventListener('click', async () => {
      if (!confirm('Sin tu código, las entradas que escribiste no se pueden leer, ni por ti ni por nadie. Puedes empezar un diario nuevo: las entradas anteriores se borrarán. ¿Empezar de nuevo?')) return;
      try { await empezarDeNuevo(); pantallaLista(); } catch (err) { aviso(mensajeDe(err)); }
    });
  }

  // Sin el código, lo escrito no se puede leer: se borra y se empieza un
  // diario nuevo, con un código nuevo guardado en este teléfono.
  async function empezarDeNuevo() {
    const r1 = await sb.from('diario_entradas').delete().eq('paciente_id', estado.paciente.id);
    if (r1.error) throw r1.error;
    const r2 = await sb.from('diario_claves').delete().eq('paciente_id', estado.paciente.id);
    if (r2.error) throw r2.error;
    almacen.removeItem(CLAVE_CODIGO);
    almacen.removeItem(CLAVE_BORRADOR);
    clave = null; entradas = [];
    await crearClaveNueva();
  }

  async function cargarEntradas() {
    const { data, error } = await sb.from('diario_entradas')
      .select('id, tipo, cifrado, iv, creado_en').order('creado_en', { ascending: false }).limit(200);
    if (error) throw error;
    entradas = await Promise.all((data || []).map(async (fila) => {
      try { return { ...fila, contenido: await descifrar(clave, fila) }; }
      catch { return { ...fila, contenido: null }; }
    }));
  }

  // ── Lista ─────────────────────────────────────────────────────────────────

  function vistaPrevia(entrada) {
    const r = entrada.contenido?.respuestas || {};
    const p = plantilla(entrada.tipo);
    const primero = p?.pasos.find((x) => x.tipo === 'texto' && r[x.clave]?.trim());
    return primero ? r[primero.clave].trim().slice(0, 90) : '';
  }

  // ── Borrador ──────────────────────────────────────────────────────────────
  // Una entrada a medias se guarda en este teléfono, cifrada con la misma
  // clave, mientras se escribe: si el teléfono se bloquea o el sistema cierra
  // la app, no se pierde (QA del 25 sep). Hay un solo borrador a la vez.

  async function leerBorrador() {
    const guardado = almacen.getItem(CLAVE_BORRADOR);
    if (!guardado || !clave) return null;
    try {
      const b = await descifrar(clave, JSON.parse(guardado));
      return plantilla(b.tipo) ? b : null;
    } catch {
      almacen.removeItem(CLAVE_BORRADOR);   // de otra clave o dañado
      return null;
    }
  }
  async function guardarBorrador(b, sigueAbierta = () => true) {
    if (!clave) return;
    const cifrada = JSON.stringify(await cifrar(clave, b));
    if (sigueAbierta()) almacen.setItem(CLAVE_BORRADOR, cifrada);
  }

  // Lo que está en pantalla se anota también cuando la app pasa a segundo
  // plano (bloquear el teléfono, cambiar de app, recibir una llamada).
  let anotarPantalla = null;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && anotarPantalla && document.getElementById('f-paso')) anotarPantalla();
  });
  const descartarBorrador = () => almacen.removeItem(CLAVE_BORRADOR);

  async function pantallaLista() {
    const borrador = await leerBorrador();
    const sinCodigo = !codigoConfirmado() && entradas.length > 0;
    pintar(`
      ${cabecera(volver())}
      <main>
        <h1 tabindex="-1">Tu diario</h1>
        <p class="suave">${icono('candado')} Solo tú lo lees. Ni tu terapeuta ni EJE pueden verlo.</p>
        ${borrador ? `
          <section class="tarjeta destacada" aria-labelledby="t-borrador">
            <h3 id="t-borrador">Tienes una entrada sin terminar</h3>
            <p class="suave">${esc(plantilla(borrador.tipo).titulo)} · ${esc(fechaHora(borrador.guardado_en))}</p>
            <button class="boton" id="seguir-borrador" type="button">Seguir escribiendo</button>
            <button class="enlace" id="descartar-borrador" type="button">Descartarla</button>
          </section>` : ''}
        ${sinCodigo ? `
          <section class="tarjeta" aria-labelledby="t-sin-codigo">
            <h3 id="t-sin-codigo">Guarda tu código de recuperación</h3>
            <p class="suave">Sin él no vas a poder abrir tu diario en otro teléfono.</p>
            <button class="enlace" id="guardar-codigo" type="button">Guardarlo ahora</button>
          </section>` : ''}
        <h2 class="subtitulo">Escribir</h2>
        <ul class="lista-sesiones">
          ${DIARIOS.map((d) => `
            <li><button type="button" data-nuevo="${d.clave}">
              <strong>${esc(d.titulo)}</strong>
              <span class="suave">${esc(d.resumen)}</span>
            </button></li>`).join('')}
        </ul>
        <h2 class="subtitulo">Lo que escribiste</h2>
        ${entradas.length ? `<ul class="lista-sesiones">
          ${entradas.map((e) => `
            <li><button type="button" data-entrada="${e.id}">
              <strong>${esc(plantilla(e.tipo)?.titulo || 'Entrada')}</strong>
              <span class="suave">${esc(fechaHora(e.creado_en))}</span>
              ${e.contenido ? `<span class="nota">${esc(vistaPrevia(e))}</span>` : '<span class="nota">No se pudo leer esta entrada.</span>'}
            </button></li>`).join('')}
        </ul>` : '<p class="suave">Todavía no escribiste nada. Cuando lo hagas, aparecerá aquí.</p>'}
        <p class="nota"><button class="enlace" id="ver-codigo" type="button">Ver mi código de recuperación</button></p>
      </main>
      ${barraCrisis}`);
    enlazarVolver();
    $app.querySelectorAll('[data-nuevo]').forEach((b) => b.addEventListener('click', () => {
      if (borrador && !confirm('Tienes una entrada sin terminar. Si empiezas otra, esa se descarta. ¿Empezar otra?')) return;
      descartarBorrador();
      pantallaEscribir(plantilla(b.dataset.nuevo));
    }));
    $app.querySelectorAll('[data-entrada]').forEach((b) =>
      b.addEventListener('click', () => pantallaVer(entradas.find((x) => x.id === b.dataset.entrada))));
    document.getElementById('seguir-borrador')?.addEventListener('click', () =>
      pantallaEscribir(plantilla(borrador.tipo), borrador));
    document.getElementById('descartar-borrador')?.addEventListener('click', () => {
      if (!confirm('¿Descartar la entrada sin terminar? No se puede deshacer.')) return;
      descartarBorrador();
      pantallaLista();
    });
    document.getElementById('guardar-codigo')?.addEventListener('click', pantallaCodigo);
    document.getElementById('ver-codigo').addEventListener('click', pantallaCodigo);
  }

  // ── Escribir: un paso por pantalla ────────────────────────────────────────

  function pantallaEscribir(p, borrador = null) {
    const r = borrador?.respuestas || {};   // respuestas de esta entrada
    const inicio = borrador?.inicio || Date.now();
    const pasos = p.pasos;
    let pasoActual = -1;
    let cerrada = false;                     // ya se guardó: no más borradores
    let tecleo = null;
    const tieneContenido = () => conContenido(r);

    const anotar = () => {
      if (cerrada) return Promise.resolve();
      if (!tieneContenido()) { descartarBorrador(); return Promise.resolve(); }
      return guardarBorrador({ tipo: p.clave, paso: Math.max(pasoActual, 0), respuestas: r, inicio,
        guardado_en: new Date().toISOString() }, () => !cerrada);
    };

    // Salir no pierde nada: lo escrito queda como borrador y la lista lo ofrece.
    const salir = async () => {
      clearTimeout(tecleo);
      await anotar();
      anotarPantalla = null;
      pantallaLista();
    };

    const mostrar = (i) => {
      pasoActual = i;
      anotarPantalla = null;
      if (i < 0) {
        if (!p.intro) return mostrar(0);
        pintar(`
          ${cabecera('<button class="enlace" id="esc-salir" type="button">Salir</button>')}
          <main class="centro">
            ${p.enfoque ? `<p class="etiqueta-pequena">${esc(p.enfoque)}</p>` : ''}
            <h1 tabindex="-1">${esc(p.titulo)}</h1>
            <p>${esc(p.intro)}</p>
            <p class="suave">${icono('candado')} Solo tú vas a leer esto.</p>
            <button class="boton" id="esc-empezar" type="button">Empezar</button>
          </main>
          ${barraCrisis}`);
        document.getElementById('esc-salir').addEventListener('click', salir);
        document.getElementById('esc-empezar').addEventListener('click', () => mostrar(0));
        return;
      }

      const paso = pasos[i];
      const ultimo = i === pasos.length - 1;
      pintar(`
        ${cabecera('<button class="enlace" id="esc-salir" type="button">Salir</button>')}
        <main class="centro">
          ${progreso(i + 1, pasos.length, p.enfoque || '')}
          <form id="f-paso" novalidate>
            ${renderPaso(paso, r[paso.clave])}
            <div data-aviso hidden></div>
            <div class="botones-paso">
              ${i > 0 || p.intro ? '<button class="boton secundario" id="esc-atras" type="button">Atrás</button>' : ''}
              <button class="boton" type="submit">${ultimo ? 'Guardar' : 'Siguiente'}</button>
            </div>
          </form>
        </main>
        ${barraCrisis}`, paso.tipo === 'texto' ? 'textarea' : undefined);
      enlazarPaso(paso, r);
      anotar();
      const form = document.getElementById('f-paso');
      anotarPantalla = () => { leerPaso(paso, r); anotar(); };
      // Al rato de escribir o de marcar algo, se anota el borrador.
      const programar = () => {
        clearTimeout(tecleo);
        tecleo = setTimeout(() => { if (document.body.contains(form)) anotarPantalla?.(); }, 800);
      };
      form.addEventListener('input', programar);
      form.addEventListener('click', programar);
      document.getElementById('esc-salir').addEventListener('click', () => { leerPaso(paso, r); salir(); });
      document.getElementById('esc-atras')?.addEventListener('click', () => { leerPaso(paso, r); mostrar(i - 1); });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearTimeout(tecleo);
        leerPaso(paso, r);
        if (!ultimo) return mostrar(i + 1);
        if (!tieneContenido()) return aviso('Escribe algo antes de guardar. Puede ser poco.');
        cerrada = true;
        if (!(await guardar(p, r, inicio, e.submitter))) { cerrada = false; anotar(); }
      });
    };
    mostrar(borrador ? borrador.paso : -1);
  }

  // ── Guardar ───────────────────────────────────────────────────────────────

  // Cifra y guarda una entrada. Sin pantallas: lo usan este módulo y la
  // conversación con Dafne. Lanza si no se pudo (el borrador sigue a salvo).
  async function insertarEntrada(tipo, r, inicio) {
    const entrada = { version: 1, tipo, respuestas: r, escrito_en: new Date().toISOString() };
    const { cifrado, iv } = await cifrar(clave, entrada);
    const { data, error } = await sb.from('diario_entradas')
      .insert({ paciente_id: estado.paciente.id, tipo, cifrado, iv })
      .select('id, tipo, creado_en').single();
    if (error) throw error;
    entradas.unshift({ ...data, contenido: entrada });
    descartarBorrador();
    // Estadística de uso: lo único del diario que ve el terapeuta.
    const minutos = Math.max(1, Math.round((Date.now() - inicio) / 60000));
    sb.rpc('sumar_uso', { p_modulo: 'diario', p_eventos: 1, p_minutos: minutos });
    return entrada;
  }

  // Devuelve false si no se pudo guardar (el borrador sigue a salvo).
  async function guardar(p, r, inicio, boton) {
    ocupado(boton, true); aviso('');
    let entrada;
    try {
      entrada = await insertarEntrada(p.clave, r, inicio);
      anotarPantalla = null;
    } catch (err) {
      ocupado(boton, false);
      aviso(mensajeDe(err) + ' Lo que escribiste quedó guardado en este teléfono.');
      return false;
    }
    const nivel = nivelDeRiesgo(textoDe(r));
    if (nivel === RIESGO.CLARO) {
      // Alerta SIN contenido: el terapeuta sabe que pasó algo y cuándo, no qué.
      sb.rpc('registrar_alerta_privada', { p_origen: 'diario', p_nivel: 2 });   // 3 si llega al 911
      pantallaCrisis({ origen: 'diario', alContinuar: () => pantallaGuardado(p, entrada, { trasCrisis: true }) });
    } else {
      pantallaGuardado(p, entrada, { posibleRiesgo: nivel === RIESGO.POSIBLE });
    }
    return true;
  }

  async function pantallaGuardado(p, entrada, { trasCrisis = false, posibleRiesgo = false } = {}) {
    const nombradas = Object.values(entrada.respuestas)
      .filter((v) => v && typeof v === 'object' && Array.isArray(v.palabras))
      .flatMap((v) => [...v.palabras, v.propia].filter(Boolean));
    const cierre = CIERRES[Math.floor(Math.random() * CIERRES.length)];
    // Después de la primera entrada, una sola vez, se pide guardar el código.
    // Justo después de una crisis no: la lista se lo recordará otro día.
    const codigo = almacen.getItem(CLAVE_CODIGO);
    const pedirCodigo = !trasCrisis && !codigoConfirmado() && codigo;
    pintar(`
      ${cabecera()}
      <main class="centro">
        <h1 tabindex="-1">Guardado</h1>
        <p class="suave">${icono('candado')} Solo tú lo puedes leer.</p>
        ${nombradas.length ? `<p>Hoy le pusiste nombre a: <strong>${esc(nombradas.join(', '))}</strong>.</p>` : ''}
        <p>${esc(cierre)}</p>
        ${p.cierre ? `<p class="suave">${esc(p.cierre)}</p>` : ''}
        ${posibleRiesgo ? `
          <section class="tarjeta apoyo" aria-labelledby="t-apoyo">
            <p id="t-apoyo">Lo que escribiste suena pesado. Si en algún momento sientes que no puedes estar a salvo, no lo sostengas en soledad: el ECU 911 atiende a cualquier hora.</p>
            <a class="boton secundario" href="tel:911">${icono('telefono')} ECU 911 · 24 horas</a>
            <a class="boton secundario" href="tel:171">${icono('telefono')} Línea 171 · opción 6 · apoyo psicológico</a>
            <p class="nota">Si quieres, llévalo a tu próxima sesión.</p>
          </section>` : ''}
        <div id="dafne-responde"></div>
        ${pedirCodigo ? `
          <section class="tarjeta" aria-labelledby="t-codigo">
            <h2 id="t-codigo">Un paso más, solo esta vez</h2>
            ${bloqueCodigo(codigo)}
            <div data-aviso hidden></div>
            <button class="boton" id="listo" type="button">Listo</button>
            <button class="enlace" id="despues" type="button">Más tarde</button>
          </section>` : ''}
        <div class="acciones" ${pedirCodigo ? 'hidden' : ''}>
          <button class="boton" id="a-diario" type="button">Volver a mi diario</button>
          <button class="boton secundario" id="a-inicio" type="button">Ir al inicio</button>
        </div>
      </main>
      ${barraCrisis}`);
    document.getElementById('a-diario').addEventListener('click', pantallaLista);
    document.getElementById('a-inicio').addEventListener('click', volverAlInicio);
    if (pedirCodigo) {
      const cerrarCodigo = () => {
        $app.querySelector('[aria-labelledby="t-codigo"]').remove();
        $app.querySelector('.acciones').hidden = false;
      };
      enlazarCodigo(codigo, cerrarCodigo);
      document.getElementById('despues').addEventListener('click', cerrarCodigo);
    }
    // Lugar reservado para la IA: hoy devuelve null y no se muestra nada.
    const respuesta = await respuestaDeDafne(entrada);
    const lugar = document.getElementById('dafne-responde');
    if (respuesta && lugar) lugar.innerHTML = `<section class="tarjeta destacada"><p>${esc(respuesta)}</p></section>`;
  }

  // ── Ver una entrada ───────────────────────────────────────────────────────

  function pantallaVer(entrada) {
    const p = plantilla(entrada.tipo);
    const r = entrada.contenido?.respuestas || {};
    const bloque = (paso) => bloqueLectura(paso, r[paso.clave]);
    pintar(`
      ${cabecera(volver())}
      <main>
        <h1 tabindex="-1">${esc(p?.titulo || 'Entrada')}</h1>
        <p class="suave">${esc(fechaHora(entrada.creado_en))} · ${icono('candado')} solo tú</p>
        <section class="tarjeta resumen">
          ${entrada.contenido ? p.pasos.map(bloque).join('') : '<p>No se pudo leer esta entrada con tu código.</p>'}
        </section>
        <div data-aviso hidden></div>
        <button class="boton secundario peligro" id="borrar" type="button">Borrar esta entrada</button>
      </main>
      ${barraCrisis}`);
    enlazarVolver(pantallaLista);
    document.getElementById('borrar').addEventListener('click', async (e) => {
      if (!confirm('¿Borrar esta entrada? No se puede deshacer.')) return;
      ocupado(e.currentTarget, true);
      const { error } = await sb.from('diario_entradas').delete().eq('id', entrada.id);
      if (error) { ocupado(e.currentTarget, false); return aviso(mensajeDe(error)); }
      entradas = entradas.filter((x) => x.id !== entrada.id);
      pantallaLista();
    });
  }

  // ── Exportar ──────────────────────────────────────────────────────────────
  // Para "Descargar mis datos" (portabilidad, LOPDP): el diario legible,
  // descifrado aquí mismo. Solo se puede si este teléfono tiene el código.

  async function exportar() {
    const codigo = almacen.getItem(CLAVE_CODIGO);
    if (!codigo) return null;
    const k = clave || await claveDesdeCodigo(codigo);
    const { data, error } = await sb.from('diario_entradas')
      .select('tipo, cifrado, iv, creado_en').order('creado_en');
    if (error) throw error;
    return Promise.all((data || []).map(async (fila) => {
      const p = plantilla(fila.tipo);
      const base = { escrita_en: fila.creado_en, formato: p?.titulo || fila.tipo };
      try {
        const r = (await descifrar(k, fila)).respuestas || {};
        return {
          ...base,
          respuestas: (p?.pasos || [])
            .filter((x) => x.tipo !== 'pausa' && r[x.clave] != null && r[x.clave] !== '')
            .map((x) => ({ pregunta: x.pregunta, respuesta: r[x.clave] })),
        };
      } catch {
        return { ...base, respuestas: null, nota: 'No se pudo leer con el código de este teléfono.' };
      }
    }));
  }

  return {
    abrir, exportar, pantallaCodigo,
    // Para la conversación con Dafne:
    prepararClave, empezarDeNuevo, insertarEntrada, leerBorrador, guardarBorrador, descartarBorrador,
    // Las entradas ya descifradas (después de prepararClave): para el historial.
    entradas: () => entradas,
    codigoPendiente: () => !codigoConfirmado() && !!almacen.getItem(CLAVE_CODIGO) && entradas.length > 0,
  };
}

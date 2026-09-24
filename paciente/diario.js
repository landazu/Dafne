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

import { DIARIOS, CUADRANTES, CIERRES } from './plantillas.js';
import {
  generarCodigo, normalizarCodigo, claveDesdeCodigo, cifrar, descifrar,
  crearVerificador, codigoCorrecto,
} from './cifrado.js';
import { hayRiesgo } from './riesgo.js';
import { respuestaDeDafne } from './ia.js';
import { icono, progreso } from './ui.js';

const CLAVE_CODIGO = 'dafne-diario-codigo';

export function crearDiario(ctx) {
  const {
    sb, pintar, esc, cabecera, barraCrisis, aviso, ocupado, mensajeDe,
    almacen, estado, volverAlInicio, pantallaCrisis,
  } = ctx;
  const $app = document.getElementById('app');
  let clave = null;          // CryptoKey, solo en memoria
  let entradas = [];         // descifradas, solo en memoria

  const plantilla = (tipo) => DIARIOS.find((d) => d.clave === tipo);
  const fechaHora = (iso) => new Date(iso).toLocaleString('es-EC',
    { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  // ── Abrir: desbloquear o crear el código ──────────────────────────────────

  async function abrir() {
    pintar(`${cabecera()}<main class="centro"><p class="suave" role="status">Abriendo tu diario…</p></main>${barraCrisis}`);
    try {
      const { data: ver, error } = await sb.from('diario_claves').select('verificador, iv').maybeSingle();
      if (error) throw error;
      if (!ver) return pantallaCrear();
      if (!clave) {
        const guardado = almacen.getItem(CLAVE_CODIGO);
        if (!guardado) return pantallaRecuperar(ver);
        const k = await claveDesdeCodigo(guardado);
        // Si el código guardado ya no abre el diario (lo reiniciaron desde otro
        // teléfono), se descarta y se pide el nuevo.
        if (!(await codigoCorrecto(k, { cifrado: ver.verificador, iv: ver.iv }))) {
          almacen.removeItem(CLAVE_CODIGO);
          return pantallaRecuperar(ver);
        }
        clave = k;
      }
      await cargarEntradas();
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

  function pantallaCrear() {
    const codigo = generarCodigo();
    pintar(`
      ${cabecera(volver())}
      <main>
        <h1 tabindex="-1">Tu diario es solo tuyo</h1>
        <p>Lo que escribas aquí se cifra en este teléfono antes de guardarse. Ni tu terapeuta ni EJE pueden leerlo.</p>
        <p>Para eso existe este <strong>código de recuperación</strong>. Lo vas a necesitar si cambias de teléfono o borras la app.</p>
        <p class="codigo-recuperacion" aria-label="Tu código de recuperación">${esc(codigo)}</p>
        <button class="boton secundario" id="copiar" type="button">Copiar el código</button>
        <p class="aviso aviso-info">Guárdalo donde guardas tus claves. Si lo pierdes, nadie puede recuperar tu diario, tampoco nosotros.</p>
        <label class="confirmar">
          <input type="checkbox" id="guardado">
          <span>Guardé mi código en un lugar seguro.</span>
        </label>
        <div data-aviso hidden></div>
        <button class="boton" id="empezar" type="button">Empezar mi diario</button>
      </main>
      ${barraCrisis}`);
    enlazarVolver();
    document.getElementById('copiar').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(codigo); aviso('Código copiado.', 'info'); }
      catch { aviso('No se pudo copiar. Anótalo a mano.', 'info'); }
    });
    document.getElementById('empezar').addEventListener('click', async (e) => {
      if (!document.getElementById('guardado').checked) return aviso('Confirma que guardaste tu código.');
      ocupado(e.currentTarget, true);
      try {
        const k = await claveDesdeCodigo(codigo);
        const v = await crearVerificador(k);
        const { error } = await sb.from('diario_claves')
          .insert({ paciente_id: estado.paciente.id, verificador: v.cifrado, iv: v.iv });
        if (error) throw error;
        almacen.setItem(CLAVE_CODIGO, codigo);
        clave = k; entradas = [];
        pantallaLista();
      } catch (err) {
        ocupado(e.currentTarget, false);
        aviso(mensajeDe(err));
      }
    });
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
      const r1 = await sb.from('diario_entradas').delete().eq('paciente_id', estado.paciente.id);
      const r2 = await sb.from('diario_claves').delete().eq('paciente_id', estado.paciente.id);
      if (r1.error || r2.error) return aviso(mensajeDe(r1.error || r2.error));
      almacen.removeItem(CLAVE_CODIGO);
      clave = null; entradas = [];
      pantallaCrear();
    });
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

  function pantallaLista() {
    pintar(`
      ${cabecera(volver())}
      <main>
        <h1 tabindex="-1">Tu diario</h1>
        <p class="suave">${icono('candado')} Solo tú lo lees. Ni tu terapeuta ni EJE pueden verlo.</p>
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
    $app.querySelectorAll('[data-nuevo]').forEach((b) =>
      b.addEventListener('click', () => pantallaEscribir(plantilla(b.dataset.nuevo))));
    $app.querySelectorAll('[data-entrada]').forEach((b) =>
      b.addEventListener('click', () => pantallaVer(entradas.find((x) => x.id === b.dataset.entrada))));
    document.getElementById('ver-codigo').addEventListener('click', () => {
      alert('Tu código de recuperación:\n\n' + (almacen.getItem(CLAVE_CODIGO) || 'No está guardado en este teléfono.'));
    });
  }

  // ── Escribir: un paso por pantalla ────────────────────────────────────────

  function pantallaEscribir(p) {
    const r = {};                       // respuestas de esta entrada
    const inicio = Date.now();
    const pasos = p.pasos;
    const tieneContenido = () => Object.values(r).some((v) =>
      (typeof v === 'string' && v.trim()) || (Array.isArray(v) && v.length) ||
      (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).some((x) => (Array.isArray(x) ? x.length : x !== '' && x != null))));

    const salir = () => {
      if (tieneContenido() && !confirm('¿Salir sin guardar? Lo que escribiste en esta entrada se perderá.')) return;
      pantallaLista();
    };

    const mostrar = (i) => {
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
      document.getElementById('esc-salir').addEventListener('click', () => { leerPaso(paso, r); salir(); });
      document.getElementById('esc-atras')?.addEventListener('click', () => { leerPaso(paso, r); mostrar(i - 1); });
      document.getElementById('f-paso').addEventListener('submit', async (e) => {
        e.preventDefault();
        leerPaso(paso, r);
        if (!ultimo) return mostrar(i + 1);
        if (!tieneContenido()) return aviso('Escribe algo antes de guardar. Puede ser poco.');
        await guardar(p, r, inicio, e.submitter);
      });
    };
    mostrar(-1);
  }

  const chips = (nombre, opciones, elegidas = [], unico = false) => `
    <div class="chips" role="group" data-grupo="${nombre}" data-unico="${unico}">
      ${opciones.map((o) => `<button type="button" data-valor="${esc(o)}" aria-pressed="${elegidas.includes(o)}">${esc(o)}</button>`).join('')}
    </div>`;

  const deslizador = (id, max, valor) => `
    <div class="deslizador">
      <output id="${id}-valor" class="valor ${valor == null ? 'pendiente' : ''}">${valor == null ? 'Desliza o toca la línea (opcional)' : valor}</output>
      <input type="range" id="${id}" min="0" max="${max}" step="1" value="${valor ?? Math.round(max / 2)}"
             class="${valor == null ? 'sin-tocar' : ''}" data-tocado="${valor != null}">
      <div class="extremos" aria-hidden="true"><span>0</span><span>${max}</span></div>
    </div>`;

  function renderPaso(paso, valor) {
    const titulo = `<label class="afirmacion" for="campo">${esc(paso.pregunta)}</label>
      ${paso.ayuda ? `<p class="suave">${esc(paso.ayuda)}</p>` : ''}`;
    switch (paso.tipo) {
      case 'texto':
        return `${titulo}
          <textarea id="campo" rows="${paso.filas || 5}" maxlength="20000" placeholder="Escribe o dicta con el micrófono del teclado">${esc(valor || '')}</textarea>
          ${paso.pistas ? `<details class="pistas"><summary>Preguntas que ayudan</summary>
            <ul>${paso.pistas.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}`;
      case 'emocion': {
        const v = valor || {};
        const sel = v.palabras || [];
        const activo = v.cuadrante || CUADRANTES.find((q) => q.palabras.some((w) => sel.includes(w)))?.clave || '';
        return `<p class="afirmacion" id="campo-titulo">${esc(paso.pregunta)}</p>
          ${paso.ayuda ? `<p class="suave">${esc(paso.ayuda)}</p>` : ''}
          <p class="sub">Primero, ¿cómo está tu energía y qué tan agradable se siente?</p>
          <div class="mapa-emociones" role="group" aria-label="Cómo te sientes, en dos ejes">
            ${CUADRANTES.map((q) => `
              <button type="button" class="cuadrante ${q.clave}" data-cuadrante="${q.clave}" aria-pressed="${q.clave === activo}">
                <strong>${esc(q.titulo)}</strong><span>${esc(q.ejes)}</span>
              </button>`).join('')}
          </div>
          <div class="ejes" aria-hidden="true"><span>desagradable</span><span>agradable</span></div>
          ${CUADRANTES.map((q) => `
            <div data-palabras-de="${q.clave}" ${q.clave === activo ? '' : 'hidden'}>
              ${chips('palabras', q.palabras, sel)}
            </div>`).join('')}
          <label for="campo" class="sub">Con tus palabras</label>
          <input id="campo" type="text" maxlength="300" value="${esc(v.propia || '')}" placeholder="Si ninguna encaja, escribe la tuya">
          ${paso.intensidad ? `<p class="sub">${esc(paso.intensidad.pregunta)}</p>${deslizador('intensidad', paso.intensidad.max, v.intensidad)}` : ''}
          ${paso.cuerpo ? `<label for="cuerpo" class="sub">${esc(paso.cuerpo)}</label>
            <input id="cuerpo" type="text" maxlength="300" value="${esc(v.cuerpo || '')}">` : ''}`;
      }
      case 'marcas': {
        const v = valor || {};
        return `<p class="afirmacion">${esc(paso.pregunta)}</p>
          ${paso.ayuda ? `<p class="suave">${esc(paso.ayuda)}</p>` : ''}
          ${chips('opciones', paso.opciones, v.opciones || [])}
          ${paso.otro ? `<label for="campo" class="sub">Otro</label>
            <input id="campo" type="text" maxlength="200" value="${esc(v.otro || '')}">` : ''}`;
      }
      case 'eleccion':
        return `<p class="afirmacion">${esc(paso.pregunta)}</p>
          ${chips('opciones', paso.opciones, valor ? [valor] : [], true)}`;
      case 'escala':
        return `<p class="afirmacion">${esc(paso.pregunta)}</p>${deslizador('campo', paso.max, valor)}`;
      case 'pausa':
        return `<p class="afirmacion">${esc(paso.pregunta)}</p>
          <p>${esc(paso.texto)}</p>
          <div class="respira" aria-hidden="true"></div>
          <p class="suave" id="cuenta" role="timer">${paso.segundos} segundos</p>`;
      default:
        return '';
    }
  }

  function enlazarPaso(paso) {
    // Mapa de emociones: al elegir un cuadrante aparecen sus palabras. Lo
    // marcado en otro cuadrante se conserva.
    $app.querySelectorAll('[data-cuadrante]').forEach((b) => b.addEventListener('click', () => {
      $app.querySelectorAll('[data-cuadrante]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $app.querySelectorAll('[data-palabras-de]').forEach((d) => { d.hidden = d.dataset.palabrasDe !== b.dataset.cuadrante; });
    }));
    $app.querySelectorAll('.chips').forEach((grupo) => {
      const unico = grupo.dataset.unico === 'true';
      grupo.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        const activo = b.getAttribute('aria-pressed') === 'true';
        if (unico) grupo.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
        b.setAttribute('aria-pressed', String(!activo));
      }));
    });
    $app.querySelectorAll('input[type=range]').forEach((rango) => {
      const salida = document.getElementById(rango.id + '-valor');
      const marcar = () => {
        rango.dataset.tocado = 'true';
        rango.classList.remove('sin-tocar');
        salida.textContent = rango.value;
        salida.classList.remove('pendiente');
      };
      ['input', 'change', 'pointerup', 'keyup'].forEach((ev) => rango.addEventListener(ev, marcar));
    });
    if (paso.tipo === 'pausa') {
      // Acompaña el minuto, no lo impone: "Siguiente" está disponible siempre.
      let quedan = paso.segundos;
      const cuenta = document.getElementById('cuenta');
      const t = setInterval(() => {
        quedan -= 1;
        if (!document.body.contains(cuenta)) return clearInterval(t);
        cuenta.textContent = quedan > 0 ? `${quedan} segundos` : 'Cuando estés listo, sigue.';
        if (quedan <= 0) clearInterval(t);
      }, 1000);
    }
  }

  const elegidas = (grupo) => [...$app.querySelectorAll(`[data-grupo="${grupo}"] button[aria-pressed="true"]`)]
    .map((b) => b.dataset.valor);
  const valorRango = (id) => {
    const rg = document.getElementById(id);
    return rg && rg.dataset.tocado === 'true' ? Number(rg.value) : null;
  };

  function leerPaso(paso, r) {
    const campo = document.getElementById('campo');
    switch (paso.tipo) {
      case 'texto': r[paso.clave] = campo.value; break;
      case 'emocion':
        r[paso.clave] = {
          cuadrante: $app.querySelector('[data-cuadrante][aria-pressed="true"]')?.dataset.cuadrante || null,
          palabras: elegidas('palabras'),
          propia: campo.value.trim(),
          intensidad: paso.intensidad ? valorRango('intensidad') : null,
          cuerpo: paso.cuerpo ? document.getElementById('cuerpo').value.trim() : '',
        };
        break;
      case 'marcas': r[paso.clave] = { opciones: elegidas('opciones'), otro: campo ? campo.value.trim() : '' }; break;
      case 'eleccion': r[paso.clave] = elegidas('opciones')[0] || null; break;
      case 'escala': r[paso.clave] = valorRango('campo'); break;
      default: break;
    }
  }

  // ── Guardar ───────────────────────────────────────────────────────────────

  function textoDe(r) {
    return Object.values(r).map((v) => {
      if (typeof v === 'string') return v;
      if (v && typeof v === 'object') return [v.propia, v.cuerpo, v.otro].filter(Boolean).join(' ');
      return '';
    }).join('\n');
  }

  async function guardar(p, r, inicio, boton) {
    ocupado(boton, true); aviso('');
    const entrada = { version: 1, tipo: p.clave, respuestas: r, escrito_en: new Date().toISOString() };
    try {
      const { cifrado, iv } = await cifrar(clave, entrada);
      const { data, error } = await sb.from('diario_entradas')
        .insert({ paciente_id: estado.paciente.id, tipo: p.clave, cifrado, iv })
        .select('id, tipo, creado_en').single();
      if (error) throw error;
      entradas.unshift({ ...data, contenido: entrada });
      // Estadística de uso: lo único del diario que ve el terapeuta.
      const minutos = Math.max(1, Math.round((Date.now() - inicio) / 60000));
      sb.rpc('sumar_uso', { p_modulo: 'diario', p_eventos: 1, p_minutos: minutos });
    } catch (err) {
      ocupado(boton, false);
      return aviso(mensajeDe(err));
    }
    if (hayRiesgo(textoDe(r))) {
      // Alerta SIN contenido: el terapeuta sabe que pasó algo y cuándo, no qué.
      sb.rpc('registrar_alerta_privada', { p_origen: 'diario', p_nivel: 3 });
      return pantallaCrisis({ origen: 'diario', alContinuar: () => pantallaGuardado(p, entrada) });
    }
    pantallaGuardado(p, entrada);
  }

  async function pantallaGuardado(p, entrada) {
    const nombradas = Object.values(entrada.respuestas)
      .filter((v) => v && typeof v === 'object' && Array.isArray(v.palabras))
      .flatMap((v) => [...v.palabras, v.propia].filter(Boolean));
    const cierre = CIERRES[Math.floor(Math.random() * CIERRES.length)];
    pintar(`
      ${cabecera()}
      <main class="centro">
        <h1 tabindex="-1">Guardado</h1>
        <p class="suave">${icono('candado')} Solo tú lo puedes leer.</p>
        ${nombradas.length ? `<p>Hoy le pusiste nombre a: <strong>${esc(nombradas.join(', '))}</strong>.</p>` : ''}
        <p>${esc(cierre)}</p>
        ${p.cierre ? `<p class="suave">${esc(p.cierre)}</p>` : ''}
        <div id="dafne-responde"></div>
        <div class="acciones">
          <button class="boton" id="a-diario" type="button">Volver a mi diario</button>
          <button class="boton secundario" id="a-inicio" type="button">Ir al inicio</button>
        </div>
      </main>
      ${barraCrisis}`);
    document.getElementById('a-diario').addEventListener('click', pantallaLista);
    document.getElementById('a-inicio').addEventListener('click', volverAlInicio);
    // Lugar reservado para la IA: hoy devuelve null y no se muestra nada.
    const respuesta = await respuestaDeDafne(entrada);
    const lugar = document.getElementById('dafne-responde');
    if (respuesta && lugar) lugar.innerHTML = `<section class="tarjeta destacada"><p>${esc(respuesta)}</p></section>`;
  }

  // ── Ver una entrada ───────────────────────────────────────────────────────

  function pantallaVer(entrada) {
    const p = plantilla(entrada.tipo);
    const r = entrada.contenido?.respuestas || {};
    const bloque = (paso) => {
      const v = r[paso.clave];
      if (paso.tipo === 'pausa' || v == null || v === '') return '';
      let cuerpo = '';
      if (paso.tipo === 'texto') cuerpo = v.trim() ? `<p class="cita">${esc(v)}</p>` : '';
      else if (paso.tipo === 'emocion') {
        const partes = [...(v.palabras || []), v.propia].filter(Boolean);
        cuerpo = [partes.length ? `<p>${esc(partes.join(', '))}</p>` : '',
          v.intensidad != null ? `<p class="suave">Intensidad: ${esc(v.intensidad)}</p>` : '',
          v.cuerpo ? `<p class="suave">En el cuerpo: ${esc(v.cuerpo)}</p>` : ''].join('');
      } else if (paso.tipo === 'marcas') {
        const partes = [...(v.opciones || []), v.otro].filter(Boolean);
        cuerpo = partes.length ? `<p>${esc(partes.join(', '))}</p>` : '';
      } else cuerpo = `<p>${esc(v)}</p>`;
      return cuerpo ? `<h3>${esc(paso.pregunta)}</h3>${cuerpo}` : '';
    };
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

  return { abrir };
}

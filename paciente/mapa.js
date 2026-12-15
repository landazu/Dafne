// Mi mapa: la versión para el paciente de su ARF (decisión de David, 22 oct).
//
// No es la red completa: es lo que el terapeuta compartió (db/25), con las
// palabras del paciente. Desde el 15 dic (David): SOLO su bucle principal, el
// del plan de tratamiento, y lo que lo frena. Nunca hipótesis (el terapeuta no
// las manda). Al paciente no se le dice "ciclo": es su bucle.
//
// Notación (la misma de Dafne terapeuta): flecha normal = lleva al paso
// siguiente; línea de GUIONES = frena. Si entre dos pasos no hay flecha, es que
// esa relación no se compartió. Los mapas viejos (sin `version`) se dibujan con
// todas las flechas normales; su "rumbo" ya no se muestra.
//
// En la base las claves siguen siendo las de db/25: `ciclo` = pasos del bucle
// (cada uno con `enlace` al siguiente: 'normal', 'frena' o null) y `protege` =
// lo que lo frena (cada uno con `paso`, el índice del paso que frena).
//
// Cada mapa es una foto fija: si el terapeuta comparte uno nuevo, el paciente
// ve qué cambió. De cada parte se puede ir al diario a escribir sobre ella.
//
// Dos vistas (David, 22 oct): DIAGRAMA, el bucle como círculo que se repite
// (lo que mejor transmite que no termina), y LISTA, para leer con calma. La
// app recuerda la que eligió el paciente, solo en este teléfono.

const CLAVE_VISTA = 'dafne-mapa-vista';
const leerVista = () => { try { return localStorage.getItem(CLAVE_VISTA) || 'diagrama'; } catch { return 'diagrama'; } };
const guardarVista = (v) => { try { localStorage.setItem(CLAVE_VISTA, v); } catch { /* sin almacenamiento: solo esta vez */ } };

// Flecha de un paso al siguiente: 'normal', 'frena' o null (no se dibuja).
const enlaceDe = (c, x) => (c.version >= 2 ? (x.enlace === 'frena' || x.enlace === 'normal' ? x.enlace : null) : 'normal');

// El bucle en un círculo: pasos en el borde, empezando arriba y en el sentido
// del reloj, y arcos de cada paso al siguiente (el último vuelve al primero).
// Coordenadas en % de un cuadrado.
function diagramaBucle(c, esc) {
  const ciclo = c.ciclo || [];
  const n = ciclo.length;
  const R = 38;
  const pos = (grados) => {
    const r = (grados * Math.PI) / 180;
    return [50 + R * Math.cos(r), 50 + R * Math.sin(r)];
  };
  const angulo = (i) => -90 + (i * 360) / n;
  const hueco = Math.min((360 / n) * 0.3, 26);
  const arcos = n < 2 ? `<circle cx="50" cy="50" r="${R}" class="arco" fill="none"/>` : ciclo.map((x, i) => {
    const enlace = enlaceDe(c, x);
    if (!enlace) return '';
    const [x1, y1] = pos(angulo(i) + hueco);
    const [x2, y2] = pos(angulo(i + 1) - hueco);
    return `<path class="arco${enlace === 'frena' ? ' frena' : ''}" d="M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}" fill="none" marker-end="url(#${enlace === 'frena' ? 'tope' : 'punta'})"/>`;
  }).join('');
  const ancho = n <= 4 ? 38 : n <= 6 ? 30 : 26;
  const nodos = ciclo.map((x, i) => {
    const [cx, cy] = n === 1 ? [50, 50 - R] : pos(angulo(i));
    return `<button type="button" class="nodo-diagrama" data-sel="ciclo:${i}" aria-pressed="false"
      style="left:${cx.toFixed(2)}%;top:${cy.toFixed(2)}%;width:${ancho}%"
      aria-label="Paso ${i + 1} de ${n}: ${esc(x.nombre)}"><span>${esc(x.nombre)}</span></button>`;
  }).join('');
  return `<div class="diagrama-ciclo">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs><marker id="punta" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker>
        <marker id="tope" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
        <path d="M5,0 L5,10" stroke="currentColor" stroke-width="2.4"/></marker></defs>
      ${arcos}
    </svg>
    <div class="centro-ciclo" aria-hidden="true"><span>↻</span>tu bucle</div>
    ${nodos}
  </div>`;
}

export function crearMapa(ctx) {
  const { sb, pintar, esc, cabecera, barraCrisis, estado, chat, volverAlInicio, primerNombre } = ctx;

  async function cargar() {
    const { data, error } = await sb.rpc('mis_mapas');
    if (error) throw error;
    estado.mapas = data || [];
  }
  const nuevo = () => !!(estado.mapas[0] && !estado.mapas[0].visto);
  const fecha = (iso) => new Date(iso).toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' });
  const nombres = (m) => ['ciclo', 'protege'].flatMap((k) => (m.contenido[k] || []).map((x) => x.nombre));

  function pantalla(i = 0) {
    const m = estado.mapas[i];
    if (!m) {
      pintar(`
        ${cabecera('<button class="enlace" id="m-volver" type="button">Volver</button>')}
        <main class="centro">
          <h1 tabindex="-1">Mi mapa</h1>
          <p>Todavía no hay un mapa compartido. Cuando lo armen juntos en sesión, tu terapeuta lo va a compartir aquí, con tus palabras.</p>
        </main>
        ${barraCrisis}`);
      document.getElementById('m-volver').addEventListener('click', volverAlInicio);
      return;
    }
    const c = m.contenido;
    const terapeuta = primerNombre(m.terapeuta) || 'Tu terapeuta';
    const anterior = estado.mapas[i + 1];
    let cambios = '';
    if (anterior) {
      const antes = new Set(nombres(anterior)); const ahora = new Set(nombres(m));
      const nuevos = [...ahora].filter((n) => !antes.has(n));
      const fuera = [...antes].filter((n) => !ahora.has(n));
      if (nuevos.length || fuera.length) {
        cambios = `<section class="tarjeta destacada" aria-labelledby="m-cambios">
          <h2 id="m-cambios">Lo que cambió desde el ${esc(fecha(anterior.compartido_en))}</h2>
          ${nuevos.length ? `<p class="sub">Nuevo</p><ul class="lista-chat">${nuevos.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
          ${fuera.length ? `<p class="sub">Ya no está</p><ul class="lista-chat">${fuera.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
        </section>`;
      }
    }
    const bucle = c.ciclo || [];
    const frenos = c.protege || [];
    const frenaA = (x) => (Number.isInteger(x.paso) && bucle[x.paso] ? bucle[x.paso].nombre : '');
    const loFrenan = (j) => frenos.filter((f) => f.paso === j).map((f) => f.nombre);
    const hayGuiones = frenos.length > 0 || bucle.some((x) => enlaceDe(c, x) === 'frena');
    const leyenda = hayGuiones ? '<p class="suave leyenda-mapa"><span class="muestra-guiones" aria-hidden="true"></span> La línea de guiones muestra lo que frena.</p>' : '';
    const nodo = (x, j, clase, extra = '') => `
      <li class="${clase}"><details>
        <summary>${esc(x.nombre)}</summary>
        ${extra}
        ${x.descripcion ? `<p>${esc(x.descripcion)}</p>` : ''}
        <button class="enlace" type="button" data-escribir="${esc(x.nombre)}">Escribir sobre esto en mi diario</button>
      </details></li>`;
    const vista = leerVista();

    // En la lista, la flecha que llega a cada paso es la del paso anterior.
    const flechaHacia = (j) => (j === 0 ? '' : ({ normal: ' flecha-normal', frena: ' flecha-frena' }[enlaceDe(c, bucle[j - 1])] || ' sin-flecha'));
    const enLista = `
      <section aria-labelledby="m-bucle">
        <h2 id="m-bucle" class="subtitulo">Tu bucle</h2>
        <p class="suave">Lo que pasa, paso a paso, y cómo vuelve a empezar. Toca cada parte para leer más.</p>
        <ol class="ciclo">${bucle.map((x, j) => nodo(x, j, 'paso-ciclo' + flechaHacia(j))).join('')}</ol>
        <p class="vuelta" aria-hidden="true">↺ y vuelve a empezar</p>
      </section>
      ${frenos.length ? `<section aria-labelledby="m-frenos">
        <h2 id="m-frenos" class="subtitulo">Lo que frena tu bucle</h2>
        <ul class="mapa-lista frenos">${frenos.map((x, j) => nodo(x, j, '', frenaA(x) ? `<p class="etiqueta-pequena">Frena: «${esc(frenaA(x))}»</p>` : '')).join('')}</ul>
      </section>` : ''}
      ${leyenda}`;

    const enDiagrama = `
      <section aria-label="Tu bucle">
        ${diagramaBucle(c, esc)}
        <div id="m-detalle" class="tarjeta detalle-mapa" aria-live="polite">
          <p class="suave">Toca un paso del círculo para leer más.</p>
        </div>
        ${frenos.length ? `<p class="sub">Lo que frena tu bucle</p>
          <div class="etiquetas-mapa frenos">${frenos.map((x, j) =>
            `<button type="button" data-sel="protege:${j}" aria-pressed="false">${esc(x.nombre)}</button>`).join('')}</div>` : ''}
        ${leyenda}
      </section>`;

    pintar(`
      ${cabecera('<button class="enlace" id="m-volver" type="button">Volver</button>')}
      <main>
        <h1 tabindex="-1">Mi mapa</h1>
        <p class="suave">Lo compartió ${esc(terapeuta)} el ${esc(fecha(m.compartido_en))}.${i > 0 ? ' Es un mapa anterior.' : ''}</p>
        ${m.nota ? `<p class="cita">${esc(m.nota)}</p>` : ''}
        <div class="chips selector-vista" role="group" aria-label="Cómo ver el mapa">
          <button type="button" data-vista="diagrama" aria-pressed="${vista === 'diagrama'}">Diagrama</button>
          <button type="button" data-vista="lista" aria-pressed="${vista === 'lista'}">Lista</button>
        </div>
        ${vista === 'lista' ? enLista : enDiagrama}

        ${cambios}

        ${estado.mapas.length > 1 ? `<h2 class="subtitulo">Cómo ha cambiado tu mapa</h2>
          <ul class="lista-sesiones compacta">${estado.mapas.map((x, k) => `
            <li><button type="button" data-version="${k}" ${k === i ? 'aria-current="true"' : ''}>
              <strong>${k === 0 ? 'El más reciente' : 'Mapa anterior'}</strong>
              <span class="suave">${esc(fecha(x.compartido_en))}</span>
            </button></li>`).join('')}</ul>` : ''}
      </main>
      ${barraCrisis}`);

    document.querySelectorAll('[data-vista]').forEach((b) => b.addEventListener('click', () => {
      guardarVista(b.dataset.vista);
      pantalla(i);
    }));
    // En el diagrama, tocar un paso (o una etiqueta) muestra su detalle abajo.
    const escribir = (tema) => chat.abrir({ intencion: 'diario', tema });
    document.querySelectorAll('[data-sel]').forEach((b) => b.addEventListener('click', () => {
      const [clave, j] = b.dataset.sel.split(':');
      const x = c[clave][Number(j)];
      document.querySelectorAll('[data-sel]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      const caja = document.getElementById('m-detalle');
      const frenan = clave === 'ciclo' ? loFrenan(Number(j)) : [];
      caja.innerHTML = `<p class="etiqueta-pequena">${clave === 'ciclo' ? `Paso ${Number(j) + 1} de ${bucle.length}` : frenaA(x) ? `Frena: «${esc(frenaA(x))}»` : 'Lo que frena tu bucle'}</p>
        <h3>${esc(x.nombre)}</h3>${x.descripcion ? `<p>${esc(x.descripcion)}</p>` : ''}
        ${frenan.length ? `<p class="suave">Lo frena: ${frenan.map((f) => `«${esc(f)}»`).join(', ')}</p>` : ''}
        <button class="enlace" type="button" id="m-escribir">Escribir sobre esto en mi diario</button>`;
      document.getElementById('m-escribir').addEventListener('click', () => escribir(x.nombre));
    }));
    document.getElementById('m-volver').addEventListener('click', volverAlInicio);
    document.querySelectorAll('[data-version]').forEach((b) => b.addEventListener('click', () => pantalla(Number(b.dataset.version))));
    document.querySelectorAll('[data-escribir]').forEach((b) => b.addEventListener('click', () => escribir(b.dataset.escribir)));
    if (!m.visto) {
      sb.rpc('marcar_mapa_visto', { p_mapa: m.id }).then(({ error }) => { if (!error) m.visto = true; });
    }
  }

  return { cargar, nuevo, pantalla };
}

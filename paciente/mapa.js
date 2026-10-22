// Mi mapa: la versión para el paciente de su ARF (decisión de David, 22 oct).
//
// No es la red completa: es lo que el terapeuta compartió (db/25), con las
// palabras del paciente. El ciclo principal (lo que pasa y cómo se repite), lo
// que lo protege y hacia dónde va. Cada mapa es una foto fija: si el
// terapeuta comparte uno nuevo, el paciente ve qué cambió desde el anterior.
//
// De cada parte del ciclo se puede ir al diario a escribir sobre ella.
//
// Dos vistas (David, 22 oct): DIAGRAMA, el ciclo como círculo que se repite
// (lo que mejor transmite que no termina), y LISTA, para leer con calma. La
// app recuerda la que eligió el paciente, solo en este teléfono.

const CLAVE_VISTA = 'dafne-mapa-vista';
const leerVista = () => { try { return localStorage.getItem(CLAVE_VISTA) || 'diagrama'; } catch { return 'diagrama'; } };
const guardarVista = (v) => { try { localStorage.setItem(CLAVE_VISTA, v); } catch { /* sin almacenamiento: solo esta vez */ } };

// El ciclo en un círculo: pasos en el borde, empezando arriba y en el sentido
// del reloj, y arcos con flecha de cada paso al siguiente (el último vuelve
// al primero). Coordenadas en % de un cuadrado.
function diagramaCiclo(ciclo, esc) {
  const n = ciclo.length;
  const R = 38;
  const pos = (grados) => {
    const r = (grados * Math.PI) / 180;
    return [50 + R * Math.cos(r), 50 + R * Math.sin(r)];
  };
  const angulo = (i) => -90 + (i * 360) / n;
  const hueco = Math.min((360 / n) * 0.3, 26);
  const arcos = n < 2 ? `<circle cx="50" cy="50" r="${R}" class="arco" fill="none"/>` : ciclo.map((_, i) => {
    const [x1, y1] = pos(angulo(i) + hueco);
    const [x2, y2] = pos(angulo(i + 1) - hueco);
    return `<path class="arco" d="M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}" fill="none" marker-end="url(#punta)"/>`;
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
        <path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
      ${arcos}
    </svg>
    <div class="centro-ciclo" aria-hidden="true"><span>↻</span>tu ciclo</div>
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
  const nombres = (m) => ['ciclo', 'protege', 'rumbo'].flatMap((k) => (m.contenido[k] || []).map((x) => x.nombre));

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
    const nodo = (x, j, clase) => `
      <li class="${clase}"><details>
        <summary>${esc(x.nombre)}</summary>
        ${x.descripcion ? `<p>${esc(x.descripcion)}</p>` : ''}
        <button class="enlace" type="button" data-escribir="${esc(x.nombre)}">Escribir sobre esto en mi diario</button>
      </details></li>`;
    const vista = leerVista();

    const enLista = `
      <section aria-labelledby="m-ciclo">
        <h2 id="m-ciclo" class="subtitulo">Tu ciclo</h2>
        <p class="suave">Lo que pasa, paso a paso, y cómo vuelve a empezar. Toca cada parte para leer más.</p>
        <ol class="ciclo">${(c.ciclo || []).map((x, j) => nodo(x, j, 'paso-ciclo')).join('')}</ol>
        <p class="vuelta" aria-hidden="true">↺ y vuelve a empezar</p>
      </section>
      ${c.protege?.length ? `<section aria-labelledby="m-protege">
        <h2 id="m-protege" class="subtitulo">Lo que te ayuda</h2>
        <ul class="mapa-lista protege">${c.protege.map((x, j) => nodo(x, j, '')).join('')}</ul>
      </section>` : ''}
      ${c.rumbo?.length ? `<section aria-labelledby="m-rumbo">
        <h2 id="m-rumbo" class="subtitulo">Hacia dónde vas</h2>
        <ul class="mapa-lista rumbo">${c.rumbo.map((x, j) => nodo(x, j, '')).join('')}</ul>
      </section>` : ''}`;

    const etiquetas = (clave, titulo) => (c[clave]?.length ? `
      <p class="sub">${titulo}</p>
      <div class="etiquetas-mapa ${clave}">${c[clave].map((x, j) =>
        `<button type="button" data-sel="${clave}:${j}" aria-pressed="false">${esc(x.nombre)}</button>`).join('')}</div>` : '');
    const enDiagrama = `
      <section aria-label="Tu ciclo">
        ${diagramaCiclo(c.ciclo || [], esc)}
        <div id="m-detalle" class="tarjeta detalle-mapa" aria-live="polite">
          <p class="suave">Toca un paso del círculo para leer más.</p>
        </div>
        ${etiquetas('protege', 'Lo que te ayuda')}
        ${etiquetas('rumbo', 'Hacia dónde vas')}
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
      caja.innerHTML = `<p class="etiqueta-pequena">${clave === 'ciclo' ? `Paso ${Number(j) + 1} de ${c.ciclo.length}` : clave === 'protege' ? 'Lo que te ayuda' : 'Hacia dónde vas'}</p>
        <h3>${esc(x.nombre)}</h3>${x.descripcion ? `<p>${esc(x.descripcion)}</p>` : ''}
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

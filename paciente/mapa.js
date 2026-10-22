// Mi mapa: la versión para el paciente de su ARF (decisión de David, 22 oct).
//
// No es la red completa: es lo que el terapeuta compartió (db/25), con las
// palabras del paciente. El ciclo principal (lo que pasa y cómo se repite), lo
// que lo protege y hacia dónde va. Cada mapa es una foto fija: si el
// terapeuta comparte uno nuevo, el paciente ve qué cambió desde el anterior.
//
// De cada parte del ciclo se puede ir al diario a escribir sobre ella.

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

    pintar(`
      ${cabecera('<button class="enlace" id="m-volver" type="button">Volver</button>')}
      <main>
        <h1 tabindex="-1">Mi mapa</h1>
        <p class="suave">Lo compartió ${esc(terapeuta)} el ${esc(fecha(m.compartido_en))}.${i > 0 ? ' Es un mapa anterior.' : ''}</p>
        ${m.nota ? `<p class="cita">${esc(m.nota)}</p>` : ''}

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
        </section>` : ''}

        ${cambios}

        ${estado.mapas.length > 1 ? `<h2 class="subtitulo">Cómo ha cambiado tu mapa</h2>
          <ul class="lista-sesiones compacta">${estado.mapas.map((x, k) => `
            <li><button type="button" data-version="${k}" ${k === i ? 'aria-current="true"' : ''}>
              <strong>${k === 0 ? 'El más reciente' : 'Mapa anterior'}</strong>
              <span class="suave">${esc(fecha(x.compartido_en))}</span>
            </button></li>`).join('')}</ul>` : ''}
      </main>
      ${barraCrisis}`);

    document.getElementById('m-volver').addEventListener('click', volverAlInicio);
    document.querySelectorAll('[data-version]').forEach((b) => b.addEventListener('click', () => pantalla(Number(b.dataset.version))));
    document.querySelectorAll('[data-escribir]').forEach((b) => b.addEventListener('click', () =>
      chat.abrir({ intencion: 'diario', tema: b.dataset.escribir })));
    if (!m.visto) {
      sb.rpc('marcar_mapa_visto', { p_mapa: m.id }).then(({ error }) => { if (!error) m.visto = true; });
    }
  }

  return { cargar, nuevo, pantalla };
}

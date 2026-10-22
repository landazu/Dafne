// La portada: lo primero que se ve al abrir la app (boceto de David, 21 oct).
//
//   Arriba, la mitad de la pantalla: Dafne y sus globos de conversación (la
//   próxima sesión, la última). Tocar a Dafne o un globo abre el chat, donde
//   pasa todo.
//   Abajo, seis botones: Diario, Historial, Recursos, Tareas, Tests y Ayuda
//   ahora. Tareas y Tests muestran cuántos hay pendientes.
//
// Dafne es la ilustración de David (paciente/dafne/): sonríe más si hay un
// resumen nuevo esperando.

import { icono, saludo, caraDafne, avatar } from './ui.js';

export function crearPortada(ctx) {
  const {
    pintar, esc, estado, entorno, cargarTodo, primerNombre, fechaSesion, gpsPendiente, tareas, chat,
    pantallaHistorial, pantallaRecursos, mapa, pantallaPrivacidad, pantallaCrisis, pantallaError, mensajeDe,
  } = ctx;

  // Lo que dice Dafne en sus globos. Los dos primeros son los del boceto.
  function globos() {
    const nombre = primerNombre(estado.paciente.nombre_visible);
    const ultimo = estado.partes[0];
    const lista = [
      estado.proxima
        ? `${saludo()}${nombre ? ', ' + nombre : ''}. Tu próxima sesión es el <strong>${esc(fechaSesion(estado.proxima))}</strong>.`
        : `${saludo()}${nombre ? ', ' + nombre : ''}. Todavía no hay una próxima sesión agendada.`,
    ];
    if (ultimo) {
      const quien = primerNombre(ultimo.terapeuta);
      const conQuien = quien ? `${avatar(ultimo.terapeuta, esc)}<strong>${esc(quien)}</strong>` : '';
      const fecha = `<strong>${esc(fechaSesion(ultimo.fecha))}</strong>`;
      lista.push(!ultimo.visto
        ? `${conQuien ? `${conQuien} te dejó` : 'Te dejaron'} el resumen de tu sesión del ${fecha}. Tócame y lo vemos.`
        : `Tu última sesión${conQuien ? ` con ${conQuien}` : ''} fue el ${fecha}.${gpsPendiente(ultimo) ? ' ¿Me cuentas cómo te fue?' : ''}`);
    }
    if (mapa.nuevo()) {
      const quien = primerNombre(estado.mapas[0].terapeuta) || 'Tu terapeuta';
      lista.push({ mapa: true, html: `${esc(quien)} compartió <strong>tu mapa</strong>. Tócame y lo vemos.` });
    }
    return lista;
  }

  const insignia = (n) => (n ? `<span class="insignia" aria-label="${n} pendientes">${n}</span>` : '');

  // Si cargar tarda, se ve la forma de la portada mientras tanto (no una
  // pantalla en blanco). Si es rápido, no aparece: evita el parpadeo.
  function esqueleto() {
    return `
      <div class="portada esqueleto" aria-busy="true">
        <header class="cabecera"><span class="marca"><img src="anillo.png" alt="" width="26" height="26">Dafne</span></header>
        <section class="portada-arriba">
          <div class="portada-dafne"><img src="${caraDafne('neutral')}" alt=""></div>
          <div class="portada-globos"><div class="globos"><span class="hueso globo-hueso"></span><span class="hueso globo-hueso corto"></span></div></div>
        </section>
        <div class="portada-botones">${'<span class="hueso boton-hueso"></span>'.repeat(6)}</div>
        <p class="solo-lector" role="status">Cargando…</p>
      </div>`;
  }

  async function abrir() {
    let listo = false;
    const espera = setTimeout(() => { if (!listo) pintar(esqueleto()); }, 250);
    try { await cargarTodo(); } catch (err) { return pantallaError(mensajeDe(err)); } finally { listo = true; clearTimeout(espera); }
    const nTareas = tareas.pendientes().length;
    const nTests = tareas.cuestionariosPendientes().length;
    pintar(`
      <div class="portada">
        <header class="cabecera">
          <span class="marca"><img src="anillo.png" alt="" width="26" height="26">Dafne</span>
          ${entorno !== 'produccion' ? '<span class="entorno">pruebas</span>' : ''}
          <span class="cabecera-der"><button class="pildora" id="p-privacidad" type="button">${icono('candado')}<span>Privacidad</span></button></span>
        </header>
        <h1 class="solo-lector" tabindex="-1">Dafne</h1>

        <section class="portada-arriba" aria-label="Dafne">
          <button class="portada-dafne" type="button" data-chat aria-label="Hablar con Dafne">
            <img src="${caraDafne(estado.partes[0] && !estado.partes[0].visto ? 'contenta' : 'neutral')}" alt="">
          </button>
          <div class="portada-globos">
            <button class="globo-flecha" type="button" data-mover="-1" aria-label="Globo anterior" hidden>▲</button>
            <div class="globos" id="globos">
              ${globos().map((g, i) => (g.mapa
                ? `<button class="globo" type="button" data-mapa style="--i:${i}">${g.html}</button>`
                : `<button class="globo" type="button" data-chat style="--i:${i}">${g}</button>`)).join('')}
            </div>
            <button class="globo-flecha" type="button" data-mover="1" aria-label="Globo siguiente" hidden>▼</button>
          </div>
        </section>

        <nav class="portada-botones" aria-label="Lo tuyo">
          ${estado.mapas.length ? `<button type="button" id="b-mapa" class="boton-mapa">${icono('mapa')}<span>Mi mapa</span>${mapa.nuevo() ? '<span class="insignia late">nuevo</span>' : ''}</button>` : ''}
          <button type="button" id="b-diario">${icono('pluma')}<span>Diario</span></button>
          <button type="button" id="b-historial">${icono('calendario')}<span>Historial</span></button>
          <button type="button" id="b-recursos">${icono('libro')}<span>Recursos</span></button>
          <button type="button" id="b-tareas">${icono('lista')}<span>Tareas</span>${insignia(nTareas)}</button>
          <button type="button" id="b-tests">${icono('test')}<span>Tests</span>${insignia(nTests)}</button>
          <button type="button" id="b-ayuda" class="boton-ayuda">${icono('telefono')}<span>Ayuda ahora</span></button>
        </nav>
      </div>`);

    document.querySelectorAll('[data-chat]').forEach((b) => b.addEventListener('click', () => chat.abrir()));
    document.querySelectorAll('[data-mapa]').forEach((b) => b.addEventListener('click', () => mapa.pantalla()));
    document.getElementById('b-mapa')?.addEventListener('click', () => mapa.pantalla());
    document.getElementById('b-diario').addEventListener('click', () => chat.abrir({ intencion: 'diario' }));
    document.getElementById('b-historial').addEventListener('click', pantallaHistorial);
    document.getElementById('b-recursos').addEventListener('click', pantallaRecursos);
    document.getElementById('b-tareas').addEventListener('click', () => chat.abrir({ intencion: 'tareas' }));
    document.getElementById('b-tests').addEventListener('click', () => chat.abrir({ intencion: 'tests' }));
    document.getElementById('b-ayuda').addEventListener('click', () => pantallaCrisis({ manual: true, alContinuar: abrir }));
    document.getElementById('p-privacidad').addEventListener('click', pantallaPrivacidad);

    // Las flechas aparecen solo si los globos no caben.
    const caja = document.getElementById('globos');
    const flechas = document.querySelectorAll('[data-mover]');
    const revisar = () => {
      const sobra = caja.scrollHeight - caja.clientHeight > 4;
      flechas[0].hidden = !sobra || caja.scrollTop < 4;
      flechas[1].hidden = !sobra || caja.scrollTop + caja.clientHeight >= caja.scrollHeight - 4;
    };
    flechas.forEach((f) => f.addEventListener('click', () => {
      caja.scrollBy({ top: Number(f.dataset.mover) * caja.clientHeight * 0.8, behavior: 'smooth' });
    }));
    caja.addEventListener('scroll', revisar, { passive: true });
    revisar();
  }

  return { abrir };
}

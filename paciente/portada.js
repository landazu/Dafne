// La portada: lo primero que se ve al abrir la app (boceto de David, 21 oct).
//
//   Arriba, la mitad de la pantalla: Dafne y sus globos de conversación (la
//   próxima sesión, la última). Tocar a Dafne o un globo abre el chat, donde
//   pasa todo.
//   Abajo, seis botones: Diario, Historial, Recursos, Tareas, Tests y Ayuda
//   ahora. Tareas y Tests muestran cuántos hay pendientes.
//
// La imagen de Dafne es provisional (dafne.svg) hasta que David entregue la
// suya, estilo kawaii.

import { icono, saludo } from './ui.js';

export function crearPortada(ctx) {
  const {
    pintar, esc, estado, entorno, cargarTodo, primerNombre, fechaSesion, gpsPendiente, tareas, chat,
    pantallaHistorial, pantallaRecursos, pantallaPrivacidad, pantallaCrisis, pantallaError, mensajeDe,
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
      const extra = !ultimo.visto ? ' Te dejaron el resumen: tócame y lo vemos.'
        : gpsPendiente(ultimo) ? ' ¿Me cuentas cómo te fue?' : '';
      lista.push(`Tu última sesión fue el <strong>${esc(fechaSesion(ultimo.fecha))}</strong>.${extra}`);
    }
    return lista;
  }

  const insignia = (n) => (n ? `<span class="insignia" aria-label="${n} pendientes">${n}</span>` : '');

  async function abrir() {
    try { await cargarTodo(); } catch (err) { return pantallaError(mensajeDe(err)); }
    const nTareas = tareas.pendientes().length;
    const nTests = tareas.cuestionariosPendientes().length;
    pintar(`
      <div class="portada">
        <header class="cabecera">
          <span class="marca"><img src="anillo.png" alt="" width="26" height="26">Dafne</span>
          ${entorno !== 'produccion' ? '<span class="entorno">pruebas</span>' : ''}
          <span class="cabecera-der"><button class="enlace" id="p-privacidad" type="button">Privacidad</button></span>
        </header>
        <h1 class="solo-lector" tabindex="-1">Dafne</h1>

        <section class="portada-arriba" aria-label="Dafne">
          <button class="portada-dafne" type="button" data-chat aria-label="Hablar con Dafne">
            <img src="dafne.svg" alt="">
          </button>
          <div class="portada-globos">
            <button class="globo-flecha" type="button" data-mover="-1" aria-label="Globo anterior" hidden>▲</button>
            <div class="globos" id="globos">
              ${globos().map((g) => `<button class="globo" type="button" data-chat>${g}</button>`).join('')}
            </div>
            <button class="globo-flecha" type="button" data-mover="1" aria-label="Globo siguiente" hidden>▼</button>
          </div>
        </section>

        <nav class="portada-botones" aria-label="Lo tuyo">
          <button type="button" id="b-diario">${icono('pluma')}<span>Diario</span></button>
          <button type="button" id="b-historial">${icono('calendario')}<span>Historial</span></button>
          <button type="button" id="b-recursos">${icono('libro')}<span>Recursos</span></button>
          <button type="button" id="b-tareas">${icono('lista')}<span>Tareas</span>${insignia(nTareas)}</button>
          <button type="button" id="b-tests">${icono('test')}<span>Tests</span>${insignia(nTests)}</button>
          <button type="button" id="b-ayuda" class="boton-ayuda">${icono('telefono')}<span>Ayuda ahora</span></button>
        </nav>
      </div>`);

    document.querySelectorAll('[data-chat]').forEach((b) => b.addEventListener('click', () => chat.abrir()));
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

// Piezas de interfaz compartidas: íconos de línea, saludo según la hora,
// tema de día o de noche y barra de progreso.

// Íconos de línea propios (en vez de emojis, que se ven distintos en cada
// teléfono y rozan lo informal). Heredan el color del texto.
const TRAZOS = {
  candado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  calendario: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16"/>',
  ojo: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  telefono: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  pluma: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4"/><path d="M13.5 6.5l4 4"/>',
  libro: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M8 7h7"/>',
  lista: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
  test: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8 10h8M8 14h8M8 18h5"/>',
  mapa: '<circle cx="6" cy="7" r="2.5"/><circle cx="18" cy="7" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8.5 7h7M16.8 9.2l-3.4 6.6M10.6 15.8 7.2 9.2"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  enviar: '<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>',
};

// Las caras de Dafne (ilustraciones de David, 22 oct; originales en
// diseno/dafne-originales): personaje ilustrado, no humano, feminizado a
// propósito y sin manos. `neutral` es la de siempre; las demás acompañan
// momentos:
//   contenta: saludo, resumen nuevo, diario guardado · feliz: algo entregado
//   o respondido · pensativa: "¿por dónde quieres empezar?" · serena: ayuda
//   y riesgo (calma, no tristeza).
// Falta `tranquila` (ojos cerrados, para la respiración): hasta tenerla, neutral.
export const caraDafne = (nombre = 'neutral') => `dafne/${nombre}.webp`;

export function icono(nombre, etiqueta = '') {
  const accesible = etiqueta ? `role="img" aria-label="${etiqueta}"` : 'aria-hidden="true"';
  return `<svg class="icono" ${accesible} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${TRAZOS[nombre] || ''}</svg>`;
}

const hora = () => new Date().getHours();

export function saludo() {
  const h = hora();
  if (h >= 5 && h < 12) return 'Buenos días';
  if (h >= 12 && h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export const fechaDeHoy = () => new Date().toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' });

// De noche (20:00–6:00) o si el teléfono está en modo oscuro: azul pizarra
// profundo. Se revisa en cada pantalla, así cambia sola al caer la noche.
export function aplicarTema() {
  const h = hora();
  let oscuro = false;
  try { oscuro = matchMedia('(prefers-color-scheme: dark)').matches; } catch { /* sin soporte */ }
  const noche = oscuro || h >= 20 || h < 6;
  document.documentElement.dataset.tema = noche ? 'noche' : 'dia';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = noche ? '#17212C' : '#F5F2EA';
}

export function progreso(paso, total, etiqueta = '') {
  const pct = Math.round((paso / total) * 100);
  return `<div class="progreso" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${paso}" aria-label="Paso ${paso} de ${total}"><span style="width:${pct}%"></span></div>
    <p class="progreso-texto">${etiqueta ? etiqueta + ' · ' : ''}${paso} de ${total}</p>`;
}

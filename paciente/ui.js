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
  atras: '<path d="M15 5l-7 7 7 7"/>',
  cerrar: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  tacto: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-.5a5.5 5.5 0 0 1-4.6-2.5L4 14.5a1.5 1.5 0 0 1 2.4-1.8L8 14.5"/>',
  oido: '<path d="M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-5.6 1.5"/><path d="M10 9.5a2 2 0 0 1 4 0c0 1-1 1.5-1 2.5"/>',
  olfato: '<path d="M12 4c-1 3-3 7-3 10a3 3 0 0 0 3 3 3 3 0 0 0 3-3"/><path d="M8 18q-2 0-2-2M16 18q2 0 2-2"/>',
  gusto: '<path d="M4 11q8 -4 16 0q-2 7 -8 7t-8-7z"/><path d="M4 11q8 3 16 0"/>',
  micro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>',
  // Categorías de Recursos y reproductor de meditaciones (7 nov).
  ola: '<path d="M3 9.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 14.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  audifonos: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6.5" rx="1.5"/><rect x="17" y="14" width="4" height="6.5" rx="1.5"/>',
  emocion: '<circle cx="12" cy="12" r="8.5"/><path d="M9 10h.01M15 10h.01"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/>',
  hoja: '<path d="M5 19c0-8 5-14 14-14 0 9-6 14-14 14z"/><path d="M5 19l8-8"/>',
  corazon: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
  taza: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10.5h1.5a2.3 2.3 0 0 1 0 4.6H16"/><path d="M8.5 3.5c0 1.5 1 1.5 1 3M12.5 3.5c0 1.5 1 1.5 1 3"/>',
  dialogo: '<path d="M4 5h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M19 9h1a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-.5v2.5L16.5 17H13"/>',
  brujula: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  play: '<path d="M8.5 5.5v13l10-6.5z" fill="currentColor"/>',
  pausa: '<rect x="7" y="5" width="3.5" height="14" rx="1" fill="currentColor"/><rect x="13.5" y="5" width="3.5" height="14" rx="1" fill="currentColor"/>',
  retroceder: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4v4h4"/>',
  siguiente: '<path d="M9 5l7 7-7 7"/>',
};

// Dictar (David, 22 oct). El dictado lo hace el teclado del teléfono: es
// gratis, muchas veces ocurre en el propio teléfono y EJE no toca el audio
// (el diario sigue cifrado y privado). Una página web no puede abrir el
// micrófono del teclado, así que el botón Dictar abre el teclado en el campo
// y dice dónde está su micrófono.
export const PISTA_DICTAR = 'Toca el micrófono de tu teclado y habla. En iPhone suele estar abajo a la derecha; en Android, arriba a la derecha del teclado.';

// El terapeuta, con sus iniciales en un círculo (hasta que Dafne-terapeuta
// permita subir una foto): que se vea que detrás hay una persona.
export function iniciales(nombre = '') {
  const p = String(nombre).trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}
export const avatar = (nombre, esc) => (nombre ? `<span class="avatar" aria-hidden="true">${esc(iniciales(nombre))}</span>` : '');

// La firma del terapeuta al pie de lo que él o ella deja.
export const firma = (nombre, esc, texto = 'Lo dejó') => (nombre
  ? `<p class="firma">${avatar(nombre, esc)}<span>${esc(texto)} <strong>${esc(nombre)}</strong></span></p>` : '');

// Las caras de Dafne (ilustraciones de David, 22 oct; originales en
// diseno/dafne-originales): personaje ilustrado, no humano, feminizado a
// propósito y sin manos. `neutral` es la de siempre; las demás acompañan
// momentos:
//   contenta: saludo, resumen nuevo, diario guardado · feliz: algo entregado
//   o respondido · pensativa: "¿por dónde quieres empezar?" · serena: ayuda
//   y riesgo (calma, no tristeza).
//   tranquila: ojos cerrados, para respirar (22 oct; en AVIF, con respaldo
//   PNG para teléfonos viejos).
export const caraDafne = (nombre = 'neutral') => (nombre === 'tranquila' ? 'dafne/tranquila.avif' : `dafne/${nombre}.webp`);

// Una ilustración (paciente/ilustraciones): AVIF, que pesa poco, y JPG de
// respaldo para los teléfonos que no lo leen. Decorativa: el texto la explica.
export const ilustracion = (nombre, ancho = 1200, alto = 800) => `<picture class="ilustracion"><source srcset="ilustraciones/${nombre}.avif" type="image/avif"><img src="ilustraciones/${nombre}.jpg" alt="" width="${ancho}" height="${alto}" decoding="async"></picture>`;

// Dafne con los ojos cerrados, con su respaldo PNG.
export const dafneTranquila = (clase = '') => `<picture class="${clase}"><source srcset="dafne/tranquila.avif" type="image/avif"><img src="dafne/tranquila.png" alt="" width="600" height="600"></picture>`;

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

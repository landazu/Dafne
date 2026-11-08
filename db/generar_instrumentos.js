// Genera el INSERT de los instrumentos propios de EJE como materiales de tipo
// 'cuestionario' (RUMBO y MAPA en cuatro partes; el GPS NO: ya lo responde el paciente
// conversando tras cada parte de sesión firmado y se guarda en sesiones.gps_*) a partir de los textos de
// Dafne-terapeuta (index.html: PBAT_ITEMS, MPFI24_ITEMS, CFQ_ITEMS, VQ_ITEMS,
// WHO5_ITEMS, GPS_ITEMS y TEST_DEFS). Así la base y la app no se separan.
//
// Uso (macOS, sin Node), desde la carpeta del proyecto:
//   osascript -l JavaScript db/generar_instrumentos.js > db/instrumentos.sql.tmp
ObjC.import('Foundation');
const raiz = $.NSFileManager.defaultManager.currentDirectoryPath.js;
const html = $.NSString.stringWithContentsOfFileEncodingError(raiz + '/index.html', $.NSUTF8StringEncoding, null).js.replace(/\r\n/g, '\n');
const bloque = (nombre) => {
  const re = new RegExp('\\nconst ' + nombre + ' = [\\[{]');
  const m = re.exec(html); if (!m) throw new Error('No encontré ' + nombre);
  const ini = m.index + 1, cierre = html[m.index + m[0].length - 1] === '[' ? '\n];' : '\n};';
  return html.slice(ini, html.indexOf(cierre, ini) + cierre.length);
};
const codigo = ['PBAT_ITEMS', 'GPS_ITEMS', 'MPFI24_ITEMS', 'CFQ_ITEMS', 'VQ_ITEMS', 'WHO5_ITEMS', 'TEST_DEFS'].map(bloque).join('\n');
const D = eval('(function(){' + codigo + ';return {PBAT_ITEMS, GPS_ITEMS, MPFI24_ITEMS, CFQ_ITEMS, VQ_ITEMS, WHO5_ITEMS, TEST_DEFS};})()');
const T = D.TEST_DEFS;
const limpio = (t) => t.replace(/<[^>]+>/g, '');

const defs = [
  { clave: 'rumbo',        titulo: 'RUMBO: cómo has estado actuando', enfoque: 'Evaluación · procesos (PBAT)',
    intro: 'Son 18 frases sobre cómo has estado actuando en las últimas 4 semanas. No hay respuestas correctas o incorrectas.',
    t: T.rumbo, claves: D.PBAT_ITEMS.map((i) => i.key), textos: D.PBAT_ITEMS.map((i) => i.label) },
  { clave: 'mapa_mpfi24',  titulo: 'MAPA 1 de 4 · Flexibilidad psicológica', enfoque: 'Evaluación · MAPA (MPFI-24)',
    intro: 'Son 24 frases sobre las últimas dos semanas. Marca qué tan verdadera fue cada una para ti.',
    fuente: 'MPFI-24 (Rolffs, Rogge y Wilson, 2018). Versión en español provista por David Landázuri (jul 2026). Adaptación lingüística de EJE para Ecuador (7 nov 2026): etiquetas de los extremos de la escala («Nunca es verdad» / «Siempre es verdad»), para que hable igual que el AAQ-II y el CFQ-7.',
    t: T.mpfi, claves: D.MPFI24_ITEMS.map((_, i) => 'mpfi' + (i + 1)), textos: D.MPFI24_ITEMS.map((i) => i.label) },
  { clave: 'mapa_cfq7',    titulo: 'MAPA 2 de 4 · Fusión con los pensamientos', enfoque: 'Evaluación · MAPA (CFQ-7)',
    intro: 'Son 7 frases sobre cómo te relacionas con tus pensamientos.',
    t: T.cfq, claves: D.CFQ_ITEMS.map((_, i) => 'cfq' + (i + 1)), textos: D.CFQ_ITEMS },
  { clave: 'mapa_vq',      titulo: 'MAPA 3 de 4 · Valores', enfoque: 'Evaluación · MAPA (VQ)',
    intro: 'Son 10 frases sobre la semana pasada, incluyendo el día de hoy.',
    fuente: 'VQ (Smout, Davies, Burns y Christie, 2014). Versión española validada en Colombia: Ruiz, Suárez-Falcón, Segura-Vargas y Gil-Luciano. Adaptación lingüística de EJE para Ecuador (7 nov 2026): género inclusivo (ítems 3, 4 y 8) y extremos de la escala («Nada cierto» / «Completamente cierto»), para que coincidan con la pregunta «qué tan cierta».',
    t: T.vq, claves: D.VQ_ITEMS.map((_, i) => 'vq' + (i + 1)), textos: D.VQ_ITEMS.map((i) => i.label) },
  { clave: 'mapa_who5',    titulo: 'MAPA 4 de 4 · Bienestar', enfoque: 'Evaluación · MAPA (WHO-5)',
    intro: 'Son 5 frases sobre las últimas dos semanas.',
    fuente: 'WHO-5 (Organización Mundial de la Salud / Psychiatric Research Unit, Frederiksborg, 1998). Etiquetas de respuesta de la versión oficial en español (OMS, 1998). Adaptación lingüística de EJE para Ecuador (7 nov 2026): escala con una etiqueta por cada punto en lugar de solo los extremos. Los derechos pasaron a la OMS en 2024; condiciones de uso por confirmar.',
    opciones: [[0,'Nunca'],[1,'De vez en cuando'],[2,'Menos de la mitad del tiempo'],[3,'Más de la mitad del tiempo'],[4,'La mayor parte del tiempo'],[5,'Todo el tiempo']],
    t: T.who5, claves: D.WHO5_ITEMS.map((_, i) => 'who' + (i + 1)), textos: D.WHO5_ITEMS },
];
const filas = defs.map((d) => {
  const campos = [{
    tipo: 'cuestionario',
    instruccion: limpio(d.t.intro).replace(/ Al final hay dos preguntas para escribir con tus palabras\./, ''),
    puntaje: 'ninguno',
    items: d.claves.map((c, i) => ({ clave: c, texto: d.textos[i] })),
  }];
  if (d.fuente) campos[0].fuente = d.fuente;
  // Con etiqueta por cada punto: opciones; si solo hay extremos: rango.
  if (d.opciones) campos[0].opciones = d.opciones.map((o) => ({ v: o[0], t: o[1] }));
  else campos[0].rango = { min: d.t.min, max: d.t.max, extremos: [d.t.anchorLow, d.t.anchorHigh] };
  return "  ('" + d.clave + "', 'cuestionario', $t$" + d.titulo + "$t$, $t$" + d.enfoque + "$t$, $t$" + d.intro + "$t$, $j$" + JSON.stringify(campos) + "$j$::jsonb)";
});
"-- Instrumentos propios de EJE (generado por db/generar_instrumentos.js)\n" +
"insert into materiales (clave, tipo, titulo, enfoque, intro, campos) values\n" + filas.join(',\n') +
"\non conflict (clave) do update set titulo = excluded.titulo, enfoque = excluded.enfoque,\n  intro = excluded.intro, campos = excluded.campos, actualizado_en = now();\n";

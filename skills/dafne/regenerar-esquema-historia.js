// Regenera skills/dafne/references/historia-esquema.md a partir de HISTORIA_SCHEMA en index.html.
// Uso (macOS, sin Node):  osascript -l JavaScript skills/dafne/regenerar-esquema-historia.js
// Correrlo cada vez que cambie HISTORIA_SCHEMA, para que la skill y la app no se separen.
ObjC.import('Foundation');
const raiz = $.NSFileManager.defaultManager.currentDirectoryPath.js;
const leer = (r) => $.NSString.stringWithContentsOfFileEncodingError(raiz + '/' + r, $.NSUTF8StringEncoding, null).js;
const html = leer('index.html').replace(/\r\n/g, '\n');
const ini = html.indexOf('const HISTORIA_SCHEMA = [');
const fin = html.indexOf('\n];', ini) + 3;
const SI_NO = ['Sí', 'No'], SI_NO_NE = ['No', 'Sí', 'No explorado'];
const SCHEMA = eval('(function(){' + html.slice(ini, fin).replace('const HISTORIA_SCHEMA', 'var HISTORIA_SCHEMA') + ';return HISTORIA_SCHEMA;})()');
let md = '# Esquema de la historia clínica EJE (generado desde la app — no editar a mano)\n\n' +
  'Cada línea: `clave` — etiqueta — tipo. Usa SOLO estas claves y, en las de opciones, EXACTAMENTE una de las listadas.\n\n';
let n = 0;
SCHEMA.forEach((sec) => {
  md += '## ' + sec.titulo + '\n';
  sec.fields.forEach((f) => {
    n++;
    let t = f.type === 'multi' ? 'varias de: ' + f.options.join(' | ') + ' (array JSON)'
      : f.type === 'select' ? 'una de: ' + f.options.join(' | ')
      : f.type === 'date' ? 'fecha yyyy-mm-dd' : 'texto';
    md += '- `' + f.key + '` — ' + f.label + ' — ' + t + '\n';
  });
  if (sec.eemm) md += '- `eemm_<dim>_estado` — una de: Adaptativo | Mixto | Desadaptativo — y `eemm_<dim>_nota` — texto — para cada dim: afecto, cognicion, atencion, self, motivacion, conducta, biofisio, sociocultural\n';
  md += '\n';
});
md += '(' + n + ' campos + 16 claves EEMM)\n';
const ruta = raiz + '/skills/dafne/references/historia-esquema.md';
$(md).writeToFileAtomicallyEncodingError(ruta, true, $.NSUTF8StringEncoding, null);
md.length;

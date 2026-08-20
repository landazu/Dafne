#!/usr/bin/osascript -l JavaScript
// ════════════════════════════════════════════════════════════════════════════
// Dafne 2.0 · Verificador de correspondencia JSON ↔ esquema
// ════════════════════════════════════════════════════════════════════════════
//
// El §5.2 del PRD dice: "Cualquier campo del JSON que no tenga columna
// equivalente es una pérdida de datos en la migración. Verificar campo por
// campo antes de dar por terminada la Fase 1."
//
// Este script hace esa verificación de forma automática: recorre todos los
// caminos de un caso real y comprueba que cada uno tenga destino en
// db/mapeo.json. Sirve para (a) validar el esquema antes de migrar y (b) como
// prueba de regresión cuando la app añada campos nuevos al esquema v1.0.
//
// Uso:
//   osascript -l JavaScript db/verificar_correspondencia.js caso.json [...]
//
// Sale con código 1 si algún campo del caso no tiene destino.
// ════════════════════════════════════════════════════════════════════════════

ObjC.import('Foundation');

function leerArchivo(ruta) {
  var s = $.NSString.stringWithContentsOfFileEncodingError(ruta, 4, null);
  if (!s) throw new Error('No se pudo leer: ' + ruta);
  return s.js;
}

// Recorre el objeto y devuelve todos los caminos hoja, con los índices de
// array normalizados a [] para poder compararlos con el mapeo.
function caminosHoja(valor, prefijo, acc) {
  acc = acc || {};
  prefijo = prefijo || '';
  if (Array.isArray(valor)) {
    if (valor.length === 0) { acc[prefijo + '[]'] = 'array vacío'; return acc; }
    valor.forEach(function (el) { caminosHoja(el, prefijo + '[]', acc); });
  } else if (valor && typeof valor === 'object') {
    var ks = Object.keys(valor);
    if (ks.length === 0) { acc[prefijo] = 'objeto vacío'; return acc; }
    ks.forEach(function (k) {
      caminosHoja(valor[k], prefijo ? prefijo + '.' + k : k, acc);
    });
  } else {
    acc[prefijo] = typeof valor;
  }
  return acc;
}

// Un camino queda cubierto si:
//   a) coincide exacto;
//   b) lo cubre un patrón con comodín — '*' vale por un segmento
//      ('historia.*' cubre 'historia.motivoDerivacion') y '**' vale por
//      cualquier subárbol ('arfVersions[].**' cubre
//      'arfVersions[].nodes[].label', que se guarda entero como jsonb);
//   c) es un array vacío cuyo interior sí está mapeado — no hay dato que
//      perder, pero el destino existe.
function estaCubierto(camino, mapeo) {
  if (Object.prototype.hasOwnProperty.call(mapeo, camino)) return camino;

  var claves = Object.keys(mapeo);
  for (var i = 0; i < claves.length; i++) {
    var patron = claves[i];
    if (patron.indexOf('*') === -1) continue;
    var rx = new RegExp('^' + patron
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')   // escapar todo
      .replace(/\\\*\\\*/g, '.+')                // ** = subárbol completo
      .replace(/\\\*/g, '[^.]+')                 // *  = un solo segmento
      + '$');
    if (rx.test(camino)) return patron;
  }

  // Array vacío: basta con que exista destino para su contenido.
  if (camino.slice(-2) === '[]') {
    for (var j = 0; j < claves.length; j++) {
      if (claves[j].indexOf(camino + '.') === 0) return claves[j] + ' (array vacío)';
    }
  }
  return null;
}

function run(argv) {
  if (!argv.length) {
    console.log('Uso: osascript -l JavaScript db/verificar_correspondencia.js <caso.json> [...]');
    return 2;
  }

  var dirBase = $.NSString.alloc.initWithUTF8String(
    $.NSProcessInfo.processInfo.arguments.js[2].toString()).stringByDeletingLastPathComponent.js;
  var rutaMapeo = 'db/mapeo.json';
  var mapeo;
  try {
    mapeo = JSON.parse(leerArchivo(rutaMapeo));
  } catch (e) {
    try { mapeo = JSON.parse(leerArchivo('mapeo.json')); }
    catch (e2) { console.log('ERROR: no encuentro db/mapeo.json ni mapeo.json'); return 2; }
  }
  // las claves que empiezan por _ son documentación, no mapeos
  Object.keys(mapeo).forEach(function (k) { if (k.charAt(0) === '_') delete mapeo[k]; });

  var huboFallos = false;
  var patronesUsados = {};

  argv.forEach(function (ruta) {
    var caso;
    try { caso = JSON.parse(leerArchivo(ruta)); }
    catch (e) { console.log('✗ ' + ruta + ' — no se pudo leer o parsear'); huboFallos = true; return; }

    var caminos = caminosHoja(caso);
    // Las claves que empiezan por _ son documentación del propio archivo
    // (p. ej. el "_nota" del fixture), no datos clínicos que migrar.
    var todos = Object.keys(caminos).filter(function (c) {
      return c.charAt(0) !== '_';
    }).sort();
    var sinDestino = [];

    todos.forEach(function (c) {
      var patron = estaCubierto(c, mapeo);
      if (patron) patronesUsados[patron] = true;
      else sinDestino.push(c);
    });

    console.log('');
    console.log('════════════════════════════════════════════════════════════');
    console.log('  ' + ruta);
    console.log('════════════════════════════════════════════════════════════');
    console.log('  caminos encontrados : ' + todos.length);
    console.log('  con destino         : ' + (todos.length - sinDestino.length));
    console.log('  SIN DESTINO         : ' + sinDestino.length);

    if (sinDestino.length) {
      huboFallos = true;
      console.log('');
      console.log('  ✗ Estos campos se PERDERÍAN en la migración:');
      sinDestino.forEach(function (c) {
        console.log('      ' + c + '   (' + caminos[c] + ')');
      });
    } else {
      console.log('');
      console.log('  ✓ Todos los campos del caso tienen destino en el esquema.');
    }
  });

  // Mapeos declarados que ningún caso ejercitó: no son un error, pero avisan
  // de partes del esquema sin cobertura de prueba.
  var noEjercitados = Object.keys(mapeo).filter(function (k) { return !patronesUsados[k]; });
  if (noEjercitados.length) {
    console.log('');
    console.log('  ⚠ Mapeos declarados que estos casos no ejercitan (' + noEjercitados.length + '):');
    noEjercitados.forEach(function (k) { console.log('      ' + k); });
    console.log('    No es un fallo: son campos opcionales que este caso no usa.');
  }

  console.log('');
  console.log(huboFallos
    ? 'RESULTADO: FALLA — hay campos sin destino. No migrar todavía.'
    : 'RESULTADO: OK — correspondencia completa.');
  return huboFallos ? 1 : 0;
}

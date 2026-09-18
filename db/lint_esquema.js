#!/usr/bin/osascript -l JavaScript
// ════════════════════════════════════════════════════════════════════════════
// Consistencia interna de db/01_esquema_caso.sql
// ════════════════════════════════════════════════════════════════════════════
//
// No hay Postgres en esta máquina, así que el SQL no se puede ejecutar. Esto
// comprueba lo que sí se puede sin motor: que no haya tablas duplicadas, que
// toda clave foránea apunte a una tabla conocida, que todo enum usado esté
// definido y —lo más importante— que TODAS las tablas estén en el bloque que
// activa RLS. Una tabla que se escape de esa lista es exactamente el agujero
// que prohíbe el §7 S1 del PRD.
//
// Uso:  osascript -l JavaScript db/lint_esquema.js   (desde la raíz)
// ════════════════════════════════════════════════════════════════════════════

ObjC.import('Foundation');

function run() {
  var s = $.NSString.stringWithContentsOfFileEncodingError('db/01_esquema_caso.sql', 4, null);
  if (!s) { console.log('ERROR: no encuentro db/01_esquema_caso.sql (ejecuta desde la raíz)'); return 2; }
  var sql = s.js;

  function todas(re) { var m, r = []; while ((m = re.exec(sql)) !== null) r.push(m[1]); return r; }
  function unicos(a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); }

  var tablas = todas(/create table (\w+)/g);
  var tipos  = todas(/create type (\w+) as enum/g);
  var refs   = unicos(todas(/references (\w+)\s*\(/g));
  var blk    = sql.match(/foreach t in array array\[([\s\S]*?)\]/);
  var rls    = blk ? (blk[1].match(/'(\w+)'/g) || []).map(function (x) { return x.replace(/'/g, ''); }) : [];
  // definidas en el §5.1 del PRD y en el catálogo de kernels, fuera de este archivo
  var externas = ['pacientes', 'terapeutas', 'kernels'];

  var fallos = 0;
  console.log('tablas definidas : ' + tablas.length);
  console.log('tipos enum       : ' + tipos.length);
  console.log('');

  var dup = unicos(tablas.filter(function (t, i) { return tablas.indexOf(t) !== i; }));
  if (dup.length) { console.log('✗ tablas duplicadas: ' + dup.join(', ')); fallos++; }
  else console.log('✓ sin tablas duplicadas');

  var malas = refs.filter(function (r) { return tablas.indexOf(r) < 0 && externas.indexOf(r) < 0; });
  if (malas.length) { console.log('✗ FK a tablas no definidas: ' + malas.join(', ')); fallos++; }
  else console.log('✓ todas las FK apuntan a tablas conocidas');

  var usados = unicos(todas(new RegExp('^\\s+\\w+\\s+(' + tipos.join('|') + ')\\b', 'gm')));
  var faltan = usados.filter(function (u) { return tipos.indexOf(u) < 0; });
  if (faltan.length) { console.log('✗ enums usados sin definir: ' + faltan.join(', ')); fallos++; }
  else console.log('✓ los ' + usados.length + ' enums usados están definidos');

  console.log('');
  console.log('RLS declarado para ' + rls.length + ' tablas; definidas ' + tablas.length);
  var sinRLS = tablas.filter(function (t) { return rls.indexOf(t) < 0; });
  if (sinRLS.length) { console.log('✗ TABLAS SIN RLS (viola §7 S1): ' + sinRLS.join(', ')); fallos++; }
  else console.log('✓ todas las tablas tienen RLS activo');

  var fantasma = rls.filter(function (t) { return tablas.indexOf(t) < 0; });
  if (fantasma.length) { console.log('✗ RLS sobre tablas inexistentes (fallaría al desplegar): ' + fantasma.join(', ')); fallos++; }
  else console.log('✓ el bloque RLS no nombra tablas inexistentes');

  console.log('');
  console.log('dependencias externas esperadas: ' + externas.join(', '));
  console.log('');
  console.log(fallos === 0
    ? 'LINT: OK — consistencia interna correcta'
    : 'LINT: ' + fallos + ' PROBLEMA(S)');
  return fallos ? 1 : 0;
}

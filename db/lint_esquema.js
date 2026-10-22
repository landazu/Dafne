#!/usr/bin/osascript -l JavaScript
// ════════════════════════════════════════════════════════════════════════════
// Consistencia interna del esquema: 00_base + 01_esquema_caso + 02_politicas_rls
// ════════════════════════════════════════════════════════════════════════════
//
// No hay Postgres en esta máquina, así que el SQL no se puede ejecutar. Esto
// comprueba lo que sí se puede sin motor: que no haya tablas duplicadas, que
// toda clave foránea apunte a una tabla conocida, que todo enum usado esté
// definido y —lo más importante— que TODAS las tablas tengan RLS activo y al
// menos una política. Una tabla sin RLS es exactamente el agujero que prohíbe
// el §7 S1 del PRD; una tabla con RLS y sin política queda cerrada para todos,
// que es seguro pero casi siempre un olvido.
//
// La comprobación definitiva es db/04_prueba_humo.sql, ejecutada en Supabase.
//
// Uso:  osascript -l JavaScript db/lint_esquema.js   (desde la raíz)
// ════════════════════════════════════════════════════════════════════════════

ObjC.import('Foundation');

var ARCHIVOS = ['db/00_base.sql', 'db/01_esquema_caso.sql', 'db/02_politicas_rls.sql',
                'db/05_fundamentos_caso.sql', 'db/06_guardar_cargar_caso.sql',
                'db/08_parte_sesion.sql', 'db/10_proxima_sesion.sql',
                'db/11_diario.sql', 'db/13_tareas.sql', 'db/21_consentimiento_terapia_grabacion.sql', 'db/23_cuestionarios.sql', 'db/25_mapa_compartido.sql', 'db/29_ia_chat.sql',
                'db/15_perfil_y_permisos.sql', 'db/19_avisos_por_correo.sql'];

function run() {
  var sql = '';
  for (var i = 0; i < ARCHIVOS.length; i++) {
    var s = $.NSString.stringWithContentsOfFileEncodingError(ARCHIVOS[i], 4, null);
    if (!s) { console.log('ERROR: no encuentro ' + ARCHIVOS[i] + ' (ejecuta desde la raíz)'); return 2; }
    sql += '\n' + s.js;
  }

  function todas(texto, re) { var m, r = []; while ((m = re.exec(texto)) !== null) r.push(m[1]); return r; }
  function unicos(a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); }
  function nombres(lista) { return (lista.match(/'(\w+)'/g) || []).map(function (x) { return x.replace(/'/g, ''); }); }

  // Bloques `do $$ ... $$`: según lo que ejecutan, sus listas de tablas cuentan
  // como RLS activado o como políticas creadas.
  var bloques = sql.split(/do \$\$/).slice(1).map(function (b) { return b.split(/end \$\$;/)[0]; });
  var conRLS = [], conPolitica = [];
  bloques.forEach(function (b) {
    var arr = b.match(/foreach t in array array\[([\s\S]*?)\]/);
    if (/enable row level security/.test(b) && arr) conRLS = conRLS.concat(nombres(arr[1]));
    if (/create policy/.test(b)) {
      if (arr) conPolitica = conPolitica.concat(nombres(arr[1]));
      todas(b, /\('(\w+)',\s*'\w+',\s*'\w+'\)/g).forEach(function (t) { conPolitica.push(t); });
    }
  });
  conPolitica = conPolitica.concat(todas(sql, /create policy \w+ on (\w+)/g));
  // El RLS también se activa con un `alter table` suelto, no solo dentro de los
  // bloques `do $$` con lista de tablas. Sin esto, una migración que use la
  // forma normal se reportaba como tabla sin RLS.
  conRLS = conRLS.concat(todas(sql, /alter table (\w+)\s+enable row level security/gi));

  var tablas = todas(sql, /create table (\w+)/g);
  var tipos  = todas(sql, /create type (\w+) as enum/g);
  var refs   = unicos(todas(sql, /references (\w+)\s*\(/g).concat(todas(sql, /references auth\.(\w+)\s*\(/g).map(function () { return 'auth.users'; })));
  var externas = ['auth.users'];   // de Supabase Auth

  var fallos = 0;
  console.log('archivos         : ' + ARCHIVOS.join(', '));
  console.log('tablas definidas : ' + tablas.length);
  console.log('tipos enum       : ' + tipos.length);
  console.log('');

  var dup = unicos(tablas.filter(function (t, i) { return tablas.indexOf(t) !== i; }));
  if (dup.length) { console.log('✗ tablas duplicadas: ' + dup.join(', ')); fallos++; }
  else console.log('✓ sin tablas duplicadas');

  var malas = refs.filter(function (r) { return tablas.indexOf(r) < 0 && externas.indexOf(r) < 0; });
  if (malas.length) { console.log('✗ FK a tablas no definidas: ' + malas.join(', ')); fallos++; }
  else console.log('✓ todas las FK apuntan a tablas conocidas');

  var usados = unicos(todas(sql, new RegExp('^\\s+\\w+\\s+(' + tipos.join('|') + ')\\b', 'gm')));
  var faltan = usados.filter(function (u) { return tipos.indexOf(u) < 0; });
  if (faltan.length) { console.log('✗ enums usados sin definir: ' + faltan.join(', ')); fallos++; }
  else console.log('✓ los ' + usados.length + ' enums usados en columnas están definidos');

  console.log('');
  var sinRLS = tablas.filter(function (t) { return conRLS.indexOf(t) < 0; });
  if (sinRLS.length) { console.log('✗ TABLAS SIN RLS (viola §7 S1): ' + sinRLS.join(', ')); fallos++; }
  else console.log('✓ las ' + tablas.length + ' tablas tienen RLS activo');

  var fantasma = unicos(conRLS.concat(conPolitica)).filter(function (t) { return tablas.indexOf(t) < 0; });
  if (fantasma.length) { console.log('✗ RLS o políticas sobre tablas inexistentes (fallaría al desplegar): ' + fantasma.join(', ')); fallos++; }
  else console.log('✓ RLS y políticas solo nombran tablas existentes');

  var sinPolitica = tablas.filter(function (t) { return conPolitica.indexOf(t) < 0; });
  if (sinPolitica.length) { console.log('✗ tablas sin ninguna política (cerradas para todos): ' + sinPolitica.join(', ')); fallos++; }
  else console.log('✓ todas las tablas tienen al menos una política');

  var sinPath = [];
  sql.replace(/create function ([\w.]+)\([\s\S]*?\bas \$\w*\$/g, function (bloque, nombre) {
    if (/security definer/.test(bloque) && !/set search_path/.test(bloque)) sinPath.push(nombre);
  });
  if (sinPath.length) { console.log('✗ funciones security definer sin search_path: ' + sinPath.join(', ')); fallos++; }
  else console.log('✓ toda función security definer fija su search_path');

  console.log('');
  console.log(fallos === 0
    ? 'LINT: OK — consistencia interna correcta'
    : 'LINT: ' + fallos + ' PROBLEMA(S)');
  return fallos ? 1 : 0;
}

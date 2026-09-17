#!/usr/bin/osascript -l JavaScript
// ════════════════════════════════════════════════════════════════════════════
// Verifica que skills/dafne/SKILL.md siga alineada con la app
// ════════════════════════════════════════════════════════════════════════════
//
// La skill genera el JSON que la app lee. Cuando la app añade una clave o un
// valor de enum y la skill no se actualiza, el desfase es silencioso: la skill
// sigue produciendo archivos que cargan, pero incompletos.
//
// Esta verificación compara la skill contra index.html y falla si:
//   · la app emite una clave de primer nivel que la skill ni declara ni
//     documenta explícitamente como fuera de alcance;
//   · un enum de la app tiene valores que la skill desconoce;
//   · aparece una marca antigua (CACTUS / CAUCE) en vez de EJE.
//
// Uso:  osascript -l JavaScript skills/verificar_skill.js
// Ejecutar desde la raíz del proyecto. Sale con 1 si hay desfase.
// ════════════════════════════════════════════════════════════════════════════

ObjC.import('Foundation');

function leer(p) {
  var s = $.NSString.stringWithContentsOfFileEncodingError(p, 4, null);
  if (!s) throw new Error('No se pudo leer: ' + p);
  return s.js;
}
function unicos(a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); }
function todas(txt, re) { var m, r = []; while ((m = re.exec(txt)) !== null) r.push(m[1]); return r; }

// ── 1 · claves que buildCaseJSON() emite ───────────────────────────────────
function clavesQueEmiteLaApp(app) {
  var b = app.match(/function buildCaseJSON\(\)[\s\S]*?\n\}/);
  if (!b) throw new Error('No encuentro buildCaseJSON() en index.html');
  var cuerpo = b[0];
  // las claves pueden ir varias en una línea: "version: '1.0', app: 'DAFNE',"
  var ks = todas(cuerpo, /(?:^|[{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/gm);
  // data.X = ... (kernelLibrary es condicional)
  ks = ks.concat(todas(cuerpo, /data\.([a-zA-Z_][a-zA-Z0-9_]*)\s*=/g));
  // descartar identificadores que no son claves del JSON de salida
  var ruido = ['data', 'state', 'JSON', 'stringify'];
  return unicos(ks).filter(function (k) { return ruido.indexOf(k) < 0; });
}

// ── 2 · lo que la skill declara y lo que excluye a propósito ───────────────
function clavesDeLaSkill(skill) {
  var declaradas = [], excluidas = [];
  var tRequeridas = skill.match(/\| Clave \| Tipo \| Requerida \|[\s\S]*?(?:\n\n|\n>)/);
  if (tRequeridas) declaradas = todas(tRequeridas[0], /^\|\s*`(\w+)`/gm);
  var tExcluidas = skill.match(/## Lo que esta skill NO genera[\s\S]*?(?:\n---|\n## )/);
  if (tExcluidas) {
    excluidas = todas(tExcluidas[0], /^\|\s*`(\w+)`/gm);
    // también las nombradas en la sección de campos que la app ignora
    excluidas = excluidas.concat(todas(tExcluidas[0], /`(session_summary|supervision|sessionNotes)`/g));
  }
  // sessionNotes se menciona como obsoleta en el aviso de la tabla
  if (/`sessionNotes`\s*est[áa] obsoleta/i.test(skill)) excluidas.push('sessionNotes');
  return { declaradas: unicos(declaradas), excluidas: unicos(excluidas) };
}

// ── 3 · enums ──────────────────────────────────────────────────────────────
function enumApp(app, nombre) {
  var b = app.match(new RegExp('const ' + nombre + ' = \\[[\\s\\S]*?\\n\\];'));
  if (!b) return [];
  return unicos(todas(b[0], /key: '([a-z_]*)'/g).filter(Boolean));
}
function enumSkill(skill, campo) {
  var m = skill.match(new RegExp('"' + campo + '":\\s*"([^"]+)"'));
  if (!m) return [];
  return m[1].split('|').map(function (s) { return s.trim().replace(/'/g, ''); }).filter(Boolean);
}

// ── informe ────────────────────────────────────────────────────────────────
function run() {
  var app, skill;
  try {
    app = leer('index.html');
    skill = leer('skills/dafne/SKILL.md');
  } catch (e) {
    console.log('ERROR: ' + e.message + '\n(ejecuta desde la raíz del proyecto)');
    return 2;
  }

  var emite = clavesQueEmiteLaApp(app);
  var s = clavesDeLaSkill(skill);
  var fallos = 0;

  console.log('════ 1 · CLAVES DE PRIMER NIVEL ════');
  console.log('  la app emite            : ' + emite.length);
  console.log('  la skill declara        : ' + s.declaradas.length);
  console.log('  excluidas a propósito   : ' + s.excluidas.length);
  var huerfanas = emite.filter(function (k) {
    return s.declaradas.indexOf(k) < 0 && s.excluidas.indexOf(k) < 0;
  });
  if (huerfanas.length) {
    console.log('  ✗ DESFASE — ni declaradas ni documentadas como fuera de alcance:');
    huerfanas.forEach(function (k) { console.log('        ' + k); });
    fallos++;
  } else {
    console.log('  ✓ toda clave de la app está declarada o excluida explícitamente');
  }

  console.log('');
  console.log('════ 2 · ENUMS ════');
  [['role', 'NODE_ROLES'], ['type', 'NODE_TYPES'], ['dim', 'DIMS']].forEach(function (par) {
    var a = enumApp(app, par[1]), b = enumSkill(skill, par[0]);
    var falta = a.filter(function (v) { return b.indexOf(v) < 0; });
    var sobra = b.filter(function (v) { return a.indexOf(v) < 0; });
    if (falta.length || sobra.length) {
      console.log('  ✗ ' + par[0] + ': la skill omite [' + falta.join(', ') + ']' +
                  (sobra.length ? ' y añade [' + sobra.join(', ') + ']' : ''));
      fallos++;
    } else {
      console.log('  ✓ ' + par[0] + ' — ' + a.length + ' valores, coinciden');
    }
  });

  console.log('');
  console.log('════ 3 · MARCA DEL CENTRO ════');
  var mal = ['CACTUS', 'CAUCE'].filter(function (n) { return new RegExp(n).test(skill); });
  if (mal.length) {
    console.log('  ✗ aparece ' + mal.join(' y ') + ' — debe ser EJE (PRD §0.4 y NF8)');
    fallos++;
  } else {
    console.log('  ✓ sin marcas antiguas; EJE aparece ' +
                (skill.match(/EJE/g) || []).length + ' veces');
  }

  console.log('');
  console.log(fallos === 0
    ? 'RESULTADO: OK — la skill está alineada con la app.'
    : 'RESULTADO: ' + fallos + ' DESFASE(S). Actualizar skills/dafne/SKILL.md.');
  return fallos ? 1 : 0;
}

// JXA invoca run() automáticamente como punto de entrada — no llamarla aquí,
// o el informe se imprime dos veces.

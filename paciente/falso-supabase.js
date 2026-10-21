// SOLO PARA PROBAR EN LOCAL. Supabase simulado: la app corre sin correo ni base
// real, con datos inventados. Lo carga prueba.html (no index.html) y el script
// de despliegue lo excluye: nunca se publica.
//
// Escenario por ?e=
//   nuevo      sesión iniciada, sin consentimiento (bienvenida y consentimiento)
//   parte      parte nuevo sin ver, GPS pendiente
//   visto      parte ya visto, GPS pendiente
//   singps     sin consentimiento de evaluaciones
//   sinpartes  consentimiento dado, aún sin partes ni tareas
//   fuera      sin sesión
// Lo que se escribe (diario, tareas, acuerdos) dura mientras la pestaña esté abierta.
const q = new URLSearchParams(location.search);
const esc = q.get('e') || 'parte';
window.__llamadas = [];
const conConsent = ['parte', 'visto', 'singps', 'sinpartes'].includes(esc);
const db = {
  pacientes: { id: 'p1', nombre_visible: 'Ana Torres', menor_de_15: false, representante: null, creado_en: '2026-09-18' },
  consentimientos: conConsent ? ['evaluaciones', 'tareas', 'diario', 'chat']
    .filter((m) => esc !== 'singps' || m !== 'evaluaciones')
    .map((m) => ({ modulo: m, version_texto: 'v0.2-borrador', otorgado_por: 'titular', otorgado_en: '2026-09-18T10:00:00Z', revocado_en: null })) : [],
  uso_diario: [],
  partes: esc === 'sinpartes' ? [] : [
    { id: 'pt2', numero: 2, fecha: '2026-09-23', terapeuta: 'David Landázuri', visto: esc === 'visto',
      resumen: 'Hoy volvimos sobre la semana. Contaste que la urgencia de escribirle apareció tres veces, casi siempre de noche.\n\nNotamos juntos que después de escribirle venía un alivio corto y luego más ansiedad.',
      acuerdos: ['Cuando venga la urgencia de escribirle, esperar diez minutos y anotar qué pasó.', 'Una caminata corta el jueves.'],
      gps: null },
    { id: 'pt1', numero: 1, fecha: '2026-09-16', terapeuta: 'David Landázuri', visto: true,
      resumen: 'Primera sesión. Contaste por qué llegaste.', acuerdos: ['Anotar dos momentos en que aparezca la urgencia.'],
      gps: { escuchado: 75, importante: 100, relacion: 50, avance: 50, llevo: 'Que no estoy sola en esto', semana: 'Anotar' } },
  ],
};
const r = (data, error = null) => Promise.resolve({ data, error });
const guardadoMock = JSON.parse(sessionStorage.getItem('mockdb') || '{}');
db.diario_claves = guardadoMock.claves || [];
db.diario_entradas = guardadoMock.entradas || [];
db.acuerdos_hechos = guardadoMock.acuerdos || [];
const M = {
  plan_crisis: { clave: 'plan_crisis', tipo: 'hoja', titulo: 'Mi plan de crisis',
    intro: 'Arma con tu terapeuta tu lista personalizada de estrategias para los momentos de malestar intenso. Escríbela cuando estés bien, para poder leerla cuando estés mal.',
    campos: [
      { tipo: 'texto', clave: 'senales', pregunta: 'Señales de que estoy entrando en zona de crisis', filas: 4 },
      { tipo: 'texto', clave: 'cuerpo', pregunta: 'Tres cosas que puedo hacer con el cuerpo', ayuda: 'Frío, ejercicio intenso, respiración.', filas: 4 },
      { tipo: 'texto', clave: 'personas', pregunta: 'Dos personas a las que puedo escribir o llamar', filas: 3 },
      { tipo: 'texto', clave: 'me_digo', pregunta: 'Qué me digo a mí mismo/a en ese momento', filas: 3 },
      { tipo: 'texto', clave: 'notas', pregunta: 'Notas de esta hoja', ayuda: 'Opcional.', filas: 3 }] },
  registro_actividad: { clave: 'registro_actividad', tipo: 'registro', titulo: 'Registro de actividad y estado de ánimo',
    intro: 'Durante unos días, registra qué hiciste y cómo te sentiste antes y después (0 a 10). El objetivo es ver con datos qué actividades te mueven el ánimo, no adivinar de memoria.',
    campos: [
      { tipo: 'filas', clave: 'registro', pregunta: '¿Qué hiciste y cómo te sentiste?', ayuda: 'Ánimo de 0 a 10, antes y después. Puedes volver cada día y agregar lo nuevo.', agregar: 'Agregar otra actividad',
        columnas: [{ clave: 'dia', etiqueta: 'Día', tipo: 'fecha' }, { clave: 'actividad', etiqueta: 'Actividad', tipo: 'texto' },
          { clave: 'antes', etiqueta: 'Ánimo antes', tipo: 'numero', max: 10 }, { clave: 'despues', etiqueta: 'Ánimo después', tipo: 'numero', max: 10 }] },
      { tipo: 'texto', clave: 'notas', pregunta: 'Notas de esta hoja', ayuda: 'Opcional.', filas: 3 }] },
  matriz_hacia_lejos: { clave: 'matriz_hacia_lejos', tipo: 'hoja', titulo: 'La matriz: ¿hacia o lejos?',
    intro: 'Todo lo que haces en un día se mueve en una de dos direcciones: hacia lo que te importa, o lejos del malestar.',
    campos: [{ tipo: 'texto', clave: 'lejos_hago', pregunta: 'Lejos del malestar: lo que hago', filas: 3 },
      { tipo: 'texto', clave: 'movimiento', pregunta: 'Un movimiento «hacia» que puedo hacer mañana, aunque el malestar siga ahí', filas: 3 }] },
};
db.tareas = guardadoMock.tareas || (esc === 'sinpartes' ? [] : [
  { id: 't1', estado: 'pendiente', instrucciones: 'Escríbelo en un momento tranquilo. Lo repasamos juntos el martes.', vence: '2026-10-27', terapeuta: 'David Landázuri', parte_id: 'pt2', material: M.plan_crisis, respuestas: null },
  { id: 't2', estado: 'pendiente', instrucciones: 'Una fila por día, aunque sea una sola actividad.', vence: '2026-10-27', terapeuta: 'David Landázuri', parte_id: 'pt2', material: M.registro_actividad, respuestas: null },
  { id: 't3', estado: 'entregada', instrucciones: null, vence: null, terapeuta: 'David Landázuri', parte_id: 'pt1', entregada_en: '2026-09-20T15:00:00Z', material: M.matriz_hacia_lejos, respuestas: { lejos_hago: 'Quedarme en el celular', movimiento: 'Salir a caminar' } },
]);
const persistir = () => sessionStorage.setItem('mockdb', JSON.stringify({ claves: db.diario_claves, entradas: db.diario_entradas, acuerdos: db.acuerdos_hechos, tareas: db.tareas }));
window.__db = db;

// Constructor de consultas mínimo: select/order/limit/eq/maybeSingle/single/insert/delete.
function consulta(t) {
  let modo = 'select', filtros = [], insertados = null;
  const pasa = (x) => filtros.every(([c, v]) => x[c] === v);
  const filas = () => (t === 'pacientes' ? db.pacientes : db[t]);
  const resolver = () => {
    if (modo === 'insert') {
      const nuevos = insertados.map((x) => ({ id: 'e' + Math.random().toString(36).slice(2), creado_en: new Date().toISOString(), ...x }));
      db[t].unshift(...nuevos); persistir();
      return r(nuevos);
    }
    if (modo === 'delete') {
      db[t] = db[t].filter((x) => !(filtros.length && pasa(x))); persistir();
      return r(null);
    }
    const f = filas();
    return r(Array.isArray(f) && filtros.length ? f.filter(pasa) : f);
  };
  const b = {
    select: () => b, order: () => b, limit: () => b,
    eq: (c, v) => { filtros.push([c, v]); return b; },
    insert: (x) => { modo = 'insert'; insertados = Array.isArray(x) ? x : [x]; return b; },
    delete: () => { modo = 'delete'; return b; },
    maybeSingle: () => resolver().then(({ data, error }) => ({ data: Array.isArray(data) ? (data[0] || null) : data, error })),
    single: () => resolver().then(({ data, error }) => ({ data: Array.isArray(data) ? data[0] : data, error })),
    then: (a, c) => resolver().then(a, c),
  };
  return b;
}

export function createClient() {
  return {
    auth: {
      getSession: () => r({ session: esc === 'fuera' ? null : { user: { id: 'u1' } } }),
      getUser: () => r({ user: { email: 'ana@ejemplo.invalid' } }),
      signInWithOtp: (a) => { __llamadas.push(['otp', a]); return r({}); },
      verifyOtp: (a) => { __llamadas.push(['verify', a]); return r({}); },
      signOut: () => r({}),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    from: consulta,
    rpc: (n, a = {}) => {
      __llamadas.push([n, a]);
      if (n === 'mis_tareas') return r(JSON.parse(JSON.stringify(db.tareas)));
      if (n === 'guardar_tarea') {
        const t = db.tareas.find((x) => x.id === a.p_tarea);
        if (!t) return r(null, { message: 'Tarea inexistente o no es tuya' });
        if (t.estado !== 'pendiente') return r(null, { message: 'Esta tarea ya se entregó' });
        t.respuestas = a.p_respuestas; t.guardada_en = new Date().toISOString();
        if (a.p_entregar) { t.estado = 'entregada'; t.entregada_en = new Date().toISOString(); }
        persistir(); return r(null);
      }
      if (n === 'mis_partes') return r(JSON.parse(JSON.stringify(db.partes)));
      if (n === 'mi_proxima_sesion') return r(esc === 'sinpartes' ? null : '2026-10-27');
      if (n === 'revocar_consentimiento') db.consentimientos.forEach((c) => { if (c.modulo === a.p_modulo) c.revocado_en = new Date().toISOString(); });
      if (n === 'marcar_parte_visto') { const p = db.partes.find((x) => x.id === a.p_parte); if (p) p.visto = true; }
      if (n === 'responder_gps') {
        const p = db.partes.find((x) => x.id === a.p_parte);
        if (p.gps) return r(null, { message: 'Ya respondiste el GPS de esta sesión' });
        p.gps = { escuchado: a.p_escuchado, importante: a.p_importante, relacion: a.p_relacion,
                  avance: a.p_avance, llevo: a.p_llevo, semana: a.p_semana };
      }
      if (n === 'otorgar_consentimiento') db.consentimientos.unshift({ modulo: a.p_modulo, version_texto: a.p_version,
        otorgado_por: a.p_por, otorgado_en: new Date().toISOString(), revocado_en: null });
      return r(null);
    },
  };
}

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
//   antiguo    como `visto`, pero con el consentimiento de una versión vieja
//   fuera      sin sesión
// Los consentimientos de los escenarios están al día con textos.js.
// Lo que se escribe (diario, tareas, acuerdos) dura mientras la pestaña esté abierta.
import { TERAPIA, APP } from './textos.js';

const q = new URLSearchParams(location.search);
const esc = q.get('e') || 'parte';
window.__llamadas = [];
const conConsent = ['parte', 'visto', 'singps', 'sinpartes', 'antiguo'].includes(esc);
const fila = (modulo, version) => ({ modulo, version_texto: version, otorgado_por: 'titular', otorgado_en: '2026-09-18T10:00:00Z', revocado_en: null });
const db = {
  pacientes: { id: 'p1', nombre_visible: 'Ana Torres', menor_de_15: false, representante: null, creado_en: '2026-09-18' },
  consentimientos: !conConsent ? [] : esc === 'antiguo'
    ? ['evaluaciones', 'tareas', 'diario', 'chat'].map((m) => fila(m, 'v0.2-borrador'))
    : [fila('terapia', TERAPIA.version), ...['evaluaciones', 'tareas', 'diario', 'chat']
      .filter((m) => esc !== 'singps' || m !== 'evaluaciones').map((m) => fila(m, APP.version))],
  uso_diario: [],
  partes: esc === 'sinpartes' ? [] : [
    { id: 'pt2', numero: 2, fecha: '2026-09-23', terapeuta: 'David Landázuri', visto: esc === 'visto' || esc === 'antiguo',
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
M.phq9 = { clave: 'phq9', tipo: 'cuestionario', titulo: 'Cuestionario de ánimo (PHQ-9)',
  intro: 'Son 9 preguntas cortas sobre las últimas dos semanas, y una más al final. No hay respuestas buenas ni malas.',
  campos: [{ tipo: 'cuestionario', instruccion: 'Durante las últimas 2 semanas, ¿con qué frecuencia le han molestado los siguientes problemas?',
    opciones: [{ v: 0, t: 'Ningún día' }, { v: 1, t: 'Varios días' }, { v: 2, t: 'Más de la mitad de los días' }, { v: 3, t: 'Casi todos los días' }],
    items: ['Poco interés o placer en hacer cosas', 'Se ha sentido decaído(a), deprimido(a) o sin esperanzas', 'Ha tenido dificultad para quedarse o permanecer dormido(a), o ha dormido demasiado',
      'Se ha sentido cansado(a) o con poca energía', 'Sin apetito o ha comido en exceso', 'Se ha sentido mal con usted mismo(a), o que es un fracaso, o que ha quedado mal con usted mismo(a) o con su familia',
      'Ha tenido dificultad para concentrarse en ciertas actividades, tales como leer el periódico o ver la televisión',
      '¿Se ha movido o hablado tan lento que otras personas podrían haberlo notado? O lo contrario: muy inquieto(a) o agitado(a), moviéndose mucho más de lo normal',
      'Pensamientos de que estaría mejor muerto(a) o de lastimarse de alguna manera'].map((texto, i) => ({ clave: 'i' + (i + 1), texto })),
    riesgo: { item: 'i9' },
    dificultad: { clave: 'dificultad', texto: 'Si marcó cualquiera de los problemas, ¿qué tanta dificultad le han dado estos problemas para hacer su trabajo, encargarse de las tareas del hogar o llevarse bien con otras personas?',
      opciones: ['No ha sido difícil', 'Un poco difícil', 'Muy difícil', 'Extremadamente difícil'] } }] };
// Contrato con Dafne-terapeuta (7 nov): cuestionarios con rango y tareas de recurso.
M.rumbo = { clave: 'rumbo', tipo: 'cuestionario', titulo: 'RUMBO',
  campos: [{ tipo: 'cuestionario', instruccion: 'Marca qué tan de acuerdo estás con cada frase, pensando en la última semana.',
    rango: { min: 0, max: 100, extremos: ['Totalmente en desacuerdo', 'Totalmente de acuerdo'] }, puntaje: 'ninguno',
    items: Array.from({ length: 18 }, (_, i) => ({ clave: 'pbat' + (i + 1), texto: `Frase de prueba número ${i + 1} del RUMBO` })) }] };
M.mapa_vq = { clave: 'mapa_vq', tipo: 'cuestionario', titulo: 'MAPA · Valores (VQ)',
  campos: [{ tipo: 'cuestionario', instruccion: 'Piensa en la última semana.',
    rango: { min: 0, max: 6, extremos: ['Nada cierto', 'Completamente cierto'] }, puntaje: 'ninguno',
    items: Array.from({ length: 3 }, (_, i) => ({ clave: 'vq' + (i + 1), texto: `Frase de prueba ${i + 1} del VQ` })) }] };
M.recurso_ancla = { clave: 'recurso_echar_ancla', tipo: 'recurso', recurso: 'echar_ancla', titulo: 'Echar el ancla',
  intro: 'Practícalo una vez al día esta semana, cuando una emoción te arrastre.',
  campos: [{ tipo: 'texto', clave: 'reflexion', pregunta: '¿Qué notaste al practicarlo?', filas: 4 }] };
M.aaq2 = { clave: 'aaq2', tipo: 'cuestionario', titulo: 'Cuestionario de aceptación y acción (AAQ-II)', intro: 'Son 7 frases. No hay respuestas correctas ni incorrectas.',
  campos: [{ tipo: 'cuestionario', instruccion: 'Puntúe en qué grado cada afirmación es verdad para usted.', puntaje: 'suma',
    opciones: ['Nunca es verdad', 'Muy raramente es verdad', 'Raramente es verdad', 'A veces es verdad', 'Frecuentemente es verdad', 'Casi siempre es verdad', 'Siempre es verdad'].map((t, i) => ({ v: i + 1, t })),
    items: Array.from({ length: 3 }, (_, i) => ({ clave: 'aaq' + (i + 1), texto: `Afirmación de muestra ${i + 1}` })) }] };
M.pcl5 = { clave: 'pcl5', tipo: 'cuestionario', titulo: 'Lista de chequeo (PCL-5)', intro: 'Una lista de problemas que a veces tienen las personas.',
  campos: [{ tipo: 'cuestionario', instruccion: 'Lea cada problema y elija una opción. Durante el último mes, ¿cuánta molestia ha sentido por:', puntaje: 'suma',
    opciones: ['Nada en absoluto', 'Un poco', 'Moderadamente', 'Bastante', 'Extremadamente'].map((t, i) => ({ v: i, t })),
    items: Array.from({ length: 2 }, (_, i) => ({ clave: 'pcl' + (i + 1), texto: `Problema de muestra número ${i + 1}?` })) }] };
db.tareas = guardadoMock.tareas || (esc === 'sinpartes' ? [] : [
  { id: 't4', estado: 'pendiente', instrucciones: null, vence: null, terapeuta: 'David Landázuri', parte_id: 'pt2', material: M.phq9, respuestas: null },
  { id: 't5', estado: 'pendiente', instrucciones: null, vence: null, terapeuta: 'David Landázuri', parte_id: 'pt2', material: M.rumbo, respuestas: null },
  { id: 't6', estado: 'pendiente', instrucciones: null, vence: null, terapeuta: 'David Landázuri', parte_id: 'pt2', material: M.mapa_vq, respuestas: null },
  { id: 't8', estado: 'pendiente', instrucciones: null, vence: null, terapeuta: 'David Landázuri', parte_id: 'pt2', material: M.aaq2, respuestas: null },
  { id: 't9', estado: 'pendiente', instrucciones: null, vence: null, terapeuta: 'David Landázuri', parte_id: 'pt2', material: M.pcl5, respuestas: null },
  { id: 't7', estado: 'pendiente', instrucciones: 'Cuando la emoción suba, antes de escribirle a nadie.', vence: null, terapeuta: 'David Landázuri', parte_id: 'pt2', material: M.recurso_ancla, respuestas: null },
  { id: 't1', estado: 'pendiente', instrucciones: 'Escríbelo en un momento tranquilo. Lo repasamos juntos el martes.', vence: '2026-10-27', terapeuta: 'David Landázuri', parte_id: 'pt2', material: M.plan_crisis, respuestas: null },
  { id: 't2', estado: 'pendiente', instrucciones: 'Una fila por día, aunque sea una sola actividad.', vence: '2026-10-27', terapeuta: 'David Landázuri', parte_id: 'pt2', material: M.registro_actividad, respuestas: null },
  { id: 't3', estado: 'entregada', instrucciones: null, vence: null, terapeuta: 'David Landázuri', parte_id: 'pt1', entregada_en: '2026-09-20T15:00:00Z', material: M.matriz_hacia_lejos, respuestas: { lejos_hago: 'Quedarme en el celular', movimiento: 'Salir a caminar' } },
]);
const pasos = (piloto) => [
  { nombre: 'Alguien importante no me responde', descripcion: 'Pasan unos minutos u horas sin respuesta de una persona que me importa.' },
  piloto ? { nombre: 'El piloto automático: «si no estoy, me dejan»', descripcion: 'El nombre que le pusiste a ese pensamiento que llega solo.' }
    : { nombre: 'Pienso: «me van a dejar»', descripcion: 'La mente salta a la peor conclusión.' },
  { nombre: 'Ansiedad, el pecho apretado', descripcion: 'El cuerpo se acelera y la urgencia crece.' },
  { nombre: 'Escribo muchos mensajes seguidos', descripcion: 'Para calmar la urgencia, escribo una y otra vez.' },
  { nombre: 'Alivio corto, y después más miedo', descripcion: 'Baja un momento y vuelve más fuerte.' }];
db.mapas = esc === 'sinpartes' ? [] : [
  { id: 'm2', terapeuta: 'David Landázuri', compartido_en: '2026-10-20T21:00:00Z', visto: esc !== 'parte',
    nota: 'Así quedó el bucle que dibujamos hoy. Le pusiste nombre: el piloto automático.',
    // Forma nueva (15 dic): enlace al paso siguiente y qué paso frena cada cosa.
    // Entre el paso 2 y el 3 no hay flecha: era una hipótesis del terapeuta.
    contenido: { version: 2,
      ciclo: pasos(true).map((x, i) => ({ ...x, enlace: ['normal', null, 'normal', 'frena', 'normal'][i] })),
      protege: [{ nombre: 'Esperar diez minutos y anotar qué pasó', descripcion: 'Lo lograste dos de cuatro veces.', paso: 3 }, { nombre: 'Caminar', paso: 2 }, { nombre: 'Hablar con mi hermana', paso: null }] } },
  { id: 'm1', terapeuta: 'David Landázuri', compartido_en: '2026-09-24T20:00:00Z', visto: true,
    nota: 'Un primer dibujo de lo que te pasa cuando alguien no te responde.',
    contenido: { ciclo: pasos(false), protege: [{ nombre: 'Hablar con mi hermana' }], rumbo: [{ nombre: 'Relaciones tranquilas, sin miedo constante' }] } },
];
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

function falsaIA(texto) {
  if (q.get('ia') === 'no') return { accion: 'ninguna', motivo: 'sin_clave' };
  const t = texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const de = (accion, respuesta, extra = {}) => ({ accion, fecha: null, tema: null, recurso: null, siguiente: 'ninguno', senal_riesgo: false, respuesta, ...extra });
  // Dafne acompañante (paso 2), de mentira.
  // Habilidades sociales (18 dic), de mentira.
  if (/romper el hielo|como empezar a hablar/.test(t)) return de('recursos', 'Claro.', { recurso: 'romper_hielo' });
  if (/se apaga|que decir despues/.test(t)) return de('recursos', 'Claro.', { recurso: 'sostener_conversacion' });
  if (/me gusta alguien|me atrae/.test(t)) return de('recursos', 'Te entiendo.', { recurso: 'acercarte' });
  if (/mi pareja|en pareja/.test(t)) return de('recursos', 'Claro.', { recurso: 'preguntas_pareja' });
  if (/evito|escalera/.test(t)) return de('recursos', 'Vamos de a poco.', { recurso: 'escalera' });
  if (/tranquiliz/.test(t)) return de('recursos', 'Vamos a bajar un poco la intensidad.', { recurso: 'echar_ancla' });
  if (/decide por mi|que hago/.test(t)) return de('conversar', 'Esa decisión es tuya, y no la voy a tomar yo. ¿Qué te importa a ti en esto?', { siguiente: 'sesion', tema: 'una decisión difícil' });
  if (/me siento|estoy (triste|mal|cansad)|pelea/.test(t)) return de('conversar', 'Suena a un día pesado, y tiene sentido que te sientas así. ¿Qué fue lo que más te movió?');
  if (/martes/.test(t)) return de('ver_dia', 'Claro, veamos lo del martes.', { fecha: '2026-10-20' });
  if (/tarea|ejercicio|cuestionario/.test(t)) return de('ver_tareas', 'Claro, vamos a tus tareas.');
  if (/resumen|acuerdo/.test(t)) return de('ver_resumen', 'Aquí está el resumen de tu última sesión.');
  if (/sesion/.test(t)) return de('ver_sesiones', 'Claro, veamos tus sesiones.');
  if (/mapa|ciclo/.test(t)) return de('ver_mapa', 'Vamos a tu mapa.');
  if (/ancla|me arrastra|me desborda/.test(t)) return de('recursos', 'Te entiendo.', { recurso: 'echar_ancla' });
  if (/meditar|meditacion|pausa corta/.test(t)) return de('recursos', 'Claro.', { recurso: 'espacio_respiracion' });
  if (/dormir|insomnio/.test(t)) return de('recursos', 'Te entiendo.', { recurso: 'sueno' });
  if (/respira|calmar|tecnica/.test(t)) return de('recursos', 'Te llevo a los recursos.');
  if (/escribir sobre (.+)/.test(t)) return de('escribir_diario', 'Claro.', { tema: texto.match(/escribir sobre (.+)/i)[1] });
  if (/escribir|diario|desahog/.test(t)) return de('escribir_diario', 'Claro, vamos a tu diario.');
  if (/sin salida|no tiene sentido nada/.test(t)) return de('otra', 'Gracias por contármelo.', { senal_riesgo: true });
  return de('conversar', 'Gracias por contármelo. Te leo.');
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
    // La IA del chat (dafne-entender), de mentira: palabras clave. `?ia=no`
    // hace como si no hubiera clave.
    functions: {
      invoke: (nombre, { body } = {}) => {
        __llamadas.push(['fn:' + nombre, body]);
        return new Promise((ok) => setTimeout(() => ok({ data: falsaIA(body?.texto || ''), error: null }), 600));
      },
    },
    rpc: (n, a = {}) => {
      __llamadas.push([n, a]);
      if (n === 'mis_mapas') return r(JSON.parse(JSON.stringify(db.mapas)));
      if (n === 'marcar_mapa_visto') { const m = db.mapas.find((x) => x.id === a.p_mapa); if (m) m.visto = true; return r(null); }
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

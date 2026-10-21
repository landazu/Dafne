// ════════════════════════════════════════════════════════════════════════════
// Configuración de la conexión de Dafne con Supabase
// ════════════════════════════════════════════════════════════════════════════
//
// La clave "publishable" está hecha para viajar en el navegador: por sí sola no
// abre nada. Lo que protege los datos es el inicio de sesión y las políticas RLS
// de la base. NUNCA pongas aquí la clave `service_role` ni la `secret`.
//
// Este archivo apunta al proyecto de PRUEBAS (`dafne-pruebas`). Para producción
// se cambia URL y clave por las del proyecto `Dafne`, y `entorno` a 'produccion'.
// Ese cambio lo hace David a mano, después de aprobar lo probado en pruebas.
// ════════════════════════════════════════════════════════════════════════════

window.DAFNE_CONFIG = {
  entorno: 'pruebas',                                   // 'pruebas' | 'produccion'
  supabaseUrl: 'https://bljubzuciobpxcduyrip.supabase.co',
  supabaseKey: 'sb_publishable_f8gRHRfp6BYi6Am2fmBakg_3q33ni_k',
  // Dirección de la app del paciente: a ella apunta el enlace de invitación
  // (`<urlPaciente>#i=<token>`). Debe terminar en /paciente/.
  urlPaciente: 'https://pruebas-paciente.netlify.app/paciente/',
  // Minutos sin usar Dafne antes de pedir contraseña y código otra vez (aunque se
  // cierre el navegador). Decisión de David: al menos dos horas.
  inactividadMin: 120,
  // Segundos entre el último cambio y el guardado automático.
  autoguardadoSeg: 5,
};

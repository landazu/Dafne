// Conexión con Supabase.
//
// Esta clave es PUBLICABLE por diseño: va en el navegador de cualquier
// paciente y por sí sola no da acceso a nada. Lo que protege los datos son las
// políticas RLS de db/02_politicas_rls.sql. La clave secreta (service_role)
// nunca va en la app.
//
// Apunta al proyecto de PRUEBAS. Para producción se cambia por el proyecto
// `Dafne`, que es donde vivirán los pacientes reales.

export const SUPABASE_URL = 'https://bljubzuciobpxcduyrip.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_f8gRHRfp6BYi6Am2fmBakg_3q33ni_k';
export const ENTORNO = 'pruebas';

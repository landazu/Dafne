// Lugares reservados para la IA (decisión de David, 23 sep: "por lo pronto no
// metamos IA, pero dejemos el espacio reservado").
//
// La app ya llama a estas funciones en el punto exacto donde irá la IA. Hoy
// devuelven null y la interfaz no muestra nada. Cuando se conecten, la app no
// cambia de forma: solo aparece lo que devuelvan.
//
// Reglas (paciente/DISENO.md, "Dafne, la voz"):
//   · Pasan por el proxy del servidor, nunca desde el navegador con claves.
//   · El texto del diario viaja al proxy solo en ese momento y no se guarda.
//   · Nombra, no interpreta. Valida la emoción, no la conclusión.

// Paso 1 (David, 22 oct): entender qué quiere hacer el paciente cuando le
// escribe a Dafne sin que ella pregunte. Lo decide la Edge Function
// `dafne-entender` (supabase/functions/), que pide turno a la base y llama a
// la IA sin el nombre del paciente. Devuelve { accion, fecha, tema,
// senal_riesgo, respuesta } o null si no hay IA (sin clave, sin turno, sin
// conexión, tarda demasiado): la app sigue entonces como sin IA.
//
// Paso 2 (David, 7 nov): Dafne acompaña (acción "conversar", con `siguiente`).
// Para eso viajan también lo último de esta conversación (`historial`, que vive
// solo en la memoria del teléfono mientras la app está abierta) y el contexto:
// el mapa compartido y los acuerdos de la última sesión. Nunca el nombre.
export async function entenderMensaje(sb, texto, { historial = [], contexto = null } = {}) {
  const espera = new Promise((r) => { setTimeout(() => r(null), 30000); });
  const llamada = sb.functions.invoke('dafne-entender', { body: { texto, historial, contexto } })
    .then(({ data, error }) => (error || !data?.accion || data.accion === 'ninguna' ? null : data))
    .catch(() => null);
  return Promise.race([llamada, espera]);
}

// Después de guardar una entrada del diario: una respuesta breve de
// contención de Dafne. Hoy la contención es una línea fija (plantillas.js).
export async function respuestaDeDafne(/* entrada */) {
  return null;
}

// Ayuda para nombrar lo que se siente a partir de lo escrito: palabras
// sugeridas para que el paciente elija, nunca una etiqueta impuesta.
export async function sugerirEmociones(/* texto */) {
  return null;
}

// Transcripción de voz a texto (en el PRD: Whisper autohospedado, Fase 2).
// Hoy se dicta con el micrófono del teclado del teléfono.
export const transcripcionDisponible = false;
export async function transcribir(/* audio */) {
  return null;
}

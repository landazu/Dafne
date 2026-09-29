// Lugares reservados para la IA (decisión de David, 23 sep: "por lo pronto no
// metamos IA, pero dejemos el espacio reservado").
//
// La app ya llama a estas funciones en el punto exacto donde irá la IA. Hoy
// devuelven null y la interfaz no muestra nada. Cuando se conecten, la app no
// cambia de forma: solo aparece lo que devuelvan.
//
// Reglas para cuando se implementen (paciente/DISENO.md, "Dafne, la voz"):
//   · Pasan por el proxy del servidor, nunca desde el navegador con claves.
//   · El texto del diario viaja al proxy solo en ese momento y no se guarda.
//   · Nombra, no interpreta. Valida la emoción, no la conclusión.

// El chat con Dafne. Mientras no exista, el botón flotante del inicio no se
// muestra: el botón más visible de la app no puede llevar a "muy pronto"
// (QA del 25 sep). Al activarlo vuelve solo, con su lugar ya reservado.
export const chatDisponible = false;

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

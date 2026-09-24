// Detección de riesgo en el teléfono, sin IA (v1).
//
// El texto del diario nunca sale del teléfono sin cifrar, así que la
// detección corre aquí. Es una primera capa, deliberadamente sensible: prefiere
// una falsa alarma a una señal perdida. La segunda capa (un modelo que lea
// señales indirectas, como pide el diseño) llega con la IA, y las dos deben
// pasar la batería de casos simulados del equipo clínico antes de lanzar.
//
// Si detecta algo: la app muestra a quién llamar y registra una alerta SIN
// contenido para el terapeuta. La entrada se guarda igual.

const quitarTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const SENALES = [
  // Ideación suicida
  /suicid/,
  /\bmatarme\b/, /\bme voy a matar\b/, /\bme quiero matar\b/,
  /quitarme la vida/, /acabar con mi vida/, /terminar con mi vida/,
  /no quiero (seguir )?vivir/, /no quiero seguir aqui/, /ya no quiero estar aqui/,
  /quiero morir/, /quisiera morir/, /ojala (me muera|estuviera muert)/,
  /mejor (estaria|estar) muert/, /estaria mejor muert/, /no vale la pena (vivir|seguir)/,
  /estarian mejor sin mi/,
  /acabar con todo/, /terminar con todo/, /desaparecer para siempre/,
  /\bcolgarme\b/, /tomarme todas las (pastillas|pildoras)/,
  /tirarme (del|de un|de una|de la|por la|al) ?(puente|edificio|balcon|ventana|techo|vacio|piso|tren|metro)/,
  /tirarme al vacio/,
  // Autolesión
  /hacerme dano/, /\blastimarme\b/, /me hice dano/,
  /\bcortarme\b(?! el (pelo|cabello))(?! las unas)/, /\bme corte\b(?! el (pelo|cabello))(?! las unas)/,
  // Violencia sufrida
  /(?<!se )\bme (pega|golpea|pego|golpeo)\b/, /me (va|quiere) a matar/, /me amenaza con matarme/,
];

export function hayRiesgo(texto) {
  const t = quitarTildes(String(texto || ''));
  return SENALES.some((re) => re.test(t));
}

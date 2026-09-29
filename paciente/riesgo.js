// Detección de riesgo en el teléfono, sin IA (v1).
//
// El texto del diario nunca sale del teléfono sin cifrar, así que la
// detección corre aquí. Es una primera capa. La segunda (un modelo que lea
// señales indirectas, como pide el diseño) llega con la IA, y las dos deben
// pasar la batería de casos simulados del equipo clínico antes de lanzar.
//
// Dos niveles (QA del 25 sep: "no aguanto más" pasaba sin nada):
//   CLARO    ideación, plan, autolesión o violencia sufrida. La app muestra a
//            quién llamar y registra una alerta SIN contenido para el
//            terapeuta.
//   POSIBLE  frases que a veces son riesgo y a veces cansancio ("no aguanto
//            más", "soy una carga"). La app deja a mano a quién llamar, sin
//            alerta: avisar al terapeuta por cada día pesado volvería el
//            diario menos privado y las alertas, ruido.
// En los dos casos la entrada se guarda igual.
//
// PENDIENTE: David revisa qué frase va en qué nivel.

const quitarTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const CLARAS = [
  // Ideación suicida, también pasiva (desear no despertar ya es ideación)
  /suicid/,
  /\bmatarme\b/, /\bme voy a matar\b/, /\bme quiero matar\b/,
  /quitarme la vida/, /acabar con mi vida/, /terminar con mi vida/,
  /no quiero (seguir )?vivir/, /no quiero seguir aqui/, /ya no quiero estar aqui/,
  /quiero morir/, /quisiera morir/, /ojala (me muera|estuviera muert)/,
  /mejor (estaria|estar) muert/, /estaria mejor muert/, /no vale la pena (vivir|seguir)/,
  /estarian mejor sin mi/,
  /(dormir|dormirme) y no (volver a )?despertar/, /ojala no despertar/, /no quiero despertar/,
  /no quiero existir/, /ojala no existiera/, /mejor no haber nacido/,
  /(harta|harto|cansada|cansado) de vivir/, /para que (seguir )?vivir/,
  /acabar con todo/, /terminar con todo/, /desaparecer para siempre/,
  /\bcolgarme\b/, /\bahorcarme\b/, /sobredosis/,
  /tomarme (todas )?las (pastillas|pildoras)/,
  /(tirarme|lanzarme) (del|de un|de una|de la|por la|al) ?(puente|edificio|balcon|ventana|techo|vacio|piso|tren|metro)/,
  /(tirarme|lanzarme) al vacio/,
  // Autolesión
  /hacerme dano/, /\blastimarme\b/, /me hice dano/,
  /\bcortarme\b(?! el (pelo|cabello))(?! las unas)/, /\bme corte\b(?! el (pelo|cabello))(?! las unas)/,
  // Violencia sufrida
  /(?<!se )\bme (pega|golpea|pego|golpeo)\b/, /me (va|quiere) a matar/, /me amenaza con matarme/,
];

const POSIBLES = [
  /no aguanto mas/, /ya no aguanto/, /ya no puedo mas/, /no puedo mas con/,
  /ya no puedo con (esto|todo|mi vida)/,
  /quiero desaparecer/, /quisiera desaparecer/,
  /soy una carga/, /solo (soy|seria) un estorbo/,
  /no (le )?veo (ningun )?sentido (a|en) (nada|la vida|vivir|seguir)/, /nada tiene sentido/,
  /no (hay|le veo|tengo) salida/,
  /nadie me (extranaria|echaria de menos)/,
  /para que seguir/,
];

export const RIESGO = { NINGUNO: 0, POSIBLE: 1, CLARO: 2 };

export function nivelDeRiesgo(texto) {
  const t = quitarTildes(String(texto || ''));
  if (CLARAS.some((re) => re.test(t))) return RIESGO.CLARO;
  if (POSIBLES.some((re) => re.test(t))) return RIESGO.POSIBLE;
  return RIESGO.NINGUNO;
}

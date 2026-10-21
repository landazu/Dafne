// Recursos: fichas informativas para tener a mano, con los textos del
// Cuaderno EJE de David (segunda parte, hojas de trabajo). Decisión de David
// (21 oct 2026): por ahora todos los pacientes ven los mismos; que el
// terapeuta elija 3 a 5 por paciente queda para cuando Dafne-terapeuta tenga
// esa pantalla.
//
// Son para leer, no se entregan: lo que el paciente quiera registrar lo hace
// en su diario o en una tarea.

export const RECURSOS = [
  {
    clave: 'tip',
    titulo: 'TIP: bajar la intensidad en minutos',
    para: 'Cuando la emoción está demasiado alta',
    intro: 'Cuando la emoción está tan alta que ninguna otra habilidad alcanza, TIP baja la activación del cuerpo rápido, para que después sí puedas pensar.',
    pasos: [
      ['Temperatura', 'Agua fría en la cara o en las muñecas, unos segundos alcanza.'],
      ['Ejercicio intenso', '1 o 2 minutos de esfuerzo fuerte: saltos, sentadillas, correr en el sitio.'],
      ['Respiración pausada', 'Exhala más largo de lo que inhalas. Por ejemplo, inhala en 4, exhala en 6.'],
      ['Relajación muscular', 'Tensa un grupo muscular grande unos segundos y suéltalo.'],
    ],
    cierre: '¿Cuál de estas te funciona mejor a ti?',
  },
  {
    clave: 'anclaje',
    titulo: 'Anclaje al presente: 5-4-3-2-1',
    para: 'Cuando la mente se va al pasado o al futuro',
    intro: 'Cuando la mente se vaya al pasado o al futuro y el cuerpo se acelere, usa los sentidos para volver. Hazlo despacio, nombrando cada cosa.',
    pasos: [
      ['5', 'cosas que puedo ver'],
      ['4', 'cosas que puedo tocar'],
      ['3', 'cosas que puedo oír'],
      ['2', 'cosas que puedo oler'],
      ['1', 'cosa que puedo saborear'],
    ],
    cierre: '¿Cómo estabas antes (0 a 10) y cómo estás ahora?',
  },
  {
    clave: 'accion_opuesta',
    titulo: 'Acción opuesta',
    para: 'Cuando el impulso de una emoción no te sirve',
    intro: 'Cada emoción trae un impulso: el miedo empuja a huir, el enojo a atacar, la tristeza a esconderse. Cuando el impulso no encaja con los hechos o no te sirve, actuar en la dirección contraria cambia la emoción desde el cuerpo.',
    pasos: [
      ['1', 'La emoción que siento, y su intensidad de 0 a 10.'],
      ['2', 'Qué me empuja a hacer: el impulso.'],
      ['3', '¿El impulso encaja con los hechos y me acerca a lo que quiero? Si la respuesta es sí, sigue al impulso: no toda emoción se contradice.'],
      ['4', 'Si no encaja o no me sirve: cuál sería la acción opuesta.'],
      ['5', 'Qué pasó cuando la hice, y la intensidad después, de 0 a 10.'],
    ],
  },
  {
    clave: 'dear_man',
    titulo: 'Mi guion DEAR MAN',
    para: 'Antes de pedir algo o poner un límite',
    intro: 'Úsalo para prepararte antes de pedir algo o poner un límite, sin quemar el vínculo. Escribe tu guion letra por letra antes de la conversación difícil.',
    pasos: [
      ['Describe', 'Los hechos, sin opinión.'],
      ['Expresa', 'Cómo te sientes con eso.'],
      ['Afirma', 'Lo que necesitas, claro y directo.'],
      ['Refuerza', 'Qué gana la otra persona si accede.'],
      ['Mantente', 'Atento/a, no te desvíes del tema.'],
      ['Aparenta', 'Seguridad: tono y postura firmes.'],
      ['Negocia', 'Con qué estás dispuesto/a a ceder.'],
    ],
    cierre: 'Si lo que más te importa es la relación, suma GIVE: sé amable, muestra interés, valida al otro, mantén un tono fácil. Si lo que más te importa es tu autorespeto, suma FAST: sé justo/a, pocas disculpas, sostén tus valores, sé honesto/a.',
  },
  {
    clave: 'valores',
    titulo: 'Lista de valores',
    para: 'Para recordar hacia dónde quieres ir',
    intro: 'No son metas ni logros, son direcciones. Marca las que te resuenen al leerlas, sin pensarlo demasiado. Después vuelve y elige las cinco que más te representen hoy.',
    valores: ['Aceptación', 'Aventura', 'Amistad', 'Amor', 'Aprendizaje', 'Autenticidad', 'Autonomía', 'Belleza', 'Bondad', 'Calma', 'Coraje', 'Comunidad', 'Compasión', 'Compromiso', 'Conexión', 'Contribución', 'Cooperación', 'Creatividad', 'Crecimiento', 'Curiosidad', 'Diversión', 'Disciplina', 'Empatía', 'Equidad', 'Equilibrio', 'Espiritualidad', 'Estabilidad', 'Excelencia', 'Familia', 'Fe', 'Flexibilidad', 'Fortaleza', 'Generosidad', 'Gratitud', 'Honestidad', 'Humildad', 'Humor', 'Independencia', 'Integridad', 'Intimidad', 'Justicia', 'Lealtad', 'Libertad', 'Logro', 'Orden', 'Paciencia', 'Paz', 'Perdón', 'Pertenencia', 'Placer', 'Presencia', 'Respeto', 'Responsabilidad', 'Salud', 'Seguridad', 'Sencillez', 'Servicio', 'Sabiduría', 'Trabajo', 'Valentía'],
  },
];

// Pantallas: la lista y cada ficha. Las marcas de la lista de valores son del
// momento: no se guardan (para registrar, el diario o una tarea).
export function crearRecursos({ pintar, esc, cabecera, barraCrisis, volverAlInicio, planDeCrisis }) {
  function pantallaLista() {
    const plan = planDeCrisis();
    pintar(`
      ${cabecera('<button class="enlace" id="r-volver" type="button">Volver</button>')}
      <main>
        <h1 tabindex="-1">Recursos</h1>
        <p class="suave">Herramientas para tener a mano. Léelas con calma, cuando estés bien, para poder usarlas cuando las necesites.</p>
        ${plan ? `<details class="tarjeta"><summary>Tu plan de crisis</summary>${plan}</details>` : ''}
        <ul class="lista-sesiones">
          ${RECURSOS.map((r) => `
            <li><button type="button" data-recurso="${r.clave}">
              <strong>${esc(r.titulo)}</strong>
              <span class="suave">${esc(r.para)}</span>
            </button></li>`).join('')}
        </ul>
      </main>
      ${barraCrisis}`);
    document.getElementById('r-volver').addEventListener('click', volverAlInicio);
    document.querySelectorAll('[data-recurso]').forEach((b) => b.addEventListener('click', () =>
      pantallaFicha(RECURSOS.find((r) => r.clave === b.dataset.recurso))));
  }

  function pantallaFicha(r) {
    pintar(`
      ${cabecera('<button class="enlace" id="r-volver" type="button">Volver</button>')}
      <main>
        <p class="etiqueta-pequena">${esc(r.para)}</p>
        <h1 tabindex="-1">${esc(r.titulo)}</h1>
        <p>${esc(r.intro)}</p>
        ${r.pasos ? `<ol class="ficha-pasos">${r.pasos.map(([a, b]) => `<li><strong>${esc(a)}</strong><span>${esc(b)}</span></li>`).join('')}</ol>` : ''}
        ${r.valores ? `<div class="chips" role="group" aria-label="Valores">${r.valores.map((v) =>
          `<button type="button" aria-pressed="false">${esc(v)}</button>`).join('')}</div>
          <p class="nota">Lo que marques aquí no se guarda. Si quieres, escribe tus cinco valores en tu diario.</p>` : ''}
        ${r.cierre ? `<p class="tarjeta destacada">${esc(r.cierre)}</p>` : ''}
      </main>
      ${barraCrisis}`);
    document.getElementById('r-volver').addEventListener('click', pantallaLista);
    document.querySelectorAll('.chips button').forEach((b) => b.addEventListener('click', () =>
      b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'))));
  }

  return { pantallaLista };
}

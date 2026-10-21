// Historial: un calendario con lo que pasó cada día (boceto de David, 21 oct).
// Sesiones (con su resumen y GPS), entradas del diario y tareas o
// cuestionarios entregados. Al tocar un día, se abre el chat y Dafne muestra
// lo de ese día.
//
// El diario está cifrado: sus días aparecen solo si este teléfono tiene el
// código. Nada de esto sale del teléfono: el calendario se arma aquí.

const TIPOS = {
  sesion: 'Sesión',
  diario: 'Diario',
  tarea: 'Tareas y tests',
};

// Fecha local AAAA-MM-DD de un instante (las sesiones ya vienen así).
export const diaLocal = (iso) => new Date(iso).toLocaleDateString('en-CA');

export function crearHistorial(ctx) {
  const { pintar, esc, cabecera, barraCrisis, estado, diario, chat, volverAlInicio } = ctx;
  let filtro = 'todo';
  let mes = null;          // primer día del mes que se ve
  let sinCodigo = false;   // el diario existe pero este teléfono no tiene el código

  // fecha → { sesion, diario, tarea } (cantidades)
  async function marcas() {
    const dias = {};
    const sumar = (fecha, tipo) => {
      if (!fecha) return;
      dias[fecha] = dias[fecha] || { sesion: 0, diario: 0, tarea: 0 };
      dias[fecha][tipo] += 1;
    };
    estado.partes.forEach((p) => sumar(p.fecha, 'sesion'));
    estado.tareas.filter((t) => t.entregada_en).forEach((t) => sumar(diaLocal(t.entregada_en), 'tarea'));
    sinCodigo = false;
    try {
      if ((await diario.prepararClave()) === 'lista') diario.entradas().forEach((e) => sumar(diaLocal(e.creado_en), 'diario'));
      else sinCodigo = true;
    } catch { /* sin diario: solo sesiones y tareas */ }
    return dias;
  }

  const cuenta = (m) => (filtro === 'todo' ? m.sesion + m.diario + m.tarea : m[filtro]);

  async function abrir() {
    if (!mes) { const h = new Date(); mes = new Date(h.getFullYear(), h.getMonth(), 1); }
    const dias = await marcas();
    const hoy = diaLocal(new Date().toISOString());
    const anio = mes.getFullYear(); const m = mes.getMonth();
    const desde = (new Date(anio, m, 1).getDay() + 6) % 7;    // lunes primero
    const total = new Date(anio, m + 1, 0).getDate();
    const celdas = [];
    for (let i = 0; i < desde; i += 1) celdas.push('<span class="dia vacio"></span>');
    for (let d = 1; d <= total; d += 1) {
      const fecha = `${anio}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const x = dias[fecha];
      const hay = x && cuenta(x) > 0;
      const puntos = hay ? Object.keys(TIPOS).filter((t) => (filtro === 'todo' || filtro === t) && x[t])
        .map((t) => `<i class="punto ${t}"></i>`).join('') : '';
      celdas.push(hay
        ? `<button type="button" class="dia ${fecha === hoy ? 'hoy' : ''}" data-dia="${fecha}" aria-label="${d}: ${Object.keys(TIPOS).filter((t) => x[t]).map((t) => TIPOS[t]).join(', ')}">${d}<span class="puntos">${puntos}</span></button>`
        : `<span class="dia ${fecha === hoy ? 'hoy' : ''}">${d}</span>`);
    }
    const delMes = Object.keys(dias).filter((f) => f.startsWith(`${anio}-${String(m + 1).padStart(2, '0')}`) && cuenta(dias[f]) > 0).sort().reverse();
    const nombreMes = mes.toLocaleDateString('es-EC', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase());

    pintar(`
      ${cabecera('<button class="enlace" id="h-volver" type="button">Volver</button>')}
      <main>
        <h1 tabindex="-1">Historial</h1>
        <div class="chips filtros" role="group" aria-label="Qué mostrar">
          ${[['todo', 'Todo'], ...Object.entries(TIPOS)].map(([k, t]) =>
            `<button type="button" data-filtro="${k}" aria-pressed="${filtro === k}">${t}</button>`).join('')}
        </div>
        <div class="calendario">
          <div class="cal-cabeza">
            <button class="enlace" type="button" id="h-antes" aria-label="Mes anterior">‹</button>
            <strong>${esc(nombreMes)}</strong>
            <button class="enlace" type="button" id="h-despues" aria-label="Mes siguiente">›</button>
          </div>
          <div class="cal-semana" aria-hidden="true"><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
          <div class="cal-dias">${celdas.join('')}</div>
          <div class="cal-leyenda" aria-hidden="true">${Object.entries(TIPOS).map(([t, n]) => `<span><i class="punto ${t}"></i>${n}</span>`).join('')}</div>
        </div>
        ${sinCodigo ? '<p class="nota">Tu diario no aparece: en este teléfono falta tu código de recuperación. Ábrelo desde el diario para verlo aquí.</p>' : ''}
        <h2 class="subtitulo">Este mes</h2>
        ${delMes.length ? `<ul class="lista-sesiones compacta">${delMes.map((f) => `
          <li><button type="button" data-dia="${f}">
            <strong>${esc(new Date(f + 'T12:00:00').toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric' }))}</strong>
            <span class="suave">${Object.keys(TIPOS).filter((t) => dias[f][t] && (filtro === 'todo' || filtro === t)).map((t) => TIPOS[t]).join(' · ')}</span>
          </button></li>`).join('')}</ul>` : '<p class="suave">Nada este mes.</p>'}
      </main>
      ${barraCrisis}`);

    document.getElementById('h-volver').addEventListener('click', volverAlInicio);
    document.getElementById('h-antes').addEventListener('click', () => { mes = new Date(anio, m - 1, 1); abrir(); });
    document.getElementById('h-despues').addEventListener('click', () => { mes = new Date(anio, m + 1, 1); abrir(); });
    document.querySelectorAll('[data-filtro]').forEach((b) => b.addEventListener('click', () => { filtro = b.dataset.filtro; abrir(); }));
    document.querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', () =>
      chat.abrir({ intencion: 'dia', fecha: b.dataset.dia, filtro })));
  }

  return { abrir };
}

// Motor de preguntas, una por pantalla. Lo usan el diario (plantillas.js) y
// las hojas de trabajo que asigna el terapeuta (materiales.campos en la base):
// las dos se describen con la misma lista de pasos.
//
// Tipos de paso:
//   texto     { pregunta, ayuda?, filas?, pistas? }
//   emocion   { pregunta, ayuda?, intensidad?: { max, pregunta }, cuerpo? }
//   marcas    { pregunta, ayuda?, opciones, otro? }       varias opciones
//   eleccion  { pregunta, opciones }                      una opción
//   escala    { pregunta, max }                           deslizador opcional
//   pausa     { pregunta, texto, segundos }
//   filas     { pregunta, ayuda?, columnas, agregar? }    un registro que crece
//             (un día por fila); columnas: { clave, etiqueta, tipo: texto |
//             fecha | numero, max? }
//
// Cada pantalla tiene un solo formulario: los campos llevan ids fijos
// ("campo", "cuerpo", "intensidad").

import { CUADRANTES } from './plantillas.js';
import { icono, PISTA_DICTAR } from './ui.js';

export function crearFormulario({ esc }) {
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];

  const chips = (nombre, opciones, elegidas = [], unico = false) => `
    <div class="chips" role="group" data-grupo="${nombre}" data-unico="${unico}">
      ${opciones.map((o) => `<button type="button" data-valor="${esc(o)}" aria-pressed="${elegidas.includes(o)}">${esc(o)}</button>`).join('')}
    </div>`;

  const deslizador = (id, max, valor) => `
    <div class="deslizador">
      <output id="${id}-valor" class="valor ${valor == null ? 'pendiente' : ''}">${valor == null ? 'Desliza o toca la línea (opcional)' : valor}</output>
      <input type="range" id="${id}" min="0" max="${max}" step="1" value="${valor ?? Math.round(max / 2)}"
             class="${valor == null ? 'sin-tocar' : ''}" data-tocado="${valor != null}">
      <div class="extremos" aria-hidden="true"><span>0</span><span>${max}</span></div>
    </div>`;

  const hoyISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  // Una fila del registro. n es solo para que cada campo tenga su propio id.
  let contadorFilas = 0;
  function filaHTML(paso, valores = {}) {
    const n = contadorFilas++;
    return `
      <fieldset class="fila-registro" data-fila>
        ${paso.columnas.map((c) => {
          const id = `f${n}-${c.clave}`;
          const v = valores[c.clave] ?? (c.tipo === 'fecha' ? hoyISO() : '');
          const control = c.tipo === 'numero'
            ? `<input id="${id}" data-col="${c.clave}" type="number" inputmode="numeric" min="0" max="${c.max ?? 10}" step="1" value="${esc(v)}">`
            : c.tipo === 'fecha'
              ? `<input id="${id}" data-col="${c.clave}" type="date" value="${esc(v)}">`
              : `<input id="${id}" data-col="${c.clave}" type="text" maxlength="500" value="${esc(v)}">`;
          return `<div class="col-${c.tipo}"><label for="${id}">${esc(c.etiqueta)}</label>${control}</div>`;
        }).join('')}
        <button class="enlace quitar-fila" type="button">Quitar</button>
      </fieldset>`;
  }

  function renderPaso(paso, valor) {
    const titulo = `<label class="afirmacion" for="campo">${esc(paso.pregunta)}</label>
      ${paso.ayuda ? `<p class="suave">${esc(paso.ayuda)}</p>` : ''}`;
    switch (paso.tipo) {
      case 'texto':
        return `${titulo}
          <textarea id="campo" rows="${paso.filas || 5}" maxlength="20000" placeholder="Escribe o dicta con el micrófono del teclado">${esc(valor || '')}</textarea>
          <button type="button" class="boton-dictar" data-dictar>${icono('micro')}<span>Dictar</span></button>
          <p class="pista-dictar" data-pista-dictar hidden>${esc(PISTA_DICTAR)}</p>
          ${paso.pistas ? `<details class="pistas"><summary>Preguntas que ayudan</summary>
            <ul>${paso.pistas.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}`;
      case 'emocion': {
        const v = valor || {};
        const sel = v.palabras || [];
        const activo = v.cuadrante || CUADRANTES.find((q) => q.palabras.some((w) => sel.includes(w)))?.clave || '';
        return `<p class="afirmacion" id="campo-titulo">${esc(paso.pregunta)}</p>
          ${paso.ayuda ? `<p class="suave">${esc(paso.ayuda)}</p>` : ''}
          <p class="sub">Primero, ¿cómo está tu energía y qué tan agradable se siente?</p>
          <div class="mapa-emociones" role="group" aria-label="Cómo te sientes, en dos ejes">
            ${CUADRANTES.map((q) => `
              <button type="button" class="cuadrante ${q.clave}" data-cuadrante="${q.clave}" aria-pressed="${q.clave === activo}">
                <strong>${esc(q.titulo)}</strong><span>${esc(q.ejes)}</span>
              </button>`).join('')}
          </div>
          <div class="ejes" aria-hidden="true"><span>desagradable</span><span>agradable</span></div>
          ${CUADRANTES.map((q) => `
            <div data-palabras-de="${q.clave}" ${q.clave === activo ? '' : 'hidden'}>
              ${chips('palabras', q.palabras, sel)}
            </div>`).join('')}
          <label for="campo" class="sub">Con tus palabras</label>
          <input id="campo" type="text" maxlength="300" value="${esc(v.propia || '')}" placeholder="Si ninguna encaja, escribe la tuya">
          ${paso.intensidad ? `<p class="sub">${esc(paso.intensidad.pregunta)}</p>${deslizador('intensidad', paso.intensidad.max, v.intensidad)}` : ''}
          ${paso.cuerpo ? `<label for="cuerpo" class="sub">${esc(paso.cuerpo)}</label>
            <input id="cuerpo" type="text" maxlength="300" value="${esc(v.cuerpo || '')}">` : ''}`;
      }
      case 'marcas': {
        const v = valor || {};
        return `<p class="afirmacion">${esc(paso.pregunta)}</p>
          ${paso.ayuda ? `<p class="suave">${esc(paso.ayuda)}</p>` : ''}
          ${chips('opciones', paso.opciones, v.opciones || [])}
          ${paso.otro ? `<label for="campo" class="sub">Otro</label>
            <input id="campo" type="text" maxlength="200" value="${esc(v.otro || '')}">` : ''}`;
      }
      case 'eleccion':
        return `<p class="afirmacion">${esc(paso.pregunta)}</p>
          ${paso.ayuda ? `<p class="suave">${esc(paso.ayuda)}</p>` : ''}
          ${chips('opciones', paso.opciones, valor ? [valor] : [], true)}`;
      case 'escala':
        return `<p class="afirmacion">${esc(paso.pregunta)}</p>${deslizador('campo', paso.max, valor)}`;
      case 'pausa':
        return `<p class="afirmacion">${esc(paso.pregunta)}</p>
          <p>${esc(paso.texto)}</p>
          <div class="respira" aria-hidden="true"></div>
          <p class="suave" id="cuenta" role="timer">${paso.segundos} segundos</p>`;
      case 'filas': {
        const filas = Array.isArray(valor) && valor.length ? valor : [{}];
        return `<p class="afirmacion">${esc(paso.pregunta)}</p>
          ${paso.ayuda ? `<p class="suave">${esc(paso.ayuda)}</p>` : ''}
          <div id="filas">${filas.map((f) => filaHTML(paso, f)).join('')}</div>
          <button class="boton secundario" id="agregar-fila" type="button">${esc(paso.agregar || 'Agregar otra')}</button>`;
      }
      default:
        return '';
    }
  }

  function enlazarPaso(paso) {
    // Dictar: abre el teclado en el campo y muestra dónde está su micrófono.
    $$('[data-dictar]').forEach((b) => b.addEventListener('click', () => {
      document.getElementById('campo')?.focus();
      $$('[data-pista-dictar]').forEach((p) => { p.hidden = false; });
    }));
    // Mapa de emociones: al elegir un cuadrante aparecen sus palabras. Lo
    // marcado en otro cuadrante se conserva.
    $$('[data-cuadrante]').forEach((b) => b.addEventListener('click', () => {
      $$('[data-cuadrante]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $$('[data-palabras-de]').forEach((d) => { d.hidden = d.dataset.palabrasDe !== b.dataset.cuadrante; });
    }));
    $$('.chips').forEach((grupo) => {
      const unico = grupo.dataset.unico === 'true';
      grupo.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        const activo = b.getAttribute('aria-pressed') === 'true';
        if (unico) grupo.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
        b.setAttribute('aria-pressed', String(!activo));
      }));
    });
    $$('input[type=range]').forEach((rango) => {
      const salida = document.getElementById(rango.id + '-valor');
      const marcar = () => {
        rango.dataset.tocado = 'true';
        rango.classList.remove('sin-tocar');
        salida.textContent = rango.value;
        salida.classList.remove('pendiente');
      };
      ['input', 'change', 'pointerup', 'keyup'].forEach((ev) => rango.addEventListener(ev, marcar));
    });
    if (paso.tipo === 'pausa') {
      // Acompaña el minuto, no lo impone: "Siguiente" está disponible siempre.
      let quedan = paso.segundos;
      const cuenta = document.getElementById('cuenta');
      const t = setInterval(() => {
        quedan -= 1;
        if (!document.body.contains(cuenta)) return clearInterval(t);
        cuenta.textContent = quedan > 0 ? `${quedan} segundos` : 'Cuando quieras, sigue.';
        if (quedan <= 0) clearInterval(t);
      }, 1000);
    }
    if (paso.tipo === 'filas') {
      const cont = document.getElementById('filas');
      const quitar = (e) => {
        if (!e.target.classList.contains('quitar-fila')) return;
        e.target.closest('[data-fila]').remove();
        if (!cont.querySelector('[data-fila]')) cont.insertAdjacentHTML('beforeend', filaHTML(paso));
      };
      cont.addEventListener('click', quitar);
      document.getElementById('agregar-fila').addEventListener('click', () => {
        cont.insertAdjacentHTML('beforeend', filaHTML(paso));
        cont.lastElementChild.querySelector('input:not([type=date])')?.focus();
      });
    }
  }

  const elegidas = (grupo) => $$(`[data-grupo="${grupo}"] button[aria-pressed="true"]`).map((b) => b.dataset.valor);
  const valorRango = (id) => {
    const rg = document.getElementById(id);
    return rg && rg.dataset.tocado === 'true' ? Number(rg.value) : null;
  };

  function leerPaso(paso, r) {
    const campo = document.getElementById('campo');
    switch (paso.tipo) {
      case 'texto': r[paso.clave] = campo.value; break;
      case 'emocion':
        r[paso.clave] = {
          cuadrante: $('[data-cuadrante][aria-pressed="true"]')?.dataset.cuadrante || null,
          palabras: elegidas('palabras'),
          propia: campo.value.trim(),
          intensidad: paso.intensidad ? valorRango('intensidad') : null,
          cuerpo: paso.cuerpo ? document.getElementById('cuerpo').value.trim() : '',
        };
        break;
      case 'marcas': r[paso.clave] = { opciones: elegidas('opciones'), otro: campo ? campo.value.trim() : '' }; break;
      case 'eleccion': r[paso.clave] = elegidas('opciones')[0] || null; break;
      case 'escala': r[paso.clave] = valorRango('campo'); break;
      case 'filas': {
        // Una fila cuenta si tiene algo más que la fecha que se pone sola.
        r[paso.clave] = $$('[data-fila]').map((f) => {
          const fila = {};
          paso.columnas.forEach((c) => {
            const v = f.querySelector(`[data-col="${c.clave}"]`).value.trim();
            fila[c.clave] = c.tipo === 'numero' ? (v === '' ? null : Math.max(0, Math.min(c.max ?? 10, Number(v)))) : v;
          });
          return fila;
        }).filter((fila) => paso.columnas.some((c) => c.tipo !== 'fecha' && fila[c.clave] !== '' && fila[c.clave] != null));
        break;
      }
      default: break;
    }
  }

  const tieneContenido = (r) => Object.values(r).some((v) =>
    (typeof v === 'string' && v.trim()) || (Array.isArray(v) && v.length) ||
    (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).some((x) => (Array.isArray(x) ? x.length : x !== '' && x != null))));

  // Todo lo escrito a mano, para la detección de riesgo.
  function textoDe(r) {
    return Object.values(r).map((v) => {
      if (typeof v === 'string') return v;
      if (Array.isArray(v)) return v.map((f) => (f && typeof f === 'object' ? Object.values(f).filter((x) => typeof x === 'string').join(' ') : '')).join('\n');
      if (v && typeof v === 'object') return [v.propia, v.cuerpo, v.otro].filter(Boolean).join(' ');
      return '';
    }).join('\n');
  }

  const fechaCorta = (iso) => (iso ? new Date(iso + 'T12:00:00').toLocaleDateString('es-EC', { weekday: 'short', day: 'numeric', month: 'short' }) : '');

  // Una respuesta ya escrita, para leerla (entrada del diario, tarea entregada).
  function bloqueLectura(paso, v) {
    if (paso.tipo === 'pausa' || v == null || v === '') return '';
    let cuerpo = '';
    if (paso.tipo === 'texto') cuerpo = v.trim() ? `<p class="cita">${esc(v)}</p>` : '';
    else if (paso.tipo === 'emocion') {
      const partes = [...(v.palabras || []), v.propia].filter(Boolean);
      cuerpo = [partes.length ? `<p>${esc(partes.join(', '))}</p>` : '',
        v.intensidad != null ? `<p class="suave">Intensidad: ${esc(v.intensidad)}</p>` : '',
        v.cuerpo ? `<p class="suave">En el cuerpo: ${esc(v.cuerpo)}</p>` : ''].join('');
    } else if (paso.tipo === 'marcas') {
      const partes = [...(v.opciones || []), v.otro].filter(Boolean);
      cuerpo = partes.length ? `<p>${esc(partes.join(', '))}</p>` : '';
    } else if (paso.tipo === 'filas') {
      cuerpo = v.length ? `<ul class="filas-leidas">${v.map((f) => `<li>${paso.columnas.map((c) => {
        const x = f[c.clave];
        if (x == null || x === '') return '';
        return c.tipo === 'fecha' ? `<strong>${esc(fechaCorta(x))}</strong>`
          : c.tipo === 'numero' ? `<span class="suave">${esc(c.etiqueta)}: ${esc(x)}</span>` : esc(x);
      }).filter(Boolean).join(' · ')}</li>`).join('')}</ul>` : '';
    } else cuerpo = `<p>${esc(v)}</p>`;
    return cuerpo ? `<h3>${esc(paso.pregunta)}</h3>${cuerpo}` : '';
  }

  // La respuesta en una línea, como la diría el paciente (burbuja del chat).
  function resumenCorto(paso, v) {
    if (v == null || v === '') return '';
    switch (paso.tipo) {
      case 'texto': return String(v).trim();
      case 'emocion': {
        const partes = [...(v.palabras || []), v.propia].filter(Boolean);
        const q = CUADRANTES.find((x) => x.clave === v.cuadrante);
        return [partes.join(', ') || q?.titulo || '', v.intensidad != null ? `intensidad ${v.intensidad}` : '',
          v.cuerpo ? `en el cuerpo: ${v.cuerpo}` : ''].filter(Boolean).join(' · ');
      }
      case 'marcas': return [...(v.opciones || []), v.otro].filter(Boolean).join(', ');
      case 'eleccion': return String(v);
      case 'escala': return `${v} de ${paso.max}`;
      case 'filas': return v.length === 1 ? '1 registro' : `${v.length} registros`;
      default: return '';
    }
  }

  return { renderPaso, enlazarPaso, leerPaso, tieneContenido, textoDe, bloqueLectura, resumenCorto };
}

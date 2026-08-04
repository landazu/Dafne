// Netlify Function — proxy hacia la API de Claude (Anthropic).
//
// La API key vive SOLO aquí, como variable de entorno del sitio en Netlify
// (Site settings → Environment variables → ANTHROPIC_API_KEY). Nunca se envía
// al navegador ni queda escrita en el código fuente del repositorio.
//
// El frontend de DAFNE llama a /.netlify/functions/claude-proxy en vez de
// llamar a api.anthropic.com directamente cuando no hay una API key personal
// configurada en ese navegador — así todas las computadoras del centro pueden
// usar el análisis con IA sin que cada una tenga que guardar una clave.
//
// SEGURIDAD: antes esta función era un relé abierto — cualquiera que conociera
// la URL podía gastar los créditos de Anthropic del centro sin límite. Ahora:
//   1. solo acepta peticiones hechas desde el propio sitio (cabecera Origin),
//   2. solo permite modelos de una lista blanca,
//   3. limita max_tokens y el tamaño del cuerpo,
//   4. corta antes del límite de tiempo de Netlify con un mensaje claro.
// Esto frena el abuso casual, pero NO es autenticación real: quien tenga acceso
// legítimo al sitio puede seguir consumiendo créditos. Si el sitio llega a ser
// público, conviene añadir Netlify Identity o una clave compartida.

const MODELOS_PERMITIDOS = new Set([
  'claude-sonnet-4-6',
  'claude-sonnet-5',
  'claude-opus-4-8',
  'claude-opus-5',
  'claude-haiku-4-5',
]);

const MAX_TOKENS_LIMITE = 16000;
const MAX_BODY_BYTES = 1_000_000; // ~1 MB de transcripción
const TIMEOUT_MS = 9000;          // por debajo del corte de Netlify (10 s)

const jsonError = (statusCode, message) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ error: { message } }),
});

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return jsonError(405, 'Método no permitido');
  }

  // 1. Solo peticiones nacidas en este mismo sitio. Los navegadores siempre
  //    envían Origin en un POST, así que su ausencia indica una llamada
  //    directa (curl, script) y se rechaza.
  const origin = event.headers.origin || event.headers.Origin || '';
  const host = event.headers.host || event.headers.Host || '';
  let originHost = '';
  try { originHost = origin ? new URL(origin).host : ''; } catch (e) { originHost = ''; }
  if (!originHost || !host || originHost !== host) {
    return jsonError(403, 'Esta función solo puede usarse desde la aplicación DAFNE.');
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return jsonError(500, 'ANTHROPIC_API_KEY no está configurada en este sitio de Netlify (Site settings → Environment variables).');
  }

  // 2. Validar y acotar el cuerpo antes de reenviarlo.
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body || '', 'base64').toString('utf8')
    : (event.body || '');

  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
    return jsonError(413, 'La petición es demasiado grande. Divide la transcripción en partes.');
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch (e) {
    return jsonError(400, 'Cuerpo de la petición inválido (no es JSON).');
  }

  if (!MODELOS_PERMITIDOS.has(payload.model)) {
    return jsonError(400, 'Modelo no permitido en este sitio: ' + payload.model);
  }
  payload.max_tokens = Math.min(Number(payload.max_tokens) || 4000, MAX_TOKENS_LIMITE);
  delete payload.stream; // esta función devuelve la respuesta completa, no streaming

  // 3. Cortar por nuestra cuenta antes de que Netlify mate la función, para
  //    poder devolver un mensaje entendible en vez de un error de servidor.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const text = await anthropicRes.text();
    return {
      statusCode: anthropicRes.status,
      headers: { 'Content-Type': 'application/json' },
      body: text,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return jsonError(504, 'El análisis tardó demasiado para el servidor del centro. Usa un texto más corto, o configura tu propia API key en ⚙ Configuración para análisis largos.');
    }
    return jsonError(502, 'No se pudo contactar a Anthropic: ' + err.message);
  } finally {
    clearTimeout(timer);
  }
};

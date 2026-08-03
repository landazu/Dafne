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

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: { message: 'Método no permitido' } }) };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: { message: 'ANTHROPIC_API_KEY no está configurada en este sitio de Netlify (Site settings → Environment variables).' } }),
    };
  }

  try {
    const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: event.body,
    });
    const text = await anthropicRes.text();
    return {
      statusCode: anthropicRes.status,
      headers: { 'Content-Type': 'application/json' },
      body: text,
    };
  } catch (err) {
    return {
      statusCode: 502,
      body: JSON.stringify({ error: { message: 'No se pudo contactar a Anthropic: ' + err.message } }),
    };
  }
};

// ════════════════════════════════════════════════════════════════════════════
// ia-claude — puente hacia la API de Claude, solo para terapeutas con sesión
// ════════════════════════════════════════════════════════════════════════════
//
// Sustituye al proxy de Netlify (netlify/functions/claude-proxy.js) para las
// llamadas largas: Netlify corta a los 9-10 s y una historia clínica o un análisis
// completo tardan más; aquí hay hasta ~150 s.
//
// Quién puede llamarla:
//   · Solo un terapeuta ACTIVO, con sesión válida y segundo factor completado
//     (claim `aal` = aal2 en el token). Los pacientes y los anónimos reciben 403.
//   · Solo desde los orígenes de Dafne-terapeuta (lista abajo).
//
// Qué acepta: el mismo cuerpo que la API de Claude (model, max_tokens, system,
// messages), con modelo de lista blanca, max_tokens ≤ 16000 y cuerpo ≤ 1 MB.
// Devuelve la respuesta de Anthropic tal cual.
//
// Secreto (Edge Functions → Secrets en el panel de Supabase):
//   ANTHROPIC_API_KEY   la clave de Anthropic. Sin ella responde 503 y la app
//                       cae al proxy de Netlify.
//   ORIGENES_PERMITIDOS (producción) la dirección de Dafne-terapeuta, exacta.
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY las pone Supabase.
// ════════════════════════════════════════════════════════════════════════════

import { createClient } from "npm:@supabase/supabase-js@2";

const MODELOS = new Set([
  "claude-sonnet-4-6", "claude-sonnet-5", "claude-sonnet-5-5",
  "claude-opus-4-8", "claude-opus-5", "claude-opus-5-5",
  "claude-haiku-4-5", "claude-haiku-5-5",
]);
const MAX_TOKENS = 16000;
const MAX_BODY = 1_000_000;
const TIMEOUT_MS = 140_000;

// Orígenes permitidos. Si existe el secreto ORIGENES_PERMITIDOS (direcciones
// exactas separadas por coma, p. ej. "https://dafne.ejehumano.com"), se usan
// SOLO esas: así en producción no entran ni localhost ni el sitio de pruebas.
// Sin él, la lista de pruebas de siempre.
const LISTA = (Deno.env.get("ORIGENES_PERMITIDOS") ?? "")
  .split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);
const ORIGENES = LISTA.length ? [] : [
  /^https:\/\/pruebas-terapeuta\.netlify\.app$/,
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
];
const origenOk = (o: string) => LISTA.length ? LISTA.includes(o) : ORIGENES.some((r) => r.test(o));

const cabeceras = (origen: string) => ({
  "Access-Control-Allow-Origin": origenOk(origen) ? origen : "null",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Content-Type": "application/json",
});

const err = (status: number, mensaje: string, origen: string) =>
  new Response(JSON.stringify({ error: { message: mensaje } }), { status, headers: cabeceras(origen) });

function aalDelToken(token: string): string {
  try {
    const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(b64.padEnd(b64.length + (4 - (b64.length % 4)) % 4, "="))).aal ?? "";
  } catch (_e) { return ""; }
}

Deno.serve(async (req) => {
  const origen = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cabeceras(origen) });
  if (req.method !== "POST") return err(405, "Método no permitido", origen);
  if (!origenOk(origen)) return err(403, "Origen no permitido.", origen);

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return err(503, "La IA no está configurada en Supabase (falta ANTHROPIC_API_KEY).", origen);

  // Sesión: token válido, segundo factor hecho, terapeuta activo
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return err(401, "Inicia sesión para usar la IA.", origen);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data: u, error: eu } = await sb.auth.getUser(token);
  if (eu || !u?.user) return err(401, "Sesión no válida. Vuelve a entrar.", origen);
  if (aalDelToken(token) !== "aal2") return err(403, "Falta el segundo factor de esta sesión.", origen);
  const { data: t } = await sb.from("terapeutas").select("id,activo").eq("id", u.user.id).maybeSingle();
  if (!t || !t.activo) return err(403, "Solo terapeutas activos pueden usar la IA.", origen);

  const crudo = await req.text();
  if (new TextEncoder().encode(crudo).length > MAX_BODY) return err(413, "La petición es demasiado grande.", origen);
  let cuerpo: Record<string, unknown>;
  try { cuerpo = JSON.parse(crudo); } catch (_e) { return err(400, "Cuerpo no válido (no es JSON).", origen); }
  if (!MODELOS.has(String(cuerpo.model))) return err(400, "Modelo no permitido: " + cuerpo.model, origen);
  cuerpo.max_tokens = Math.min(Number(cuerpo.max_tokens) || 4000, MAX_TOKENS);
  delete cuerpo.stream;

  const ctl = new AbortController();
  const reloj = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
      signal: ctl.signal,
    });
    return new Response(await r.text(), { status: r.status, headers: cabeceras(origen) });
  } catch (e) {
    const tarde = (e as Error).name === "AbortError";
    return err(tarde ? 504 : 502, tarde ? "La IA tardó demasiado. Intenta con menos texto." : "No se pudo conectar con la IA.", origen);
  } finally { clearTimeout(reloj); }
});

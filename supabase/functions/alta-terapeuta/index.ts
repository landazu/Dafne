// ════════════════════════════════════════════════════════════════════════════
// alta-terapeuta — da acceso a Dafne-terapeuta a una persona del equipo
// ════════════════════════════════════════════════════════════════════════════
//
// Quién la llama (dos puertas):
//   · El emparejador (servidor a servidor): cabecera `x-secreto` con el secreto de
//     la bóveda `altas_secreto`. Puede dar de alta y de baja, siempre con rol
//     'terapeuta'; nunca crea ni desactiva administradores.
//   · Un administrador de Dafne, desde la pantalla Equipo: token de sesión con
//     segundo factor (aal2), terapeuta activo y rol admin. Solo da de alta.
//
// Qué hace "alta" (es idempotente: repetirla REENVÍA la invitación):
//   1. Crea la cuenta en Auth si no existe (correo confirmado, sin contraseña).
//   2. Registra la fila en `terapeutas` (db/33 `registrar_terapeuta`). Si el correo
//      es de un paciente, se rechaza.
//   3. Manda por Resend un correo con un enlace para ELEGIR CONTRASEÑA. Al abrirlo
//      Dafne muestra "Elige tu contraseña", después activa el código de 6 dígitos y
//      pide firmar la confidencialidad.
//   El enlace NUNCA se devuelve en la respuesta: solo llega al correo de la persona.
//
// Qué hace "baja": marca `activo = false` (no borra la cuenta ni sus pacientes).
//
// Variables (Edge Functions → Secrets): RESEND_API_KEY, AVISOS_FROM (las mismas de
// avisar-pacientes), APP_URL_TERAPEUTA (opcional; por defecto, la de pruebas) y,
// en producción, ORIGENES_PERMITIDOS (la dirección exacta de Dafne-terapeuta).
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY las pone Supabase.
// ════════════════════════════════════════════════════════════════════════════

import { createClient } from "npm:@supabase/supabase-js@2";

const RESEND = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("AVISOS_FROM") ?? "";
const APP_URL = Deno.env.get("APP_URL_TERAPEUTA") ?? "https://pruebas-terapeuta.netlify.app/";

// Orígenes permitidos (pantalla Equipo). Si existe el secreto ORIGENES_PERMITIDOS
// (direcciones exactas separadas por coma), se usan SOLO esas; si no, las de pruebas.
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
const salir = (status: number, cuerpo: Record<string, unknown>, origen: string) =>
  new Response(JSON.stringify(cuerpo), { status, headers: cabeceras(origen) });
const fallo = (status: number, mensaje: string, origen: string) => salir(status, { error: { message: mensaje } }, origen);

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

function correoInvitacion(nombre: string, enlace: string) {
  const hola = nombre ? `Hola, ${nombre}.` : "Hola.";
  return {
    subject: "Te dieron acceso a Dafne",
    text: `${hola}\n\nTe dieron acceso a Dafne, la herramienta de EJE para terapeutas. ` +
      `Abre este enlace para elegir tu contraseña (dura una hora):\n${enlace}\n\n` +
      `Después te pedirá activar un código de 6 dígitos en tu teléfono y firmar el compromiso de confidencialidad.\n\n` +
      `Si el enlace venció, pide que te reenvíen la invitación. Si no esperabas este mensaje, ignóralo.\n\nDafne · EJE`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#2b2b2b;line-height:1.55">
<p>${esc(hola)}</p><p>Te dieron acceso a <strong>Dafne</strong>, la herramienta de EJE para terapeutas.</p>
<p><a href="${enlace}" style="display:inline-block;background:#4A5C52;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Elegir mi contraseña</a></p>
<p>El enlace dura una hora. Después te pedirá activar un código de 6 dígitos en tu teléfono y firmar el compromiso de confidencialidad.</p>
<p style="font-size:12px;color:#777">Si el enlace venció, pide que te reenvíen la invitación. Si no esperabas este mensaje, ignóralo.</p>
<p style="font-size:12px;color:#777">Dafne · EJE</p></div>`,
  };
}

Deno.serve(async (req) => {
  const origen = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cabeceras(origen) });
  if (req.method !== "POST") return fallo(405, "Método no permitido", origen);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // ── Quién llama ──
  let desde: "emparejador" | "dafne";
  let orgDelAdmin: string | null = null;
  const secreto = req.headers.get("x-secreto");
  if (secreto) {
    const { data: ok } = await sb.rpc("verificar_secreto_altas", { p: secreto });
    if (ok !== true) return fallo(401, "No autorizado.", origen);
    desde = "emparejador";
  } else {
    if (!origenOk(origen)) return fallo(403, "Origen no permitido.", origen);
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return fallo(401, "Inicia sesión.", origen);
    const { data: u, error: eu } = await sb.auth.getUser(token);
    if (eu || !u?.user) return fallo(401, "Sesión no válida. Vuelve a entrar.", origen);
    let aal = "";
    try {
      const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      aal = JSON.parse(atob(b64.padEnd(b64.length + (4 - (b64.length % 4)) % 4, "="))).aal ?? "";
    } catch (_e) { /* aal vacío → se rechaza */ }
    if (aal !== "aal2") return fallo(403, "Falta el segundo factor de esta sesión.", origen);
    const { data: t } = await sb.from("terapeutas").select("organizacion_id,activo,rol").eq("id", u.user.id).maybeSingle();
    if (!t || !t.activo || t.rol !== "admin") return fallo(403, "Solo un administrador puede invitar.", origen);
    desde = "dafne";
    orgDelAdmin = t.organizacion_id;
  }

  // ── Qué pide ──
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch (_e) { return fallo(400, "Cuerpo no válido (no es JSON).", origen); }
  const accion = String(b.accion ?? "");
  const correo = String(b.correo ?? "").trim().toLowerCase();
  if (!CORREO.test(correo) || correo.length > 200) return fallo(400, "Correo no válido.", origen);

  // ── Baja (solo desde el emparejador) ──
  if (accion === "baja") {
    if (desde !== "emparejador") return fallo(403, "La baja se hace desde la pantalla Equipo.", origen);
    const { data: t } = await sb.from("terapeutas").select("id,rol,activo").eq("correo", correo).maybeSingle();
    if (!t) return salir(200, { ok: true, accion: "sin_cambio" }, origen);
    if (t.rol === "admin") return fallo(403, "No se desactiva a un administrador desde fuera.", origen);
    if (t.activo) {
      const { error } = await sb.from("terapeutas").update({ activo: false }).eq("id", t.id);
      if (error) return fallo(500, "No se pudo desactivar.", origen);
    }
    return salir(200, { ok: true, accion: t.activo ? "desactivado" : "sin_cambio" }, origen);
  }
  if (accion !== "alta") return fallo(400, "accion debe ser 'alta' o 'baja'.", origen);

  // ── Alta ──
  if (!RESEND || !FROM) return fallo(503, "Falta configurar el correo (RESEND_API_KEY y AVISOS_FROM).", origen);
  const nombre = (String(b.nombre ?? "").trim() || correo.split("@")[0]).slice(0, 120);
  let rol: "terapeuta" | "admin" = "terapeuta";
  if (b.rol === "admin" && desde === "dafne") rol = "admin";

  // 1. La cuenta
  let creada = false;
  let { data: cu, error: ec } = await sb.auth.admin.createUser({
    email: correo, email_confirm: true, user_metadata: { nombre },
  });
  if (!ec && cu?.user) creada = true;
  else if (ec && !/already|exists|registered/i.test(`${ec.code ?? ""} ${ec.message ?? ""}`)) {
    return fallo(500, "No se pudo crear la cuenta.", origen);
  }

  // 2. El enlace para elegir contraseña (nunca se devuelve)
  const { data: gl, error: eg } = await sb.auth.admin.generateLink({
    type: "recovery", email: correo, options: { redirectTo: APP_URL },
  });
  const uid = gl?.user?.id;
  const enlace = gl?.properties?.action_link;
  if (eg || !uid || !enlace) {
    if (creada && cu?.user) await sb.auth.admin.deleteUser(cu.user.id);
    return fallo(500, "No se pudo preparar la invitación.", origen);
  }

  // 3. La fila de terapeuta
  const { data: estado, error: er } = await sb.rpc("registrar_terapeuta", {
    p_id: uid, p_correo: correo, p_nombre: nombre, p_rol: rol, p_origen: desde, p_org: orgDelAdmin,
  });
  if (er) {
    if (creada) await sb.auth.admin.deleteUser(uid);   // no deja una cuenta huérfana
    const esPaciente = /paciente/i.test(er.message ?? "");
    return fallo(esPaciente ? 409 : 500, esPaciente ? "Ese correo ya es de un paciente." : "No se pudo registrar al terapeuta.", origen);
  }

  // 4. El correo
  let enviado = false, detalle = "";
  try {
    const m = correoInvitacion(nombre, enlace);
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [correo], subject: m.subject, text: m.text, html: m.html }),
    });
    enviado = r.ok;
    if (!r.ok) detalle = `Resend respondió ${r.status}`;
  } catch (_e) { detalle = "No se pudo conectar con Resend."; }

  return salir(200, { ok: true, accion: estado, correo_enviado: enviado, ...(detalle ? { detalle } : {}) }, origen);
});

// ════════════════════════════════════════════════════════════════════════════
// avisar-pacientes — correo discreto: "tienes algo nuevo en Dafne"
// ════════════════════════════════════════════════════════════════════════════
//
// La llama pg_cron (db/19_avisos_por_correo.sql) cada 10 minutos, solo cuando hay
// avisos pendientes. NO acepta destinatarios ni texto de fuera: lee la cola
// `avisos`, y de cada paciente saca el correo de su cuenta.
//
// Reglas:
//   · El correo no lleva contenido clínico, ni el tipo de lo enviado, ni la palabra
//     "terapia". Solo dice que hay algo nuevo y trae el enlace a la app.
//   · A lo más un correo cada AVISOS_CADA_HORAS (6 por defecto) por paciente: lo
//     que se junte entre tanto se avisa en un solo correo.
//   · No se escribe a quien no tiene cuenta, está inactivo, retiró el consentimiento
//     o pidió no recibir avisos (`pacientes.avisos_correo`).
//   · Sin RESEND_API_KEY o AVISOS_FROM no envía: SIMULA y dice qué haría, sin
//     marcar nada como enviado.
//   · La respuesta solo trae conteos: nunca correos ni nombres.
//
// Variables (Edge Functions → Secrets en el panel de Supabase):
//   RESEND_API_KEY   clave de Resend
//   AVISOS_FROM      remitente, p. ej. "Dafne · EJE <avisos@tu-dominio.com>" (dominio verificado)
//   APP_URL_PACIENTE enlace a la app del paciente (por defecto, la de pruebas)
//   AVISOS_CADA_HORAS (opcional) horas mínimas entre correos al mismo paciente
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY las pone Supabase.
// ════════════════════════════════════════════════════════════════════════════

import { createClient } from "npm:@supabase/supabase-js@2";

const RESEND = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("AVISOS_FROM") ?? "";
const APP_URL = Deno.env.get("APP_URL_PACIENTE") ?? "https://pruebas-paciente.netlify.app/paciente/";
const CADA_HORAS = Number(Deno.env.get("AVISOS_CADA_HORAS") ?? "6");
const MAX_INTENTOS = 5;

const ASUNTO = "Tienes algo nuevo en Dafne";
const TEXTO = `Hola.\n\nHay algo nuevo para ti en Dafne. Ábrelo cuando puedas:\n${APP_URL}\n\n` +
  `Si no esperabas este mensaje, puedes ignorarlo. Si prefieres no recibir estos avisos, díselo a tu terapeuta.\n\nDafne · EJE`;
const HTML = `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#2b2b2b;line-height:1.55">
<p>Hola.</p><p>Hay algo nuevo para ti en Dafne.</p>
<p><a href="${APP_URL}" style="display:inline-block;background:#4A5C52;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Abrir Dafne</a></p>
<p style="font-size:12px;color:#777">Si no esperabas este mensaje, puedes ignorarlo. Si prefieres no recibir estos avisos, díselo a tu terapeuta.</p>
<p style="font-size:12px;color:#777">Dafne · EJE</p></div>`;

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // Solo el cron de la base: comparte un secreto que vive en la bóveda.
  const { data: autorizado } = await sb.rpc("verificar_secreto_avisos", { p: req.headers.get("x-secreto") ?? "" });
  if (autorizado !== true) return new Response("no autorizado", { status: 401 });

  const simular = !RESEND || !FROM;
  const resumen = { modo: simular ? "simulacion" : "envio", pacientes: 0, enviaria_o_envio: 0, omitidos: 0, aplazados: 0, errores: 0 };

  const { data: pend, error } = await sb.from("avisos").select("id,paciente_id,intentos")
    .eq("estado", "pendiente").order("creado_en").limit(500);
  if (error) return new Response(JSON.stringify({ error: "no se pudo leer la cola" }), { status: 500 });

  const porPaciente = new Map<string, { id: string; intentos: number }[]>();
  for (const a of pend ?? []) porPaciente.set(a.paciente_id, [...(porPaciente.get(a.paciente_id) ?? []), a]);
  resumen.pacientes = porPaciente.size;

  const marcar = (ids: string[], estado: string, detalle: string | null, extra: Record<string, unknown> = {}) =>
    sb.from("avisos").update({ estado, detalle, ...extra }).in("id", ids);

  for (const [pid, avisos] of porPaciente) {
    const ids = avisos.map((a) => a.id);

    const { data: p } = await sb.from("pacientes").select("usuario_id,activo,avisos_correo").eq("id", pid).maybeSingle();
    if (!p || !p.activo || !p.avisos_correo || !p.usuario_id) {
      resumen.omitidos += ids.length;
      if (!simular) await marcar(ids, "omitido", !p?.usuario_id ? "sin cuenta" : "inactivo o sin avisos");
      continue;
    }
    const { count: consentimientos } = await sb.from("consentimientos").select("id", { count: "exact", head: true })
      .eq("paciente_id", pid).is("revocado_en", null);
    if (!consentimientos) {
      resumen.omitidos += ids.length;
      if (!simular) await marcar(ids, "omitido", "sin consentimiento vigente");
      continue;
    }

    // ¿Ya se le escribió hace poco? Lo nuevo espera y sale junto en el siguiente correo.
    const desde = new Date(Date.now() - CADA_HORAS * 3600_000).toISOString();
    const { count: recientes } = await sb.from("avisos").select("id", { count: "exact", head: true })
      .eq("paciente_id", pid).eq("estado", "enviado").gte("enviado_en", desde);
    if (recientes) { resumen.aplazados += ids.length; continue; }

    resumen.enviaria_o_envio += 1;
    if (simular) continue;

    const { data: u, error: eu } = await sb.auth.admin.getUserById(p.usuario_id);
    const correo = u?.user?.email;
    if (!correo) {
      resumen.omitidos += ids.length;
      await marcar(ids, "omitido", eu ? `auth: ${eu.message}`.slice(0, 120) : "cuenta sin correo");
      continue;
    }

    let ok = false, detalle = "";
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: FROM, to: [correo], subject: ASUNTO, text: TEXTO, html: HTML }),
      });
      ok = r.ok;
      if (!ok) {
        // El motivo que devuelve Resend (sin el correo) sirve para diagnosticar; no es contenido clínico.
        const cuerpo = await r.text().catch(() => "");
        detalle = `Resend respondió ${r.status}: ${cuerpo}`.replace(correo, "[correo]").slice(0, 200);
      }
    } catch (_e) { detalle = "no se pudo conectar con Resend"; }

    if (ok) {
      await marcar(ids, "enviado", null, { enviado_en: new Date().toISOString() });
    } else {
      resumen.errores += 1;
      // Se reintenta en la siguiente vuelta; tras varios intentos se deja como error.
      for (const a of avisos) {
        await sb.from("avisos").update({
          intentos: a.intentos + 1, detalle,
          estado: a.intentos + 1 >= MAX_INTENTOS ? "error" : "pendiente",
        }).eq("id", a.id);
      }
    }
  }

  return new Response(JSON.stringify(resumen), { headers: { "Content-Type": "application/json" } });
});

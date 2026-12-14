# Plantillas de los correos de acceso (Supabase → Authentication → Emails).
# Genera un .html por plantilla y vista_previa.html para mirarlas todas.
# Uso: python3 generar.py   (luego se copian al panel de Supabase)
import html, json, os

LOGO = "https://dafne.ejehumano.com/paciente/anillo.png"
SERIF = "Georgia,'Times New Roman',serif"
SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

def boton(texto, url="{{ .ConfirmationURL }}"):
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px auto 4px"><tr>'
            f'<td style="background:#4A5C52;border-radius:10px">'
            f'<a href="{url}" style="display:inline-block;padding:13px 26px;font-family:{SANS};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px">{texto}</a>'
            f'</td></tr></table>')

def codigo():
    return ('<div style="margin:6px auto 6px;padding:16px 10px;background:#F3F4EA;border-radius:12px;text-align:center;'
            f'font-family:\'SF Mono\',Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#3F5146">{{{{ .Token }}}}</div>')

def p(texto, extra=""):
    return f'<p style="margin:0 0 16px;font-family:{SANS};font-size:15px;line-height:1.6;color:#3a3a3a;{extra}">{texto}</p>'

def chico(texto):
    return f'<p style="margin:0 0 10px;font-family:{SANS};font-size:13px;line-height:1.55;color:#7a7a72">{texto}</p>'

def pagina(previa, titulo, cuerpo, nota):
    return f'''<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{titulo}</title></head>
<body style="margin:0;padding:0;background:#F5F1E8">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">{previa}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F1E8"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
<tr><td style="background:#ffffff;border-radius:16px;padding:28px 30px 24px;border:1px solid #E8E1D3">
<img src="{LOGO}" width="48" height="48" alt="Dafne" style="display:block;border:0;margin:0 0 18px">
<h1 style="margin:0 0 16px;font-family:{SERIF};font-size:24px;font-weight:normal;line-height:1.3;color:#3F5146">{titulo}</h1>
{cuerpo}
<div style="border-top:1px solid #EEE8DC;margin:22px 0 14px"></div>
{chico(nota)}
</td></tr>
<tr><td align="center" style="padding:18px 10px 0;font-family:{SANS};font-size:12px;line-height:1.5;color:#9a978c">Dafne · EJE — Procesos de Cambio Humano</td></tr>
</table></td></tr></table></body></html>'''

ENTRAR = ("Te damos la bienvenida a Dafne", "Tu código para entrar")
PLANTILLAS = [
  ("confirm_signup", "Confirm sign up", "Tu código para entrar a Dafne",
   pagina("Tu código es {{ .Token }}", "Te damos la bienvenida a Dafne",
     p("Escribe este código en la app para terminar de entrar:") + codigo() +
     chico('<span style="display:block;text-align:center">Sirve una sola vez y vence pronto.</span>') +
     p("¿Abriste este correo en el mismo teléfono donde tienes Dafne? También puedes entrar con el botón:", "margin-top:18px") + boton("Entrar a Dafne"),
     "Si no pediste entrar a Dafne, ignora este correo. Nadie puede entrar sin este código.")),
  ("magic_link", "Magic link", "Tu código para entrar a Dafne",
   pagina("Tu código es {{ .Token }}", "Tu código para entrar",
     p("Escribe este código en la app:") + codigo() +
     chico('<span style="display:block;text-align:center">Sirve una sola vez y vence pronto.</span>') +
     p("¿Abriste este correo en el mismo teléfono donde tienes Dafne? También puedes entrar con el botón:", "margin-top:18px") + boton("Entrar a Dafne"),
     "Si no pediste entrar a Dafne, ignora este correo. Nadie puede entrar sin este código.")),
  ("reset_password", "Reset password", "Elige una contraseña nueva para Dafne",
   pagina("Pediste cambiar tu contraseña de Dafne", "Elige una contraseña nueva",
     p("Recibimos un pedido para cambiar la contraseña de tu cuenta de Dafne (<strong>{{ .Email }}</strong>).") + boton("Elegir contraseña nueva") +
     chico('<span style="display:block;text-align:center;margin-top:8px">El enlace sirve una sola vez y vence pronto.</span>'),
     "Si no lo pediste, ignora este correo: tu contraseña sigue igual.")),
  ("invite", "Invite user", "Te invitaron a Dafne",
   pagina("Tienes acceso a Dafne", "Te invitaron a Dafne",
     p("Te dieron acceso a <strong>Dafne</strong>, la herramienta de EJE — Procesos de Cambio Humano. Toca el botón para activar tu cuenta.") + boton("Aceptar la invitación"),
     "Si no esperabas esta invitación, ignora este correo.")),
  ("change_email", "Change email address", "Confirma tu nuevo correo en Dafne",
   pagina("Confirma el cambio de correo", "Confirma tu nuevo correo",
     p("Pediste cambiar el correo de tu cuenta de Dafne de <strong>{{ .Email }}</strong> a <strong>{{ .NewEmail }}</strong>.") + boton("Confirmar el cambio"),
     "Si no lo pediste, no toques el botón: el cambio no se hará.")),
  ("reauthentication", "Reauthentication", "Tu código de confirmación de Dafne",
   pagina("Tu código es {{ .Token }}", "Confirma que eres tú",
     p("Escribe este código en Dafne para continuar:") + codigo() +
     chico('<span style="display:block;text-align:center">Sirve una sola vez y vence pronto.</span>'),
     "Si no lo pediste, ignora este correo.")),
]

indice = {}
vista = ['<!DOCTYPE html><meta charset="utf-8"><title>Correos de acceso · vista previa</title><body style="margin:0;background:#ddd;font-family:sans-serif">']
for clave, panel, asunto, cuerpo in PLANTILLAS:
    open(f"{clave}.html", "w").write(cuerpo)
    indice[clave] = {"en_supabase": panel, "asunto": asunto}
    ejemplo = (cuerpo.replace("{{ .Token }}", "482916").replace("{{ .ConfirmationURL }}", "#")
               .replace("{{ .Email }}", "nombre@correo.com").replace("{{ .NewEmail }}", "nuevo@correo.com"))
    vista.append(f'<h2 style="padding:20px 20px 0;margin:0;font-size:15px">{panel} · Asunto: «{html.escape(asunto)}»</h2>'
                 f'<iframe style="width:100%;height:640px;border:0" srcdoc="{html.escape(ejemplo)}"></iframe>')
open("asuntos.json", "w").write(json.dumps(indice, ensure_ascii=False, indent=2))
open("vista_previa.html", "w").write("".join(vista))
print("ok", len(PLANTILLAS))

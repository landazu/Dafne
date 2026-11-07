# Pasar Dafne a producción · guía para David

Todo lo de esta guía lo haces tú: la IA no se conecta al proyecto de producción.
Lo que se sube es exactamente lo probado en `dafne-pruebas`. El 6 nov 2026 el
paquete se ensayó completo en una base vacía: 21 migraciones sin errores, misma
estructura que pruebas objeto por objeto (tablas, columnas, políticas, permisos,
funciones, disparadores, catálogos) y 13 pruebas de permisos en verde.

Son siete partes. Las marcadas **(ensayo)** se hacen antes de cualquier paciente
real; la parte 7 es para empezar con pacientes de verdad.

---

## 0 · Dos decisiones antes de empezar

1. **Las direcciones de los dos sitios.** Por ejemplo `https://dafne.ejehumano.com`
   (terapeutas) y `https://app.ejehumano.com` (pacientes). Pueden ser nombres de
   Netlify (`https://dafne-eje.netlify.app`) y cambiarse después, pero entonces hay
   que repetir las partes 1.3, 2 y 3.4.
2. **El Dafne que usa hoy el equipo** (el sitio que se publica desde
   `netlify commit/`) **no se toca**. Los sitios nuevos son sitios NUEVOS en
   Netlify. Cuando el ensayo salga bien y los casos se hayan pasado, se decide si
   el dominio viejo apunta al nuevo.

---

## 1 · Panel de Supabase, proyecto **Dafne** (ensayo)

1. **Comprueba que está vacío.** Table Editor → esquema `public`: sin tablas. Si
   hay algo, detente y avísame.
2. **Authentication → Sign In / Providers → Email:** activado, con "Confirm email".
   **Authentication → Multi-Factor:** TOTP (app autenticadora) **activado**.
3. **Authentication → URL Configuration:**
   - Site URL: la dirección de Dafne-terapeuta.
   - Redirect URLs (agrega las dos):
     `https://TU-SITIO-TERAPEUTA/**` y `https://TU-SITIO-PACIENTE/paciente/**`
4. **Authentication → Emails → SMTP Settings** (activar "Custom SMTP"):
   - Host `smtp.resend.com`, puerto `465`, usuario `resend`
   - Contraseña: una clave de Resend (crea una nueva en resend.com → API Keys)
   - Remitente: `avisos@ejehumano.com`, nombre `Dafne`
5. **Authentication → Emails → Templates:** copia desde `dafne-pruebas` las
   plantillas en español. La de **Magic Link** tiene que mostrar el código
   `{{ .Token }}`: el paciente entra con ese código de 6 dígitos.
6. **Seguridad de Auth:**
   - Email OTP Expiration: `3600` (una hora).
   - Leaked password protection: **activada**.
   - Largo mínimo de contraseña: `10`.

## 2 · Armar el paquete (ensayo)

1. Abre `despliegue/produccion.conf` y llena:
   - `SUPABASE_KEY`: Supabase → Dafne → Project Settings → API Keys →
     **Publishable key** (`sb_publishable_…`). Nunca la secreta.
   - `URL_TERAPEUTA` y `URL_PACIENTE`: las direcciones del paso 0.
2. En la terminal, desde la carpeta del proyecto:

   ```bash
   bash despliegue/preparar_produccion.sh ensayo
   ```

   Arma `despliegue/produccion/` (no se sube a git). Se niega si falta algo o si
   cualquier archivo apunta a pruebas.

## 3 · Subir la base y las funciones con la CLI (ensayo)

En la terminal:

```bash
cd despliegue/produccion
supabase login
supabase link --project-ref dsjosfhznqrjgbcfidtd
```

`link` pide la contraseña de la base: Supabase → Dafne → Project Settings →
Database (si no la tienes, ahí mismo se restablece).

```bash
supabase db push --dry-run
```

Debe listar **21 migraciones**, de `00_base` a `35_segundo_factor_en_la_base`.
Si lista eso, súbelas:

```bash
supabase db push
supabase functions deploy --use-api
```

Deben quedar 4 funciones: `avisar-pacientes`, `dafne-entender`, `ia-claude` y
`alta-terapeuta`.

4. **Secretos.** Abre `despliegue/produccion/secretos.env` y llena:
   - `ANTHROPIC_API_KEY`: la clave **rotada** (no la vieja).
   - `RESEND_API_KEY`: la de Resend (puede ser la misma del paso 1.4).
   - Revisa que `APP_URL_PACIENTE`, `APP_URL_TERAPEUTA` y `ORIGENES_PERMITIDOS`
     tengan tus direcciones.

   Luego súbelos:

   ```bash
   supabase secrets set --env-file secretos.env
   ```

   Después puedes borrar `secretos.env`.

## 4 · Tu cuenta y los datos iniciales (ensayo)

1. Supabase → Dafne → **Authentication → Users → Add user → Create new user**: tu
   correo, una contraseña larga y "Auto Confirm User" marcado.
2. **SQL Editor:** pega y ejecuta `despliegue/produccion_inicial.sql`.
   Crea la organización EJE, te registra como admin y guarda la dirección de los
   avisos por correo. Al final muestra una fila con tus datos (admin, activo, sin
   firmar) y tres secretos: `altas_secreto, avisos_secreto, avisos_url`.

## 5 · Los dos sitios en Netlify (ensayo)

1. Netlify → Add new site → Deploy manually: arrastra
   `despliegue/produccion/sitio-terapeuta`.
2. Otro sitio nuevo: arrastra `despliegue/produccion/sitio-paciente`.
3. En cada uno pon el dominio del paso 0 (Domain management).
4. Sitio de terapeutas → Site configuration → Environment variables: agrega
   `ANTHROPIC_API_KEY` (la rotada). Solo es el respaldo de la IA si la función de
   Supabase falla.

## 6 · Ensayo con un paciente ficticio (ensayo)

Solo tu cuenta y un paciente inventado. Nada real todavía.

1. Entra a Dafne-terapeuta: contraseña → activa el código de 6 dígitos con tu
   app autenticadora → firma la confidencialidad (en el ensayo sale el texto de
   prueba, con la marca "ensayo").
2. Crea un paciente ficticio e invítalo con **otro correo tuyo**.
3. Con ese otro correo, en el teléfono: abre la invitación, entra con el código
   del correo, acepta los consentimientos, escribe en el diario, prueba el botón
   de crisis, responde un PHQ-9 con el ítem 9 marcado.
4. Comprueba que te llegó el correo de alerta y que la alerta aparece en Dafne.
5. Mándale una tarea y un resumen firmado; comprueba que al paciente le llega el
   aviso por correo.
6. Supabase → Dafne → Advisors → Security: solo deben quedar los avisos de
   "SECURITY DEFINER" (son a propósito). Si aparece "Leaked Password" u "OTP
   expiry", falta el paso 1.6.

Si algo falla, anótalo y me lo traes; se corrige en pruebas y se vuelve a armar.

## 7 · Pasar a pacientes reales

Solo cuando estén listos los textos legales:

1. Pon el contrato de confidencialidad de EJE en
   `despliegue/textos/confidencialidad-terapeutas.txt` (un párrafo por bloque,
   separados por una línea en blanco).
2. Consentimientos del paciente (`paciente/textos.js`) y protocolo de crisis:
   revisados y aprobados.
3. Arma la versión final y vuelve a arrastrar las dos carpetas a sus sitios:

   ```bash
   bash despliegue/preparar_produccion.sh final
   ```

4. Borra el paciente ficticio del ensayo (o márcalo inactivo).
5. Sube los casos reales de a uno, empezando por el de menor riesgo,
   verificando cada uno.
6. Invita al equipo desde la pantalla **Equipo** de Dafne.

---

### Qué NO hacer

- No arrastres `despliegue/pruebas-*` a los sitios de producción, ni
  `despliegue/produccion/*` a los de pruebas.
- No pegues la clave secreta (`sb_secret_…` o service_role) en ningún archivo de
  los sitios.
- No borres el proyecto `dafne-pruebas`: ahí se sigue probando todo antes de
  subirlo.

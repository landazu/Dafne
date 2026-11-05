# alta-terapeuta · cómo llamarla desde el emparejador

Da acceso a Dafne-terapeuta a una persona del equipo. Es **servidor a servidor**: el secreto nunca va al navegador.

## Qué necesita el emparejador (dos variables de entorno, solo en el servidor)

| Variable | Valor |
|---|---|
| `DAFNE_ALTAS_URL` | `https://bljubzuciobpxcduyrip.supabase.co/functions/v1/alta-terapeuta` (pruebas) |
| `DAFNE_ALTAS_SECRETO` | el secreto `altas_secreto` de la bóveda de Dafne: Supabase → proyecto `dafne-pruebas` → Vault → `altas_secreto` → copiar el valor. Se pega a mano; no se escribe en el código ni se manda por chat. |

Para producción se usan la URL y el secreto del proyecto `Dafne` (otro valor).

## Alta (también reenvía la invitación si ya existe)

```
POST $DAFNE_ALTAS_URL
x-secreto: $DAFNE_ALTAS_SECRETO
Content-Type: application/json

{ "accion": "alta", "correo": "persona@ejemplo.com", "nombre": "Nombre Apellido" }
```

Respuesta `200`: `{ "ok": true, "accion": "creado" | "existente" | "reactivado", "correo_enviado": true | false, "detalle": "…" }`

- Crea la cuenta (sin contraseña), registra la fila de terapeuta con rol `terapeuta` y manda el correo con el enlace para elegir contraseña (dura 1 hora; llamar otra vez lo reenvía).
- Si `correo_enviado` es `false`, la cuenta quedó creada y se puede reintentar la misma llamada.
- Errores: `401` secreto incorrecto · `400` correo o acción no válidos · `409` el correo es de un paciente · `503` falta configurar el correo en Dafne.
- Desde aquí nunca se crea un administrador.

## Baja

```
{ "accion": "baja", "correo": "persona@ejemplo.com" }
```

Pone `activo = false` (no borra nada). Un administrador no se desactiva desde fuera (`403`). Responde `{ "ok": true, "accion": "desactivado" | "sin_cambio" }`.

## Cuándo llamarla (decisión de quien programa el emparejador)

Propuesta: **alta** cuando se invita o se crea al terapeuta en el emparejador (así todos pueden entrar a Dafne), y **baja** solo cuando se elimina a la persona del equipo, no al "pausar" su agenda.

Lo que ve la persona: correo → elige contraseña → activa código de 6 dígitos → firma confidencialidad → entra.

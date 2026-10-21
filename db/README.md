# Esquema del caso clínico · Dafne 2.0

> ## Traspaso · 18 sep 2026 — léelo antes de tocar la base
>
> Dafne se va a conectar a Supabase de forma **completa** (no híbrida): los
> casos vivirán en la base. Trabajan dos sesiones en paralelo:
>
> | Sesión | Se encarga de | No toca |
> |---|---|---|
> | **Dafne (terapeuta)** | Conectar `index.html` a la base: login del terapeuta, guardar/leer casos en las tablas de `01_esquema_caso.sql`, pestaña para crear pacientes, invitar y ver alertas | `paciente/` |
> | **App del paciente** | `paciente/` y las funciones SQL que usa el paciente (evaluaciones, tareas, diario, chat) | `index.html` |
>
> ### Proyectos de Supabase (organización "Eje - humano", región sa-east-1)
>
> | Proyecto | ID | Uso |
> |---|---|---|
> | `dafne-pruebas` | `bljubzuciobpxcduyrip` | Desarrollo. Aquí se aplica y se prueba todo. La IA puede conectarse. |
> | `Dafne` | `dsjosfhznqrjgbcfidtd` | **Producción. Vacío a propósito.** Tendrá pacientes reales: la IA no se conecta ahí. Se despliega a mano, cuando David apruebe lo probado en pruebas. |
>
> ### Qué está desplegado en `dafne-pruebas`
>
> - `00_base.sql`, `01_esquema_caso.sql`, `02_politicas_rls.sql` y un ajuste
>   de índices (ya incorporado en esos mismos archivos). Verificación: 0
>   hallazgos. Prueba de humo: 23/23.
> - Datos de prueba: organización "EJE (pruebas)"
>   (`00000000-0000-4000-8000-0000000000e1`).
>   - **davidlandazuri@gmail.com** → terapeuta y **admin**.
>   - "Landa Prueba" (`…b2`) → paciente de David; se activará con
>     **landa@quediablos.com**.
>   - "David Prueba" (`…b1`) y "Terapeuta de prueba" (`…a1`) → restos de la
>     primera prueba; inactivos.
>
> ### Reglas
>
> 1. **No editar archivos ya aplicados.** Los cambios nuevos van en archivos
>    numerados nuevos (`05_…`, `06_…`) y se aplican como migración.
> 2. **Todo tabla nueva nace con RLS y al menos una política.** Pasar
>    `osascript -l JavaScript db/lint_esquema.js` (hay que añadir el archivo
>    nuevo a su lista `ARCHIVOS`) y los asesores de seguridad de Supabase.
> 3. **Probar los permisos haciéndose pasar por cada rol**, como hace
>    `04_prueba_humo.sql`: `set_config('request.jwt.claims', …)` + `set local
>    role authenticated`. Una prueba que solo corre como `postgres` no prueba
>    nada, porque `postgres` se salta RLS.
> 4. **El paciente nunca lee el caso clínico.** Lo que su app necesite del caso
>    (p. ej. la "ficha del acompañante" de la Fase 4) se le da con una función
>    concreta, no abriendo políticas de las tablas del caso.
> 5. **Diario y chat son privados del paciente** (decisión clínica de David):
>    el terapeuta solo ve `uso_diario` y `alertas` sin contenido.
>
> ### Lo que la sesión de Dafne necesita saber
>
> - **Terapeuta = usuario de Supabase Auth** con una fila en `terapeutas`
>   (mismo `id`). Para crear pacientes debe tener
>   `confidencialidad_firmada_en`. Una cuenta no puede ser paciente y
>   terapeuta a la vez.
> - **Crear paciente e invitar:** RPC `crear_paciente(nombre_visible,
>   seudonimo, menor_de_15, representante)` y `crear_invitacion(paciente_id)`.
>   La segunda devuelve el token **en claro una sola vez**; el enlace para el
>   paciente es `<sitio>/paciente/#i=<token>`.
> - **Alertas:** leer `alertas` (RLS ya filtra por terapeuta) y cambiar el
>   estado con `atender_alerta(id, estado)`. No hay UPDATE directo.
> - **Casos:** `casos.paciente_id` une el caso con el paciente. Las políticas
>   de las tablas del caso ya existen: el terapeuta ve y edita los casos de
>   sus pacientes; el admin, no.
> - **Inicio de sesión:** el correo gratuito de Supabase trae un **enlace**, no
>   un código (editar la plantilla exige SMTP propio), y solo llega a miembros
>   de la organización, unos pocos por hora. La dirección de regreso debe
>   estar en *Authentication → URL Configuration → Redirect URLs*.
> - **Servidor local:** el proceso del servidor no puede leer la carpeta de
>   Google Drive. Hay que servir una copia desde fuera de Drive.
>
> ### Lo que viene de la app del paciente (esta sesión)
>
> Fase 1, evaluaciones: los resultados de PHQ-9, GAD-7, RUMBO, MAPA y GPS que
> responda el paciente se escribirán **directamente en las tablas del caso**
> (`rumbo_registros`, `mapa_registros`, medidas de sesión…) mediante funciones
> SQL, marcados con su origen. Si la sesión de Dafne cambia esas tablas,
> avisar.
>
> ### Actualización 18 sep — decisiones que cambian el contrato
>
> Ver `PLAN_DAFNE_SUPABASE.md` (raíz del repo). En corto:
>
> - **Las evaluaciones las responde el paciente en su app.** Dafne las lee y
>   no las escribe; `guardar_caso` nunca toca esas tablas.
> - **El GPS sale de `sesiones`** a una tabla propia, porque la fila de la
>   sesión la edita el terapeuta. Se define en `05_…sql`: acordar la forma
>   antes de escribirla.
> - **Tareas**: el terapeuta asigna desde Dafne; el paciente entrega en su app.
>   Tablas en `06_…sql` (sesión Dafne); funciones del paciente, sesión app del
>   paciente. El borrador no lo ve el terapeuta hasta que se entrega.
>
> ### Pendiente antes de producción
>
> SMTP propio (p. ej. Resend) y plantillas con código · Redirect URLs del
> dominio real · revisión legal de `paciente/textos.js` y correo de contacto
> de EJE · desplegar `paciente/` (hoy no está en el paquete de Netlify).


Corrige el **§5.2 del PRD v1.1**. Derivado de los datos que la app realmente
produce, no de la lectura del PRD.

| Archivo | Qué es |
|---|---|
| `00_base.sql` | Equipo, pacientes y app del paciente (Fase 0): organizaciones, terapeutas, invitaciones, consentimientos, alertas, uso, auditoría. 10 tablas y las funciones RPC. |
| `01_esquema_caso.sql` | El caso clínico. 24 tablas, 9 enums, RLS activo en todas. |
| `02_politicas_rls.sql` | Quién ve qué: terapeuta → sus pacientes; admin → equipo y auditoría; paciente → su ficha, nunca el caso clínico; anónimo → nada. |
| `03_verificacion.sql` | Consultas de solo lectura para después de desplegar. Deben devolver cero filas. |
| `04_prueba_humo.sql` | Se hace pasar por terapeutas y pacientes ficticios y comprueba el aislamiento. Termina en `rollback`. |
| `05_fundamentos_caso.sql` | Migración: versión del caso (bloqueo optimista), auditoría por operación, biblioteca de kernels del caso y preferencias del terapeuta. |
| `06_guardar_cargar_caso.sql` | Migración: `cargar_caso`, `exportar_caso`, `guardar_caso` e `importar_caso`. El único puente entre el JSON v1.0 y las tablas. |
| `07_prueba_caso.sql` | Prueba de ese puente haciéndose pasar por los dos terapeutas: ida y vuelta, conflicto de versión, aislamiento y que guardar no pise las evaluaciones del paciente. 12/12 al 18 sep 2026. |
| `15_perfil_y_permisos.sql` | Migración: `mi_perfil()` (lo que necesita el inicio de sesión de Dafne) y cierra a `anon` las RPC del caso. |
| `16_prueba_cliente_dafne.sql` | Prueba de lo que manda `dafne-nube.js`: caso en blanco, lo que emite `buildCaseJSON()` de un caso nuevo y un caso de versión anterior. |
| `17_prueba_invitaciones_alertas.sql` | Prueba de invitaciones, alertas y aislamiento entre terapeutas (11/11). |
| `18_prueba_enviar_tareas.sql` | Prueba de la pestaña Enviar: guías propias, nodo del ARF, retirar, aislamiento (13/13). |
| `19_avisos_por_correo.sql` | Migración: cola de avisos al paciente (sin contenido), disparadores de tarea y parte firmado, y el cron que llama a la función `avisar-pacientes` (`supabase/functions/`). |
| `20_prueba_avisos.sql` | Prueba de los avisos: la base y la llamada a la función, en simulación. |
| `mapeo.json` | Correspondencia campo por campo, legible por máquina. Fuente única de verdad. |
| `verificar_correspondencia.js` | Comprueba que ningún campo de un caso quede sin destino. |
| `lint_esquema.js` | Consistencia interna de 00+01+02: FK huérfanas, enums sin definir, tablas sin RLS o sin política, funciones `security definer` sin `search_path`. |
| `caso_maximo.json` | Caso sintético que ejercita los campos opcionales. No es un paciente. |

## Cómo desplegar en Supabase

En el **SQL Editor**, pegar y ejecutar cada archivo, en este orden:

1. `00_base.sql`
2. `01_esquema_caso.sql`
3. `02_politicas_rls.sql`
4. `03_verificacion.sql` → debe devolver **cero filas**
5. `04_prueba_humo.sql` → debe terminar con **`PRUEBA DE HUMO: OK`**

## Cómo verificar

```bash
osascript -l JavaScript db/verificar_correspondencia.js ejemplo_sebastian_sesion30.json db/caso_maximo.json
```

Sale con código 1 si algún campo se perdería. Al 20 ago 2026: **456 caminos, 456 con destino**.

Esto responde al mandato del propio PRD — *"verificar campo por campo antes de
dar por terminada la Fase 1"* — de forma automática y repetible, en vez de a mano.

## Qué faltaba en el §5.2

El PRD mapeaba `notas_sesion ← sessionNotes`, que es el **array legacy de
strings** que la app emite solo por compatibilidad. El campo real es `sessions`,
con objetos completos. Además no existían: `historia`, `pbat` (RUMBO), `mapa`,
`compuertas`, `arfVersions` ni `measureLinks`. En conjunto, **el 59% de cada
caso** (81.577 de 137.486 bytes en el caso de Sebastián).

También: el enum `rol` omitía `predisponente`, que sí existe en el código, y
`formulation.objectives` estaba modelado como columna de texto siendo un array
de objetos con id propio.

## Decisiones que conviene revisar

**`historia` va como clave/valor, no como 108 columnas.** El formulario de
historia clínica va a seguir creciendo y añadir un campo no debería requerir una
migración. Mismo patrón que `eemm_notas`, que el PRD ya adoptó. 99 campos son
texto y 9 son listas; una restricción obliga a que cada fila use exactamente uno
de los dos.

**`arfVersions` va como `jsonb`, no normalizado.** Son instantáneas inmutables
del ARF que solo se leen y se comparan; normalizarlas triplicaría el esquema sin
habilitar ninguna consulta útil. Si en algún momento quieres consultar *dentro*
de las versiones (p. ej. "cuándo apareció este nodo"), habría que revisarlo.

**El GPS de sesión va en columnas, no en `jsonb`.** Su utilidad es graficar la
tendencia sesión a sesión, y eso pide columnas.

**Los polos del hexaflex van en tabla aparte.** Doce polos que se grafican por
separado; en `jsonb` serían incómodos de consultar.

## Pendiente

- **Desplegado en `dafne-pruebas`** (Supabase, sa-east-1) el 18 sep 2026:
  verificación con 0 filas y prueba de humo con 23/23 comprobaciones. El
  proyecto `Dafne` (producción) sigue vacío a propósito: ahí no se conecta la
  IA, porque tendrá datos reales de pacientes.
- **Orden de importación**: `nodos` antes que `aristas`, `ciclo_principal` y
  `medida_vinculos`, que los referencian por `(caso_id, id_local)`.
- **`caseProtocols` sigue abierto** en el esquema v1.0 (vacío en el caso real).
  Se guarda como `jsonb` hasta que se defina.
- **`session_summary` y `supervision` ya no se pierden** (resuelto el 18 sep
  2026). Son el formato de **entrada**: el cargador los pliega dentro de la
  sesión analizada, igual que hacía `applyAIResult`, y desde ahí se exportan
  como `sessions[].supervisionNotes`. Por eso viven en `sesion_supervision`
  (por sesión) y no en una tabla de caso: comentan la conducción de una sesión
  concreta. El mapeo los marca como `PLEGADO`.
- **Diario y chat no tienen tablas todavía** (Fases 3 y 4). Por decisión
  clínica son privados del paciente: se guardarán cifrados en su dispositivo y
  el terapeuta solo verá `uso_diario` y `alertas` sin contenido.

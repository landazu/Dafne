# Esquema del caso clínico · Dafne 2.0

Corrige el **§5.2 del PRD v1.1**. Derivado de los datos que la app realmente
produce, no de la lectura del PRD.

| Archivo | Qué es |
|---|---|
| `01_esquema_caso.sql` | El esquema. 24 tablas, 9 enums, RLS activo en todas. |
| `mapeo.json` | Correspondencia campo por campo, legible por máquina. Fuente única de verdad. |
| `verificar_correspondencia.js` | Comprueba que ningún campo de un caso quede sin destino. |
| `lint_esquema.js` | Consistencia interna del SQL: FK huérfanas, enums sin definir y —sobre todo— tablas que se escapen del bloque RLS. |
| `caso_maximo.json` | Caso sintético que ejercita los campos opcionales. No es un paciente. |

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

- **El SQL no se ha ejecutado.** No hay Postgres en esta máquina. Está revisado
  y su consistencia interna verificada (sin FK huérfanas, sin enums sin definir,
  RLS en las 24 tablas), pero hay que correrlo contra Supabase antes de darlo
  por bueno.
- **Depende del §5.1 del PRD**: las tablas `pacientes`, `terapeutas` y el
  catálogo `kernels` deben existir antes.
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
- **Faltan las políticas RLS** (`02_politicas_rls.sql`). Las tablas quedan con
  RLS activo y sin políticas, es decir cerradas por defecto: es el estado seguro
  para desarrollar, pero nada podrá leerlas hasta escribirlas.

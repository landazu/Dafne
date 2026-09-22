-- ════════════════════════════════════════════════════════════════════════════
-- 05 · Cimientos para guardar el caso en la base
-- ════════════════════════════════════════════════════════════════════════════
--
-- Migración. No edita ningún archivo ya aplicado (regla 1 de db/README.md).
-- Prepara el terreno para `guardar_caso` / `cargar_caso`, que van en la 06:
--
--   1. `casos.version` — bloqueo optimista. Guardar sobre una versión vieja se
--      rechaza en vez de pisar. Hace falta porque David edita el mismo caso en
--      la laptop y en el iPad, y porque la app del paciente escribirá
--      evaluaciones del mismo caso.
--   2. `app.registrar_acceso()` — auditoría por OPERACIÓN (abrir / guardar un
--      caso), no por fila. El trigger de `00_base.sql` solo cubre pacientes,
--      asignaciones, invitaciones, consentimientos y alertas: hoy abrir un
--      caso clínico no deja rastro, y el PRD lo exige (§7 S11). Por fila serían
--      cientos de registros por guardado, que es ruido, no auditoría.
--   3. `casos.biblioteca_kernels` — la biblioteca de kernels propia de un caso
--      (`kernelLibrary` del JSON v1.0) no tenía dónde guardarse: la tabla
--      `kernels` de `00_base.sql` no tiene `caso_id`.
--   4. `terapeuta_preferencias` — lo que hoy vive en el `localStorage` de cada
--      computadora y no es dato clínico: los datos del terapeuta para el
--      encabezado del plan impreso y su biblioteca personal de kernels
--      (decisión de David: por terapeuta, no del centro).
-- ════════════════════════════════════════════════════════════════════════════


-- ── 1 · Versión del caso ────────────────────────────────────────────────────

alter table casos add column version integer not null default 1;

comment on column casos.version is
  'Bloqueo optimista. Sube en cada cambio del caso; guardar_caso rechaza una '
  'escritura basada en una versión anterior.';

-- Cualquier escritura sobre `casos` sube la versión y sella la fecha. Las
-- tablas hijas las sube `guardar_caso` explícitamente, para no pagar un
-- trigger por cada una de las cientos de filas de un guardado.
create function app.tocar_caso() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.version := coalesce(old.version, 0) + 1;
  new.actualizado_en := now();
  return new;
end $$;

create trigger tocar_caso before update on casos
  for each row execute function app.tocar_caso();


-- ── 2 · Auditoría por operación ─────────────────────────────────────────────
-- `registro_accesos` no tiene política de INSERT a propósito: solo se escribe
-- desde funciones como esta. Comprueba que quien registra sea de verdad el
-- terapeuta del paciente, para que no sirva de canal para escribir ruido.

create function app.registrar_acceso(
  p_accion text, p_tabla text, p_fila text, p_paciente uuid
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_paciente is not null and not app.soy_terapeuta_de(p_paciente) then
    raise exception 'No autorizado para registrar acceso a ese paciente';
  end if;
  insert into public.registro_accesos (actor, accion, tabla, fila_id, paciente_id)
  values (auth.uid(), p_accion, p_tabla, p_fila, p_paciente);
end $$;

revoke execute on function app.registrar_acceso(text, text, text, uuid) from public, anon;
grant  execute on function app.registrar_acceso(text, text, text, uuid) to authenticated;


-- ── 3 · Biblioteca de kernels propia del caso ───────────────────────────────
-- Se guarda tal cual la emite la app (`kernelLibrary`): es una copia que el
-- terapeuta retoca para ESE caso, no un catálogo consultable.

alter table casos add column biblioteca_kernels jsonb;

comment on column casos.biblioteca_kernels is
  'kernelLibrary del JSON v1.0: biblioteca retocada para este caso. Null = usa '
  'la del catálogo. No se normaliza: es una copia, no un catálogo.';


-- ── 4 · Preferencias del terapeuta ──────────────────────────────────────────
-- Sustituye a las claves no clínicas del localStorage (`dafne_config_v1`,
-- `dafne_global_kernel_library_v1`). Una fila por terapeuta, que solo él ve.

create table terapeuta_preferencias (
  terapeuta_id        uuid primary key references terapeutas(id) on delete cascade,
  config              jsonb not null default '{}'::jsonb,   -- nombre, centro, ciudad, contacto…
  biblioteca_kernels  jsonb,                                -- biblioteca personal (decisión: por terapeuta)
  creado_en           timestamptz not null default now(),
  actualizado_en      timestamptz
);

comment on table terapeuta_preferencias is
  'Ajustes del terapeuta que antes vivían en el localStorage de cada equipo. '
  'No contiene datos de pacientes.';

alter table terapeuta_preferencias enable row level security;
alter table terapeuta_preferencias force row level security;

-- Cada terapeuta, solo su propia fila. Ni colegas ni admin.
create policy preferencias_propias on terapeuta_preferencias for all to authenticated
  using      (terapeuta_id = auth.uid())
  with check (terapeuta_id = auth.uid());

revoke all on terapeuta_preferencias from anon;

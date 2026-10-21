-- ════════════════════════════════════════════════════════════════════════════
-- 19 · Avisos por correo al paciente
-- ════════════════════════════════════════════════════════════════════════════
--
-- Migración. Cuando el terapeuta le envía algo al paciente (una tarea, un resumen
-- de sesión firmado), el paciente recibe un correo DISCRETO que dice solo que hay
-- algo nuevo en Dafne y trae el enlace a la app. Nunca lleva contenido clínico:
-- cualquiera puede leer una bandeja de entrada.
--
-- Cómo funciona:
--   1. Un trigger anota en `avisos` que hay algo pendiente de avisar (sin contenido).
--   2. Cada 10 minutos, pg_cron llama a la Edge Function `avisar-pacientes`
--      (supabase/functions/avisar-pacientes) SOLO si hay avisos pendientes.
--   3. La función junta lo pendiente por paciente, respeta el consentimiento y el
--      máximo de un correo cada 6 horas, y envía con Resend. Sin clave de Resend
--      solo simula: dice qué enviaría, sin enviar.
--
-- La función no tiene sesión de usuario: se identifica con un secreto compartido que
-- vive en la bóveda (vault) de esta misma base. Esta migración lo crea. Falta, por
-- proyecto y a mano (no es secreto, pero cambia entre pruebas y producción):
--     select vault.create_secret('https://<ref>.supabase.co/functions/v1/avisar-pacientes', 'avisos_url');
-- Mientras `avisos_url` no exista, el cron no llama a nada.
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists pg_net  with schema extensions;
create extension if not exists pg_cron;

-- El paciente puede pedir no recibir correos de aviso (la pantalla para
-- cambiarlo vendrá en la app del paciente; mientras tanto lo cambia el equipo).
alter table pacientes add column avisos_correo boolean not null default true;
comment on column pacientes.avisos_correo is
  'false = no se le escriben avisos por correo. Los avisos nunca llevan contenido clínico.';

create type tipo_aviso   as enum ('tarea', 'parte', 'evaluacion');
create type estado_aviso as enum ('pendiente', 'enviado', 'omitido', 'error');

-- Cola y bitácora. Sin contenido: solo qué tipo de cosa hay y cuándo.
create table avisos (
  id           uuid primary key default gen_random_uuid(),
  paciente_id  uuid not null references pacientes(id) on delete cascade,
  tipo         tipo_aviso not null,
  estado       estado_aviso not null default 'pendiente',
  creado_en    timestamptz not null default now(),
  enviado_en   timestamptz,
  intentos     smallint not null default 0,
  detalle      text            -- motivo de omitido/error; nunca contenido clínico ni el correo
);
create index on avisos (paciente_id, estado);
create index on avisos (estado, creado_en);

alter table avisos enable row level security;
alter table avisos force row level security;
-- El terapeuta ve si su paciente fue avisado. Escribe solo la función con rol de servicio.
create policy avisos_terapeuta_leer on avisos for select to authenticated
  using (app.soy_terapeuta_de(paciente_id));
revoke all on avisos from anon, authenticated;
grant select on avisos to authenticated;


-- ── Disparadores ────────────────────────────────────────────────────────────
-- Si ya hay un aviso pendiente del mismo tipo para el paciente, no se duplica.

create function app.anotar_aviso(p_paciente uuid, p_tipo public.tipo_aviso) returns void
language sql security definer set search_path = '' as $$
  insert into public.avisos (paciente_id, tipo)
  select p_paciente, p_tipo
  where not exists (select 1 from public.avisos
                     where paciente_id = p_paciente and tipo = p_tipo and estado = 'pendiente');
$$;
revoke execute on function app.anotar_aviso(uuid, public.tipo_aviso) from public, anon, authenticated;

create function app.avisar_tarea() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform app.anotar_aviso(new.paciente_id, 'tarea');
  return new;
end $$;
revoke execute on function app.avisar_tarea() from public, anon, authenticated;
create trigger avisar_tarea after insert on tareas
  for each row execute function app.avisar_tarea();

-- Un parte de sesión avisa cuando se FIRMA (antes es un borrador que el paciente no ve).
create function app.avisar_parte() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_paciente uuid;
begin
  if new.estado = 'firmado' and (tg_op = 'INSERT' or old.estado is distinct from 'firmado') then
    select c.paciente_id into v_paciente
      from public.sesiones s join public.casos c on c.id = s.caso_id where s.id = new.sesion_id;
    if v_paciente is not null then perform app.anotar_aviso(v_paciente, 'parte'); end if;
  end if;
  return new;
end $$;
revoke execute on function app.avisar_parte() from public, anon, authenticated;
create trigger avisar_parte after insert or update on partes_sesion
  for each row execute function app.avisar_parte();


-- ── Secreto compartido con la Edge Function ─────────────────────────────────

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'avisos_secreto') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'avisos_secreto');
  end if;
end $$;

-- La función (con la clave de servicio) pregunta si el secreto que recibió es el bueno.
create function public.verificar_secreto_avisos(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select decrypted_secret = p from vault.decrypted_secrets where name = 'avisos_secreto'), false);
$$;
revoke execute on function public.verificar_secreto_avisos(text) from public, anon, authenticated;
grant  execute on function public.verificar_secreto_avisos(text) to service_role;


-- ── Cron: cada 10 minutos, solo si hay algo pendiente y hay a quién llamar ──

select cron.unschedule('avisar-pacientes') where exists (select 1 from cron.job where jobname = 'avisar-pacientes');
select cron.schedule('avisar-pacientes', '*/10 * * * *', $cron$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_url'),
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'x-secreto', (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_secreto')),
    body    := '{}'::jsonb,
    timeout_milliseconds := 20000)
  where exists (select 1 from vault.decrypted_secrets where name = 'avisos_url')
    and exists (select 1 from public.avisos where estado = 'pendiente');
$cron$);

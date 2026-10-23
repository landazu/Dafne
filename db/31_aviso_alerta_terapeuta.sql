-- ════════════════════════════════════════════════════════════════════════════
-- 31 · Aviso inmediato por correo al terapeuta cuando entra una alerta de riesgo
-- ════════════════════════════════════════════════════════════════════════════
--
-- Migración. Hasta aquí una alerta (db/00, `alertas`) solo se veía si el terapeuta
-- abría Dafne, y la app del paciente le dice que "no es una respuesta inmediata".
-- Ahora, al entrar una alerta, cada terapeuta activo que atiende al paciente
-- recibe un correo AL MOMENTO (sin esperar el lote de 6 horas de db/19):
--
--   1. Un trigger anota una fila en `avisos_alerta` por terapeuta y pide en
--      seguida a la función `avisar-pacientes` que procese (pg_net, después del
--      commit). Si esa llamada falla, el cron de 10 minutos de db/19 la recoge.
--   2. La función manda UN correo por terapeuta: dice que hay una alerta de riesgo
--      sin revisar y trae el enlace a Dafne. NO lleva el nombre del paciente, ni lo
--      que escribió, ni el nivel: una bandeja de correo no es un lugar seguro.
--
-- No hay forma de apagar este aviso: es seguridad clínica, no una preferencia.
-- ════════════════════════════════════════════════════════════════════════════

create table avisos_alerta (
  id            uuid primary key default gen_random_uuid(),
  alerta_id     uuid not null references alertas(id) on delete cascade,
  terapeuta_id  uuid not null references terapeutas(id) on delete cascade,
  estado        estado_aviso not null default 'pendiente',
  creado_en     timestamptz not null default now(),
  enviado_en    timestamptz,
  intentos      smallint not null default 0,
  detalle       text,          -- motivo de omitido/error; nunca contenido ni el correo
  unique (alerta_id, terapeuta_id)
);
create index on avisos_alerta (estado, creado_en);
create index on avisos_alerta (terapeuta_id);

alter table avisos_alerta enable row level security;
alter table avisos_alerta force row level security;
-- Cada terapeuta ve si SU aviso salió. Escribe solo la función con rol de servicio.
create policy avisos_alerta_propios on avisos_alerta for select to authenticated
  using (terapeuta_id = (select auth.uid()));
revoke all on avisos_alerta from anon, authenticated;
grant select on avisos_alerta to authenticated;

create function app.avisar_alerta() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.avisos_alerta (alerta_id, terapeuta_id)
  select new.id, tp.terapeuta_id
    from public.terapeuta_paciente tp
    join public.terapeutas t on t.id = tp.terapeuta_id
   where tp.paciente_id = new.paciente_id and tp.hasta is null and t.activo
  on conflict do nothing;

  -- Aviso en seguida, no a los 10 minutos. Va después del commit; si falla, no
  -- debe impedir que la alerta se registre.
  begin
    if exists (select 1 from vault.decrypted_secrets where name = 'avisos_url') then
      perform net.http_post(
        url     := (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_url'),
        headers := jsonb_build_object('Content-Type', 'application/json',
                     'x-secreto', (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_secreto')),
        body    := '{}'::jsonb,
        timeout_milliseconds := 20000);
    end if;
  exception when others then
    null;
  end;
  return new;
end $$;
revoke execute on function app.avisar_alerta() from public, anon, authenticated;

create trigger avisar_alerta after insert on alertas
  for each row execute function app.avisar_alerta();

-- El cron de db/19 también debe despertar la función cuando hay avisos de alerta pendientes.
select cron.unschedule('avisar-pacientes') where exists (select 1 from cron.job where jobname = 'avisar-pacientes');
select cron.schedule('avisar-pacientes', '*/10 * * * *', $cron$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_url'),
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'x-secreto', (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_secreto')),
    body    := '{}'::jsonb,
    timeout_milliseconds := 20000)
  where exists (select 1 from vault.decrypted_secrets where name = 'avisos_url')
    and (exists (select 1 from public.avisos where estado = 'pendiente')
         or exists (select 1 from public.avisos_alerta where estado = 'pendiente'));
$cron$);

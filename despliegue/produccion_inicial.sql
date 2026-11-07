-- ════════════════════════════════════════════════════════════════════════════
-- Datos iniciales de PRODUCCIÓN (proyecto Supabase "Dafne")
-- ════════════════════════════════════════════════════════════════════════════
-- Se corre UNA sola vez, en Supabase → proyecto Dafne → SQL Editor, DESPUÉS de:
--   1. subir las migraciones (supabase db push), y
--   2. crear tu usuario en Authentication → Users → Add user → Create new user
--      (tu correo, una contraseña larga y "Auto Confirm User" marcado).
--
-- Hace tres cosas:
--   · crea la organización EJE,
--   · te registra como terapeuta ADMIN (sin firma: la firmas al entrar a Dafne),
--   · guarda en la bóveda la dirección de la función que manda los avisos por
--     correo (sin ella, los avisos se quedan en cola y no salen).
-- Si algo ya existe, se detiene sin tocar nada.
-- ════════════════════════════════════════════════════════════════════════════

do $$
declare
  v_correo constant text := 'davidlandazuri@gmail.com';
  v_nombre constant text := 'David Landázuri';
  v_url    constant text := 'https://dsjosfhznqrjgbcfidtd.supabase.co/functions/v1/avisar-pacientes';
  v_uid uuid; v_org uuid; r text;
begin
  select id into v_uid from auth.users where lower(email) = lower(v_correo);
  if v_uid is null then
    raise exception 'No existe el usuario %. Créalo primero en Authentication → Users.', v_correo;
  end if;
  if exists (select 1 from public.organizaciones) then
    raise exception 'Ya hay una organización: estos datos iniciales ya se cargaron.';
  end if;

  insert into public.organizaciones (nombre) values ('EJE') returning id into v_org;
  r := public.registrar_terapeuta(v_uid, v_correo, v_nombre, 'admin', 'dafne', v_org);

  if not exists (select 1 from vault.secrets where name = 'avisos_url') then
    perform vault.create_secret(v_url, 'avisos_url');
  end if;

  raise notice 'Listo: organización EJE y % como admin (%).', v_correo, r;
end $$;

-- Comprobación: debe mostrar una fila (tú, admin, activo, sin firma todavía) y
-- los tres secretos de la bóveda.
select t.nombre, t.correo, t.rol, t.activo,
       t.confidencialidad_firmada_en is not null as firmado, o.nombre as organizacion,
       (select string_agg(name, ', ' order by name) from vault.secrets) as secretos_boveda
  from public.terapeutas t join public.organizaciones o on o.id = t.organizacion_id;

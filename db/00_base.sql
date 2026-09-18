-- ════════════════════════════════════════════════════════════════════════════
-- Dafne 2.0 · Base: equipo, pacientes y app del paciente   (Fase 0)
-- ════════════════════════════════════════════════════════════════════════════
--
-- Se ejecuta ANTES de 01_esquema_caso.sql, que referencia pacientes,
-- terapeutas y kernels. Orden completo:
--   00_base.sql → 01_esquema_caso.sql → 02_politicas_rls.sql → 03_verificacion.sql
--
-- Pensado para Supabase: usa auth.users y auth.uid(), y pgcrypto vive en el
-- esquema `extensions`.
--
-- MARCO LEGAL · LOPDP Ecuador (RO Supl. 459, 26-may-2021) y su Reglamento
-- (DE 904, 2023). Lo que este archivo materializa:
--   · art. 8   consentimiento revocable, tan fácil de retirar como de dar
--              → consentimientos + revocar_consentimiento()
--   · art. 21  desde los 15 años el adolescente consiente por sí mismo;
--              antes, su representante → pacientes.menor_de_15
--   · art. 30 y Reglamento: seudonimizar los datos de salud siempre que sea
--              posible → pacientes.seudonimo, lo único que verá la IA
--   · art. 47  responsabilidad demostrada → registro_accesos
--   · art. 47.10 contratos de confidencialidad con el personal
--              → terapeutas.confidencialidad_firmada_en
--
-- PRIVACIDAD DEL DIARIO Y DEL CHAT (decisión clínica, 18-sep-2026): son del
-- paciente y el terapeuta no los lee. Aquí solo existen sus huellas no
-- clínicas: uso_diario (cuánto se usa) y alertas SIN contenido.
-- ════════════════════════════════════════════════════════════════════════════

create schema if not exists app;

-- ── Enums ──────────────────────────────────────────────────────────────────

create type rol_equipo as enum ('terapeuta','admin');

-- Cada módulo se consiente por separado: el paciente puede aceptar
-- evaluaciones y rechazar el chat con IA.
create type modulo_app as enum ('evaluaciones','tareas','diario','chat');

create type origen_alerta as enum ('evaluacion','diario','chat');
create type estado_alerta as enum ('nueva','vista','atendida');
create type otorgante     as enum ('titular','representante');


-- ════════════════════════════════════════════════════════════════════════════
-- 1 · EQUIPO
-- ════════════════════════════════════════════════════════════════════════════

-- EJE como institución es el RESPONSABLE del tratamiento (art. 4 LOPDP).
create table organizaciones (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null,
  creado_en  timestamptz not null default now()
);

-- Un terapeuta ES un usuario de Supabase Auth: mismo id.
create table terapeutas (
  id               uuid primary key references auth.users(id) on delete cascade,
  organizacion_id  uuid not null references organizaciones(id),
  nombre           text not null,
  correo           text not null,
  rol              rol_equipo not null default 'terapeuta',
  activo           boolean not null default true,
  -- Sin contrato de confidencialidad firmado no se le asignan pacientes
  -- (infracción grave del responsable si falta, art. 68).
  confidencialidad_firmada_en timestamptz,
  creado_en        timestamptz not null default now()
);

-- Catálogo de kernels terapéuticos (lo referencia nodo_kernels).
create table kernels (
  id           uuid primary key default gen_random_uuid(),
  nombre       text not null unique,
  descripcion  text,
  creado_en    timestamptz not null default now()
);


-- ════════════════════════════════════════════════════════════════════════════
-- 2 · PACIENTES
-- ════════════════════════════════════════════════════════════════════════════

create table pacientes (
  id               uuid primary key default gen_random_uuid(),
  organizacion_id  uuid not null references organizaciones(id),
  -- null hasta que el paciente canjea su invitación
  usuario_id       uuid unique references auth.users(id) on delete set null,
  -- Lo que ve la IA. Nunca nombre ni cédula (seudonimización, art. 30).
  seudonimo        text not null,
  -- Lo que ve el terapeuta en Dafne.
  nombre_visible   text not null,
  menor_de_15      boolean not null default false,
  representante    text,          -- nombre del representante legal, si aplica
  activo           boolean not null default true,
  creado_en        timestamptz not null default now(),
  check (not menor_de_15 or representante is not null)
);

-- Varios terapeutas pueden atender a un paciente (coterapia, supervisión).
-- `hasta` cierra la relación sin borrar la historia de quién tuvo acceso.
create table terapeuta_paciente (
  terapeuta_id  uuid not null references terapeutas(id) on delete cascade,
  paciente_id   uuid not null references pacientes(id) on delete cascade,
  principal     boolean not null default true,
  desde         timestamptz not null default now(),
  hasta         timestamptz,
  primary key (terapeuta_id, paciente_id)
);


-- ════════════════════════════════════════════════════════════════════════════
-- 3 · APP DEL PACIENTE
-- ════════════════════════════════════════════════════════════════════════════

-- El enlace que el terapeuta entrega. Solo se guarda el HASH del token: ni
-- quien lea la base de datos puede reconstruir un enlace válido.
create table invitaciones (
  id           uuid primary key default gen_random_uuid(),
  paciente_id  uuid not null references pacientes(id) on delete cascade,
  token_hash   bytea not null unique,
  creada_por   uuid not null references terapeutas(id),
  creada_en    timestamptz not null default now(),
  expira_en    timestamptz not null default now() + interval '7 days',
  usada_en     timestamptz
);

-- Una fila por cada vez que se otorga. Revocar no borra: fecha la revocación,
-- porque el tratamiento anterior fue lícito (art. 8) y hay que poder probarlo.
create table consentimientos (
  id             uuid primary key default gen_random_uuid(),
  paciente_id    uuid not null references pacientes(id) on delete cascade,
  modulo         modulo_app not null,
  version_texto  text not null,     -- versión del texto que se mostró
  texto_sha256   text not null,     -- huella de ese texto exacto
  otorgado_por   otorgante not null,
  otorgado_en    timestamptz not null default now(),
  revocado_en    timestamptz
);
create unique index consentimiento_vigente
  on consentimientos (paciente_id, modulo) where revocado_en is null;

-- Alertas de riesgo. Si nacen del diario o del chat NO llevan contenido: el
-- terapeuta sabe que hubo una señal y cuándo, no qué se escribió.
create table alertas (
  id            uuid primary key default gen_random_uuid(),
  paciente_id   uuid not null references pacientes(id) on delete cascade,
  origen        origen_alerta not null,
  nivel         smallint not null check (nivel between 1 and 3),
  detalle       text,
  creada_en     timestamptz not null default now(),
  estado        estado_alerta not null default 'nueva',
  atendida_por  uuid references terapeutas(id),
  atendida_en   timestamptz,
  check (origen = 'evaluacion' or detalle is null)
);

-- Estadísticas de uso: lo único del diario y del chat que el terapeuta ve.
create table uso_diario (
  paciente_id  uuid not null references pacientes(id) on delete cascade,
  fecha        date not null,
  modulo       modulo_app not null,
  eventos      integer not null default 0 check (eventos >= 0),
  minutos      integer not null default 0 check (minutos >= 0),
  primary key (paciente_id, fecha, modulo)
);

-- Rastro de auditoría (art. 47). Solo se escribe por trigger; nadie lo edita.
create table registro_accesos (
  id           bigint generated always as identity primary key,
  actor        uuid,              -- auth.uid() de quien actuó
  accion       text not null,     -- INSERT / UPDATE / DELETE / rpc
  tabla        text not null,
  fila_id      text,
  paciente_id  uuid,
  en           timestamptz not null default now()
);


-- ════════════════════════════════════════════════════════════════════════════
-- 4 · FUNCIONES AUXILIARES DE ACCESO
-- ════════════════════════════════════════════════════════════════════════════
-- security definer: consultan tablas protegidas sin volver a pasar por RLS
-- (evita recursión en las políticas). search_path vacío para que nadie pueda
-- suplantar una tabla con otra de su propio esquema.

create function app.soy_terapeuta_de(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.terapeuta_paciente tp
    join public.terapeutas t on t.id = tp.terapeuta_id
    where tp.terapeuta_id = auth.uid()
      and tp.paciente_id  = p
      and tp.hasta is null
      and t.activo
  );
$$;

create function app.mi_organizacion() returns uuid
language sql stable security definer set search_path = '' as $$
  select organizacion_id from public.terapeutas where id = auth.uid() and activo;
$$;

create function app.soy_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.terapeutas
                 where id = auth.uid() and activo and rol = 'admin');
$$;

create function app.mi_paciente_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.pacientes where usuario_id = auth.uid() and activo;
$$;

grant usage on schema app to authenticated;


-- ════════════════════════════════════════════════════════════════════════════
-- 5 · OPERACIONES (RPC)
-- ════════════════════════════════════════════════════════════════════════════
-- Las acciones con reglas de negocio van por función, no por INSERT directo:
-- así la regla no depende de que el cliente se porte bien.

-- Alta de paciente + asignación al terapeuta que lo crea, en un solo paso.
create function public.crear_paciente(
  p_nombre_visible text, p_seudonimo text,
  p_menor_de_15 boolean default false, p_representante text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_id uuid;
begin
  select organizacion_id into v_org from public.terapeutas
   where id = auth.uid() and activo and confidencialidad_firmada_en is not null;
  if v_org is null then
    raise exception 'Solo un terapeuta activo con contrato de confidencialidad firmado puede crear pacientes';
  end if;
  insert into public.pacientes (organizacion_id, nombre_visible, seudonimo, menor_de_15, representante)
       values (v_org, p_nombre_visible, p_seudonimo, p_menor_de_15, p_representante)
    returning id into v_id;
  insert into public.terapeuta_paciente (terapeuta_id, paciente_id) values (auth.uid(), v_id);
  return v_id;
end $$;

-- Devuelve el token EN CLARO una sola vez; la base solo guarda su hash.
-- Crear una invitación nueva anula las pendientes del mismo paciente.
create function public.crear_invitacion(p_paciente uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  if not app.soy_terapeuta_de(p_paciente) then
    raise exception 'No eres terapeuta de este paciente';
  end if;
  if exists (select 1 from public.pacientes where id = p_paciente and usuario_id is not null) then
    raise exception 'Este paciente ya activó su cuenta';
  end if;
  update public.invitaciones set expira_en = now()
   where paciente_id = p_paciente and usada_en is null and expira_en > now();
  v_token := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  insert into public.invitaciones (paciente_id, token_hash, creada_por)
       values (p_paciente, extensions.digest(v_token, 'sha256'), auth.uid());
  return v_token;
end $$;

-- El paciente, ya autenticado con su correo, vincula su cuenta al paciente.
create function public.canjear_invitacion(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_inv public.invitaciones%rowtype;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  if exists (select 1 from public.terapeutas where id = auth.uid()) then
    raise exception 'Una cuenta de terapeuta no puede ser cuenta de paciente';
  end if;
  select * into v_inv from public.invitaciones
   where token_hash = extensions.digest(p_token, 'sha256')
     and usada_en is null and expira_en > now()
   for update;
  if not found then raise exception 'Invitación inválida o vencida'; end if;
  update public.pacientes set usuario_id = auth.uid()
   where id = v_inv.paciente_id and usuario_id is null;
  if not found then raise exception 'Este paciente ya tiene una cuenta vinculada'; end if;
  update public.invitaciones set usada_en = now() where id = v_inv.id;
  return v_inv.paciente_id;
end $$;

create function public.otorgar_consentimiento(
  p_modulo modulo_app, p_version text, p_sha256 text, p_por otorgante
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_p uuid := app.mi_paciente_id(); v_menor boolean;
begin
  if v_p is null then raise exception 'Solo el paciente puede consentir'; end if;
  select menor_de_15 into v_menor from public.pacientes where id = v_p;
  if v_menor and p_por <> 'representante' then
    raise exception 'Para menores de 15 años consiente el representante legal (art. 21 LOPDP)';
  end if;
  insert into public.consentimientos (paciente_id, modulo, version_texto, texto_sha256, otorgado_por)
       values (v_p, p_modulo, p_version, p_sha256, p_por)
  on conflict (paciente_id, modulo) where revocado_en is null do nothing;
end $$;

create function public.revocar_consentimiento(p_modulo modulo_app) returns void
language sql security definer set search_path = '' as $$
  update public.consentimientos set revocado_en = now()
   where paciente_id = app.mi_paciente_id() and modulo = p_modulo and revocado_en is null;
$$;

-- Diario y chat: se registra QUE hubo una señal, nunca el texto.
create function public.registrar_alerta_privada(p_origen origen_alerta, p_nivel smallint)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_p uuid := app.mi_paciente_id();
begin
  if v_p is null then raise exception 'Solo el paciente puede registrar esta alerta'; end if;
  if p_origen = 'evaluacion' then
    raise exception 'Las alertas de evaluaciones las genera la propia evaluación';
  end if;
  insert into public.alertas (paciente_id, origen, nivel) values (v_p, p_origen, p_nivel);
end $$;

create function public.atender_alerta(p_alerta uuid, p_estado estado_alerta) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.alertas
     set estado = p_estado,
         atendida_por = case when p_estado = 'atendida' then auth.uid() end,
         atendida_en  = case when p_estado = 'atendida' then now() end
   where id = p_alerta and app.soy_terapeuta_de(paciente_id);
  if not found then raise exception 'Alerta inexistente o de un paciente que no es tuyo'; end if;
end $$;

create function public.sumar_uso(p_modulo modulo_app, p_eventos integer, p_minutos integer)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_p uuid := app.mi_paciente_id();
begin
  if v_p is null then raise exception 'Solo el paciente registra su uso'; end if;
  insert into public.uso_diario (paciente_id, fecha, modulo, eventos, minutos)
       values (v_p, (now() at time zone 'America/Guayaquil')::date, p_modulo,
               greatest(p_eventos, 0), greatest(p_minutos, 0))
  on conflict (paciente_id, fecha, modulo) do update
     set eventos = public.uso_diario.eventos + excluded.eventos,
         minutos = public.uso_diario.minutos + excluded.minutos;
end $$;

revoke execute on all functions in schema public from anon, public;
grant  execute on all functions in schema public to authenticated;


-- ════════════════════════════════════════════════════════════════════════════
-- 6 · AUDITORÍA
-- ════════════════════════════════════════════════════════════════════════════

create function app.auditar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare fila jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.registro_accesos (actor, accion, tabla, fila_id, paciente_id)
  values (auth.uid(), tg_op, tg_table_name,
          coalesce(fila->>'id', fila->>'paciente_id'),
          case when tg_table_name = 'pacientes' then (fila->>'id')::uuid
               else (fila->>'paciente_id')::uuid end);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'pacientes','terapeuta_paciente','invitaciones','consentimientos','alertas'
  ] loop
    execute format('create trigger auditar after insert or update or delete on %I
                    for each row execute function app.auditar()', t);
  end loop;
end $$;

-- Las funciones nacen ejecutables por PUBLIC (incluye anon). Se cierra aquí,
-- ya definidas todas, y se abre solo a usuarios autenticados.
revoke execute on all functions in schema app from public, anon;
grant  execute on all functions in schema app to authenticated;


-- ════════════════════════════════════════════════════════════════════════════
-- 7 · ÍNDICES
-- ════════════════════════════════════════════════════════════════════════════

create index on terapeuta_paciente (paciente_id);
create index on invitaciones (paciente_id);
create index on alertas (paciente_id, estado);
create index on registro_accesos (paciente_id, en);
create index on terapeutas (organizacion_id);
create index on pacientes (organizacion_id);
create index on invitaciones (creada_por);
create index on alertas (atendida_por);


-- ════════════════════════════════════════════════════════════════════════════
-- 8 · RLS · activo en todo, sin excepciones
-- ════════════════════════════════════════════════════════════════════════════
-- Aquí NO se usa `force`: las funciones auxiliares (security definer) leen
-- estas tablas y deben poder hacerlo. Los usuarios de la app nunca son dueños
-- de las tablas, así que RLS les aplica igual.

do $$
declare t text;
begin
  foreach t in array array[
    'organizaciones','terapeutas','kernels','pacientes','terapeuta_paciente',
    'invitaciones','consentimientos','alertas','uso_diario','registro_accesos'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon', t);
  end loop;
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- 11 · Diario del paciente, cifrado de extremo a extremo   (app del paciente)
-- ════════════════════════════════════════════════════════════════════════════
--
-- El diario es del paciente y nadie más lo lee: ni su terapeuta, ni el admin,
-- ni EJE. Para que eso sea verdad y no solo una política, el texto se cifra en
-- el teléfono (AES-GCM, Web Crypto) con una clave que sale de un código que
-- solo tiene el paciente. La base guarda texto cifrado, el tipo de diario y la
-- fecha. Nada más.
--
--   · diario_claves: un "verificador" por paciente (un valor conocido, cifrado
--     con su clave) para comprobar, al cambiar de teléfono, que el código que
--     escribe es el correcto. No sirve para descifrar nada.
--   · diario_entradas: las entradas cifradas. No se editan: se escriben o se
--     borran (derecho de eliminación, art. 15 LOPDP).
--
-- Si el paciente pierde el código, sus entradas no se pueden recuperar. Lo
-- dice el consentimiento y lo repite la app al crear el código.
--
-- El terapeuta NO tiene ninguna política aquí. Lo que ve del diario sale por
-- otras vías: uso_diario (cuánto se usa) y alertas sin contenido.
-- ════════════════════════════════════════════════════════════════════════════

create type tipo_diario as enum ('abierto', 'tcc', 'cft', 'eft');

-- ¿El paciente que llama tiene vigente el consentimiento de este módulo?
create function app.consiento(p_modulo modulo_app) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.consentimientos
                 where paciente_id = app.mi_paciente_id()
                   and modulo = p_modulo and revocado_en is null);
$$;
revoke execute on function app.consiento(modulo_app) from public, anon;
grant  execute on function app.consiento(modulo_app) to authenticated;

create table diario_claves (
  paciente_id  uuid primary key references pacientes(id) on delete cascade,
  verificador  text not null check (length(verificador) between 16 and 512),
  iv           text not null check (length(iv) between 8 and 64),
  creado_en    timestamptz not null default now()
);

create table diario_entradas (
  id           uuid primary key default gen_random_uuid(),
  paciente_id  uuid not null references pacientes(id) on delete cascade,
  tipo         tipo_diario not null,
  cifrado      text not null check (length(cifrado) between 16 and 400000),
  iv           text not null check (length(iv) between 8 and 64),
  creado_en    timestamptz not null default now()
);
create index on diario_entradas (paciente_id, creado_en desc);

alter table diario_claves enable row level security;
alter table diario_entradas enable row level security;
revoke all on diario_claves, diario_entradas from anon;
revoke update on diario_claves, diario_entradas from authenticated;

-- Leer y borrar lo propio siempre, aunque haya retirado el consentimiento
-- (derecho de acceso y de eliminación). Escribir, solo con consentimiento.
create policy diario_claves_propias on diario_claves for select to authenticated
  using (paciente_id = app.mi_paciente_id());
create policy diario_claves_crear on diario_claves for insert to authenticated
  with check (paciente_id = app.mi_paciente_id() and app.consiento('diario'));
create policy diario_claves_borrar on diario_claves for delete to authenticated
  using (paciente_id = app.mi_paciente_id());

create policy diario_entradas_propias on diario_entradas for select to authenticated
  using (paciente_id = app.mi_paciente_id());
create policy diario_entradas_crear on diario_entradas for insert to authenticated
  with check (paciente_id = app.mi_paciente_id() and app.consiento('diario'));
create policy diario_entradas_borrar on diario_entradas for delete to authenticated
  using (paciente_id = app.mi_paciente_id());

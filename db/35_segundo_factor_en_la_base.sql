-- ════════════════════════════════════════════════════════════════════════════
-- 35 · El segundo factor lo exige la base (aal2) para todo lo del terapeuta
-- ════════════════════════════════════════════════════════════════════════════
--
-- Migración. Hasta aquí el código de 6 dígitos lo exigían la pantalla de Dafne,
-- la Edge Function `ia-claude` y unas pocas funciones (firmar, equipo). La base
-- no: con solo la contraseña, alguien que hablara directo a la API recibía los
-- pacientes y los casos del terapeuta. Desde aquí, sin una sesión completa
-- (`aal2` en el token) un terapeuta no ve ni escribe NADA clínico.
--
-- Cómo: la exigencia vive en las tres funciones que usan todas las políticas
-- (`soy_terapeuta_de`, `mi_organizacion`, `soy_admin`) y en lo poco que comparaba
-- directo con auth.uid(): cuatro políticas y `crear_paciente`.
--
-- Lo que sigue funcionando con solo la contraseña (aal1), a propósito:
--   · `mi_perfil()`: Dafne la necesita ANTES de pedir el código, para saber si la
--     cuenta es de terapeuta. Devuelve solo la fila propia (nombre, correo, rol).
--   · Todo lo del PACIENTE: su app entra sin segundo factor y nada de esto lo toca
--     (sus reglas usan `mi_paciente_id()`, que no cambia).
--
-- Prueba: db/36_prueba_segundo_factor.sql. Las pruebas anteriores que se hacen
-- pasar por un terapeuta llevan ahora 'aal':'aal2' en el token.
-- ════════════════════════════════════════════════════════════════════════════

-- ── La pieza común ──────────────────────────────────────────────────────────
create or replace function app.sesion_completa()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

comment on function app.sesion_completa() is
  'true si el token trae aal2 (contraseña + código de 6 dígitos). Lo exige todo lo del terapeuta.';

-- ── Las tres funciones que usan las políticas ───────────────────────────────
create or replace function app.soy_terapeuta_de(p uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select app.sesion_completa() and exists (
    select 1
    from public.terapeuta_paciente tp
    join public.terapeutas t on t.id = tp.terapeuta_id
    where tp.terapeuta_id = auth.uid()
      and tp.paciente_id  = p
      and tp.hasta is null
      and t.activo
  );
$$;

create or replace function app.mi_organizacion()
returns uuid
language sql
stable security definer
set search_path = ''
as $$
  select organizacion_id from public.terapeutas
   where id = auth.uid() and activo and app.sesion_completa();
$$;

create or replace function app.soy_admin()
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select app.sesion_completa() and exists (
    select 1 from public.terapeutas
     where id = auth.uid() and activo and rol = 'admin');
$$;

-- ── Políticas que comparaban directo con auth.uid() ─────────────────────────
alter policy asignaciones_propias on public.terapeuta_paciente
  using ((terapeuta_id = (select auth.uid()) and app.sesion_completa())
         or app.soy_terapeuta_de(paciente_id));

alter policy preferencias_propias on public.terapeuta_preferencias
  using      (terapeuta_id = (select auth.uid()) and app.sesion_completa())
  with check (terapeuta_id = (select auth.uid()) and app.sesion_completa());

alter policy avisos_alerta_propios on public.avisos_alerta
  using (terapeuta_id = (select auth.uid()) and app.sesion_completa());

alter policy material_kernels_escritura on public.material_kernels
  using (exists (select 1 from public.materiales m
                  where m.id = material_kernels.material_id
                    and ((m.creado_por = (select auth.uid()) and app.sesion_completa())
                         or (m.creado_por is null and app.soy_admin()))))
  with check (exists (select 1 from public.materiales m
                  where m.id = material_kernels.material_id
                    and ((m.creado_por = (select auth.uid()) and app.sesion_completa())
                         or (m.creado_por is null and app.soy_admin()))));

-- ── crear_paciente leía la tabla terapeutas por su cuenta ───────────────────
create or replace function public.crear_paciente(
  p_nombre_visible text, p_seudonimo text,
  p_menor_de_15 boolean default false, p_representante text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_org uuid; v_id uuid;
begin
  if not app.sesion_completa() then
    raise exception 'Para crear pacientes entra con tu código de 6 dígitos' using errcode = '42501';
  end if;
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

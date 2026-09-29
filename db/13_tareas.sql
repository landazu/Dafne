-- ════════════════════════════════════════════════════════════════════════════
-- 13 · Tareas entre sesiones y acuerdos marcados   (app del paciente)
-- ════════════════════════════════════════════════════════════════════════════
--
-- Migración. Cumple la etapa 6 de PLAN_DAFNE_SUPABASE.md. Según el contrato,
-- estas tablas las iba a crear la sesión de Dafne-terapeuta; David decidió el
-- 25 sep que las escriba la sesión del paciente porque la otra no había
-- empezado. Dafne-terapeuta las adopta: le falta la pantalla para asignar.
--
-- MATERIALES: el catálogo de hojas, lecturas y registros. Cada material trae
-- sus preguntas en `campos` (jsonb), con el mismo formato de pasos que el
-- diario (paciente/formulario.js). Catálogo EJE: creado_por nulo, lo edita el
-- admin. Material propio: lo edita su terapeuta. El paciente no lee la tabla:
-- ve solo lo que le asignaron, con mis_tareas().
--
-- TAREAS: la asignación. La escribe el terapeuta. Estados:
--     pendiente → entregada → revisada          (u omitida, si el terapeuta la retira)
--   Diferencia con el plan: no hay estado "en_curso". Que el paciente empezó
--   una tarea es parte de su borrador, y el borrador no lo ve el terapeuta.
--
-- TAREA_RESPUESTAS: lo que escribe el paciente, una fila por tarea. El
-- terapeuta la lee solo cuando está entregada. Se escribe con guardar_tarea();
-- entregada, queda congelada.
--
-- ACUERDOS_HECHOS: el paciente marca como hecho un acuerdo de su parte de
-- sesión. Decisión de David (25 sep): lo ve solo el paciente. El terapeuta no
-- tiene ninguna política sobre esta tabla.
-- ════════════════════════════════════════════════════════════════════════════

create type tipo_material as enum ('hoja', 'lectura', 'registro');
create type estado_tarea  as enum ('pendiente', 'entregada', 'revisada', 'omitida');

create table materiales (
  id              uuid primary key default gen_random_uuid(),
  clave           text unique check (clave ~ '^[a-z0-9_]{2,60}$'),
  creado_por      uuid references terapeutas(id),   -- nulo: catálogo EJE
  tipo            tipo_material not null,
  titulo          text not null check (length(btrim(titulo)) between 2 and 200),
  enfoque         text,          -- para el terapeuta (ACT, DBT…); al paciente no se le muestra
  intro           text,
  campos          jsonb not null default '[]'::jsonb check (jsonb_typeof(campos) = 'array'),
  archivo         text,          -- lecturas en PDF: ruta en Storage (más adelante)
  version         integer not null default 1,
  activo          boolean not null default true,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz
);
create index on materiales (creado_por);

create table material_kernels (
  material_id  uuid not null references materiales(id) on delete cascade,
  kernel_id    uuid not null references kernels(id) on delete cascade,
  primary key (material_id, kernel_id)
);
create index on material_kernels (kernel_id);

create table tareas (
  id              uuid primary key default gen_random_uuid(),
  paciente_id     uuid not null references pacientes(id) on delete cascade,
  material_id     uuid not null references materiales(id),
  parte_id        uuid references partes_sesion(id) on delete set null,  -- la sesión donde se acordó
  nodo_id         uuid references nodos(id) on delete set null,          -- el proceso del ARF que sostiene
  kernel_id       uuid references kernels(id) on delete set null,
  instrucciones   text check (length(instrucciones) <= 2000),
  vence           date,
  estado          estado_tarea not null default 'pendiente',
  asignada_por    uuid references terapeutas(id),
  asignada_en     timestamptz not null default now(),
  entregada_en    timestamptz,
  revisada_en     timestamptz,
  actualizado_en  timestamptz
);
create index on tareas (paciente_id, estado);
create index on tareas (material_id);
create index on tareas (parte_id);
create index on tareas (nodo_id);
create index on tareas (kernel_id);
create index on tareas (asignada_por);

create table tarea_respuestas (
  tarea_id        uuid primary key references tareas(id) on delete cascade,
  paciente_id     uuid not null references pacientes(id) on delete cascade,
  respuestas      jsonb not null default '{}'::jsonb
                  check (jsonb_typeof(respuestas) = 'object' and octet_length(respuestas::text) <= 200000),
  actualizado_en  timestamptz not null default now(),
  entregada_en    timestamptz
);
create index on tarea_respuestas (paciente_id);

create table acuerdos_hechos (
  parte_id     uuid not null references partes_sesion(id) on delete cascade,
  indice       smallint not null check (indice between 0 and 49),
  paciente_id  uuid not null references pacientes(id) on delete cascade,
  hecho_en     timestamptz not null default now(),
  primary key (parte_id, indice)
);
create index on acuerdos_hechos (paciente_id);


-- ── Custodia de la tarea ────────────────────────────────────────────────────
-- Quién asignó y cuándo lo pone la base. El terapeuta no puede declarar una
-- tarea entregada; el paciente (vía guardar_tarea) solo puede entregarla.

create function app.custodiar_tarea() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_paciente_de uuid;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.materiales m
                    where m.id = new.material_id and m.activo
                      and (m.creado_por is null or m.creado_por = auth.uid())) then
      raise exception 'Material inexistente, inactivo o de otro terapeuta';
    end if;
    new.asignada_por := auth.uid();
    new.asignada_en  := now();
    new.estado       := 'pendiente';
    new.entregada_en := null;
    new.revisada_en  := null;
  else
    if new.paciente_id  is distinct from old.paciente_id
       or new.material_id  is distinct from old.material_id
       or new.asignada_por is distinct from old.asignada_por
       or new.asignada_en  is distinct from old.asignada_en then
      raise exception 'La asignación no cambia de paciente ni de material: crea otra tarea';
    end if;
    if app.mi_paciente_id() is not null then
      -- El paciente, desde guardar_tarea(): solo entregar lo pendiente.
      if not (old.estado = 'pendiente' and new.estado = 'entregada') then
        raise exception 'Solo puedes entregar una tarea pendiente';
      end if;
      new.entregada_en := now();
    else
      if new.estado is distinct from old.estado and not (
           (old.estado = 'pendiente' and new.estado = 'omitida')
        or (old.estado = 'omitida'   and new.estado = 'pendiente')
        or (old.estado = 'entregada' and new.estado = 'revisada')) then
        raise exception 'Cambio de estado no permitido: % → %', old.estado, new.estado;
      end if;
      new.entregada_en := old.entregada_en;
      new.revisada_en  := case when new.estado = 'revisada' then coalesce(old.revisada_en, now()) end;
    end if;
    new.actualizado_en := now();
  end if;

  -- El parte y el nodo, si se indican, tienen que ser de este paciente.
  if new.parte_id is not null then
    select c.paciente_id into v_paciente_de
      from public.partes_sesion p join public.sesiones s on s.id = p.sesion_id
      join public.casos c on c.id = s.caso_id where p.id = new.parte_id;
    if v_paciente_de is distinct from new.paciente_id then
      raise exception 'El parte de sesión no es de este paciente';
    end if;
  end if;
  if new.nodo_id is not null then
    select c.paciente_id into v_paciente_de
      from public.nodos n join public.casos c on c.id = n.caso_id where n.id = new.nodo_id;
    if v_paciente_de is distinct from new.paciente_id then
      raise exception 'El nodo no es del caso de este paciente';
    end if;
  end if;
  return new;
end $$;

create trigger custodiar_tarea before insert or update on tareas
  for each row execute function app.custodiar_tarea();

create trigger auditar after insert or update or delete on tareas
  for each row execute function app.auditar();


-- ── Permisos ────────────────────────────────────────────────────────────────

alter table materiales       enable row level security;
alter table material_kernels enable row level security;
alter table tareas           enable row level security;
alter table tarea_respuestas enable row level security;
alter table acuerdos_hechos  enable row level security;
revoke all on materiales, material_kernels, tareas, tarea_respuestas, acuerdos_hechos from anon;
-- Las respuestas se escriben solo con guardar_tarea(); los acuerdos no se editan.
revoke insert, update, delete on tarea_respuestas from authenticated;
revoke update on acuerdos_hechos from authenticated;

-- Materiales: cualquier terapeuta activo lee el catálogo y los suyos.
create policy materiales_lectura on materiales for select to authenticated
  using (app.mi_organizacion() is not null and (creado_por is null or creado_por = (select auth.uid())));
create policy materiales_propios on materiales for all to authenticated
  using      (app.mi_organizacion() is not null and creado_por = (select auth.uid()))
  with check (app.mi_organizacion() is not null and creado_por = (select auth.uid()));
create policy materiales_catalogo on materiales for all to authenticated
  using (creado_por is null and app.soy_admin()) with check (creado_por is null and app.soy_admin());

create policy material_kernels_lectura on material_kernels for select to authenticated
  using (exists (select 1 from public.materiales m where m.id = material_kernels.material_id));
create policy material_kernels_escritura on material_kernels for all to authenticated
  using (exists (select 1 from public.materiales m where m.id = material_kernels.material_id
                   and (m.creado_por = (select auth.uid()) or (m.creado_por is null and app.soy_admin()))))
  with check (exists (select 1 from public.materiales m where m.id = material_kernels.material_id
                   and (m.creado_por = (select auth.uid()) or (m.creado_por is null and app.soy_admin()))));

-- Tareas: las del paciente que atiende. Borrar solo lo que no se entregó
-- (lo entregado es parte de la historia clínica).
create policy tareas_terapeuta_leer on tareas for select to authenticated
  using (app.soy_terapeuta_de(paciente_id));
create policy tareas_terapeuta_asignar on tareas for insert to authenticated
  with check (app.soy_terapeuta_de(paciente_id));
create policy tareas_terapeuta_editar on tareas for update to authenticated
  using (app.soy_terapeuta_de(paciente_id)) with check (app.soy_terapeuta_de(paciente_id));
create policy tareas_terapeuta_borrar on tareas for delete to authenticated
  using (app.soy_terapeuta_de(paciente_id) and estado in ('pendiente', 'omitida'));

-- Respuestas: el paciente lee las suyas siempre (acceso y portabilidad); el
-- terapeuta, solo lo entregado.
create policy respuestas_propias on tarea_respuestas for select to authenticated
  using (paciente_id = app.mi_paciente_id());
create policy respuestas_entregadas on tarea_respuestas for select to authenticated
  using (entregada_en is not null and app.soy_terapeuta_de(paciente_id));

-- Acuerdos hechos: solo el paciente.
create policy acuerdos_propios on acuerdos_hechos for select to authenticated
  using (paciente_id = app.mi_paciente_id());
create policy acuerdos_marcar on acuerdos_hechos for insert to authenticated
  with check (paciente_id = app.mi_paciente_id()
              and app.sesion_de_mi_parte(parte_id) is not null
              and app.consiento('tareas'));
create policy acuerdos_desmarcar on acuerdos_hechos for delete to authenticated
  using (paciente_id = app.mi_paciente_id());


-- ── Funciones del paciente ──────────────────────────────────────────────────

-- Sus tareas (no las retiradas), las pendientes primero y por vencimiento,
-- con el material y su borrador o lo entregado.
create function public.mis_tareas() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id',            t.id,
           'estado',        t.estado,
           'instrucciones', t.instrucciones,
           'vence',         t.vence,
           'asignada_en',   t.asignada_en,
           'entregada_en',  t.entregada_en,
           'parte_id',      t.parte_id,
           'terapeuta',     te.nombre,
           'material',      jsonb_build_object('clave', m.clave, 'tipo', m.tipo, 'titulo', m.titulo,
                                               'intro', m.intro, 'campos', m.campos),
           'respuestas',    r.respuestas,
           'guardada_en',   r.actualizado_en)
         order by (t.estado = 'pendiente') desc, t.vence nulls last, t.asignada_en desc), '[]'::jsonb)
  from public.tareas t
  join public.materiales m on m.id = t.material_id
  left join public.tarea_respuestas r on r.tarea_id = t.id
  left join public.terapeutas te on te.id = t.asignada_por
  where t.paciente_id = app.mi_paciente_id()
    and t.estado <> 'omitida';
$$;

-- Guarda el borrador y, si p_entregar, lo entrega. Entregada, no se edita.
create function public.guardar_tarea(p_tarea uuid, p_respuestas jsonb, p_entregar boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_p uuid := app.mi_paciente_id(); v_estado public.estado_tarea;
begin
  if v_p is null then raise exception 'Solo el paciente guarda sus tareas'; end if;
  if not app.consiento('tareas') then
    raise exception 'Para guardar tareas activa tu consentimiento en Mi privacidad';
  end if;
  select estado into v_estado from public.tareas
   where id = p_tarea and paciente_id = v_p for update;
  if v_estado is null then raise exception 'Tarea inexistente o no es tuya'; end if;
  if v_estado <> 'pendiente' then raise exception 'Esta tarea ya se entregó'; end if;
  if p_respuestas is null or jsonb_typeof(p_respuestas) <> 'object' then
    raise exception 'Respuestas con formato inválido';
  end if;
  if p_entregar and p_respuestas = '{}'::jsonb then
    raise exception 'Escribe algo antes de entregar';
  end if;

  insert into public.tarea_respuestas (tarea_id, paciente_id, respuestas, actualizado_en, entregada_en)
  values (p_tarea, v_p, p_respuestas, now(), case when p_entregar then now() end)
  on conflict (tarea_id) do update
    set respuestas = excluded.respuestas, actualizado_en = now(), entregada_en = excluded.entregada_en;

  if p_entregar then
    update public.tareas set estado = 'entregada' where id = p_tarea;
    insert into public.registro_accesos (actor, accion, tabla, fila_id, paciente_id)
    values (auth.uid(), 'rpc:entregar_tarea', 'tareas', p_tarea::text, v_p);
  end if;
end $$;

revoke execute on function public.mis_tareas(), public.guardar_tarea(uuid, jsonb, boolean) from public, anon;
grant  execute on function public.mis_tareas(), public.guardar_tarea(uuid, jsonb, boolean) to authenticated;
revoke execute on function app.custodiar_tarea() from public, anon;


-- ── Catálogo EJE: primeras hojas del Cuaderno ───────────────────────────────
-- Textos de David (Cuaderno EJE A5, segunda parte). Las demás se suman igual.

insert into materiales (clave, tipo, titulo, enfoque, intro, campos) values
('plan_crisis', 'hoja', 'Mi plan de crisis', 'DBT · Tolerancia al malestar',
 'Arma con tu terapeuta tu lista personalizada de estrategias para los momentos de malestar intenso. Escríbela cuando estés bien, para poder leerla cuando estés mal.',
 $j$[
  {"tipo": "texto", "clave": "senales", "pregunta": "Señales de que estoy entrando en zona de crisis", "filas": 4},
  {"tipo": "texto", "clave": "cuerpo", "pregunta": "Tres cosas que puedo hacer con el cuerpo", "ayuda": "Frío, ejercicio intenso, respiración.", "filas": 4},
  {"tipo": "texto", "clave": "personas", "pregunta": "Dos personas a las que puedo escribir o llamar", "filas": 3},
  {"tipo": "texto", "clave": "me_digo", "pregunta": "Qué me digo a mí mismo/a en ese momento", "filas": 3},
  {"tipo": "texto", "clave": "notas", "pregunta": "Notas de esta hoja", "ayuda": "Opcional.", "filas": 3}
 ]$j$::jsonb),

('registro_actividad', 'registro', 'Registro de actividad y estado de ánimo', 'BA · Actividad y ánimo',
 'Durante unos días, registra qué hiciste y cómo te sentiste antes y después (0 a 10). El objetivo es ver con datos qué actividades te mueven el ánimo, no adivinar de memoria.',
 $j$[
  {"tipo": "filas", "clave": "registro", "pregunta": "¿Qué hiciste y cómo te sentiste?",
   "ayuda": "Ánimo de 0 a 10, antes y después. Puedes volver cada día y agregar lo nuevo.",
   "agregar": "Agregar otra actividad",
   "columnas": [
     {"clave": "dia", "etiqueta": "Día", "tipo": "fecha"},
     {"clave": "actividad", "etiqueta": "Actividad", "tipo": "texto"},
     {"clave": "antes", "etiqueta": "Ánimo antes", "tipo": "numero", "max": 10},
     {"clave": "despues", "etiqueta": "Ánimo después", "tipo": "numero", "max": 10}]},
  {"tipo": "texto", "clave": "notas", "pregunta": "Notas de esta hoja", "ayuda": "Opcional.", "filas": 3}
 ]$j$::jsonb),

('matriz_hacia_lejos', 'hoja', 'La matriz: ¿hacia o lejos?', 'ACT · Matriz',
 'Todo lo que haces en un día se mueve en una de dos direcciones: hacia lo que te importa, o lejos del malestar. Ninguna es mala, pero conviene saber cuál domina tu semana.',
 $j$[
  {"tipo": "texto", "clave": "lejos_hago", "pregunta": "Lejos del malestar: lo que hago", "ayuda": "Lo que se ve desde fuera.", "filas": 3},
  {"tipo": "texto", "clave": "lejos_dentro", "pregunta": "Lejos del malestar: lo que pasa dentro de mí", "ayuda": "Pensamientos, emociones.", "filas": 3},
  {"tipo": "texto", "clave": "hacia_hago", "pregunta": "Hacia lo que importa: lo que hago", "ayuda": "Lo que se ve desde fuera.", "filas": 3},
  {"tipo": "texto", "clave": "hacia_dentro", "pregunta": "Hacia lo que importa: lo que pasa dentro de mí", "ayuda": "Pensamientos, emociones.", "filas": 3},
  {"tipo": "texto", "clave": "lado", "pregunta": "Esta semana, ¿de qué lado pasé más tiempo?", "filas": 2},
  {"tipo": "texto", "clave": "movimiento", "pregunta": "Un movimiento «hacia» que puedo hacer mañana, aunque el malestar siga ahí", "filas": 3},
  {"tipo": "texto", "clave": "notas", "pregunta": "Notas de esta hoja", "ayuda": "Opcional.", "filas": 3}
 ]$j$::jsonb);

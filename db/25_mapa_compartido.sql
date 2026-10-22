-- ════════════════════════════════════════════════════════════════════════════
-- 25 · Mapa compartido con el paciente   (app del paciente)
-- ════════════════════════════════════════════════════════════════════════════
--
-- Decisión de David (22 oct 2026): el ARF entra en la app del paciente, no
-- como copia sino como una versión para el paciente que el terapeuta
-- COMPARTE: el ciclo principal (3 a 6 nodos), lo que lo protege y hacia dónde
-- va (objetivos y valores), con las palabras del paciente.
--
--   · Lo escribe el terapeuta desde Dafne-terapeuta ("Compartir el mapa").
--     Lo que no se comparte (hipótesis, borradores, la red completa) nunca
--     llega al paciente.
--   · Cada mapa compartido es una FOTO FIJA, como el parte firmado: no se
--     edita. Si el mapa cambia, se comparte uno nuevo, y la serie muestra al
--     paciente cómo ha cambiado. El terapeuta puede retirar uno (borrarlo).
--   · El paciente no lee la tabla: lee con mis_mapas() y marca visto con
--     marcar_mapa_visto().
--
-- Forma de `contenido` (jsonb):
--   { "ciclo":   [ { "nombre": "...", "descripcion": "...", "nodo_id": uuid? }, ... ]   1 a 8, en orden
--     "protege": [ { "nombre": "...", "descripcion": "..." }, ... ]                   0 a 8
--     "rumbo":   [ { "nombre": "...", "descripcion": "..." }, ... ] }                 0 a 8
-- `nombre` en palabras del paciente (hasta 120 caracteres); `nodo_id`, si
-- viene, liga el nodo del ARF (y sus tareas) y debe ser del caso del paciente.
-- ════════════════════════════════════════════════════════════════════════════

create table mapas_compartidos (
  id              uuid primary key default gen_random_uuid(),
  paciente_id     uuid not null references pacientes(id) on delete cascade,
  caso_id         uuid references casos(id) on delete set null,
  parte_id        uuid references partes_sesion(id) on delete set null,   -- la sesión en que se trabajó
  contenido       jsonb not null check (jsonb_typeof(contenido) = 'object'),
  nota            text check (length(nota) <= 1000),                      -- unas palabras del terapeuta
  compartido_por  uuid references terapeutas(id),
  compartido_en   timestamptz not null default now(),
  visto_en        timestamptz
);
create index on mapas_compartidos (paciente_id, compartido_en desc);
create index on mapas_compartidos (caso_id);
create index on mapas_compartidos (parte_id);
create index on mapas_compartidos (compartido_por);

-- Quién y cuándo lo pone la base; la forma del contenido se valida aquí; y lo
-- compartido no se edita (solo visto_en, que marca el paciente).
create function app.custodiar_mapa() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_lista text; v_n int; v_el jsonb; v_de uuid;
begin
  if tg_op = 'UPDATE' then
    if new.contenido is distinct from old.contenido or new.nota is distinct from old.nota
       or new.paciente_id is distinct from old.paciente_id or new.caso_id is distinct from old.caso_id
       or new.parte_id is distinct from old.parte_id or new.compartido_por is distinct from old.compartido_por
       or new.compartido_en is distinct from old.compartido_en then
      raise exception 'Un mapa compartido no se edita: comparte uno nuevo';
    end if;
    return new;
  end if;

  new.compartido_por := auth.uid();
  new.compartido_en  := now();
  new.visto_en       := null;

  foreach v_lista in array array['ciclo', 'protege', 'rumbo'] loop
    if new.contenido ? v_lista and jsonb_typeof(new.contenido->v_lista) <> 'array' then
      raise exception 'El mapa: "%" debe ser una lista', v_lista;
    end if;
    v_n := coalesce(jsonb_array_length(new.contenido->v_lista), 0);
    if v_n > 8 or (v_lista = 'ciclo' and v_n < 1) then
      raise exception 'El mapa: "%" lleva % elementos (ciclo de 1 a 8; el resto hasta 8)', v_lista, v_n;
    end if;
    for v_el in select * from jsonb_array_elements(coalesce(new.contenido->v_lista, '[]'::jsonb)) loop
      if coalesce(btrim(v_el->>'nombre'), '') = '' or length(v_el->>'nombre') > 120
         or length(coalesce(v_el->>'descripcion', '')) > 1000 then
        raise exception 'El mapa: cada elemento lleva un nombre (hasta 120 caracteres) y una descripción corta';
      end if;
      if v_el ? 'nodo_id' then
        select c.paciente_id into v_de from public.nodos n join public.casos c on c.id = n.caso_id
         where n.id = (v_el->>'nodo_id')::uuid;
        if v_de is distinct from new.paciente_id then raise exception 'El mapa: un nodo no es del caso de este paciente'; end if;
      end if;
    end loop;
  end loop;

  if new.caso_id is not null and not exists (select 1 from public.casos where id = new.caso_id and paciente_id = new.paciente_id) then
    raise exception 'El caso no es de este paciente';
  end if;
  if new.parte_id is not null and not exists (
       select 1 from public.partes_sesion p join public.sesiones s on s.id = p.sesion_id
       join public.casos c on c.id = s.caso_id where p.id = new.parte_id and c.paciente_id = new.paciente_id) then
    raise exception 'El parte de sesión no es de este paciente';
  end if;
  return new;
end $$;

create trigger custodiar_mapa before insert or update on mapas_compartidos
  for each row execute function app.custodiar_mapa();

alter table mapas_compartidos enable row level security;
revoke all on mapas_compartidos from anon;
revoke update on mapas_compartidos from authenticated;   -- visto_en, solo por la función

create policy mapas_terapeuta_leer on mapas_compartidos for select to authenticated
  using (app.soy_terapeuta_de(paciente_id));
create policy mapas_terapeuta_compartir on mapas_compartidos for insert to authenticated
  with check (app.soy_terapeuta_de(paciente_id));
create policy mapas_terapeuta_retirar on mapas_compartidos for delete to authenticated
  using (app.soy_terapeuta_de(paciente_id));

-- Los mapas del paciente, del más reciente al más antiguo.
create function public.mis_mapas() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', m.id, 'contenido', m.contenido, 'nota', m.nota,
           'compartido_en', m.compartido_en, 'visto', m.visto_en is not null,
           'terapeuta', t.nombre)
         order by m.compartido_en desc), '[]'::jsonb)
  from public.mapas_compartidos m
  left join public.terapeutas t on t.id = m.compartido_por
  where m.paciente_id = app.mi_paciente_id();
$$;

create function public.marcar_mapa_visto(p_mapa uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.mapas_compartidos set visto_en = coalesce(visto_en, now())
   where id = p_mapa and paciente_id = app.mi_paciente_id();
  if not found then raise exception 'Mapa inexistente o no es tuyo'; end if;
end $$;

revoke execute on function public.mis_mapas(), public.marcar_mapa_visto(uuid) from public, anon;
grant  execute on function public.mis_mapas(), public.marcar_mapa_visto(uuid) to authenticated;
revoke execute on function app.custodiar_mapa() from public, anon;

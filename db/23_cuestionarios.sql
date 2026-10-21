-- ════════════════════════════════════════════════════════════════════════════
-- 23 · Cuestionarios PHQ-9 y GAD-7   (app del paciente)
-- ════════════════════════════════════════════════════════════════════════════
--
-- Decisión de David (21 oct 2026): el paciente responde PHQ-9 y GAD-7 en el
-- chat de Dafne. Se envían y se entregan como una tarea más (db/13): un
-- material de tipo `cuestionario` que el terapeuta asigna, y el paciente
-- entrega con guardar_tarea(). Así reutilizan asignación, borrador invisible y
-- entrega congelada.
--
-- Al entregar, la BASE (no el teléfono):
--   · calcula el puntaje (suma de los ítems, 0 a 3 cada uno) y lo guarda en
--     tarea_respuestas.puntaje; si falta un ítem, no deja entregar;
--   · si el cuestionario marca un ítem de riesgo (PHQ-9, ítem 9) con 1 o más,
--     crea una alerta de origen `evaluacion` CON la respuesta (lo dice el
--     consentimiento de la app, punto 2). "Varios días" → nivel 2; más → 3.
--
-- Textos: versión en español de los cuestionarios PHQ-9 y GAD-7 (Pfizer, uso
-- libre sin permiso). Usan "usted": un instrumento validado no se reescribe.
-- PENDIENTE: David compara los textos con la versión oficial que use EJE.
--
-- Se aplica en DOS partes: un valor nuevo de enum no se puede usar en la misma
-- transacción en que se crea.
-- ════════════════════════════════════════════════════════════════════════════

-- ── Parte 1 ─────────────────────────────────────────────────────────────────
alter type tipo_material add value if not exists 'cuestionario';

-- ── Parte 2 ─────────────────────────────────────────────────────────────────
alter table tarea_respuestas add column if not exists puntaje smallint;

-- El puntaje se calcula ANTES de guardar; el aviso de riesgo, DESPUÉS: con
-- insert ... on conflict do update (guardar_tarea) los triggers BEFORE corren
-- dos veces y el aviso se duplicaba (hallado en la prueba 24).
create or replace function app.puntuar_cuestionario() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_def jsonb; v_item jsonb; v_val text; v_suma int := 0;
begin
  -- Solo al entregar, y una sola vez.
  if new.entregada_en is null or (tg_op = 'UPDATE' and old.entregada_en is not null) then
    return new;
  end if;
  select m.campos->0 into v_def
    from public.tareas t join public.materiales m on m.id = t.material_id
   where t.id = new.tarea_id and m.tipo = 'cuestionario';
  if v_def is null then return new; end if;
  for v_item in select * from jsonb_array_elements(v_def->'items') loop
    v_val := new.respuestas->>(v_item->>'clave');
    if v_val is null or v_val !~ '^[0-3]$' then
      raise exception 'Falta responder: %', v_item->>'texto';
    end if;
    v_suma := v_suma + v_val::int;
  end loop;
  new.puntaje := v_suma;
  return new;
end $$;

create or replace function app.alertar_cuestionario() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_titulo text; v_def jsonb; v_r int; v_texto_item text; v_opcion text;
begin
  if new.entregada_en is null or (tg_op = 'UPDATE' and old.entregada_en is not null) then
    return null;
  end if;
  select m.titulo, m.campos->0 into v_titulo, v_def
    from public.tareas t join public.materiales m on m.id = t.material_id
   where t.id = new.tarea_id and m.tipo = 'cuestionario';
  if v_def is null or not (v_def ? 'riesgo') then return null; end if;
  v_r := (new.respuestas->>(v_def->'riesgo'->>'item'))::int;
  if v_r >= 1 then
    select x->>'texto' into v_texto_item from jsonb_array_elements(v_def->'items') x
     where x->>'clave' = v_def->'riesgo'->>'item';
    select o->>'t' into v_opcion from jsonb_array_elements(v_def->'opciones') o
     where (o->>'v')::int = v_r;
    insert into public.alertas (paciente_id, origen, nivel, detalle)
    values (new.paciente_id, 'evaluacion', case when v_r >= 2 then 3 else 2 end,
            format('%s · %s: «%s»', v_titulo, v_texto_item, v_opcion));
  end if;
  return null;
end $$;

revoke execute on function app.puntuar_cuestionario(), app.alertar_cuestionario() from public, anon;

create trigger puntuar_cuestionario before insert or update on tarea_respuestas
  for each row execute function app.puntuar_cuestionario();
create trigger alertar_cuestionario after insert or update on tarea_respuestas
  for each row execute function app.alertar_cuestionario();

insert into materiales (clave, tipo, titulo, enfoque, intro, campos) values
('phq9', 'cuestionario', 'Cuestionario de ánimo (PHQ-9)', 'Evaluación · depresión',
 'Son 9 preguntas cortas sobre las últimas dos semanas, y una más al final. No hay respuestas buenas ni malas.',
 $j$[{
   "tipo": "cuestionario",
   "instruccion": "Durante las últimas 2 semanas, ¿con qué frecuencia le han molestado los siguientes problemas?",
   "opciones": [{"v": 0, "t": "Ningún día"}, {"v": 1, "t": "Varios días"}, {"v": 2, "t": "Más de la mitad de los días"}, {"v": 3, "t": "Casi todos los días"}],
   "items": [
     {"clave": "i1", "texto": "Poco interés o placer en hacer cosas"},
     {"clave": "i2", "texto": "Se ha sentido decaído(a), deprimido(a) o sin esperanzas"},
     {"clave": "i3", "texto": "Ha tenido dificultad para quedarse o permanecer dormido(a), o ha dormido demasiado"},
     {"clave": "i4", "texto": "Se ha sentido cansado(a) o con poca energía"},
     {"clave": "i5", "texto": "Sin apetito o ha comido en exceso"},
     {"clave": "i6", "texto": "Se ha sentido mal con usted mismo(a), o que es un fracaso, o que ha quedado mal con usted mismo(a) o con su familia"},
     {"clave": "i7", "texto": "Ha tenido dificultad para concentrarse en ciertas actividades, tales como leer el periódico o ver la televisión"},
     {"clave": "i8", "texto": "¿Se ha movido o hablado tan lento que otras personas podrían haberlo notado? O lo contrario: muy inquieto(a) o agitado(a), moviéndose mucho más de lo normal"},
     {"clave": "i9", "texto": "Pensamientos de que estaría mejor muerto(a) o de lastimarse de alguna manera"}
   ],
   "riesgo": {"item": "i9"},
   "dificultad": {"clave": "dificultad",
     "texto": "Si marcó cualquiera de los problemas, ¿qué tanta dificultad le han dado estos problemas para hacer su trabajo, encargarse de las tareas del hogar o llevarse bien con otras personas?",
     "opciones": ["No ha sido difícil", "Un poco difícil", "Muy difícil", "Extremadamente difícil"]}
 }]$j$::jsonb),
('gad7', 'cuestionario', 'Cuestionario de ansiedad (GAD-7)', 'Evaluación · ansiedad',
 'Son 7 preguntas cortas sobre las últimas dos semanas, y una más al final. No hay respuestas buenas ni malas.',
 $j$[{
   "tipo": "cuestionario",
   "instruccion": "Durante las últimas 2 semanas, ¿con qué frecuencia le han molestado los siguientes problemas?",
   "opciones": [{"v": 0, "t": "Ningún día"}, {"v": 1, "t": "Varios días"}, {"v": 2, "t": "Más de la mitad de los días"}, {"v": 3, "t": "Casi todos los días"}],
   "items": [
     {"clave": "i1", "texto": "Sentirse nervioso(a), ansioso(a) o con los nervios de punta"},
     {"clave": "i2", "texto": "No poder dejar de preocuparse o no poder controlar la preocupación"},
     {"clave": "i3", "texto": "Preocuparse demasiado por diferentes cosas"},
     {"clave": "i4", "texto": "Dificultad para relajarse"},
     {"clave": "i5", "texto": "Estar tan inquieto(a) que es difícil permanecer sentado(a) tranquilamente"},
     {"clave": "i6", "texto": "Molestarse o ponerse irritable fácilmente"},
     {"clave": "i7", "texto": "Sentir miedo como si algo terrible fuera a pasar"}
   ],
   "dificultad": {"clave": "dificultad",
     "texto": "Si marcó cualquiera de los problemas, ¿qué tanta dificultad le han dado estos problemas para hacer su trabajo, encargarse de las tareas del hogar o llevarse bien con otras personas?",
     "opciones": ["No ha sido difícil", "Un poco difícil", "Muy difícil", "Extremadamente difícil"]}
 }]$j$::jsonb)
on conflict (clave) do nothing;

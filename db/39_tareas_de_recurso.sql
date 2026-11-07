-- ════════════════════════════════════════════════════════════════════════════
-- 39 · Tareas de tipo "recurso": asignar un recurso interactivo de la app
-- ════════════════════════════════════════════════════════════════════════════
--
-- Decisión de David (7 nov 2026): el terapeuta puede asignar como tarea cualquiera
-- de los recursos de la app del paciente (Brújula de valores, Hojas en el río,
-- una meditación…). El material guarda la CLAVE del recurso (`materiales.recurso`,
-- la misma de RECURSOS en paciente/recursos.js y meditaciones.js); la app del
-- paciente abre el recurso desde la tarea y después le pide una reflexión
-- (`campos`, como una hoja). Si la clave deja de existir, la tarea se muestra
-- como hoja normal.
--
-- `mis_tareas()` entrega ahora `material.recurso`. El catálogo se siembra desde las
-- 24 claves actuales; cuando haya recursos nuevos se vuelve a correr
-- `db/generar_catalogo_recursos.py` y se aplica la migración que resulta.
--
-- Se aplica en DOS partes: un valor nuevo de enum no se puede usar en la misma
-- transacción en que se crea.
-- ════════════════════════════════════════════════════════════════════════════

-- ── Parte 1 ────────────────────────────────────────────────────────────────
alter type tipo_material add value if not exists 'recurso';

-- ── Parte 2 ────────────────────────────────────────────────────────────────
alter table materiales add column if not exists recurso text check (recurso is null or recurso ~ '^[a-z0-9_]{2,60}$');
alter table materiales add constraint materiales_recurso_coherente
  check ((tipo = 'recurso') = (recurso is not null));

create or replace function public.mis_tareas() returns jsonb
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
                                               'intro', m.intro, 'campos', m.campos, 'recurso', m.recurso),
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

-- Catálogo de tareas de tipo 'recurso' (generado por db/generar_catalogo_recursos.py)
insert into materiales (clave, tipo, titulo, enfoque, intro, campos, recurso) values
  ('recurso_tip', 'recurso', $t$TIP: bajar la intensidad en minutos$t$, $t$DBT$t$, $t$Cuando la emoción está tan alta que ninguna otra habilidad alcanza, TIP baja la activación del cuerpo rápido, para que después sí puedas pensar.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'tip'),
  ('recurso_anclaje', 'recurso', $t$Anclaje al presente: 5‑4‑3‑2‑1$t$, $t$Mindfulness · DBT$t$, $t$Cuando la mente se vaya al pasado o al futuro y el cuerpo se acelere, usa los sentidos para volver. Ve sentido por sentido, despacio, nombrando cada cosa.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'anclaje'),
  ('recurso_accion_opuesta', 'recurso', $t$Acción opuesta$t$, $t$DBT$t$, $t$Cada emoción trae un impulso: el miedo empuja a huir, el enojo a atacar, la tristeza a esconderse. Cuando el impulso no encaja con los hechos o no te sirve, actuar en la dirección contraria cambia la emoción desde el cuerpo.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'accion_opuesta'),
  ('recurso_dear_man', 'recurso', $t$Mi guion DEAR MAN$t$, $t$DBT$t$, $t$Úsalo para prepararte antes de pedir algo o poner un límite, sin quemar el vínculo. Escribe tu guion letra por letra antes de la conversación difícil.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'dear_man'),
  ('recurso_valores', 'recurso', $t$Lista de valores$t$, $t$ACT$t$, $t$No son metas ni logros, son direcciones. Marca las que te resuenen al leerlas, sin pensarlo demasiado. Después vuelve y elige las cinco que más te representen hoy.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'valores'),
  ('recurso_respiracion', 'recurso', $t$Respiración que tranquiliza$t$, $t$Regulación$t$, $t$Respira un poco más lento y suave que de costumbre, dejando que la exhalación sea más larga que la inhalación. Sigue el círculo: crece cuando inhalas y se encoge cuando exhalas. Si te mareas, vuelve a tu ritmo normal.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'respiracion'),
  ('recurso_rueda', 'recurso', $t$Rueda de emociones$t$, $t$EFT$t$, $t$Ponerle nombre a lo que sientes ya baja un poco su intensidad. En el centro están las emociones básicas; hacia afuera, palabras cada vez más precisas. Empieza por la básica que más se parezca a lo tuyo.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'rueda'),
  ('recurso_hojas', 'recurso', $t$Hojas en el río$t$, $t$ACT$t$, $t$Imagina que estás a la orilla de un río y que por él bajan hojas. Cada vez que aparezca un pensamiento, ponlo en una hoja y mira cómo se lo lleva la corriente. No lo empujes ni lo detengas. Si te enganchas con uno, está bien: vuelve a la orilla y sigue mirando.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'hojas'),
  ('recurso_autobus', 'recurso', $t$Los pasajeros del autobús$t$, $t$ACT$t$, $t$Cuando tus pensamientos quieren decidir por ti$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'autobus'),
  ('recurso_arenas', 'recurso', $t$Arenas movedizas$t$, $t$ACT$t$, $t$Cuando luchar contra lo que sientes lo empeora$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'arenas'),
  ('recurso_cielo', 'recurso', $t$El cielo y el clima$t$, $t$ACT$t$, $t$Para recordar que eres más que lo que sientes ahora$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'cielo'),
  ('recurso_cuerda', 'recurso', $t$La cuerda y el monstruo$t$, $t$ACT$t$, $t$Cuando estás en una pelea que no se puede ganar$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'cuerda'),
  ('recurso_lugar', 'recurso', $t$Un lugar que te calma$t$, $t$CFT$t$, $t$Un ejercicio de imaginación para crear un lugar que te dé calma y seguridad. Busca un momento tranquilo, siéntate cómodo/a y avanza a tu ritmo. Si en vez de calma aparece algo difícil, abre los ojos, mira a tu alrededor y vuelve cuando quieras.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'lugar'),
  ('recurso_yo_compasivo', 'recurso', $t$Tu yo compasivo$t$, $t$CFT$t$, $t$Un ejercicio para practicar hablarte con la amabilidad con que hablarías a alguien que quieres. Puede sentirse raro o incómodo al principio: es una habilidad, y se entrena.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'yo_compasivo'),
  ('recurso_cuadrada', 'recurso', $t$Respiración cuadrada$t$, $t$Regulación$t$, $t$Sigue el punto alrededor del cuadrado: inhala mientras sube, sostén el aire arriba, exhala mientras baja y sostén abajo. Cuatro tiempos iguales, como los lados de un cuadrado.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'cuadrada'),
  ('recurso_relajacion', 'recurso', $t$Relajación muscular progresiva$t$, $t$Regulación$t$, $t$Vas a tensar y soltar los músculos por zonas: 5 segundos apretando, 10 soltando. Al notar la diferencia, el cuerpo aprende a aflojar. Sigue las indicaciones y el cuerpo de la pantalla.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'relajacion'),
  ('recurso_cuerpo', 'recurso', $t$Mapa del cuerpo$t$, $t$EFT$t$, $t$Las emociones también se sienten en el cuerpo. Toca dónde notas algo y elige cómo se siente. Al final verás qué emociones suelen sentirse así.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'cuerpo'),
  ('recurso_pausa', 'recurso', $t$Pausa de autocompasión$t$, $t$CFT$t$, $t$Tres pasos cortos para cuando te estás tratando con dureza. En cada uno, elige la frase que más te sirva o escribe la tuya.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'pausa'),
  ('recurso_autocuidado', 'recurso', $t$Menú de autocuidado$t$, $t$Cuidado$t$, $t$Cuando cuesta saber qué hacer por ti, deja que el azar elija. Ideas pequeñas para el cuerpo, la mente, las emociones y los vínculos.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'autocuidado'),
  ('recurso_nutre', 'recurso', $t$Lo que me nutrió hoy$t$, $t$Cuidado$t$, $t$No se trata de obligarte a ver lo bueno ni de negar lo difícil. Es entrenar la atención para notar también lo que te hace bien, aunque sea pequeño.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'nutre'),
  ('recurso_sueno', 'recurso', $t$Dormir mejor$t$, $t$CBT · Sueño$t$, $t$El sueño se entrena, y la regularidad importa más que las horas exactas. Marca lo que ya haces y verás qué podrías probar.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'sueno'),
  ('recurso_brujula', 'recurso', $t$Brújula de valores$t$, $t$ACT$t$, $t$Los valores son como una brújula: no son un lugar al que se llega, sino una dirección. Elige hacia dónde quieres mirar hoy y un paso pequeño para esta semana.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'brujula'),
  ('recurso_espacio_respiracion', 'recurso', $t$Espacio de respiración en tres pasos$t$, $t$Mindfulness (MBCT)$t$, $t$Tres pasos: notar lo que hay, juntar la atención en la respiración y abrirla al cuerpo entero. Puedes hacerla sentado/a, de pie o acostado/a, con los ojos cerrados o abiertos.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'espacio_respiracion'),
  ('recurso_echar_ancla', 'recurso', $t$Echar el ancla$t$, $t$Mindfulness (ACT)$t$, $t$La emoción puede seguir ahí. Esta práctica no busca quitarla: te ayuda a tener los pies en el suelo y elegir tu siguiente paso. Se hace con los ojos abiertos, donde estés.$t$, $j$[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?","ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]$j$::jsonb, 'echar_ancla')
on conflict (clave) do update set titulo = excluded.titulo, enfoque = excluded.enfoque,
  intro = excluded.intro, recurso = excluded.recurso, actualizado_en = now();

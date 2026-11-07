-- ════════════════════════════════════════════════════════════════════════════
-- 41 · Cuestionarios con rango numérico + RUMBO y MAPA para el paciente
-- ════════════════════════════════════════════════════════════════════════════
--
-- Decisión de David (7 nov 2026): los pacientes virtuales deben poder contestar
-- RUMBO y MAPA sin que el terapeuta esté al lado. (El GPS NO va aquí: el paciente
-- lo responde conversando tras cada parte de sesión firmado y queda en sesiones.gps_*.) Se envían como una tarea
-- más (db/23): un material `cuestionario` que se asigna y se entrega con
-- guardar_tarea().
--
-- Lo que cambia respecto a PHQ-9 / GAD-7:
--   · `campos[0].rango` = {min, max, extremos:[izquierda, derecha]} cuando no hay
--     opciones con etiqueta (escalas 0-100, 1-6, 1-7, 0-6, 0-5).
--   · `campos[0].puntaje` = "ninguno" cuando el instrumento no se resume en una
--     suma (RUMBO y MAPA se puntúan por subescalas en Dafne-terapeuta, no aquí).
--   · puntuar_cuestionario valida cada ítem contra su rango (por omisión 0 a 3,
--     como hasta hoy: PHQ-9 y GAD-7 no cambian) y solo suma si `puntaje` no es
--     "ninguno". Un borrador parcial no se valida: solo al entregar.
--   · Sin `riesgo` ni `dificultad`: estos instrumentos no generan alertas.
--
-- Los textos salen de Dafne-terapeuta (db/generar_instrumentos.js lee index.html),
-- con las mismas claves de ítem que usa esa app: pbat1…pbat18, mpfi1…mpfi24,
-- cfq1…cfq7, vq1…vq10, who1…who5.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function app.puntuar_cuestionario() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_def jsonb; v_item jsonb; v_val text; v_suma int := 0; v_min int; v_max int;
begin
  -- Solo al entregar, y una sola vez.
  if new.entregada_en is null or (tg_op = 'UPDATE' and old.entregada_en is not null) then
    return new;
  end if;
  select m.campos->0 into v_def
    from public.tareas t join public.materiales m on m.id = t.material_id
   where t.id = new.tarea_id and m.tipo = 'cuestionario';
  if v_def is null then return new; end if;
  v_min := coalesce((v_def->'rango'->>'min')::int, 0);
  v_max := coalesce((v_def->'rango'->>'max')::int, 3);
  for v_item in select * from jsonb_array_elements(v_def->'items') loop
    v_val := new.respuestas->>(v_item->>'clave');
    if v_val is null or v_val !~ '^[0-9]+$' or v_val::int < v_min or v_val::int > v_max then
      raise exception 'Falta responder: %', v_item->>'texto';
    end if;
    v_suma := v_suma + v_val::int;
  end loop;
  if coalesce(v_def->>'puntaje', 'suma') <> 'ninguno' then
    new.puntaje := v_suma;
  end if;
  return new;
end $$;

-- Instrumentos propios de EJE (generado por db/generar_instrumentos.js)
insert into materiales (clave, tipo, titulo, enfoque, intro, campos) values
  ('rumbo', 'cuestionario', $t$RUMBO: cómo has estado actuando$t$, $t$Evaluación · procesos (PBAT)$t$, $t$Son 18 frases sobre cómo has estado actuando en las últimas 4 semanas. No hay respuestas correctas o incorrectas.$t$, $j$[{"tipo":"cuestionario","instruccion":"Marca tu grado de acuerdo con cada afirmación, pensando en cómo has estado actuando durante las últimas 4 semanas. Recuerda que no hay respuestas correctas o incorrectas.","rango":{"min":0,"max":100,"extremos":["Totalmente en desacuerdo","Totalmente de acuerdo"]},"puntaje":"ninguno","items":[{"clave":"pbat1","texto":"Fui capaz de cambiar mi comportamiento, cuando cambiar ayudaba a mi vida."},{"clave":"pbat2","texto":"Hice cosas que dañaron mi relación con personas que son importantes para mí."},{"clave":"pbat3","texto":"Fui capaz de sentir una variedad de emociones apropiadas para el momento."},{"clave":"pbat4","texto":"Me costó continuar haciendo algo que era bueno para mí."},{"clave":"pbat5","texto":"No encontré una manera significativa de desafiarme a mí mismo/a."},{"clave":"pbat6","texto":"Actué de forma que ayudó a mi salud física."},{"clave":"pbat7","texto":"Mi pensamiento se interpuso en cosas que eran importantes para mí."},{"clave":"pbat8","texto":"Presté atención a cosas importantes en mi vida diaria."},{"clave":"pbat9","texto":"Hice cosas solo por cumplir con lo que otros querían que hiciera."},{"clave":"pbat10","texto":"Me ceñí a estrategias que parecían haber funcionado."},{"clave":"pbat11","texto":"Encontré maneras personalmente importantes de desafiarme a mí mismo/a."},{"clave":"pbat12","texto":"Me sentí atascado/a e incapaz de cambiar mi comportamiento ineficaz."},{"clave":"pbat13","texto":"Utilicé mi pensamiento de maneras que me ayudaron a vivir mejor."},{"clave":"pbat14","texto":"Me costó conectar con los momentos de mi día a día."},{"clave":"pbat15","texto":"Hice cosas para estar más cerca de las personas que son importantes para mí."},{"clave":"pbat16","texto":"Elegí hacer cosas que eran personalmente importantes para mí."},{"clave":"pbat17","texto":"Actué de forma que perjudicó mi salud física."},{"clave":"pbat18","texto":"No encontré una salida apropiada para mis emociones."}]}]$j$::jsonb),
  ('mapa_mpfi24', 'cuestionario', $t$MAPA 1 de 4 · Flexibilidad psicológica$t$, $t$Evaluación · MAPA (MPFI-24)$t$, $t$Son 24 frases sobre las últimas dos semanas. Marca qué tan verdadera fue cada una para ti.$t$, $j$[{"tipo":"cuestionario","instruccion":"Pensando en las últimas dos semanas, indica qué tan verdadera fue cada frase para ti.","rango":{"min":1,"max":6,"extremos":["Nunca verdadero","Siempre verdadero"]},"puntaje":"ninguno","items":[{"clave":"mpfi1","texto":"Fui receptivo/a a observar pensamientos y emociones desagradables sin intentar interferir con ellos."},{"clave":"mpfi2","texto":"Intenté hacer las paces con mis pensamientos y emociones negativas en lugar de resistirme a ellos."},{"clave":"mpfi3","texto":"Estuve atento/a y consciente de mis emociones."},{"clave":"mpfi4","texto":"Estuve en sintonía con mis pensamientos y sentimientos momento a momento."},{"clave":"mpfi5","texto":"Incluso cuando me sentí herido/a o alterado/a, intenté mantener una perspectiva más amplia."},{"clave":"mpfi6","texto":"Afronté momentos difíciles viendo mi vida desde una perspectiva más amplia."},{"clave":"mpfi7","texto":"Pude dejar que las emociones negativas vinieran y se fueran sin quedarme atrapado/a en ellas."},{"clave":"mpfi8","texto":"Cuando estaba alterado/a, pude dejar que esas emociones negativas pasaran sin aferrarme a ellas."},{"clave":"mpfi9","texto":"Estuve muy en contacto con lo que es importante para mí y para mi vida."},{"clave":"mpfi10","texto":"Me mantuve firme en mis prioridades más profundas en la vida."},{"clave":"mpfi11","texto":"Incluso cuando tropecé en mis esfuerzos, no dejé de trabajar por lo que es importante."},{"clave":"mpfi12","texto":"Incluso cuando los tiempos fueron difíciles, pude dar pasos hacia lo que valoro en la vida."},{"clave":"mpfi13","texto":"Cuando tuve un mal recuerdo, traté de distraerme para hacerlo desaparecer."},{"clave":"mpfi14","texto":"Traté de distraerme cuando sentía emociones desagradables."},{"clave":"mpfi15","texto":"Hice la mayoría de las cosas en \"automático\", con poca conciencia de lo que estaba haciendo."},{"clave":"mpfi16","texto":"Hice la mayoría de las cosas sin prestar mucha atención."},{"clave":"mpfi17","texto":"Pensé que algunas de mis emociones eran malas o inapropiadas y que no debería sentirlas."},{"clave":"mpfi18","texto":"Me critiqué por tener emociones irracionales o inapropiadas."},{"clave":"mpfi19","texto":"Los pensamientos y emociones negativas tendieron a quedarse conmigo durante mucho tiempo."},{"clave":"mpfi20","texto":"Los pensamientos angustiosos daban vueltas en mi mente como un disco rayado."},{"clave":"mpfi21","texto":"Mis prioridades y valores a menudo quedaron de lado en mi vida diaria."},{"clave":"mpfi22","texto":"Cuando la vida se volvió agitada, a menudo perdí contacto con las cosas que valoro."},{"clave":"mpfi23","texto":"Las emociones negativas a menudo me atraparon en la inacción."},{"clave":"mpfi24","texto":"Las emociones negativas fácilmente detuvieron mis planes."}]}]$j$::jsonb),
  ('mapa_cfq7', 'cuestionario', $t$MAPA 2 de 4 · Fusión con los pensamientos$t$, $t$Evaluación · MAPA (CFQ-7)$t$, $t$Son 7 frases sobre cómo te relacionas con tus pensamientos.$t$, $j$[{"tipo":"cuestionario","instruccion":"Indica qué tan verdadera es cada frase para ti en general.","rango":{"min":1,"max":7,"extremos":["Nunca es verdad","Siempre es verdad"]},"puntaje":"ninguno","items":[{"clave":"cfq1","texto":"Mis pensamientos me causan malestar o dolor emocional."},{"clave":"cfq2","texto":"Me enredo tanto en mis pensamientos que soy incapaz de hacer las cosas que más quiero hacer."},{"clave":"cfq3","texto":"Analizo demasiado las situaciones, hasta el punto de que ya no me resulta útil."},{"clave":"cfq4","texto":"Lucho contra mis pensamientos."},{"clave":"cfq5","texto":"Me altero conmigo mismo/a por tener ciertos pensamientos."},{"clave":"cfq6","texto":"Tiendo a enredarme mucho en mis pensamientos."},{"clave":"cfq7","texto":"Me resulta muy frustrante no poder dejar de lado algunos pensamientos."}]}]$j$::jsonb),
  ('mapa_vq', 'cuestionario', $t$MAPA 3 de 4 · Valores$t$, $t$Evaluación · MAPA (VQ)$t$, $t$Son 10 frases sobre la semana pasada, incluyendo el día de hoy.$t$, $j$[{"tipo":"cuestionario","instruccion":"Lee cada frase cuidadosamente y marca el número que mejor describa qué tan cierta ha sido esa frase para ti durante la semana pasada, incluyendo el día de hoy.","rango":{"min":0,"max":6,"extremos":["En absoluto verdad","Completamente verdad"]},"puntaje":"ninguno","items":[{"clave":"vq1","texto":"Pasé un montón de tiempo pensando sobre el pasado o el futuro en vez de dedicarme a actividades que eran importantes para mí."},{"clave":"vq2","texto":"Estuve básicamente en “piloto automático” la mayor parte del tiempo."},{"clave":"vq3","texto":"Trabajé para conseguir mis metas incluso cuando no me sentía motivado."},{"clave":"vq4","texto":"Estuve orgulloso de cómo viví mi vida."},{"clave":"vq5","texto":"Hice progresos en las áreas de mi vida que más me importan."},{"clave":"vq6","texto":"Los pensamientos, sentimientos y recuerdos difíciles se interpusieron en el camino de lo que quería hacer."},{"clave":"vq7","texto":"Continué mejorando en ser el tipo de persona que deseo ser."},{"clave":"vq8","texto":"Cuando las cosas no fueron según lo planeado, me di por vencido fácilmente."},{"clave":"vq9","texto":"Me sentí como si tuviera un propósito en la vida."},{"clave":"vq10","texto":"Parecía como si estuviera comportándome de manera mecánica en vez de centrarme en lo que era importante para mí."}]}]$j$::jsonb),
  ('mapa_who5', 'cuestionario', $t$MAPA 4 de 4 · Bienestar$t$, $t$Evaluación · MAPA (WHO-5)$t$, $t$Son 5 frases sobre las últimas dos semanas.$t$, $j$[{"tipo":"cuestionario","instruccion":"Pensando en las últimas dos semanas, ¿con qué frecuencia te has sentido así?","rango":{"min":0,"max":5,"extremos":["En ningún momento","Todo el tiempo"]},"puntaje":"ninguno","items":[{"clave":"who1","texto":"Me he sentido alegre y de buen humor."},{"clave":"who2","texto":"Me he sentido tranquilo/a y relajado/a."},{"clave":"who3","texto":"Me he sentido activo/a y con energía."},{"clave":"who4","texto":"Me he despertado sintiéndome fresco/a y descansado/a."},{"clave":"who5","texto":"Mi vida diaria ha estado llena de cosas que me interesan."}]}]$j$::jsonb)
on conflict (clave) do update set titulo = excluded.titulo, enfoque = excluded.enfoque,
  intro = excluded.intro, campos = excluded.campos, actualizado_en = now();


-- ════════════════════════════════════════════════════════════════════════════
-- Dafne 2.0 · Políticas RLS   (Fase 0)
-- ════════════════════════════════════════════════════════════════════════════
--
-- Se ejecuta DESPUÉS de 00_base.sql y 01_esquema_caso.sql. Hasta ahora todas
-- las tablas tenían RLS activo y ninguna política, es decir, cerradas. Este
-- archivo abre exactamente lo necesario:
--
--   TERAPEUTA  ve y edita los casos de SUS pacientes (terapeuta_paciente
--              vigente). No ve pacientes de colegas.
--   ADMIN      gestiona el equipo y las asignaciones de su organización y lee
--              la auditoría. NO lee casos clínicos por ser admin.
--   PACIENTE   ve su propia ficha, sus consentimientos y su uso. No ve NADA
--              del caso clínico (formulación, ARF, notas). Lo que la app del
--              paciente necesite del caso se le dará por funciones concretas.
--   ANÓNIMO    nada.
--
-- Nota: el asesor de seguridad de Supabase avisa (lint 0029) de que las RPC
-- `security definer` son ejecutables por usuarios autenticados. Es deliberado:
-- son la única puerta de escritura y cada una comprueba quién llama.
--
-- Las escrituras con reglas de negocio (crear paciente, invitar, consentir,
-- alertar) no tienen política de INSERT: solo existen como RPC en 00_base.sql.
-- ════════════════════════════════════════════════════════════════════════════

-- El admin necesita saber si un paciente es de su organización sin poder leer
-- la fila por RLS (no es su terapeuta).
create function app.paciente_de_mi_org(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pacientes
                 where id = p and organizacion_id = app.mi_organizacion());
$$;
revoke execute on function app.paciente_de_mi_org(uuid) from public, anon;
grant  execute on function app.paciente_de_mi_org(uuid) to authenticated;


-- ════════════════════════════════════════════════════════════════════════════
-- 1 · EQUIPO
-- ════════════════════════════════════════════════════════════════════════════

create policy org_miembros on organizaciones for select to authenticated
  using (id = app.mi_organizacion());

-- Cada terapeuta ve a sus colegas de organización (para coterapia).
create policy terapeutas_colegas on terapeutas for select to authenticated
  using (organizacion_id = app.mi_organizacion());

create policy terapeutas_admin on terapeutas for all to authenticated
  using      (app.soy_admin() and organizacion_id = app.mi_organizacion())
  with check (app.soy_admin() and organizacion_id = app.mi_organizacion());

create policy kernels_lectura on kernels for select to authenticated
  using (app.mi_organizacion() is not null);

create policy kernels_admin on kernels for all to authenticated
  using (app.soy_admin()) with check (app.soy_admin());


-- ════════════════════════════════════════════════════════════════════════════
-- 2 · PACIENTES
-- ════════════════════════════════════════════════════════════════════════════

create policy pacientes_terapeuta on pacientes for select to authenticated
  using (app.soy_terapeuta_de(id));

create policy pacientes_terapeuta_edita on pacientes for update to authenticated
  using (app.soy_terapeuta_de(id)) with check (app.soy_terapeuta_de(id));

create policy pacientes_admin on pacientes for select to authenticated
  using (app.soy_admin() and organizacion_id = app.mi_organizacion());

create policy pacientes_propio on pacientes for select to authenticated
  using (usuario_id = (select auth.uid()));

-- Un terapeuta no puede tocar usuario_id ni organizacion_id: si pudiera, se
-- vincularía a sí mismo como si fuera el paciente.
revoke update on pacientes from authenticated;
grant  update (nombre_visible, seudonimo, menor_de_15, representante, activo)
  on pacientes to authenticated;

create policy asignaciones_propias on terapeuta_paciente for select to authenticated
  using (terapeuta_id = (select auth.uid()) or app.soy_terapeuta_de(paciente_id));

create policy asignaciones_admin on terapeuta_paciente for all to authenticated
  using      (app.soy_admin() and app.paciente_de_mi_org(paciente_id))
  with check (app.soy_admin() and app.paciente_de_mi_org(paciente_id));


-- ════════════════════════════════════════════════════════════════════════════
-- 3 · APP DEL PACIENTE
-- ════════════════════════════════════════════════════════════════════════════

-- Estado de la invitación (pendiente / usada / vencida). El hash no sirve de
-- nada fuera de la base, pero tampoco hace falta mostrarlo.
create policy invitaciones_terapeuta on invitaciones for select to authenticated
  using (app.soy_terapeuta_de(paciente_id));
revoke select on invitaciones from authenticated;
grant  select (id, paciente_id, creada_por, creada_en, expira_en, usada_en)
  on invitaciones to authenticated;

-- El terapeuta necesita saber qué módulos tiene activos su paciente.
create policy consentimientos_lectura on consentimientos for select to authenticated
  using (paciente_id = app.mi_paciente_id() or app.soy_terapeuta_de(paciente_id));

-- Las alertas se cambian de estado con atender_alerta(), no con UPDATE.
create policy alertas_terapeuta on alertas for select to authenticated
  using (app.soy_terapeuta_de(paciente_id));

create policy uso_lectura on uso_diario for select to authenticated
  using (paciente_id = app.mi_paciente_id() or app.soy_terapeuta_de(paciente_id));

create policy auditoria_admin on registro_accesos for select to authenticated
  using (app.soy_admin() and (paciente_id is null or app.paciente_de_mi_org(paciente_id)));


-- ════════════════════════════════════════════════════════════════════════════
-- 4 · CASO CLÍNICO (tablas de 01_esquema_caso.sql)
-- ════════════════════════════════════════════════════════════════════════════
-- Todo cuelga de `casos`. Las tablas hijas no repiten la regla: preguntan si
-- el caso (o la fila padre) es visible, y esa consulta ya pasa por el RLS de
-- `casos`. Así la regla vive en un solo sitio.

create policy casos_terapeuta on casos for all to authenticated
  using      (app.soy_terapeuta_de(paciente_id))
  with check (app.soy_terapeuta_de(paciente_id));

do $$
declare t text;
begin
  -- tablas con caso_id directo
  foreach t in array array[
    'caso_paciente_datos','nodos','aristas','ciclo_principal','arf_versiones',
    'eemm_notas','formulacion','formulacion_objetivos','historia_campos',
    'protocolos_caso','sesiones','rumbo_registros','mapa_registros',
    'compuertas','medida_vinculos'
  ] loop
    execute format(
      'create policy %I on %I for all to authenticated
         using      (exists (select 1 from public.casos c where c.id = %I.caso_id))
         with check (exists (select 1 from public.casos c where c.id = %I.caso_id))',
      t || '_por_caso', t, t, t);
  end loop;
end $$;

-- tablas nietas: tabla, columna FK, tabla padre
do $$
declare r record;
begin
  for r in select * from (values
    ('nodo_kernels',        'nodo_id',      'nodos'),
    ('sesion_medidas',      'sesion_id',    'sesiones'),
    ('sesion_marcadores',   'sesion_id',    'sesiones'),
    ('sesion_supervision',  'sesion_id',    'sesiones'),
    ('rumbo_items',         'registro_id',  'rumbo_registros'),
    ('mapa_hexaflex',       'registro_id',  'mapa_registros'),
    ('compuerta_evidencia', 'compuerta_id', 'compuertas'),
    ('compuerta_preguntas', 'compuerta_id', 'compuertas')
  ) as v(tabla, fk, padre) loop
    execute format(
      'create policy %I on %I for all to authenticated
         using      (exists (select 1 from public.%I p where p.id = %I.%I))
         with check (exists (select 1 from public.%I p where p.id = %I.%I))',
      r.tabla || '_por_padre', r.tabla,
      r.padre, r.tabla, r.fk,
      r.padre, r.tabla, r.fk);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'casos','caso_paciente_datos','nodos','nodo_kernels','aristas',
    'ciclo_principal','arf_versiones','eemm_notas','formulacion',
    'formulacion_objetivos','historia_campos','protocolos_caso','sesiones',
    'sesion_medidas','sesion_marcadores','sesion_supervision','rumbo_registros',
    'rumbo_items','mapa_registros','mapa_hexaflex','compuertas',
    'compuerta_evidencia','compuerta_preguntas','medida_vinculos'
  ] loop
    execute format('revoke all on %I from anon', t);
  end loop;
end $$;

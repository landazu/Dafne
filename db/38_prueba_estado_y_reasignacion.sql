-- ═══════════════════════════════════════════════════════════════════════════
-- 38 · Prueba del estado del paciente y la reasignación (db/37)   (no deja rastro)
-- ═══════════════════════════════════════════════════════════════════════════
-- Estado: lo cambia su terapeuta o un admin de su organización, nadie más. Con
-- alta o baja no se asignan tareas ni se anotan avisos; con pausa todo sigue;
-- las alertas de riesgo llegan en cualquier estado. Reasignar: solo admin de la
-- misma organización, a un terapeuta activo que firmó; el anterior se cierra o
-- se queda de coterapeuta; el admin no gana acceso al caso.
-- Termina en ROLLBACK. Resultado esperado: "PRUEBA ESTADO Y REASIGNACION: OK (20/20)".
-- ═══════════════════════════════════════════════════════════════════════════

begin;
do $$
declare
  ad uuid := gen_random_uuid(); ox uuid := gen_random_uuid();
  t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid(); t3 uuid := gen_random_uuid(); t4 uuid := gen_random_uuid();
  org uuid; orgb uuid; pa uuid; mat uuid; n int; ok int := 0; fallo boolean; v_nota text;
  c_ad text; c_ox text; c_t1 text; c_t2 text;
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[ad, ox, t1, t2, t3, t4]) x;
  insert into organizaciones (nombre) values ('EJE (prueba estado)') returning id into org;
  insert into organizaciones (nombre) values ('Otra org (prueba estado)') returning id into orgb;
  insert into terapeutas (id, organizacion_id, nombre, correo, rol, confidencialidad_firmada_en, activo) values
    (ad, org,  'Admin A',        'ad@ejemplo.invalid', 'admin',     now(), true),
    (t1, org,  'Terapeuta 1',    't1@ejemplo.invalid', 'terapeuta', now(), true),
    (t2, org,  'Terapeuta 2',    't2@ejemplo.invalid', 'terapeuta', now(), true),
    (t3, org,  'Sin firmar',     't3@ejemplo.invalid', 'terapeuta', null,  true),
    (t4, org,  'Inactivo',       't4@ejemplo.invalid', 'terapeuta', now(), false),
    (ox, orgb, 'Admin B',        'ox@ejemplo.invalid', 'admin',     now(), true);
  insert into pacientes (organizacion_id, seudonimo, nombre_visible) values (org, 'P-E', 'Paciente E') returning id into pa;
  insert into terapeuta_paciente (terapeuta_id, paciente_id, principal) values (t1, pa, true);
  select id into mat from materiales where activo limit 1;

  c_ad := json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal2')::text;
  c_ox := json_build_object('sub', ox, 'role', 'authenticated', 'aal', 'aal2')::text;
  c_t1 := json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text;
  c_t2 := json_build_object('sub', t2, 'role', 'authenticated', 'aal', 'aal2')::text;

  -- 1-4 · quién cambia el estado
  perform set_config('request.jwt.claims', c_t1, true); set local role authenticated;
  perform cambiar_estado_paciente(pa, 'pausa', '  Viaja dos meses  ');
  reset role;
  select estado_nota into v_nota from pacientes where id = pa;
  if (select estado from pacientes where id = pa) <> 'pausa' or v_nota <> 'Viaja dos meses'
    then raise exception 'FALLO: su terapeuta pone la pausa con su nota limpia'; end if; ok := ok + 1;
  perform set_config('request.jwt.claims', c_t2, true); set local role authenticated;
  begin perform cambiar_estado_paciente(pa, 'alta'); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  reset role;
  if not fallo then raise exception 'FALLO: un terapeuta que no lo lleva no cambia el estado'; end if; ok := ok + 1;
  perform set_config('request.jwt.claims', c_ox, true); set local role authenticated;
  begin perform cambiar_estado_paciente(pa, 'alta'); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  reset role;
  if not fallo then raise exception 'FALLO: un admin de otra organización no cambia el estado'; end if; ok := ok + 1;
  perform set_config('request.jwt.claims', c_ad, true); set local role authenticated;
  perform cambiar_estado_paciente(pa, 'alta', 'Cumplió los objetivos');
  reset role;
  if (select estado from pacientes where id = pa) <> 'alta' then raise exception 'FALLO: el admin de su organización sí'; end if; ok := ok + 1;

  -- 5-8 · con alta no hay tareas ni avisos; con pausa sí; la alerta de riesgo llega siempre
  begin insert into tareas (paciente_id, material_id) values (pa, mat); fallo := false;
  exception when others then fallo := sqlerrm like '%dado de alta o de baja%'; end;
  if not fallo then raise exception 'FALLO: con alta no se asignan tareas'; end if; ok := ok + 1;
  perform app.anotar_aviso(pa, 'tarea');
  select count(*) into n from avisos where paciente_id = pa;
  if n <> 0 then raise exception 'FALLO: con alta no se anotan avisos (hay %)', n; end if; ok := ok + 1;
  insert into alertas (paciente_id, origen, nivel) values (pa, 'diario', 3);
  select count(*) into n from avisos_alerta aa join alertas a on a.id = aa.alerta_id where a.paciente_id = pa and aa.terapeuta_id = t1;
  if n <> 1 then raise exception 'FALLO: la alerta de riesgo llega aunque esté de alta (%)', n; end if; ok := ok + 1;
  update pacientes set estado = 'pausa' where id = pa;
  insert into tareas (paciente_id, material_id) values (pa, mat);
  perform app.anotar_aviso(pa, 'tarea');
  select count(*) into n from avisos where paciente_id = pa;
  if n <> 1 then raise exception 'FALLO: con pausa todo sigue (avisos %)', n; end if; ok := ok + 1;
  update pacientes set estado = 'activo' where id = pa;

  -- 9-14 · quién puede reasignar y a quién
  perform set_config('request.jwt.claims', c_t1, true); set local role authenticated;
  begin perform reasignar_paciente(pa, t2); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  reset role;
  if not fallo then raise exception 'FALLO: un terapeuta no reasigna'; end if; ok := ok + 1;
  perform set_config('request.jwt.claims', c_ox, true); set local role authenticated;
  begin perform reasignar_paciente(pa, t2); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  reset role;
  if not fallo then raise exception 'FALLO: un admin de otra organización no reasigna'; end if; ok := ok + 1;
  perform set_config('request.jwt.claims', c_ad, true); set local role authenticated;
  begin perform reasignar_paciente(pa, t3); fallo := false;
  exception when others then fallo := sqlstate = '22023'; end;
  if not fallo then raise exception 'FALLO: no se reasigna a quien no firmó'; end if; ok := ok + 1;
  begin perform reasignar_paciente(pa, t4); fallo := false;
  exception when others then fallo := sqlstate = '22023'; end;
  if not fallo then raise exception 'FALLO: no se reasigna a un inactivo'; end if; ok := ok + 1;
  begin perform reasignar_paciente(pa, t1); fallo := false;
  exception when others then fallo := sqlerrm like '%ya es su terapeuta principal%'; end;
  if not fallo then raise exception 'FALLO: no se reasigna a quien ya lo lleva'; end if; ok := ok + 1;
  begin perform reasignar_paciente(pa, ox); fallo := false;
  exception when others then fallo := sqlstate = '22023'; end;
  if not fallo then raise exception 'FALLO: no se reasigna a alguien de otra organización'; end if; ok := ok + 1;

  -- 15-17 · reasignar cerrando al anterior; el admin no gana acceso
  perform reasignar_paciente(pa, t2, false, ' Se muda de ciudad ');
  reset role;
  if not exists (select 1 from terapeuta_paciente where terapeuta_id = t1 and paciente_id = pa and hasta is not null and not principal and motivo_cierre = 'Se muda de ciudad')
     or not exists (select 1 from terapeuta_paciente where terapeuta_id = t2 and paciente_id = pa and principal and hasta is null)
    then raise exception 'FALLO: t1 queda cerrado con su motivo y t2 como principal'; end if; ok := ok + 1;
  perform set_config('request.jwt.claims', c_t2, true); set local role authenticated;
  select count(*) into n from pacientes; reset role;
  if n <> 1 then raise exception 'FALLO: el nuevo terapeuta ve al paciente (ve %)', n; end if;
  perform set_config('request.jwt.claims', c_t1, true); set local role authenticated;
  select count(*) into n from pacientes; reset role;
  if n <> 0 then raise exception 'FALLO: el anterior ya no lo ve (ve %)', n; end if; ok := ok + 1;
  perform set_config('request.jwt.claims', c_ad, true); set local role authenticated;
  select count(*) into n from casos; reset role;
  if n <> 0 then raise exception 'FALLO: el admin no gana acceso a los casos (ve %)', n; end if; ok := ok + 1;

  -- 18 · volver al anterior conservando a quien salía como coterapeuta
  perform set_config('request.jwt.claims', c_ad, true); set local role authenticated;
  perform reasignar_paciente(pa, t1, true);
  reset role;
  if not exists (select 1 from terapeuta_paciente where terapeuta_id = t1 and paciente_id = pa and principal and hasta is null)
     or not exists (select 1 from terapeuta_paciente where terapeuta_id = t2 and paciente_id = pa and not principal and hasta is null)
    then raise exception 'FALLO: t1 vuelve como principal y t2 queda de coterapeuta'; end if; ok := ok + 1;

  -- 19-20 · lista del admin
  perform set_config('request.jwt.claims', c_ad, true); set local role authenticated;
  select count(*) into n from listar_pacientes_equipo() where id = pa and principal_nombre = 'Terapeuta 1' and coterapeutas = 1;
  reset role;
  if n <> 1 then raise exception 'FALLO: el admin ve al paciente con su principal y coterapeutas'; end if; ok := ok + 1;
  perform set_config('request.jwt.claims', c_t1, true); set local role authenticated;
  begin perform * from listar_pacientes_equipo(); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  reset role;
  perform set_config('request.jwt.claims', c_ox, true); set local role authenticated;
  select count(*) into n from listar_pacientes_equipo() where id = pa;
  reset role;
  if not fallo or n <> 0 then raise exception 'FALLO: la lista es solo del admin de la propia organización (%)', n; end if; ok := ok + 1;

  if ok <> 20 then raise exception 'FALLO: se esperaban 20 comprobaciones y hubo %', ok; end if;
end $$;
select 'PRUEBA ESTADO Y REASIGNACION: OK (20/20)' as resultado;
rollback;

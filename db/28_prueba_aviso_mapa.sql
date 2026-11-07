-- ═══════════════════════════════════════════════════════════════════════════
-- 28 · Prueba de compartir el mapa desde Dafne y su aviso   (no deja rastro)
-- ═══════════════════════════════════════════════════════════════════════════
-- Complementa a 26_prueba_mapa.sql (que prueba la tabla de db/25). Aquí se
-- prueba lo que hace dafne-enviar.js: ligar los pasos a nodos del caso, y que
-- compartir un mapa anote UN aviso de correo (db/27). Termina en ROLLBACK.
-- Resultado esperado: una fila "PRUEBA APP MAPA: OK (6/6)".
-- ═══════════════════════════════════════════════════════════════════════════

begin;

do $$
declare
  t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid(); u1 uuid := gen_random_uuid();
  org uuid; pa uuid; caso uuid; nodo1 uuid; nodo2 uuid; m1 uuid;
  n int; ok int := 0; fallo boolean; j jsonb;
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[t1, t2, u1]) x;
  insert into organizaciones (nombre) values ('EJE (prueba app mapa)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, confidencialidad_firmada_en) values
    (t1, org, 'Terapeuta Uno', 't1@ejemplo.invalid', now()), (t2, org, 'Terapeuta Dos', 't2@ejemplo.invalid', now());

  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  pa := crear_paciente('Paciente A', 'P-A');
  reset role;
  update pacientes set usuario_id = u1 where id = pa;
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  insert into casos (paciente_id) values (pa) returning id into caso;
  insert into nodos (caso_id, id_local, etiqueta) values (caso, 3, 'Pensamiento'), (caso, 4, 'Miedo');
  -- 1 · como hace la app: busca el uuid de cada nodo por id_local y comparte
  select id into nodo1 from nodos where caso_id = caso and id_local = 3;
  select id into nodo2 from nodos where caso_id = caso and id_local = 4;
  insert into mapas_compartidos (paciente_id, caso_id, nota, contenido) values (pa, caso, 'Lo armamos juntos.',
    jsonb_build_object(
      'ciclo', jsonb_build_array(
        jsonb_build_object('nombre', 'Pienso que me van a dejar', 'descripcion', 'Aparece cuando...', 'nodo_id', nodo1),
        jsonb_build_object('nombre', 'Me da miedo', 'descripcion', 'El cuerpo se activa.', 'nodo_id', nodo2)),
      'protege', jsonb_build_array(jsonb_build_object('nombre', 'Hago deporte', 'descripcion', 'Me ayuda a bajar la activación.')),
      'rumbo',   jsonb_build_array(jsonb_build_object('nombre', 'Ser un papá presente', 'descripcion', 'Lo que más me importa.'))))
    returning id into m1;
  select count(*) into n from mapas_compartidos where id = m1 and compartido_por = t1;
  if n <> 1 then raise exception 'FALLO: T1 comparte el mapa y la base pone quién lo compartió'; end if; ok := ok + 1;

  -- 2 · el aviso: UNO, pendiente, de tipo mapa
  select count(*) into n from avisos where paciente_id = pa and tipo = 'mapa' and estado = 'pendiente';
  if n <> 1 then raise exception 'FALLO: compartir un mapa anota un aviso pendiente (hay %)', n; end if; ok := ok + 1;
  insert into mapas_compartidos (paciente_id, caso_id, contenido) values (pa, caso,
    '{"ciclo":[{"nombre":"Otro paso"}]}'::jsonb);
  select count(*) into n from avisos where paciente_id = pa and tipo = 'mapa' and estado = 'pendiente';
  if n <> 1 then raise exception 'FALLO: dos mapas seguidos no duplican el aviso (hay %)', n; end if; ok := ok + 1;

  -- 3 · un nodo de otro caso no se puede ligar
  begin
    insert into mapas_compartidos (paciente_id, contenido) values (pa, jsonb_build_object(
      'ciclo', jsonb_build_array(jsonb_build_object('nombre', 'X', 'nodo_id', gen_random_uuid()))));
    fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: un nodo ajeno al caso no se liga'; end if; ok := ok + 1;

  -- 4 · retirar un mapa lo borra; compartido no se edita
  begin update mapas_compartidos set nota = 'cambio' where id = m1; fallo := false;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: un mapa compartido no se edita'; end if; ok := ok + 1;
  delete from mapas_compartidos where id = m1;
  select count(*) into n from mapas_compartidos where id = m1;
  if n <> 0 then raise exception 'FALLO: retirar el mapa'; end if; ok := ok + 1;

  reset role;
  if ok <> 6 then raise exception 'FALLO: se esperaban 6 comprobaciones y hubo %', ok; end if;
end $$;

select 'PRUEBA APP MAPA: OK (6/6)' as resultado;

rollback;

-- ═══════════════════════════════════════════════════════════════════════════
-- 34 · Prueba del alta de terapeutas (db/33)   (no deja rastro)
-- ═══════════════════════════════════════════════════════════════════════════
-- Registrar (creado / existente / reactivado, nunca a un paciente), firmar la
-- confidencialidad (solo con aal2, una vez), equipo y activar/desactivar (solo
-- admin con aal2, solo de su organización, nunca a sí mismo), y que nadie
-- escriba `terapeutas` por la puerta de atrás.
-- Termina en ROLLBACK. Resultado esperado: "PRUEBA ALTA TERAPEUTAS: OK (19/19)".
--
-- Parte manual (envío real): ver supabase/functions/alta-terapeuta/index.ts.
-- ═══════════════════════════════════════════════════════════════════════════

begin;
do $$
declare
  ad uuid := gen_random_uuid(); nu uuid := gen_random_uuid(); ot uuid := gen_random_uuid(); pa_u uuid := gen_random_uuid(); ext uuid := gen_random_uuid();
  org uuid; org2 uuid; r text; n int; ok int := 0; fallo boolean; f timestamptz; f2 timestamptz;
  aal2 text; aal1 text; cl text;
begin
  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[ad, nu, ot, pa_u, ext]) x;
  insert into organizaciones (nombre) values ('EJE (prueba alta)') returning id into org;
  insert into organizaciones (nombre) values ('Otra org (prueba alta)') returning id into org2;
  insert into terapeutas (id, organizacion_id, nombre, correo, rol, confidencialidad_firmada_en) values
    (ad, org, 'Admin', 'ad@ejemplo.invalid', 'admin', now()),
    (ot, org2, 'De otra organización', 'ot@ejemplo.invalid', 'terapeuta', now());
  insert into pacientes (organizacion_id, usuario_id, seudonimo, nombre_visible) values (org, pa_u, 'P-X', 'Paciente X');

  aal2 := json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal2')::text;
  aal1 := json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text;

  -- 1-3 · registrar_terapeuta (lo llama la función con clave de servicio)
  r := registrar_terapeuta(nu, 'Nuevo@Ejemplo.invalid ', ' Nuevo Terapeuta ', 'terapeuta', 'emparejador', org);
  if r <> 'creado' then raise exception 'FALLO: debía crear (%)', r; end if; ok := ok + 1;
  select correo into cl from terapeutas where id = nu;
  if cl <> 'nuevo@ejemplo.invalid' or not exists (select 1 from terapeutas where id = nu and origen_alta = 'emparejador' and nombre = 'Nuevo Terapeuta' and confidencialidad_firmada_en is null and invitado_en is not null)
    then raise exception 'FALLO: correo en minúsculas, origen, nombre limpio y SIN firma (%)', cl; end if; ok := ok + 1;
  r := registrar_terapeuta(nu, 'nuevo@ejemplo.invalid', 'Nuevo Terapeuta', 'admin', 'emparejador', org);
  if r <> 'existente' then raise exception 'FALLO: segundo alta debía ser existente (%)', r; end if;
  if (select rol from terapeutas where id = nu) <> 'terapeuta' then raise exception 'FALLO: un alta repetida no cambia el rol'; end if; ok := ok + 1;
  update terapeutas set activo = false where id = nu;
  r := registrar_terapeuta(nu, 'nuevo@ejemplo.invalid', 'Nuevo Terapeuta', 'terapeuta', 'dafne', org);
  if r <> 'reactivado' or not (select activo from terapeutas where id = nu) then raise exception 'FALLO: debía reactivar (%)', r; end if; ok := ok + 1;
  begin perform registrar_terapeuta(pa_u, 'pa@ejemplo.invalid', 'Paciente X', 'terapeuta', 'dafne', org); fallo := false;
  exception when others then fallo := sqlerrm like '%paciente%'; end;
  if not fallo then raise exception 'FALLO: no se registra como terapeuta a un paciente'; end if; ok := ok + 1;
  begin perform registrar_terapeuta(ext, 'ext@ejemplo.invalid', 'Sin org', 'terapeuta', 'dafne'); fallo := false;
  exception when others then fallo := sqlerrm like '%más de una organización%'; end;
  if not fallo then raise exception 'FALLO: con varias organizaciones debe pedir cuál'; end if; ok := ok + 1;

  -- 7 · authenticated no llama a registrar_terapeuta ni escribe la tabla
  perform set_config('request.jwt.claims', aal2, true);
  set local role authenticated;
  begin perform registrar_terapeuta(ext, 'x@ejemplo.invalid', 'X', 'admin', 'dafne', org); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: un terapeuta no llama a registrar_terapeuta'; end if; ok := ok + 1;
  begin update terapeutas set rol = 'admin' where id = nu; fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: ni un admin escribe terapeutas directamente'; end if;
  begin update terapeutas set confidencialidad_firmada_en = now() where id = nu; fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: nadie firma por otro'; end if; ok := ok + 1;
  reset role;

  -- 8-9 · firmar_confidencialidad
  perform set_config('request.jwt.claims', json_build_object('sub', nu, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  begin perform firmar_confidencialidad('Nuevo Terapeuta'); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: firmar exige aal2'; end if; ok := ok + 1;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', nu, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  begin perform crear_paciente('Paciente N', 'P-N'); fallo := false;
  exception when others then fallo := sqlerrm like '%confidencialidad%'; end;
  if not fallo then raise exception 'FALLO: sin firma no se crean pacientes'; end if; ok := ok + 1;
  begin perform firmar_confidencialidad('  ab '); fallo := false;
  exception when others then fallo := sqlerrm like '%nombre completo%'; end;
  if not fallo then raise exception 'FALLO: la firma pide un nombre'; end if; ok := ok + 1;
  perform firmar_confidencialidad('Nuevo Terapeuta');
  reset role;
  select confidencialidad_firmada_en into f from terapeutas where id = nu;
  if f is null or (select firma_confidencialidad_nombre from terapeutas where id = nu) <> 'Nuevo Terapeuta'
    then raise exception 'FALLO: debía quedar firmada con su nombre'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', nu, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  perform firmar_confidencialidad('Otro Nombre');
  perform crear_paciente('Paciente N', 'P-N');   -- ahora sí
  reset role;
  select confidencialidad_firmada_en into f2 from terapeutas where id = nu;
  if f2 <> f or (select firma_confidencialidad_nombre from terapeutas where id = nu) <> 'Nuevo Terapeuta'
    then raise exception 'FALLO: firmar otra vez no cambia fecha ni nombre'; end if; ok := ok + 1;

  -- 10-12 · equipo
  perform set_config('request.jwt.claims', aal1, true);
  set local role authenticated;
  begin perform * from listar_equipo(); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: el equipo exige aal2'; end if; ok := ok + 1;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', nu, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  begin perform * from listar_equipo(); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: un terapeuta no admin no ve el equipo'; end if; ok := ok + 1;
  reset role;
  perform set_config('request.jwt.claims', aal2, true);
  set local role authenticated;
  select count(*) into n from listar_equipo();
  if n <> 2 or exists (select 1 from listar_equipo() where id = ot) then raise exception 'FALLO: el admin ve a su equipo (2) y no a otra organización (%)', n; end if; ok := ok + 1;

  -- 13-16 · activar / desactivar
  perform cambiar_activo_terapeuta(nu, false);
  begin perform cambiar_activo_terapeuta(ad, false); fallo := false;
  exception when others then fallo := sqlerrm like '%propia cuenta%'; end;
  if not fallo then raise exception 'FALLO: no se desactiva a sí mismo'; end if; ok := ok + 1;
  begin perform cambiar_activo_terapeuta(ot, false); fallo := false;
  exception when others then fallo := sqlstate = 'P0002'; end;
  if not fallo then raise exception 'FALLO: no toca a otra organización'; end if; ok := ok + 1;
  reset role;
  if (select activo from terapeutas where id = nu) or not (select activo from terapeutas where id = ot)
    then raise exception 'FALLO: se desactiva solo a quien se pidió'; end if; ok := ok + 1;
  if verificar_secreto_altas('no-es-el-secreto') or exists (select 1 from vault.secrets where name = 'altas_secreto') is not true
    then raise exception 'FALLO: el secreto existe y uno falso no pasa'; end if; ok := ok + 1;

  if ok <> 19 then raise exception 'FALLO: se esperaban 19 comprobaciones y hubo %', ok; end if;
end $$;
select 'PRUEBA ALTA TERAPEUTAS: OK (19/19)' as resultado;
rollback;

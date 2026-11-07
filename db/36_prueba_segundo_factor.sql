-- ════════════════════════════════════════════════════════════════════════════
-- 36 · Prueba de 35_segundo_factor_en_la_base   (no deja rastro)
-- ════════════════════════════════════════════════════════════════════════════
-- Un terapeuta con la sesión completa (aal2) ve y escribe lo suyo. El MISMO
-- terapeuta con solo la contraseña (aal1), o con un token sin `aal`, no ve ni
-- escribe nada clínico; solo su propio perfil. Un admin igual. El paciente, que
-- entra sin segundo factor, sigue funcionando.
-- Resultado esperado: "PRUEBA SEGUNDO FACTOR: OK (14/14)".
-- ════════════════════════════════════════════════════════════════════════════

begin;
do $$
declare
  t1 uuid := gen_random_uuid(); ad uuid := gen_random_uuid(); u1 uuid := gen_random_uuid();
  org uuid; pa uuid; caso uuid; n int; ok int := 0; fallo boolean; j jsonb;
  t1_aal2 text; t1_aal1 text; t1_sin text; ad_aal1 text; ad_aal2 text; u1_aal1 text;
  blanco jsonb := '{"version":"1.2","app":"DAFNE","patient":{"name":"Paciente A"},"nodes":[],"edges":[],"sessions":[]}';
begin
  t1_aal2 := json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal2')::text;
  t1_aal1 := json_build_object('sub', t1, 'role', 'authenticated', 'aal', 'aal1')::text;
  t1_sin  := json_build_object('sub', t1, 'role', 'authenticated')::text;
  ad_aal1 := json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text;
  ad_aal2 := json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal2')::text;
  u1_aal1 := json_build_object('sub', u1, 'role', 'authenticated', 'aal', 'aal1')::text;

  insert into auth.users (id, email, aud, role)
  select x, 'prueba-' || x || '@ejemplo.invalid', 'authenticated', 'authenticated' from unnest(array[t1, ad, u1]) x;
  insert into organizaciones (nombre) values ('EJE (prueba 36)') returning id into org;
  insert into terapeutas (id, organizacion_id, nombre, correo, rol, confidencialidad_firmada_en) values
    (t1, org, 'Terapeuta Uno', 't1@ejemplo.invalid', 'terapeuta', now()),
    (ad, org, 'Admin',         'ad@ejemplo.invalid', 'admin',     now());

  -- ── Con la sesión completa todo funciona como antes ──────────────────────
  perform set_config('request.jwt.claims', t1_aal2, true);
  set local role authenticated;
  pa   := crear_paciente('Paciente A', 'P-A');
  caso := importar_caso(pa, blanco);
  insert into terapeuta_preferencias (terapeuta_id) values (t1);
  reset role;
  update pacientes set usuario_id = u1 where id = pa;
  insert into alertas (paciente_id, origen, nivel) values (pa, 'diario', 2);

  perform set_config('request.jwt.claims', t1_aal2, true);
  set local role authenticated;
  if (select count(*) from pacientes) <> 1 or (select count(*) from casos) <> 1
     or (select count(*) from alertas) <> 1 or (select count(*) from terapeuta_paciente) <> 1
     or (select count(*) from avisos_alerta) <> 1 or (select count(*) from terapeuta_preferencias) <> 1
     or (select count(*) from organizaciones) <> 1 or (select count(*) from terapeutas) <> 2 then
    raise exception 'FALLO: con aal2 el terapeuta ve lo suyo';
  end if; ok := ok + 1;                                                        -- 1
  j := cargar_caso(caso);
  if j is null then raise exception 'FALLO: con aal2 carga su caso'; end if; ok := ok + 1;   -- 2
  reset role;

  -- ── Solo con la contraseña: nada clínico ─────────────────────────────────
  perform set_config('request.jwt.claims', t1_aal1, true);
  set local role authenticated;
  select (select count(*) from pacientes) + (select count(*) from casos) + (select count(*) from alertas)
       + (select count(*) from terapeuta_paciente) + (select count(*) from avisos_alerta)
       + (select count(*) from terapeuta_preferencias) + (select count(*) from organizaciones)
       + (select count(*) from terapeutas) + (select count(*) from consentimientos)
       + (select count(*) from invitaciones) + (select count(*) from tareas)
       + (select count(*) from mapas_compartidos) + (select count(*) from kernels)
       + (select count(*) from materiales) + (select count(*) from registro_accesos)
    into n;
  if n <> 0 then raise exception 'FALLO: con aal1 el terapeuta no ve nada (vio % filas)', n; end if; ok := ok + 1;   -- 3

  begin j := cargar_caso(caso); fallo := j is null;
  exception when others then fallo := true; end;
  if not fallo then raise exception 'FALLO: con aal1 no carga el caso'; end if; ok := ok + 1;   -- 4

  begin perform crear_paciente('Paciente B', 'P-B'); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: con aal1 no crea pacientes'; end if; ok := ok + 1;   -- 5

  begin perform crear_invitacion(pa); fallo := false;
  exception when others then fallo := sqlerrm like '%No eres terapeuta%'; end;
  if not fallo then raise exception 'FALLO: con aal1 no invita'; end if; ok := ok + 1;   -- 6

  begin perform importar_caso(pa, blanco); fallo := false;
  exception when others then fallo := sqlerrm like '%No eres el terapeuta%'; end;
  if not fallo then raise exception 'FALLO: con aal1 no importa casos'; end if; ok := ok + 1;   -- 7

  update pacientes set nombre_visible = 'Cambiado' where id = pa;
  get diagnostics n = row_count;
  begin insert into terapeuta_preferencias (terapeuta_id) values (t1)
          on conflict (terapeuta_id) do update set config = excluded.config; fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if n <> 0 or not fallo then raise exception 'FALLO: con aal1 no escribe pacientes ni preferencias'; end if; ok := ok + 1;   -- 8

  if (select count(*) from mi_perfil()) <> 1 then
    raise exception 'FALLO: con aal1 mi_perfil sigue respondiendo (Dafne lo usa antes del código)';
  end if; ok := ok + 1;                                                        -- 9
  reset role;

  -- ── Un token sin `aal` cuenta como incompleto ────────────────────────────
  perform set_config('request.jwt.claims', t1_sin, true);
  set local role authenticated;
  if (select count(*) from pacientes) + (select count(*) from casos) <> 0 then
    raise exception 'FALLO: sin aal no ve nada';
  end if; ok := ok + 1;                                                        -- 10
  reset role;

  -- ── El admin: aal1 nada, aal2 su auditoría ───────────────────────────────
  perform set_config('request.jwt.claims', ad_aal1, true);
  set local role authenticated;
  if (select count(*) from registro_accesos) + (select count(*) from pacientes) <> 0 then
    raise exception 'FALLO: el admin con aal1 no ve auditoría ni pacientes';
  end if;
  begin perform * from listar_equipo(); fallo := false;
  exception when insufficient_privilege then fallo := true; end;
  if not fallo then raise exception 'FALLO: el admin con aal1 no ve el equipo'; end if; ok := ok + 1;   -- 11
  reset role;
  perform set_config('request.jwt.claims', ad_aal2, true);
  set local role authenticated;
  if (select count(*) from registro_accesos where paciente_id = pa) = 0 or (select count(*) from pacientes) <> 1 then
    raise exception 'FALLO: el admin con aal2 ve la auditoría y los pacientes de su organización';
  end if; ok := ok + 1;                                                        -- 12
  reset role;

  -- ── El paciente entra sin segundo factor y nada cambia para él ───────────
  perform set_config('request.jwt.claims', u1_aal1, true);
  set local role authenticated;
  if (select count(*) from pacientes) <> 1 then raise exception 'FALLO: el paciente ve su ficha'; end if;
  perform otorgar_consentimiento('diario', 'diario-v1', repeat('a', 64), 'titular');
  if not app.consiento('diario') then raise exception 'FALLO: el paciente consiente con aal1'; end if; ok := ok + 1;   -- 13
  perform registrar_alerta_privada('chat', 2::smallint);
  j := mis_tareas();
  if jsonb_typeof(j) <> 'array' then raise exception 'FALLO: el paciente lee sus tareas'; end if; ok := ok + 1;   -- 14
  reset role;

  if ok <> 14 then raise exception 'FALLO: % de 14', ok; end if;
end $$;
select 'PRUEBA SEGUNDO FACTOR: OK (14/14)' as resultado;
rollback;

-- ═══════════════════════════════════════════════════════════════════════════
-- 17 · Prueba de lo que Dafne (terapeuta) hace con invitaciones y alertas
-- ═══════════════════════════════════════════════════════════════════════════
--
-- No es una migración. Se hace pasar por el terapeuta de prueba y por el otro
-- (regla 3 de db/README.md) y comprueba lo que usa la pantalla "Mis pacientes":
--   1-4   crear_invitacion devuelve un token; el terapeuta ve la invitación sin
--         el hash; una invitación nueva anula la pendiente
--   5-7   ve la alerta (sin contenido) y la pasa a vista y a atendida
--   8-10  otro terapeuta no ve, no atiende y no invita
--   11    limpieza: borra el paciente de prueba que creó
-- Al 21 oct 2026 en dafne-pruebas: 11/11 OK.
--
-- Uso: SQL Editor de dafne-pruebas. Crea y borra su propio paciente.
-- ═══════════════════════════════════════════════════════════════════════════

create temp table res(paso int, nombre text, ok boolean, detalle text);
create temp table ctx(pac uuid, tok text, al uuid);
grant all on res, ctx to authenticated;
select set_config('request.jwt.claims','{"sub":"c0ae02af-2ae9-4c63-bc05-e65af7ae4845","role":"authenticated","aal":"aal2"}',false);
set role authenticated;

insert into ctx(pac) select public.crear_paciente('Prueba invitación (borrar)','PI-TMP',false,null);
update ctx set tok = public.crear_invitacion(pac);
insert into res select 1,'crear_invitacion devuelve un token', (select length(tok) >= 20 from ctx), (select 'longitud='||length(tok) from ctx);
insert into res select 2,'el terapeuta ve la invitación pendiente, sin el hash',
  count(*) = 1 and bool_and(usada_en is null and expira_en > now()), 'filas='||count(*)
  from public.invitaciones where paciente_id = (select pac from ctx);
do $t$ begin
  begin perform token_hash from public.invitaciones limit 1;
    insert into res values (3,'token_hash NO se puede leer', false, 'SÍ se pudo leer');
  exception when insufficient_privilege then insert into res values (3,'token_hash NO se puede leer', true, 'permiso denegado');
  end;
end $t$;
update ctx set tok = public.crear_invitacion(pac);
insert into res select 4,'una invitación nueva anula la pendiente anterior',
  (select count(*) from public.invitaciones where paciente_id=(select pac from ctx) and usada_en is null and expira_en > now()) = 1,
  (select 'vigentes='||count(*) from public.invitaciones where paciente_id=(select pac from ctx) and usada_en is null and expira_en > now());

reset role;
-- La alerta la crea el paciente desde su app; aquí se inserta como postgres.
insert into public.alertas (paciente_id, origen, nivel) select pac, 'diario', 3 from ctx;
update ctx set al = (select id from public.alertas where paciente_id = pac limit 1);
select set_config('request.jwt.claims','{"sub":"c0ae02af-2ae9-4c63-bc05-e65af7ae4845","role":"authenticated","aal":"aal2"}',false);
set role authenticated;

insert into res select 5,'el terapeuta ve la alerta (con el nombre del paciente)',
  count(*) = 1, 'filas='||count(*)||' nombre='||coalesce(max(p.nombre_visible),'?')
  from public.alertas a join public.pacientes p on p.id = a.paciente_id where a.paciente_id = (select pac from ctx) and a.estado = 'nueva';
select public.atender_alerta((select al from ctx), 'vista');
insert into res select 6,'atender_alerta → vista', (select estado = 'vista' from public.alertas where id=(select al from ctx)), 'ok';
select public.atender_alerta((select al from ctx), 'atendida');
insert into res select 7,'atender_alerta → atendida (queda quién y cuándo)',
  (select estado = 'atendida' and atendida_por is not null and atendida_en is not null from public.alertas where id=(select al from ctx)), 'ok';

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated","aal":"aal2"}',false);
insert into res select 8,'otro terapeuta no ve la invitación ni la alerta',
  (select count(*) from public.invitaciones where paciente_id=(select pac from ctx)) = 0
  and (select count(*) from public.alertas where paciente_id=(select pac from ctx)) = 0, 'ok';
do $t$ begin
  begin perform public.atender_alerta((select al from ctx), 'vista');
    insert into res values (9,'otro terapeuta no puede atender la alerta', false, 'SÍ pudo');
  exception when others then insert into res values (9,'otro terapeuta no puede atender la alerta', true, 'rechazado');
  end;
  begin perform public.crear_invitacion((select pac from ctx));
    insert into res values (10,'otro terapeuta no puede invitar', false, 'SÍ pudo');
  exception when others then insert into res values (10,'otro terapeuta no puede invitar', true, 'rechazado');
  end;
end $t$;

reset role;
delete from public.pacientes where id = (select pac from ctx);
insert into res select 11,'limpieza: el paciente de prueba se borró', not exists (select 1 from public.pacientes where nombre_visible like 'Prueba invitación%'), 'ok';
select paso, nombre, case when ok then 'OK' else 'FALLA' end as estado, detalle from res order by paso;

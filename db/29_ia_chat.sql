-- ════════════════════════════════════════════════════════════════════════════
-- 29 · IA en el chat, paso 1: entender y dirigir   (app del paciente)
-- ════════════════════════════════════════════════════════════════════════════
--
-- Decisión de David (22 oct 2026): el paciente puede escribirle a Dafne con
-- sus palabras ("quiero ver lo del martes") y Dafne lo lleva a lo que la app
-- ya hace. La IA NO conversa de terapia: solo entiende y dirige.
--
-- La llamada a la IA la hace la Edge Function `dafne-entender`, con la sesión
-- del paciente. Antes de cada llamada pide turno aquí:
--   · que sea un paciente activo,
--   · que tenga vigente el consentimiento de la app (módulo `chat`),
--   · y que no haya pasado el límite del día (límite suave: empuja hacia la
--     vida y la sesión, no hacia más chat).
--
-- Lo único que se guarda es CUÁNTAS veces se usó por día. Nunca el texto.
-- El consentimiento de la app (v0.4, §3 y §4) ya cubre esto: las
-- conversaciones con Dafne son privadas, el texto se procesa en Anthropic,
-- EJE no lo guarda y la IA no recibe el nombre.
-- ════════════════════════════════════════════════════════════════════════════

create table uso_ia (
  paciente_id  uuid not null references pacientes(id) on delete cascade,
  dia          date not null,
  n            int  not null default 0 check (n >= 0),
  primary key (paciente_id, dia)
);

alter table uso_ia enable row level security;
revoke all on uso_ia from anon, authenticated;
grant select on uso_ia to authenticated;

-- El paciente ve sus propios conteos (es parte de su derecho de acceso). Nadie
-- más los lee desde la app; se escriben solo con pedir_turno_ia().
create policy uso_ia_paciente_leer on uso_ia for select to authenticated
  using (paciente_id = app.mi_paciente_id());

-- Pide turno para una llamada a la IA. Devuelve 'ok', 'sin_paciente',
-- 'sin_consentimiento' o 'limite'. El día es el de Ecuador.
create function public.pedir_turno_ia(p_limite int default 40) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_pac uuid := app.mi_paciente_id();
  v_dia date := (now() at time zone 'America/Guayaquil')::date;
  v_n   int;
begin
  if v_pac is null then return 'sin_paciente'; end if;
  if not exists (select 1 from public.consentimientos
                  where paciente_id = v_pac and modulo = 'chat' and revocado_en is null) then
    return 'sin_consentimiento';
  end if;
  insert into public.uso_ia as u (paciente_id, dia, n) values (v_pac, v_dia, 1)
    on conflict (paciente_id, dia) do update set n = u.n + 1
    where u.n < least(greatest(p_limite, 1), 200)
    returning n into v_n;
  if v_n is null then return 'limite'; end if;
  return 'ok';
end $$;

revoke execute on function public.pedir_turno_ia(int) from public, anon;
grant  execute on function public.pedir_turno_ia(int) to authenticated;

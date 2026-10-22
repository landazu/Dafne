-- ════════════════════════════════════════════════════════════════════════════
-- 27 · Aviso por correo cuando el terapeuta comparte un mapa
-- ════════════════════════════════════════════════════════════════════════════
--
-- Migración, en DOS partes (un valor nuevo de enum no se puede usar en la misma
-- transacción en que se crea). Suma `mapa` a los avisos de db/19: cuando el
-- terapeuta comparte un mapa (db/25), el paciente recibe el mismo correo
-- discreto de siempre. Sin contenido.
-- ════════════════════════════════════════════════════════════════════════════

-- ── Parte 1 ─────────────────────────────────────────────────────────────────
alter type tipo_aviso add value if not exists 'mapa';

-- ── Parte 2 ─────────────────────────────────────────────────────────────────
create or replace function app.avisar_mapa() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform app.anotar_aviso(new.paciente_id, 'mapa');
  return new;
end $$;
revoke execute on function app.avisar_mapa() from public, anon, authenticated;

drop trigger if exists avisar_mapa on mapas_compartidos;
create trigger avisar_mapa after insert on mapas_compartidos
  for each row execute function app.avisar_mapa();

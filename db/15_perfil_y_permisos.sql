-- ════════════════════════════════════════════════════════════════════════════
-- 15 · Perfil del terapeuta para el inicio de sesión, y permisos de las RPC del caso
-- ════════════════════════════════════════════════════════════════════════════
--
-- Migración. No edita ningún archivo ya aplicado (regla 1 de db/README.md).
--
-- 1. `public.mi_perfil()` — lo que necesita el inicio de sesión de Dafne.
--    Devuelve UNA fila si quien llama es un terapeuta, y NINGUNA si no lo es.
--    Por qué una función y no un `select` a `terapeutas`:
--      · Dafne debe saber si la cuenta es de terapeuta ANTES de pedirle el
--        segundo factor, para no inscribir en MFA a una cuenta que igualmente no
--        podrá usar Dafne (p. ej. la de un paciente).
--      · El día que la base exija `aal2` a los terapeutas, un `select` a
--        `terapeutas` con una sesión de un solo factor dejará de funcionar, y
--        justo entonces es cuando hay que poder preguntar quién eres para
--        ofrecer el segundo factor. Esta función no depende del nivel.
--    Solo revela datos de la propia cuenta.
--
-- 2. Cierra a `anon` las funciones de 06_guardar_cargar_caso.sql. Las encontró
--    `03_verificacion.sql`: el anónimo podía ejecutarlas. No filtraban datos
--    (son `security invoker` y el anónimo no ve ninguna tabla del caso), pero
--    una función que no debe llamar nadie sin sesión no debe ser llamable. En
--    `public` Supabase concede EXECUTE a `anon` por defecto, así que no basta
--    con `revoke ... from public`.
-- ════════════════════════════════════════════════════════════════════════════


-- ── 1 · Perfil ──────────────────────────────────────────────────────────────

create function public.mi_perfil()
returns table (
  id                         uuid,
  nombre                     text,
  correo                     text,
  rol                        public.rol_equipo,
  activo                     boolean,
  confidencialidad_firmada   boolean,
  organizacion               text
)
language sql stable security definer set search_path = '' as $$
  select t.id, t.nombre, t.correo, t.rol, t.activo,
         (t.confidencialidad_firmada_en is not null),
         o.nombre
  from public.terapeutas t
  join public.organizaciones o on o.id = t.organizacion_id
  where t.id = auth.uid();
$$;

comment on function public.mi_perfil() is
  'Fila del terapeuta que llama, o ninguna si la cuenta no es de terapeuta. Para el inicio de sesión de Dafne.';

revoke execute on function public.mi_perfil() from public, anon;
grant  execute on function public.mi_perfil() to authenticated;


-- ── 2 · Permisos de las RPC del caso ────────────────────────────────────────

revoke execute on function public.guardar_caso(uuid, jsonb, integer)   from public, anon;
revoke execute on function public.cargar_caso(uuid)                    from public, anon;
revoke execute on function public.exportar_caso(uuid)                  from public, anon;
revoke execute on function public.importar_caso(uuid, jsonb)           from public, anon;
revoke execute on function app.escribir_caso(uuid, jsonb, boolean)     from public, anon;
revoke execute on function app.tocar_caso()                            from public, anon;

grant execute on function public.guardar_caso(uuid, jsonb, integer)   to authenticated;
grant execute on function public.cargar_caso(uuid)                    to authenticated;
grant execute on function public.exportar_caso(uuid)                  to authenticated;
grant execute on function public.importar_caso(uuid, jsonb)           to authenticated;
-- escribir_caso la llama guardar_caso con los permisos de quien llama (security
-- invoker), así que `authenticated` la necesita.
grant execute on function app.escribir_caso(uuid, jsonb, boolean)     to authenticated;
-- tocar_caso es una función de trigger: nadie tiene por qué llamarla.
revoke execute on function app.tocar_caso() from authenticated;

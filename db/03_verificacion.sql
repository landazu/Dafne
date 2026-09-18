-- ════════════════════════════════════════════════════════════════════════════
-- Dafne 2.0 · Verificación posterior al despliegue   (solo lectura)
-- ════════════════════════════════════════════════════════════════════════════
-- Ejecutar en el SQL Editor de Supabase después de 00, 01 y 02. Cada consulta
-- debe devolver CERO filas; cualquier fila es un problema con nombre propio.
-- ════════════════════════════════════════════════════════════════════════════

-- 1. Tablas de `public` sin RLS activo → cualquiera con la clave pública podría leerlas.
select 'SIN RLS' as problema, c.relname as tabla
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity

union all

-- 2. Tablas con RLS pero sin ninguna política → cerradas para todos (¿olvido?).
select 'SIN POLÍTICAS', c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
  and not exists (select 1 from pg_policies p
                  where p.schemaname = 'public' and p.tablename = c.relname)

union all

-- 3. Funciones security definer sin search_path fijo → suplantables.
select 'DEFINER SIN search_path', n.nspname || '.' || p.proname
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public','app') and p.prosecdef
  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg
                  where cfg like 'search_path=%')

union all

-- 4. Funciones que el rol anónimo puede ejecutar.
select 'ANON PUEDE EJECUTAR', n.nspname || '.' || p.proname
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public','app')
  and has_function_privilege('anon', p.oid, 'execute')

union all

-- 5. Tablas que el rol anónimo puede leer.
select 'ANON PUEDE LEER', c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and has_table_privilege('anon', c.oid, 'select');

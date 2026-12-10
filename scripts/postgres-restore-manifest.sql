-- Invoke with psql -XqAt -v ON_ERROR_STOP=1. Output contains only migration
-- names, qualified table names and row counts. No source rows are exported.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL row_security = off;
SELECT json_build_array('migration', name)::text
FROM alkao_meta.schema_migrations
ORDER BY name COLLATE "C";
SELECT format(
  'SELECT json_build_array(''table'', %L, count(*))::text FROM ONLY %I.%I',
  n.nspname || '.' || c.relname, n.nspname, c.relname)
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND starts_with(c.relname, 'ticketing_')
  AND c.relkind IN ('r', 'p')
ORDER BY c.relname COLLATE "C"
\gexec
COMMIT;

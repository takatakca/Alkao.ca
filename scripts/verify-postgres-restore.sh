#!/usr/bin/env bash
# Verify an operator-provided ALKAO-only archive in a disposable, isolated PostgreSQL.
# Never connects to the production source or target. Requires local Docker.
set -euo pipefail
umask 077
if [[ $# != 1 || ! -f "$1" ]]; then
  echo "Usage: bash scripts/verify-postgres-restore.sh ALKAO_ONLY.dump" >&2
  exit 2
fi
archive="$(realpath "$1")"
name="alkao-restore-$(date +%s)-$$"
docker image inspect postgres:16 >/dev/null || { echo "Preload approved postgres:16 image locally"; exit 2; }
docker run --pull=never --network none --name "$name" -e POSTGRES_HOST_AUTH_METHOD=trust -d postgres:16 >/dev/null
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
for ((i=0;i<60;i++)); do
  if docker exec "$name" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$name" pg_isready -U postgres >/dev/null
docker cp "$archive" "$name:/tmp/alkao.dump"
docker exec "$name" pg_restore --list /tmp/alkao.dump >/dev/null
docker exec "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -c "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;"
docker exec "$name" pg_restore --exit-on-error --no-owner --dbname=postgres -U postgres /tmp/alkao.dump
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres <<'SQL'
DO $$
BEGIN
  IF to_regclass('alkao_meta.schema_migrations') IS NULL THEN
    RAISE EXCEPTION 'Missing ALKAO migration history';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('pg_catalog','information_schema','alkao_meta') AND n.nspname NOT LIKE 'pg_%' AND NOT (n.nspname='public' AND c.relname LIKE 'ticketing_%')) THEN
    RAISE EXCEPTION 'Unexpected non-ALKAO table in archive';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname LIKE 'ticketing_%' AND c.relkind='r') THEN
    RAISE EXCEPTION 'Missing ALKAO tables';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname LIKE 'ticketing_%' AND c.relkind='r' AND NOT c.relrowsecurity) THEN
    RAISE EXCEPTION 'Missing RLS on ALKAO table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' AND t.relname LIKE 'ticketing_%' AND NOT c.convalidated) THEN
    RAISE EXCEPTION 'Unvalidated ALKAO constraint';
  END IF;
END $$;
SELECT count(*) AS migration_count FROM alkao_meta.schema_migrations;
SELECT count(*) AS ticketing_tables FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname LIKE 'ticketing_%' AND c.relkind='r';
SQL
echo "Restore and structural checks passed; compare migration names and per-table counts against approved source manifest before cutover."

#!/usr/bin/env bash
# Verify an operator-provided ALKAO-only archive in a disposable, isolated PostgreSQL.
# Never connects to the production source or target. Requires local Docker.
set -euo pipefail
umask 077
if (( $# < 1 || $# > 2 )) || [[ ! -f "$1" || ( $# == 2 && ! -s "$2" ) ]]; then
  echo "Usage: bash scripts/verify-postgres-restore.sh ALKAO_ONLY.dump [APPROVED_SOURCE_MANIFEST]" >&2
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
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('pg_catalog','information_schema') AND NOT starts_with(n.nspname,'pg_') AND NOT (n.nspname='alkao_meta' AND c.relname='schema_migrations') AND NOT (n.nspname='public' AND starts_with(c.relname, 'ticketing_'))) THEN
    RAISE EXCEPTION 'Unexpected non-ALKAO table in archive';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND starts_with(c.relname, 'ticketing_') AND c.relkind IN ('r','p')) THEN
    RAISE EXCEPTION 'Missing ALKAO tables';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND starts_with(c.relname, 'ticketing_') AND c.relkind IN ('r','p') AND NOT c.relrowsecurity) THEN
    RAISE EXCEPTION 'Missing RLS on ALKAO table';
  END IF;
  -- This one compatibility check is intentionally NOT VALID in migration
  -- 20261011000100: old checkout tokens predate link_nonce. Preserve it on restore,
  -- but reject every other unvalidated ticketing constraint.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace
    WHERE n.nspname='public' AND t.relname='ticketing_access_tokens'
      AND c.conname='ticketing_access_tokens_email_nonce_ck'
  ) THEN
    RAISE EXCEPTION 'Missing approved legacy-token compatibility constraint';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace
    WHERE n.nspname='public' AND starts_with(t.relname, 'ticketing_') AND NOT c.convalidated
      AND NOT (t.relname='ticketing_access_tokens' AND c.conname='ticketing_access_tokens_email_nonce_ck')
  ) THEN
    RAISE EXCEPTION 'Unexpected unvalidated ALKAO constraint';
  END IF;
END $$;
SELECT count(*) AS migration_count FROM alkao_meta.schema_migrations;
SELECT count(*) AS ticketing_tables FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND starts_with(c.relname, 'ticketing_') AND c.relkind IN ('r','p');
SQL
if (( $# == 1 )); then
  echo "Structural checks passed. Source-manifest comparison is pending."
  exit 0
fi
script_dir="$(cd "$(dirname "$0")" && pwd)"
manifest="$(mktemp)"
trap 'rm -f "$manifest"; docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker exec -i "$name" psql -U postgres -XqAt -v ON_ERROR_STOP=1 \
  < "$script_dir/postgres-restore-manifest.sql" > "$manifest"
if ! cmp -s -- "$2" "$manifest"; then
  echo "Restored migration names or table counts differ from the approved source manifest." >&2
  exit 1
fi
echo "Restore and approved source-manifest comparison passed."

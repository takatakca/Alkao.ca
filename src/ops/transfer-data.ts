import type pg from "pg";

/**
 * Copy ALKAO's rows (public.ticketing_*) from the old database into a freshly migrated one.
 * The source is only read (one REPEATABLE READ, READ ONLY snapshot); nothing is ever deleted.
 * The target must hold no ALKAO row. Without `apply`, the copy is verified, then rolled back.
 * The target role must be a superuser: triggers and foreign keys are off during the copy,
 * so rows arrive exactly as they were.
 */
export interface TableReport {
  table: string;
  rows: number;
}

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

async function tables(client: pg.ClientBase): Promise<string[]> {
  const { rows } = await client.query<{ name: string }>(
    `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname LIKE 'ticketing\\_%' ORDER BY 1`,
  );
  return rows.map((r) => r.name);
}

/** Columns that can be written (generated ones are computed again by the target). */
async function columns(client: pg.ClientBase, table: string): Promise<string[]> {
  const { rows } = await client.query<{ name: string }>(
    `SELECT column_name AS name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 AND is_generated = 'NEVER' ORDER BY ordinal_position`,
    [table],
  );
  return rows.map((r) => r.name);
}

/** The rows as one JSON text, never parsed here (large integers keep their digits). */
async function snapshot(client: pg.ClientBase, table: string, cols: string[]) {
  const { rows } = await client.query<{ n: number; body: string }>(
    `SELECT count(*)::int AS n, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text), '[]'::jsonb)::text AS body
     FROM (SELECT ${cols.map(quote).join(", ")} FROM public.${quote(table)}) r`,
  );
  return rows[0]!;
}

export async function transferData(source: pg.ClientBase, target: pg.ClientBase, apply: boolean): Promise<TableReport[]> {
  await source.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  await target.query("BEGIN");
  try {
    await source.query("SET LOCAL TimeZone = 'UTC'");
    await target.query("SET LOCAL TimeZone = 'UTC'");
    await target.query("SET LOCAL session_replication_role = replica");
    const from = await tables(source);
    const to = await tables(target);
    const unknown = from.filter((t) => !to.includes(t));
    if (!from.length) throw new Error("source holds no ALKAO table");
    if (unknown.length) throw new Error(`target lacks tables: ${unknown.join(", ")}`);
    // Locked before the emptiness check, so the running application cannot write in between.
    await target.query(`LOCK TABLE ${to.map((t) => `public.${quote(t)}`).join(", ")} IN EXCLUSIVE MODE`);
    for (const t of to) {
      const { rows } = await target.query(`SELECT 1 FROM public.${quote(t)} LIMIT 1`);
      if (rows.length) throw new Error(`target is not empty: ${t}`);
    }
    const report: TableReport[] = [];
    for (const table of from) {
      const cols = await columns(source, table);
      const known = await columns(target, table);
      const missing = cols.filter((c) => !known.includes(c));
      if (missing.length) throw new Error(`target lacks columns of ${table}: ${missing.join(", ")}`);
      const data = await snapshot(source, table, cols);
      const list = cols.map(quote).join(", ");
      await target.query(
        `INSERT INTO public.${quote(table)} (${list}) OVERRIDING SYSTEM VALUE
         SELECT ${list} FROM jsonb_populate_recordset(NULL::public.${quote(table)}, $1::jsonb)`,
        [data.body],
      );
      const copy = await snapshot(target, table, cols);
      if (copy.n !== data.n || copy.body !== data.body) throw new Error(`copy differs from source: ${table}`);
      report.push({ table, rows: data.n });
    }
    // Identity sequences continue after the copied ids. setval is not undone by ROLLBACK,
    // so it runs only for a real copy.
    if (apply) {
      const { rows } = await target.query<{ table: string; column: string }>(
        `SELECT table_name AS table, column_name AS column FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name LIKE 'ticketing\\_%' AND is_identity = 'YES'`,
      );
      for (const r of rows) {
        await target.query(
          `SELECT setval(pg_get_serial_sequence($1, $2), max(${quote(r.column)})) FROM public.${quote(r.table)}
           HAVING max(${quote(r.column)}) IS NOT NULL`,
          [`public.${r.table}`, r.column],
        );
      }
    }
    await target.query(apply ? "COMMIT" : "ROLLBACK");
    return report;
  } catch (error) {
    await target.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await source.query("ROLLBACK").catch(() => undefined);
  }
}

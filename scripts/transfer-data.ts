import pg from "pg";
import { transferData } from "../src/ops/transfer-data.js";

// One-time move off the old database (docs/ALKAO_SORTIE_SUPABASE.md).
//   SOURCE_DATABASE_URL = old database (read only), DATABASE_URL = new, already migrated.
//   Without --apply: full rehearsal, rolled back. Prints table names and row counts only.
const source = process.env.SOURCE_DATABASE_URL;
const target = process.env.DATABASE_URL;
if (!source || !target) throw new Error("SOURCE_DATABASE_URL and DATABASE_URL are required");
const apply = process.argv.includes("--apply");

const from = new pg.Client({ connectionString: source, connectionTimeoutMillis: 10_000 });
const to = new pg.Client({ connectionString: target, connectionTimeoutMillis: 10_000 });
try {
  await from.connect();
  await to.connect();
  const report = await transferData(from, to, apply);
  for (const r of report) if (r.rows) console.log(`${r.table}: ${r.rows}`);
  const total = report.reduce((n, r) => n + r.rows, 0);
  console.log(`${report.length} tables, ${total} rows, identical. ${apply ? "COPIED." : "Rehearsal only: nothing written (add --apply)."}`);
} catch (error) {
  // Database error texts can quote row values: only the code is printed for them.
  const e = error as Error & { code?: string };
  console.error(e.code ? `transfer failed (code ${e.code}); nothing written` : `transfer failed: ${e.message}`);
  process.exitCode = 1;
} finally {
  await from.end().catch(() => undefined);
  await to.end().catch(() => undefined);
}

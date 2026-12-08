import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrateDatabase } from "../../src/db/migrate.js";
import { transferData } from "../../src/ops/transfer-data.js";
import { createTestDatabase, type TestDatabase } from "../helpers/db.js";
import { seedTwoTenants } from "../helpers/seed.js";

/** The move off the old database: seeded Clients into a plain PostgreSQL migrated as the container does. */
describe("transfer of ALKAO's data", () => {
  let old: TestDatabase;
  let fresh: TestDatabase;
  let source: pg.Client;
  let target: pg.Client;

  const count = async (c: pg.Client, table: string) =>
    (await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.${table}`)).rows[0]!.n;

  beforeAll(async () => {
    old = await createTestDatabase();
    fresh = await createTestDatabase({ empty: true });
    await seedTwoTenants(old.pool);
    source = new pg.Client({ connectionString: old.url });
    target = new pg.Client({ connectionString: fresh.url });
    await source.connect();
    await target.connect();
    await migrateDatabase(target);
  });

  afterAll(async () => {
    await source.end();
    await target.end();
    await old.drop();
    await fresh.drop();
  });

  it("rehearses without writing", async () => {
    const report = await transferData(source, target, false);
    expect(report.find((r) => r.table === "ticketing_orders")!.rows).toBeGreaterThan(0);
    expect(await count(target, "ticketing_orders")).toBe(0);
  });

  it("copies every row, leaves the source alone, and identity ids go on", async () => {
    const before = await count(source, "ticketing_audit_log");
    const report = await transferData(source, target, true);
    for (const r of report) expect(await count(target, r.table)).toBe(r.rows);
    expect(await count(source, "ticketing_audit_log")).toBe(before);
    const { rows } = await target.query<{ next: string; max: string }>(
      `SELECT nextval(pg_get_serial_sequence('public.ticketing_audit_log', 'id'))::text AS next,
              (SELECT max(id) FROM public.ticketing_audit_log)::text AS max`,
    );
    expect(Number(rows[0]!.next)).toBeGreaterThan(Number(rows[0]!.max));
  });

  it("refuses a target that already holds rows", async () => {
    await expect(transferData(source, target, true)).rejects.toThrow(/target is not empty/);
  });
});

import { afterAll, beforeAll, expect, it } from "vitest";
import { adm, call, testApp, tokenFor, type TestApp } from "../helpers/app.js";
import { createTestDatabase, type TestDatabase } from "../helpers/db.js";
import { seedPaidOrder, seedTwoTenants, type SeedResult } from "../helpers/seed.js";
import { insertScan } from "../../src/db/credentials.js";

let db: TestDatabase;
let seed: SeedResult;
let app: TestApp;

beforeAll(async () => {
  db = await createTestDatabase();
  seed = await seedTwoTenants(db.pool);
  app = testApp(db.pool);
});
afterAll(async () => { await db?.drop(); });

it("reconciles the issued vouchers at their original face value and exports within the merchant scope", async () => {
  const h = seed.havana;
  const url = adm(h.clientId, h.brandId) + "/reports/vouchers";
  const owner = await tokenFor(seed.users.havanaOwner);
  const get = () => call(app, "GET", url, { token: owner });
  await db.pool.query("UPDATE public.ticketing_events SET voucher = true WHERE id = $1", [h.eventId]);
  const general = h.types.find((t) => t.code === "GENERAL")!;
  await db.pool.query("UPDATE public.ticketing_ticket_types SET value_cents = 6000 WHERE id = $1", [general.id]);
  // Existing ordinary admissions stay ordinary when the catalog changes.
  expect((await get()).body.report.rows).toEqual([]);
  const order = await seedPaidOrder(db.pool, h, undefined, { GENERAL: 3 });
  await db.pool.query("UPDATE public.ticketing_ticket_types SET value_cents = 8000 WHERE id = $1", [general.id]);
  const { rows } = await db.pool.query("SELECT id FROM public.ticketing_credentials WHERE ticket_id = $1", [order.ticketIds[0]]);
  const scan = { ...h, credentialId: rows[0].id, ticketId: order.ticketIds[0]!, deviceId: "door", scannedBy: seed.users.havanaOwner, scannedAt: new Date(), offline: false };
  await insertScan(db.pool, { ...scan, result: "admitted" });
  await insertScan(db.pool, { ...scan, result: "already_admitted" });
  await db.pool.query("UPDATE public.ticketing_tickets SET status = 'void', void_reason = 'admin', voided_at = now() WHERE id = $1", [order.ticketIds[1]]);
  const report = (await get()).body.report;
  expect(report.rows).toMatchObject(["outstanding", "redeemed", "void"].map((state) => ({
    eventId: h.eventId, state, quantity: 1, knownFaceCents: "6000", unvalued: 0,
  })));
  const other = seed.festi;
  expect((await call(app, "GET", url + "?eventId=" + other.eventId, { token: owner })).body.report.rows).toEqual([]);
  expect((await call(app, "GET", url, { token: await tokenFor(seed.users.festiOwner) })).status).toBe(403);
  const csv = await app.request(url + ".csv", { headers: { authorization: "Bearer " + owner } });
  expect(csv.status).toBe(200);
  expect(csv.headers.get("cache-control")).toBe("no-store");
  expect(await csv.text()).toContain(",outstanding,1,CAD,6000,0");
  await db.pool.query("UPDATE public.ticketing_ticket_types SET value_cents = NULL WHERE id = $1", [general.id]);
  await seedPaidOrder(db.pool, h, undefined, { GENERAL: 1 });
  expect((await get()).body.report.rows[0]).toMatchObject({ state: "outstanding", quantity: 2, knownFaceCents: "6000", unvalued: 1 });
  await db.pool.query("UPDATE public.ticketing_sessions SET starts_at = now() - interval '2 days', ends_at = now() - interval '1 day' WHERE id = $1", [h.sessionId]);
  expect((await get()).body.report.rows[0]).toMatchObject({ state: "expired", quantity: 2, knownFaceCents: "6000", unvalued: 1 });
});

import { afterEach, describe, expect, it } from "vitest";
import type { Db } from "../../src/db/pool.js";
import { call, testApp } from "../helpers/app.js";
import { createTestDatabase, type TestDatabase } from "../helpers/db.js";

/**
 * Run 113: a database out of reach (on 2026-12-01, a password changed for another product)
 * is named, keeps the container in service, and shows buyers a maintenance page.
 */
const made: TestDatabase[] = [];
afterEach(async () => {
  await Promise.all(made.splice(0).map((d) => d.drop()));
});

/** A pool whose database refuses the password, as the Supabase pooler did. */
const refusing = () => {
  const refuse = async () => {
    throw Object.assign(new Error('password authentication failed for user "postgres"'), { code: "28P01" });
  };
  return { query: refuse, connect: refuse, on: () => undefined } as unknown as Db;
};

describe("health with the database out of reach", () => {
  it("names the reason in /health/ready and keeps /health/container healthy", async () => {
    const app = testApp(refusing());
    expect(await call(app, "GET", "/health")).toMatchObject({ status: 200, body: { ok: true, service: "alkao" } });
    expect(await call(app, "GET", "/health/ready")).toMatchObject({ status: 503, body: { ok: false, database: "down", reason: "auth_failed" } });
    expect(await call(app, "GET", "/health/container")).toMatchObject({ status: 200, body: { ok: true, database: "down", reason: "auth_failed" } });
  });

  it("shows buyers a bilingual maintenance page and API callers a 503 to retry", async () => {
    const app = testApp(refusing());
    const page = await app.request("/", { headers: { accept: "text/html,application/xhtml+xml" } });
    expect(page.status).toBe(503);
    expect(page.headers.get("retry-after")).toBe("60");
    const html = await page.text();
    expect(html).toContain("Billetterie momentanément indisponible");
    expect(html).toContain("Ticketing temporarily unavailable");
    expect(html).not.toMatch(/password|postgres|28P01/i);

    const api = await app.request("/v1/public/clients/2e338942-75d6-4eff-9073-3cbde9260ef0/brands/8556a9e4-7ec9-4c99-aaba-6781a3e936af/events", { headers: { accept: "text/html" } });
    expect(api.status).toBe(503);
    expect(await api.json()).toEqual({ error: { code: "service_unavailable" } });
  });

  it("keeps a build whose migrations are not applied out of service (Run 70)", async () => {
    const d = await createTestDatabase();
    made.push(d);
    const app = testApp(d.pool);
    expect(await call(app, "GET", "/health/container")).toMatchObject({ status: 200, body: { ok: true, database: "up", schema: "current" } });
    await d.pool.query("DELETE FROM alkao_meta.schema_migrations WHERE name = (SELECT max(name) FROM alkao_meta.schema_migrations)");
    expect(await call(app, "GET", "/health/container")).toMatchObject({ status: 503, body: { ok: false, database: "up", schema: "behind" } });
    expect(await call(app, "GET", "/health/ready")).toMatchObject({ status: 503, body: { ok: false, database: "up", schema: "behind" } });
  });
});

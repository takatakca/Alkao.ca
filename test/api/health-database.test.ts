import { afterEach, describe, expect, it } from "vitest";
import { migrationNames } from "../../src/db/migrate.js";
import type { Db } from "../../src/db/pool.js";
import { call, testApp } from "../helpers/app.js";
import { createTestDatabase, type TestDatabase } from "../helpers/db.js";

/**
 * Run 113: a database out of reach (on 2026-12-01, a password changed for another product)
 * is named, keeps a running container in service, and shows buyers a maintenance page.
 * Run 113b: only a container that has seen its schema stays in service; while startup
 * migrations wait, nothing but /health* runs.
 */
const made: TestDatabase[] = [];
afterEach(async () => {
  await Promise.all(made.splice(0).map((d) => d.drop()));
});

const refused = () => Object.assign(new Error('password authentication failed for user "postgres"'), { code: "28P01" });

/** A database that answers until `down` is set, then refuses the password like the pooler did. */
const switchable = () => {
  const state = { down: false };
  const shipped = migrationNames().map((name) => ({ name }));
  const query = async (sql: string) => {
    if (state.down) throw refused();
    return { rows: sql.includes("schema_migrations") ? shipped : [{ "?column?": 1 }] };
  };
  const connect = async () => {
    if (state.down) throw refused();
    return { query, release: () => undefined };
  };
  return { state, db: { query, connect, on: () => undefined } as unknown as Db };
};

describe("health with the database out of reach", () => {
  it("names the reason in /health/ready; a container that has seen its schema stays in service", async () => {
    const { state, db } = switchable();
    const app = testApp(db);
    expect(await call(app, "GET", "/health/container")).toMatchObject({ status: 200, body: { ok: true, database: "up", schema: "current" } });

    state.down = true;
    expect(await call(app, "GET", "/health")).toMatchObject({ status: 200, body: { ok: true, service: "alkao" } });
    expect(await call(app, "GET", "/health/ready")).toMatchObject({ status: 503, body: { ok: false, database: "down", reason: "auth_failed" } });
    // Still routable: buyers get ALKAO's maintenance page, not the proxy's bare 503. The public
    // health check does not name the reason (only /health/ready does).
    expect(await call(app, "GET", "/health/container")).toEqual({ status: 200, body: { ok: true, database: "down" } });
  });

  it("keeps a container that never saw its schema out of service (Run 113b)", async () => {
    const { state, db } = switchable();
    state.down = true;
    const app = testApp(db);
    // A new build starting while the database blinks has proved nothing: a deploy whose
    // migration is broken must never replace a healthy container.
    expect(await call(app, "GET", "/health/container")).toEqual({ status: 503, body: { ok: false, database: "down" } });
    state.down = false;
    expect(await call(app, "GET", "/health/container")).toMatchObject({ status: 200, body: { ok: true, schema: "current" } });
  });

  it("shows buyers a bilingual maintenance page and API callers a 503 to retry", async () => {
    const { state, db } = switchable();
    state.down = true;
    const app = testApp(db);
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

  it("runs nothing but /health* while startup migrations wait, even with the database back (Run 113b)", async () => {
    const d = await createTestDatabase();
    made.push(d);
    let pending = true;
    const app = testApp(d.pool, { migrationsPending: () => pending });
    const page = await app.request("/", { headers: { accept: "text/html" } });
    expect(page.status).toBe(503);
    expect(await page.text()).toContain("Billetterie momentanément indisponible");
    const api = await app.request("/v1/public/clients/2e338942-75d6-4eff-9073-3cbde9260ef0/brands/8556a9e4-7ec9-4c99-aaba-6781a3e936af/events");
    expect(api.status).toBe(503);
    expect(await api.json()).toEqual({ error: { code: "service_unavailable" } });
    expect((await app.request("/v1/webhooks/stripe", { method: "POST", body: "{}" })).status).toBe(503);
    expect(await call(app, "GET", "/health")).toMatchObject({ status: 200 });
    expect(await call(app, "GET", "/health/ready")).toMatchObject({ status: 200, body: { database: "up" } });

    pending = false;
    expect((await app.request("/", { headers: { accept: "text/html" } })).status).toBe(200);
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

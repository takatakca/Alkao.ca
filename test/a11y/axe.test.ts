import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { serve, type ServerType } from "@hono/node-server";
import { chromium, type Browser, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, pub, stopServer, testApp, tokenFor, type TestApp } from "../helpers/app.js";
import { createTestDatabase, type TestDatabase } from "../helpers/db.js";
import { FakeGateway } from "../helpers/fake-gateway.js";
import { seedAfterSale, seedPaidOrder, seedTwoTenants, TEST_CREDENTIAL_SECRET, type SeedResult } from "../helpers/seed.js";
import { transferClaimSecret } from "../../src/delivery/transfer-token.js";

/**
 * Accessibility (Run 17): axe-core (WCAG 2.1 A and AA rules) on every buyer and staff page,
 * in the states people actually see. Light and dark colour schemes are both checked.
 */
const executablePath = process.env.ALKAO_CHROMIUM_PATH ?? (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

let db: TestDatabase;
let seed: SeedResult;
let app: TestApp;
let server: ServerType;
let origin: string;
let browser: Browser;
let chartSeeded = false;

beforeAll(async () => {
  db = await createTestDatabase();
  seed = await seedTwoTenants(db.pool);
  // Run 19: the dispute and outside-refund notices are part of the audited pages.
  await seedAfterSale(db.pool, seed.havana, seed.havana.orderId);
  await db.pool.query(
    `UPDATE public.ticketing_brand_settings SET ticket_transfers_enabled = true WHERE client_id = $1 AND brand_id = $2`,
    [seed.havana.clientId, seed.havana.brandId],
  );
  // Run 32: in Stripe test mode, so the test-mode banner and badge are audited on every page.
  app = testApp(db.pool, { paymentGateway: new FakeGateway(), credentialMasterSecret: TEST_CREDENTIAL_SECRET, publicUrl: "https://billets.alkao.test", paymentsMode: "test", transferApiEnabled: true });
  server = await new Promise<ServerType>((resolve) => {
    const s = serve({ fetch: app.fetch, port: 0, hostname: "127.0.0.1" }, () => resolve(s));
  });
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), args: ["--no-sandbox"] });
}, 60_000);

afterAll(async () => {
  await browser?.close();
  await stopServer(server);
  await db?.drop();
});

interface Finding { id: string; impact: string | null; help: string; nodes: string[] }

/** Run axe in the page (evaluated through the devtools protocol, so the page's CSP stays strict). */
async function audit(page: Page): Promise<Finding[]> {
  await page.evaluate(AXE);
  const result = await page.evaluate(async () => {
    const axe = (globalThis as any).axe;
    const r = await axe.run((globalThis as any).document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return r.violations.map((v: any) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 5).map((n: any) => n.target.join(" ")) }));
  });
  return result as Finding[];
}

async function pageFor(scheme: "light" | "dark", init?: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ locale: "fr-CA", colorScheme: scheme });
  const page = await context.newPage();
  if (init) await init(page);
  return page;
}

async function signedIn(scheme: "light" | "dark", userId: string) {
  const token = await tokenFor(userId, { expiresIn: "30m" });
  const context = await browser.newContext({ locale: "fr-CA", colorScheme: scheme });
  await context.addInitScript((t) => {
    sessionStorage.setItem("alkao.ops.session", JSON.stringify({ accessToken: t, refreshToken: null, expiresAt: Date.now() + 1_800_000, email: "ops@example.com" }));
  }, token);
  return context.newPage();
}

async function transferInviteLink() {
  const h = seed.havana;
  const order = await seedPaidOrder(db.pool, h, `axe-transfer-${randomUUID()}@example.com`, { GENERAL: 1 });
  const ticketId = order.ticketIds[0]!;
  const invite = await call(app, "POST", `${pub(h.clientId, h.brandId)}/orders/${order.orderId}/transfers`, {
    headers: { "x-alkao-order-token": `secret-${order.orderId}` },
    body: { ticketId, recipientEmail: "axe-recipient@example.com" },
  });
  expect(invite.status).toBe(202);
  const requestId = invite.body.transfer.id as string;
  const secret = transferClaimSecret(
    TEST_CREDENTIAL_SECRET,
    { clientId: h.clientId, brandId: h.brandId },
    requestId,
    ticketId,
    "axe-recipient@example.com",
  );
  return `${origin}/billets/transfert#${new URLSearchParams({ c: h.clientId, b: h.brandId, r: requestId, k: secret })}`;
}

async function freeOrderLink() {
  const h = seed.havana;
  const { rows } = await db.pool.query<{ id: string }>(
    `INSERT INTO public.ticketing_sessions (client_id, brand_id, event_id, starts_at, capacity, status)
     VALUES ($1, $2, $3, now() + interval '9 days' + (random() * interval '1 hour'), 20, 'on_sale') RETURNING id`,
    [h.clientId, h.brandId, h.eventId],
  );
  const toddler = h.types.find((t) => t.code === "TODDLER")!.id;
  const hold = await call(app, "POST", `${pub(h.clientId, h.brandId)}/holds`, { body: { sessionId: rows[0]!.id, items: [{ ticketTypeId: toddler, quantity: 1 }] } });
  const co = await call(app, "POST", `${pub(h.clientId, h.brandId)}/holds/${hold.body.hold.id}/checkout`, {
    headers: { "x-alkao-hold-token": hold.body.hold.token },
    body: { buyer: { email: `a11y${randomUUID().slice(0, 6)}@example.com`, fullName: "Ana Lys" }, successUrl: `${h.returnOrigin}/ok`, cancelUrl: `${h.returnOrigin}/ko` },
  });
  return { sessionId: rows[0]!.id, url: `${origin}/billets#${new URLSearchParams({ c: h.clientId, b: h.brandId, o: co.body.order.id, k: co.body.order.token })}` };
}

const report = (where: string, findings: Finding[]) =>
  findings.map((f) => `${where}: ${f.id} (${f.impact}) ${f.help} → ${f.nodes.join(" | ")}`);

describe.each(["light", "dark"] as const)("accessibility (%s)", (scheme) => {
  it("buyer pages: shop, checkout form, tickets", async () => {
    const h = seed.havana;
    const problems: string[] = [];
    await db.pool.query(
      `INSERT INTO public.ticketing_brand_settings (client_id, brand_id, show_on_alkao)
       VALUES ($1, $2, true)
       ON CONFLICT (client_id, brand_id) DO UPDATE SET show_on_alkao = true`,
      [h.clientId, h.brandId],
    );
    const home = await pageFor(scheme);
    await home.goto(`${origin}/`);
    await home.getByRole("heading", { level: 1 }).waitFor();
    // Run 64: sections fade in as they scroll into view; audit them as people see them, shown.
    await home.evaluate(() => (globalThis as any).document.querySelectorAll(".reveal").forEach((el: any) => el.classList.add("is-visible")));
    await home.waitForTimeout(1100);
    problems.push(...report("ALKAO platform homepage", await audit(home)));
    await home.keyboard.press("Control+k");
    const searchDialog = home.getByRole("dialog", { name: "Rechercher" });
    await searchDialog.waitFor();
    problems.push(...report("ALKAO search palette open", await audit(home)));
    await home.keyboard.press("Escape");
    await searchDialog.waitFor({ state: "hidden" });
    await home.locator(".grid .card").getByRole("button", { name: "Aperçu" }).first().click();
    const preview = home.locator("#dlg-preview");
    await expect.poll(() => preview.evaluate((d: any) => d.open)).toBe(true);
    const follow = preview.getByRole("button", { name: /^Suivre / }).first();
    if (await follow.count()) {
      await follow.click();
      const followDialog = home.locator("#dlg-follow");
      await expect.poll(() => followDialog.evaluate((d: any) => d.open)).toBe(true);
      // Audit the settled dialog: mid fade-in, axe reads blended colours and reports false contrast failures.
      await home.evaluate(() => Promise.all((globalThis as any).document.getAnimations()
        .filter((a: any) => a.effect?.target?.closest?.("dialog") && a.effect.getTiming().iterations !== Infinity)
        .map((a: any) => a.finished.catch(() => {}))));
      problems.push(...report("ALKAO follow organizer dialog open", await audit(home)));
      await home.keyboard.press("Escape");
    }
    await home.keyboard.press("Escape");
    // Run 67: the agenda view and the accessibility statement.
    await home.goto(`${origin}/?vue=agenda`);
    await home.evaluate(() => (globalThis as any).document.querySelectorAll(".reveal").forEach((el: any) => el.classList.add("is-visible")));
    await home.waitForTimeout(1100);
    problems.push(...report("ALKAO home, agenda view", await audit(home)));
    await home.goto(`${origin}/accessibilite`);
    await home.getByRole("heading", { level: 1, name: "Accessibilité" }).waitFor();
    problems.push(...report("ALKAO accessibility page", await audit(home)));
    // Run 90: the venues in the home's look, and a filter menu open.
    const shown = () => home.evaluate(() => (globalThis as any).document.querySelectorAll(".reveal").forEach((el: any) => el.classList.add("is-visible")));
    await home.goto(`${origin}/salles`);
    await home.getByRole("heading", { level: 1 }).waitFor();
    await shown();
    await home.waitForTimeout(1100);
    problems.push(...report("ALKAO venues", await audit(home)));
    await home.goto(`${origin}/salles/${h.clientId}/${h.brandId}/${h.venueId}`);
    await home.getByRole("heading", { level: 1 }).waitFor();
    await shown();
    await home.waitForTimeout(1100);
    problems.push(...report("ALKAO venue page", await audit(home)));
    await home.goto(`${origin}/`);
    await home.getByRole("heading", { level: 1 }).waitFor();
    await shown();
    await home.locator("details.dd summary").first().click();
    await home.waitForTimeout(1100);
    problems.push(...report("ALKAO home, filter menu open", await audit(home)));
    // Run 107: a presale on, so the « Préventes et rabais » spotlight, the struck regular price and
    // the offers filter are audited as buyers see them.
    const general = h.types.find((t) => t.code === "GENERAL")!;
    const { rows: presale } = await db.pool.query<{ id: string }>(
      `INSERT INTO public.ticketing_ticket_types (client_id, brand_id, event_id, code, name, kind, price_cents, max_quantity, counts_as_adult, presale_of, sales_end_at, quantity_limit)
       VALUES ($1, $2, $3, $4, 'Admission générale — Prévente', 'admission', 1495, 10, true, $5, now() + interval '10 days', 50) RETURNING id`,
      [h.clientId, h.brandId, h.eventId, `A11Y_PRE_${scheme.toUpperCase()}`, general.id],
    );
    try {
      // A new browser: the home is cached for 60 s, so the page above would come back without the presale.
      const deals = await pageFor(scheme);
      // Run 111: the offers page, with its share links.
      for (const [where, path] of [["ALKAO home, presale spotlight", "/"], ["ALKAO home, offers filter", "/?offres=1"], ["ALKAO offers page", "/offres"]] as const) {
        await deals.goto(`${origin}${path}`);
        await deals.getByRole("heading", { level: 1 }).waitFor();
        await deals.locator(".spotlight").waitFor();
        await deals.evaluate(() => (globalThis as any).document.querySelectorAll(".reveal").forEach((el: any) => el.classList.add("is-visible")));
        await deals.waitForTimeout(1100);
        problems.push(...report(where, await audit(deals)));
      }
    } finally {
      await db.pool.query(`DELETE FROM public.ticketing_ticket_types WHERE id = $1`, [presale[0]!.id]);
    }
    await db.pool.query(`UPDATE public.ticketing_brand_settings SET show_on_alkao = false WHERE client_id = $1 AND brand_id = $2`, [h.clientId, h.brandId]);

    const shop = await pageFor(scheme);
    await shop.goto(`${origin}/acheter/${h.clientId}/${h.brandId}`);
    await shop.getByRole("heading", { level: 1 }).waitFor();
    problems.push(...report("events list", await audit(shop)));

    const { url } = await freeOrderLink();
    await shop.goto(`${origin}/acheter/${h.clientId}/${h.brandId}/${h.eventId}`);
    await shop.getByRole("heading", { level: 1 }).waitFor();
    problems.push(...report("event", await audit(shop)));
    // Run 93: the calendar: the first day on sale, then its first hour when it has several.
    await shop.locator("button.cal-day.on:not([disabled])").first().click();
    if (!(await shop.locator('.slot[aria-pressed="true"]').count())) await shop.locator(".slot:not([disabled])").first().click();
    const toddler = h.types.find((t) => t.code === "TODDLER")!;
    await shop.getByRole("button", { name: `Ajouter ${toddler.name}`, exact: true }).click();
    await shop.getByRole("cell", { name: "Total" }).waitFor();
    problems.push(...report("quantities and quote", await audit(shop)));
    await shop.getByRole("button", { name: "Continuer" }).click();
    await shop.getByLabel("Nom complet").waitFor();
    problems.push(...report("buyer form", await audit(shop)));

    const tickets = await pageFor(scheme);
    await tickets.goto(url);
    await tickets.getByRole("img", { name: /^Code QR du billet / }).waitFor();
    problems.push(...report("tickets", await audit(tickets)));

    const transfer = await pageFor(scheme);
    await transfer.goto(await transferInviteLink());
    await transfer.getByRole("button", { name: "Confirmer et recevoir mon billet" }).waitFor();
    problems.push(...report("ticket transfer invitation", await audit(transfer)));

    // Run 35: the door-sale shop and the tickets page with its "next sale" button.
    await shop.goto(`${origin}/acheter/${h.clientId}/${h.brandId}/${h.eventId}?porte=1`);
    await shop.getByText("Vente à la porte", { exact: true }).waitFor();
    problems.push(...report("door sale", await audit(shop)));
    await tickets.goto(`${url}&porte=1`);
    await tickets.reload(); // only the fragment changed
    await tickets.getByRole("link", { name: "Nouvelle vente à la porte" }).waitFor();
    problems.push(...report("tickets after a door sale", await audit(tickets)));

    // Run 50: in a Brand's colour, and the full-screen view for the gate.
    await db.pool.query(
      `INSERT INTO public.ticketing_brand_settings (client_id, brand_id, accent_color, on_accent_color, support_phone)
       VALUES ($1, $2, '#0f766e', '#ffffff', '+1 514 555-0100')
       ON CONFLICT (client_id, brand_id) DO UPDATE SET accent_color = EXCLUDED.accent_color, on_accent_color = EXCLUDED.on_accent_color, support_phone = EXCLUDED.support_phone`,
      [h.clientId, h.brandId],
    );
    try {
      await tickets.goto(url);
      await tickets.reload();
      await tickets.getByRole("link", { name: "+1 514 555-0100" }).waitFor();
      problems.push(...report("tickets in the Brand's colour", await audit(tickets)));
      await tickets.getByRole("button", { name: "Plein écran pour l'entrée" }).first().click();
      await tickets.getByRole("dialog").waitFor();
      problems.push(...report("gate view", await audit(tickets)));
      await shop.goto(`${origin}/acheter/${h.clientId}/${h.brandId}/${h.eventId}`);
      await shop.getByRole("heading", { level: 1 }).waitFor();
      problems.push(...report("shop in the Brand's colour", await audit(shop)));
      // Run 90: the event's photo, full screen and zoomable.
      await shop.getByRole("button", { name: "Agrandir la photo" }).click();
      await shop.getByRole("dialog").waitFor();
      problems.push(...report("photo zoom", await audit(shop)));
    } finally {
      await db.pool.query(`UPDATE public.ticketing_brand_settings SET accent_color = NULL, on_accent_color = NULL, support_phone = NULL WHERE client_id = $1 AND brand_id = $2`, [h.clientId, h.brandId]);
    }
    expect(problems).toEqual([]);
  }, 60_000);

  it("staff pages: sign-in, workspaces, dashboard, event, orders, order, scanner, payments, journal", async () => {
    const h = seed.havana;
    const prefix = `/c/${h.clientId}/b/${h.brandId}`;
    const problems: string[] = [];
    const login = await pageFor(scheme);
    await login.goto(`${origin}/ops`);
    await login.getByRole("button", { name: "Se connecter" }).waitFor();
    problems.push(...report("sign-in", await audit(login)));

    const page = await signedIn(scheme, seed.users.havanaOwner);
    const visit = async (hash: string, ready: () => Promise<unknown>, name: string) => {
      await page.goto(`${origin}/ops#${hash}`);
      await ready();
      problems.push(...report(name, await audit(page)));
    };
    await visit("/", () => page.getByRole("heading", { name: "Choisir un espace" }).waitFor(), "workspaces");
    // Run 92: the executive overview, its figures loaded, with sales on two days so the chart is
    // drawn; then its tooltip shown from the keyboard and the chart's data table open.
    if (!chartSeeded) {
      await seedPaidOrder(db.pool, h, undefined, { GENERAL: 1 }, new Date(Date.now() - 2 * 86_400_000));
      chartSeeded = true;
    }
    await visit(`${prefix}/dashboard`, async () => {
      await page.getByRole("heading", { name: "Tableau de bord" }).waitFor();
      await page.getByRole("region", { name: "Indicateurs clés" }).waitFor();
      await page.getByRole("region", { name: "Prochaines séances" }).waitFor();
      await page.locator(".plot svg .bar").first().waitFor();
    }, "dashboard");
    await page.locator(".plot").focus();
    await page.keyboard.press("End");
    await page.locator(".chart-tip").waitFor();
    await page.getByText("Voir les données du graphique").click();
    await page.locator(".chart-data table").waitFor();
    problems.push(...report("dashboard, chart tooltip and data table", await audit(page)));
    await visit(`${prefix}/events`, () => page.getByRole("heading", { name: "Événements" }).waitFor(), "events");
    await visit(`${prefix}/event/${h.eventId}`, () => page.getByRole("heading", { name: "Vendre en ligne" }).waitFor(), "event");
    await visit(`${prefix}/venues`, () => page.getByRole("heading", { name: "Lieux" }).waitFor(), "venues");
    await visit(`${prefix}/orders`, () => page.getByRole("heading", { name: "Commandes" }).waitFor(), "orders");
    await visit(`${prefix}/order/${h.orderId}`, () => page.getByRole("heading", { name: "Courriel des billets" }).waitFor(), "order");
    await visit(`${prefix}/scanner`, () => page.getByRole("heading", { name: "Scanner" }).waitFor(), "scanner");
    await visit(`${prefix}/payments`, () => page.getByRole("heading", { name: "Paiements (Stripe)" }).waitFor(), "payments");
    await visit(`${prefix}/journal`, () => page.getByRole("cell", { name: "Commande payée" }).first().waitFor(), "journal");
    // Run 50: the Brand's look, with its preview.
    await visit(`${prefix}/appearance`, () => page.getByRole("region", { name: "Aperçu" }).waitFor(), "appearance");
    // Run 41: the customer file, with one customer in every frequency colour.
    const customerId = await seedCustomers(h.clientId, h.brandId);
    await visit(`${prefix}/customers`, () => page.getByRole("heading", { name: "Par fréquence" }).waitFor(), "customers");
    await visit(`${prefix}/customer/${customerId}`, () => page.getByRole("heading", { name: "Réservations" }).waitFor(), "customer");
    // Run 42: campaigns and the editor.
    await visit(`${prefix}/campaigns`, () => page.getByText("inscriptions confirmées").waitFor(), "campaigns");
    await visit(`${prefix}/campaign`, () => page.getByText("clients peuvent recevoir cette campagne").waitFor(), "campaign editor");
    expect(problems).toEqual([]);
  }, 90_000);
});

/** Made-up customers with 5, 3, 2, 1 and 0 visits (one upcoming, one cancelled); once per database. */
async function seedCustomers(clientId: string, brandId: string): Promise<string> {
  const { rows: done } = await db.pool.query<{ id: string }>(`SELECT id FROM public.ticketing_customers WHERE client_id = $1 AND email = 'axe-5@example.com'`, [clientId]);
  if (done[0]) return done[0].id;
  let first = "";
  for (const [n, visits, extra] of [[5, 5, ""], [3, 3, ""], [2, 2, ""], [1, 1, ""], [0, 0, "upcoming"], [9, 0, "cancelled"]] as const) {
    const { rows } = await db.pool.query<{ id: string }>(
      `INSERT INTO public.ticketing_customers (client_id, brand_id, first_name, last_name, email, mobile_phone, city, region, country)
       VALUES ($1, $2, 'Client', $3, $4, '5145550100', 'Maricourt', 'QC', 'CA') RETURNING id`,
      [clientId, brandId, `Exemple ${n}`, `axe-${n}@example.com`],
    );
    first ||= rows[0]!.id;
    const stays = Array.from({ length: visits }, (_, i) => [`${2020 + i}-07-01`, `${2020 + i}-07-03`]);
    if (extra) stays.push(["2099-07-01", "2099-07-03"]);
    for (const [i, [from, to]] of stays.entries()) {
      await db.pool.query(
        `INSERT INTO public.ticketing_customer_bookings (client_id, brand_id, customer_id, source, source_ref, category, item, starts_on, ends_on, first_report_on, last_report_on, cancelled_on, total_cents)
         VALUES ($1, $2, $3, 'reservation_camping', $4, 'chalet', 'CHALET 5', $5, $6, '2020-01-01', '2020-01-01', $7, 25000)`,
        [clientId, brandId, rows[0]!.id, `AXE-${n}-${i}`, from, to, extra === "cancelled" ? "2020-01-02" : null],
      );
    }
  }
  return first;
}


/**
 * Mobile accessibility smoke: exercise real responsive Chromium layout (not a resized desktop
 * window), in both colour schemes. All orders/auth come from the existing isolated test fixture.
 * The scanner UI is audited here; physical camera, offline gates and real payments require field QA.
 */
for (const { scheme, width, height } of [
  { scheme: "light", width: 390, height: 844 },
  { scheme: "dark", width: 375, height: 812 },
] as const) {
  it(`mobile accessibility smoke (${scheme}, ${width}x${height}): buyer journey and staff scanner`, async () => {
    const h = seed.havana;
    const prefix = `/c/${h.clientId}/b/${h.brandId}`;
    const options = { locale: "fr-CA", colorScheme: scheme, viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
    const problems: string[] = [];
    const buyer = await browser.newContext(options);
    try {
      const page = await buyer.newPage();
      const check = async (current: Page, name: string) => {
        const geometry = await current.evaluate(() => {
          const doc = (globalThis as any).document;
          return { viewport: doc.documentElement.clientWidth, content: doc.documentElement.scrollWidth };
        });
        if (geometry.viewport !== width || geometry.content > width + 1) {
          problems.push(`${name}: viewport ${geometry.viewport}px, document ${geometry.content}px, expected ${width}px (no page-level horizontal scrolling)`);
        }
        problems.push(...report(name, await audit(current)));
      };
      const { url } = await freeOrderLink();
      await page.goto(`${origin}/`);
      await page.getByRole("heading", { level: 1 }).waitFor();
      await page.evaluate(() => (globalThis as any).document.querySelectorAll(".reveal").forEach((el: any) => el.classList.add("is-visible")));
      await page.waitForTimeout(1100);
      await check(page, "mobile home");

      await page.goto(`${origin}/acheter/${h.clientId}/${h.brandId}`);
      await page.getByRole("heading", { level: 1 }).waitFor();
      await check(page, "mobile event list");

      await page.goto(`${origin}/acheter/${h.clientId}/${h.brandId}/${h.eventId}`);
      await page.getByRole("heading", { level: 1 }).waitFor();
      await check(page, "mobile event");
      await page.locator("button.cal-day.on:not([disabled])").first().click();
      if (!(await page.locator('.slot[aria-pressed="true"]').count())) await page.locator(".slot:not([disabled])").first().click();
      const toddler = h.types.find((t) => t.code === "TODDLER")!;
      await page.getByRole("button", { name: `Ajouter ${toddler.name}`, exact: true }).click();
      await page.getByRole("cell", { name: "Total" }).waitFor();
      await check(page, "mobile quote");
      await page.getByRole("button", { name: "Continuer" }).click();
      await page.getByLabel("Nom complet").waitFor();
      await check(page, "mobile checkout form");

      await page.goto(url);
      await page.getByRole("img", { name: /^Code QR du billet / }).waitFor();
      await check(page, "mobile issued ticket");
      await page.getByRole("button", { name: "Plein écran pour l'entrée" }).first().click();
      await page.getByRole("dialog").waitFor();
      await check(page, "mobile gate view");

      await page.goto(`${origin}/ops`);
      await page.getByRole("button", { name: "Se connecter" }).waitFor();
      await check(page, "mobile staff sign-in");

      const staff = await browser.newContext(options);
      try {
        const token = await tokenFor(seed.users.havanaOwner, { expiresIn: "30m" });
        await staff.addInitScript((t) => {
          sessionStorage.setItem("alkao.ops.session", JSON.stringify({ accessToken: t, refreshToken: null, expiresAt: Date.now() + 1_800_000, email: "ops@example.com" }));
        }, token);
        const ops = await staff.newPage();
        await ops.goto(`${origin}/ops#/`);
        await ops.getByRole("heading", { name: "Choisir un espace" }).waitFor();
        await check(ops, "mobile staff workspaces");
        await ops.goto(`${origin}/ops#${prefix}/dashboard`);
        await ops.getByRole("region", { name: "Indicateurs clés" }).waitFor();
        await check(ops, "mobile dashboard");
        await ops.goto(`${origin}/ops#${prefix}/scanner`);
        await ops.getByRole("heading", { name: "Scanner" }).waitFor();
        await check(ops, "mobile scanner");
      } finally {
        await staff.close();
      }
      expect(problems).toEqual([]);
    } finally {
      await buyer.close();
    }
  }, 90_000);
}

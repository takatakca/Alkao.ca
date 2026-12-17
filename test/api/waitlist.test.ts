import { createHash, createHmac } from "node:crypto";
import { reserveHoldSeats } from "../../src/db/seating.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EmailSendError, type EmailMessage, type EmailSender } from "../../src/delivery/email.js";
import { createHold, createOrderFromHold, recordOrderPaid } from "../../src/db/commerce.js";
import { buildQuote } from "../../src/domain/pricing.js";
import { createPool, withTransaction } from "../../src/db/pool.js";
import { notifyWaitlists, offerWaitlists } from "../../src/delivery/waitlist.js";
import { adm, call, pub, testApp, tokenFor, type TestApp } from "../helpers/app.js";
import { createTestDatabase, type TestDatabase } from "../helpers/db.js";
import { seedTwoTenants, TEST_CREDENTIAL_SECRET, type SeedResult } from "../helpers/seed.js";

/**
 * Run 71: a sold-out session's waitlist. One e-mail per sign-up when seats come back, oldest
 * first; nothing kept 30 days after the session.
 */
class Outbox implements EmailSender {
  sent: EmailMessage[] = [];
  async send(m: EmailMessage) { this.sent.push(m); return `msg_${this.sent.length}`; }
}

class ReservationAwareOutbox implements EmailSender {
  sent: EmailMessage[] = [];
  constructor(private readonly database: TestDatabase) {}
  async send(m: EmailMessage) {
    const { rows } = await this.database.pool.query<{
      quantity: number; hold_status: string; offer_status: string; seat_count: number;
    }>(
      `SELECT w.quantity, h.status AS hold_status, o.status AS offer_status, count(r.id)::int AS seat_count
       FROM public.ticketing_waitlist w
       JOIN public.ticketing_waitlist_offers o ON o.waitlist_id = w.id
       JOIN public.ticketing_holds h ON h.id = o.hold_id
       LEFT JOIN public.ticketing_seat_reservations r
         ON r.hold_id = h.id AND r.session_id = w.session_id AND r.status IN ('held', 'assigned')
       WHERE w.email = $1 AND w.status = 'offered' AND o.status = 'offered'
       GROUP BY w.id, h.status, o.status`,
      [m.to],
    );
    const row = rows[0];
    if (!row || row.hold_status !== "active" || row.offer_status !== "offered" || row.seat_count !== row.quantity) {
      throw new Error("waitlist_offer_requires_committed_seat_reservation");
    }
    this.sent.push(m);
    return `msg_${this.sent.length}`;
  }
}

class RetryOnceOutbox implements EmailSender {
  keys: string[] = [];
  calls = 0;
  async send(m: EmailMessage) {
    this.keys.push(m.idempotencyKey);
    this.calls++;
    if (this.calls === 1) throw new EmailSendError("smtp ETIMEDOUT", true);
    return "msg_ok";
  }
}
class BlockingOutbox implements EmailSender {
  sent: EmailMessage[] = [];
  private announce!: () => void;
  private resume!: () => void;
  readonly started = new Promise<void>((resolve) => { this.announce = resolve; });
  private readonly gate = new Promise<void>((resolve) => { this.resume = resolve; });
  async send(m: EmailMessage) {
    this.sent.push(m);
    this.announce();
    await this.gate;
    return "msg_blocked";
  }
  release() { this.resume(); }
}

let db: TestDatabase;
let seed: SeedResult;
let app: TestApp;
let outbox: Outbox;
const notify = (at = new Date()) => notifyWaitlists(db.pool, { sender: outbox, publicUrl: "https://billets.alkao.test" }, at);
const join = (sessionId: string, email: string, language = "fr", quantity = 1) => {
  const ticketType = seed.havana.types.find((t) => t.kind === "admission")!;
  return call(app, "POST", `${pub(seed.havana.clientId, seed.havana.brandId)}/sessions/${sessionId}/waitlist`, {
    body: { email, language, ticketTypeId: ticketType.id, quantity, consent: true },
  });
};
const entries = async (sessionId: string) =>
  (await db.pool.query<{ email: string; status: string; language: string }>(
    `SELECT email, status, language FROM public.ticketing_waitlist WHERE session_id = $1 ORDER BY created_at, id`, [sessionId])).rows;
// Full: no seat left once what is sold and held is counted.
const fill = (sessionId: string) => db.pool.query(`UPDATE public.ticketing_sessions SET capacity = sold_count + reserved_count WHERE id = $1`, [sessionId]);
const open = (sessionId: string, seats: number) => db.pool.query(`UPDATE public.ticketing_sessions SET capacity = sold_count + reserved_count + $2 WHERE id = $1`, [sessionId, seats]);
const createSeatedSession = async (seatCount: number) => {
  const { rows: made } = await db.pool.query<{ id: string }>(
    `INSERT INTO public.ticketing_sessions (client_id, brand_id, event_id, starts_at, capacity, status)
     VALUES ($1, $2, $3, now() + interval '26 days', 0, 'on_sale') RETURNING id`,
    [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId],
  );
  const sessionId = made[0]!.id;
  const { rows: plans } = await db.pool.query<{ id: string }>(
    `INSERT INTO public.ticketing_seating_plans (client_id, brand_id, event_id, name)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId, `FIFO ${sessionId}`],
  );
  const planId = plans[0]!.id;
  await db.pool.query(`UPDATE public.ticketing_sessions SET seating_plan_id = $2 WHERE id = $1`, [sessionId, planId]);
  for (let i = 1; i <= seatCount; i++) {
    await db.pool.query(
      `INSERT INTO public.ticketing_seats
         (seating_plan_id, client_id, brand_id, event_id, section, row_label, seat_label, x, y)
       VALUES ($1, $2, $3, $4, 'Main', 'A', $5, $6, 10)`,
      [planId, seed.havana.clientId, seed.havana.brandId, seed.havana.eventId, String(i), i * 10],
    );
  }
  return sessionId;
};

beforeAll(async () => {
  db = await createTestDatabase();
  seed = await seedTwoTenants(db.pool);
});

beforeEach(() => {
  // Each scenario has its own HTTP limiter state; production limits remain unchanged.
  app = testApp(db.pool, { publicUrl: "https://billets.alkao.test" });
  outbox = new Outbox();
});

afterAll(async () => {
  await db?.drop();
});

describe("waitlist of a sold-out session", () => {
  it("takes an address only for a full, upcoming session on sale, once per person", async () => {
    const s = seed.havana.sessionId;
    expect((await join(s, "lea@example.test")).status).toBe(409);
    expect((await join(s, "lea@example.test")).body.error.code).toBe("session_not_full");
    await fill(s);
    expect((await join(s, "  Lea@Example.test ")).status).toBe(202);
    expect((await join(s, "lea@example.test")).status).toBe(202);
    expect((await join(s, "max@example.test", "en")).status).toBe(202);
    expect(await entries(s)).toEqual([
      { email: "lea@example.test", status: "waiting", language: "fr" },
      { email: "max@example.test", status: "waiting", language: "en" },
    ]);
    expect((await join(s, "pas-une-adresse")).status).toBe(400);
    expect((await join("00000000-0000-4000-8000-000000000000", "zoe@example.test")).status).toBe(404);
    // Another tenant's session is not found through this Brand.
    expect((await join(seed.festi.sessionId, "zoe@example.test")).status).toBe(404);

    // The organizer sees who waits, as a count.
    const owner = await tokenFor(seed.users.havanaOwner);
    const list = await call(app, "GET", `${adm(seed.havana.clientId, seed.havana.brandId)}/events/${seed.havana.eventId}/sessions`, { token: owner });
    expect(list.body.sessions.find((x: { id: string }) => x.id === s).waitlistCount).toBe(2);
  });

  it("writes to the people waiting, oldest first and once, when seats come back", async () => {
    const s = seed.havana.sessionId;
    // Still full: nobody is told.
    expect(await notify()).toMatchObject({ sent: 0 });
    await open(s, 2);
    expect(await notify()).toMatchObject({ sent: 2 });
    expect(outbox.sent.map((m) => m.to)).toEqual(["lea@example.test", "max@example.test"]);
    const fr = outbox.sent[0]!;
    expect(fr.subject).toBe("Des places sont de retour — Havana Resort — Événements 2026-2027");
    expect(fr.text).toContain("Elles vont au premier qui achète");
    expect(fr.text).toContain(`Voir les billets : https://billets.alkao.test/acheter/${seed.havana.clientId}/${seed.havana.brandId}/${seed.havana.eventId}`);
    expect(outbox.sent[1]!.subject).toMatch(/^Seats are back — /);
    expect(outbox.sent[1]!.text).toContain("?lang=en");
    expect((await entries(s)).map((e) => e.status)).toEqual(["notified", "notified"]);
    // Once: a second pass sends nothing.
    outbox = new Outbox();
    expect(await notify()).toMatchObject({ sent: 0 });
    // Someone who still wants in signs up again (the session is full again).
    await fill(s);
    expect((await join(s, "lea@example.test")).status).toBe(202);
    expect((await entries(s)).filter((e) => e.status === "waiting")).toHaveLength(1);
  });

  it("reserves one FIFO offer per session and advances to the next person after expiry", async () => {
    const { rows: made } = await db.pool.query<{ id: string }>(
      `INSERT INTO public.ticketing_sessions (client_id, brand_id, event_id, starts_at, capacity, status) VALUES ($1, $2, $3, now() + interval '26 days', 0, 'on_sale') RETURNING id`,
      [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId],
    );
    const sessionId = made[0]!.id;
    await fill(sessionId);
    expect((await join(sessionId, "first@example.test")).status).toBe(202);
    expect((await join(sessionId, "second@example.test")).status).toBe(202);
    await open(sessionId, 1);
    const now = new Date();
    const cfg = { sender: outbox, publicUrl: "https://billets.alkao.test", enabled: true, tokenSecret: TEST_CREDENTIAL_SECRET, offerMinutes: 15 };
    expect(await offerWaitlists(db.pool, cfg, now)).toMatchObject({ offered: 1, expired: 0 });
    expect(outbox.sent).toHaveLength(1);
    expect(outbox.sent[0]!.to).toBe("first@example.test");
    expect(outbox.sent[0]!.text).toContain("a été réservé pour vous");
    const offerUrlText = outbox.sent[0]!.text.slice(outbox.sent[0]!.text.indexOf("https://")).split(/\s/)[0]!;
    const offerUrl = new URL(offerUrlText);
    const offeredHoldId = offerUrl.searchParams.get("waitlistOffer")!;
    const offeredToken = offerUrl.searchParams.get("waitlistKey")!;
    const resumed = await call(app, "GET", `${pub(seed.havana.clientId, seed.havana.brandId)}/holds/${offeredHoldId}`, {
      headers: { "x-alkao-hold-token": offeredToken },
    });
    expect(resumed.status).toBe(200);
    expect(resumed.body.hold).toMatchObject({ status: "active", buyerEmail: "first@example.test" });
    const first = await db.pool.query(`SELECT w.email, w.status, o.status AS offer_status, h.status AS hold_status
      FROM public.ticketing_waitlist w JOIN public.ticketing_waitlist_offers o ON o.waitlist_id = w.id
      JOIN public.ticketing_holds h ON h.id = o.hold_id WHERE w.session_id = $1 ORDER BY w.created_at LIMIT 1`, [sessionId]);
    expect(first.rows[0]).toMatchObject({ email: "first@example.test", status: "offered", offer_status: "offered", hold_status: "active" });
    const next = new Date(now.getTime() + 16 * 60_000);
    expect(await offerWaitlists(db.pool, cfg, next)).toMatchObject({ offered: 1, expired: 1 });
    expect(outbox.sent.map((m) => m.to)).toEqual(["first@example.test", "second@example.test"]);
    const statuses = await db.pool.query(`SELECT email, status FROM public.ticketing_waitlist WHERE session_id = $1 ORDER BY created_at`, [sessionId]);
    expect(statuses.rows).toEqual([{ email: "first@example.test", status: "expired" }, { email: "second@example.test", status: "offered" }]);
    const { rows: held } = await db.pool.query<{ id: string }>(`SELECT hold_id AS id FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId]);
    for (const item of held) {
      await db.pool.query(`UPDATE public.ticketing_holds SET status = 'released', closed_at = now() WHERE id = $1 AND status = 'active'`, [item.id]);
      await db.pool.query(`DELETE FROM public.ticketing_access_tokens WHERE subject_type = 'hold' AND subject_id = $1`, [item.id]);
    }
    await db.pool.query(`DELETE FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`DELETE FROM public.ticketing_waitlist WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`UPDATE public.ticketing_sessions SET status = 'cancelled' WHERE id = $1`, [sessionId]);
  });
  it("offers exactly once when multiple workers race, and repeated passes are idempotent", async () => {
    const { rows: made } = await db.pool.query<{ id: string }>(
      `INSERT INTO public.ticketing_sessions (client_id, brand_id, event_id, starts_at, capacity, status)
       VALUES ($1, $2, $3, now() + interval '26 days', 0, 'on_sale') RETURNING id`,
      [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId],
    );
    const sessionId = made[0]!.id;
    await fill(sessionId);
    await join(sessionId, "race-first@example.test");
    await join(sessionId, "race-second@example.test");
    await open(sessionId, 1);

    const now = new Date();
    const cfg = { sender: outbox, publicUrl: "https://billets.alkao.test", enabled: true, tokenSecret: TEST_CREDENTIAL_SECRET, offerMinutes: 15 };
    const passes = await Promise.all(Array.from({ length: 4 }, () => offerWaitlists(db.pool, cfg, now)));
    expect(passes.reduce((n, pass) => n + pass.offered, 0)).toBe(1);
    expect(outbox.sent).toHaveLength(1);
    expect(outbox.sent[0]!.to).toBe("race-first@example.test");

    const { rows } = await db.pool.query<{ active: number; total: number; reserved_count: number; capacity: number }>(
      `SELECT
         (SELECT count(*)::int FROM public.ticketing_waitlist_offers WHERE session_id = $1 AND status = 'offered') AS active,
         (SELECT count(*)::int FROM public.ticketing_waitlist_offers WHERE session_id = $1) AS total,
         se.reserved_count, se.capacity
       FROM public.ticketing_sessions se WHERE se.id = $1`,
      [sessionId],
    );
    expect(rows[0]).toMatchObject({ active: 1, total: 1, reserved_count: 1, capacity: 1 });

    // A retry after a successful pass must not create a second hold or send a second message.
    expect(await offerWaitlists(db.pool, cfg, now)).toMatchObject({ offered: 0, expired: 0 });
    expect(outbox.sent).toHaveLength(1);

    const { rows: held } = await db.pool.query<{ id: string }>(
      `SELECT hold_id AS id FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId],
    );
    for (const item of held) {
      await db.pool.query(`UPDATE public.ticketing_holds SET status = 'released', closed_at = now() WHERE id = $1 AND status = 'active'`, [item.id]);
      await db.pool.query(`DELETE FROM public.ticketing_access_tokens WHERE subject_type = 'hold' AND subject_id = $1`, [item.id]);
    }
    await db.pool.query(`DELETE FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`DELETE FROM public.ticketing_waitlist WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`UPDATE public.ticketing_sessions SET status = 'cancelled' WHERE id = $1`, [sessionId]);
  });
  it("keeps one SMTP idempotency identity when an offer send is retried", async () => {
    const { rows: made } = await db.pool.query<{ id: string }>(
      `INSERT INTO public.ticketing_sessions (client_id, brand_id, event_id, starts_at, capacity, status)
       VALUES ($1, $2, $3, now() + interval '27 days', 0, 'on_sale') RETURNING id`,
      [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId],
    );
    const sessionId = made[0]!.id;
    await fill(sessionId);
    await join(sessionId, "retry-offer@example.test");
    await open(sessionId, 1);

    const sender = new RetryOnceOutbox();
    const now = new Date();
    const cfg = { sender, publicUrl: "https://billets.alkao.test", enabled: true, tokenSecret: TEST_CREDENTIAL_SECRET, offerMinutes: 15 };
    expect(await offerWaitlists(db.pool, cfg, now)).toMatchObject({ retried: 1, offered: 0 });
    const pending = await db.pool.query(
      `SELECT h.status AS hold_status, o.status AS offer_status, o.delivery_status, o.delivery_attempts
       FROM public.ticketing_waitlist_offers o JOIN public.ticketing_holds h ON h.id = o.hold_id
       WHERE o.session_id = $1`, [sessionId],
    );
    expect(pending.rows).toEqual([{ hold_status: "active", offer_status: "offered", delivery_status: "pending", delivery_attempts: 1 }]);

    // Simulate a worker crash after claiming the committed offer but before SMTP.
    await db.pool.query(
      `UPDATE public.ticketing_waitlist_offers SET delivery_status = 'sending', delivery_claimed_at = $2
       WHERE session_id = $1 AND status = 'offered'`,
      [sessionId, new Date(now.getTime() - 3 * 60_000)],
    );
    const retryAt = new Date(now.getTime() + 1000);
    expect(await offerWaitlists(db.pool, cfg, retryAt)).toMatchObject({ offered: 1 });
    expect(sender.keys).toHaveLength(2);
    expect(sender.keys[1]).toBe(sender.keys[0]);
    const delivered = await db.pool.query(
      `SELECT h.status AS hold_status, o.status AS offer_status, o.delivery_status, o.delivery_attempts,
              o.delivered_at IS NOT NULL AS delivered
       FROM public.ticketing_waitlist_offers o JOIN public.ticketing_holds h ON h.id = o.hold_id
       WHERE o.session_id = $1`, [sessionId],
    );
    expect(delivered.rows).toEqual([{ hold_status: "active", offer_status: "offered", delivery_status: "sent", delivery_attempts: 2, delivered: true }]);

    const { rows: held } = await db.pool.query<{ id: string }>(
      `SELECT hold_id AS id FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId],
    );
    for (const item of held) {
      await db.pool.query(`UPDATE public.ticketing_holds SET status = 'released', closed_at = now() WHERE id = $1 AND status = 'active'`, [item.id]);
      await db.pool.query(`DELETE FROM public.ticketing_access_tokens WHERE subject_type = 'hold' AND subject_id = $1`, [item.id]);
    }
    await db.pool.query(`DELETE FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`DELETE FROM public.ticketing_waitlist WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`UPDATE public.ticketing_sessions SET status = 'cancelled' WHERE id = $1`, [sessionId]);
  });

  it("respects SMTP retry backoff while preserving the committed FIFO offer", async () => {
    const { rows: made } = await db.pool.query<{ id: string }>(
      `INSERT INTO public.ticketing_sessions (client_id, brand_id, event_id, starts_at, capacity, status)
       VALUES ($1, $2, $3, now() + interval '27 days', 0, 'on_sale') RETURNING id`,
      [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId],
    );
    const sessionId = made[0]!.id;
    await fill(sessionId);
    await join(sessionId, "retry-backoff@example.test");
    await open(sessionId, 1);

    const sender = new RetryOnceOutbox();
    const now = new Date();
    const cfg = { sender, publicUrl: "https://billets.alkao.test", enabled: true, tokenSecret: TEST_CREDENTIAL_SECRET, offerMinutes: 15 };
    expect(await offerWaitlists(db.pool, cfg, now)).toMatchObject({ retried: 1, offered: 0 });
    const pending = await db.pool.query(
      `SELECT h.status AS hold_status, o.status AS offer_status, o.delivery_status, o.delivery_attempts
       FROM public.ticketing_waitlist_offers o JOIN public.ticketing_holds h ON h.id = o.hold_id
       WHERE o.session_id = $1`, [sessionId],
    );
    expect(pending.rows).toEqual([{ hold_status: "active", offer_status: "offered", delivery_status: "pending", delivery_attempts: 1 }]);

    expect(sender.keys).toHaveLength(1);
    const before = new Date(now.getTime() + 119_999);
    expect(await offerWaitlists(db.pool, cfg, before)).toMatchObject({ offered: 0, retried: 0 });
    expect(sender.keys).toHaveLength(1);
    const stillPending = await db.pool.query(
      `SELECT h.status AS hold_status, o.status AS offer_status, o.delivery_status, o.delivery_attempts
       FROM public.ticketing_waitlist_offers o JOIN public.ticketing_holds h ON h.id = o.hold_id
       WHERE o.session_id = $1`, [sessionId],
    );
    expect(stillPending.rows).toEqual(pending.rows);
    const retryAt = new Date(now.getTime() + 120_001);
    expect(await offerWaitlists(db.pool, cfg, retryAt)).toMatchObject({ offered: 1 });
    expect(sender.keys).toHaveLength(2);
    expect(sender.keys[1]).toBe(sender.keys[0]);
    const delivered = await db.pool.query(
      `SELECT h.status AS hold_status, o.status AS offer_status, o.delivery_status, o.delivery_attempts,
              o.delivered_at IS NOT NULL AS delivered
       FROM public.ticketing_waitlist_offers o JOIN public.ticketing_holds h ON h.id = o.hold_id
       WHERE o.session_id = $1`, [sessionId],
    );
    expect(delivered.rows).toEqual([{ hold_status: "active", offer_status: "offered", delivery_status: "sent", delivery_attempts: 2, delivered: true }]);

    const { rows: held } = await db.pool.query<{ id: string }>(
      `SELECT hold_id AS id FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId],
    );
    for (const item of held) {
      await db.pool.query(`UPDATE public.ticketing_holds SET status = 'released', closed_at = now() WHERE id = $1 AND status = 'active'`, [item.id]);
      await db.pool.query(`DELETE FROM public.ticketing_access_tokens WHERE subject_type = 'hold' AND subject_id = $1`, [item.id]);
    }
    await db.pool.query(`DELETE FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`DELETE FROM public.ticketing_waitlist WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`UPDATE public.ticketing_sessions SET status = 'cancelled' WHERE id = $1`, [sessionId]);
  });

  it("lets an offer recipient decline securely and releases capacity to the next FIFO entry", async () => {
    const { rows: made } = await db.pool.query<{ id: string }>(
      `INSERT INTO public.ticketing_sessions (client_id, brand_id, event_id, starts_at, capacity, status) VALUES ($1, $2, $3, now() + interval '26 days', 0, 'on_sale') RETURNING id`,
      [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId],
    );
    const sessionId = made[0]!.id;
    await fill(sessionId);
    await join(sessionId, "decline@example.test");
    await join(sessionId, "next@example.test");
    await open(sessionId, 1);
    const now = new Date();
    const cfg = { sender: outbox, publicUrl: "https://billets.alkao.test", enabled: true, tokenSecret: TEST_CREDENTIAL_SECRET };
    expect(await offerWaitlists(db.pool, cfg, now)).toMatchObject({ offered: 1 });
    const { rows: offers } = await db.pool.query<{ id: string; hold_id: string }>(
      `SELECT id, hold_id FROM public.ticketing_waitlist_offers WHERE session_id = $1 AND status = 'offered'`, [sessionId],
    );
    const offerUrlText = outbox.sent[0]!.text.slice(outbox.sent[0]!.text.indexOf("https://")).split(/\s/)[0]!;
    const url = new URL(offerUrlText);
    const token = url.searchParams.get("waitlistKey")!;
    // A valid bearer token cannot cross the tenant boundary.
    const foreign = await call(app, "POST", `${pub(seed.festi.clientId, seed.festi.brandId)}/waitlist-offers/${offers[0]!.id}/decline`, {
      headers: { "x-alkao-waitlist-token": token },
    });
    expect(foreign.status).toBe(409);
    const attempts = await Promise.all(Array.from({ length: 2 }, () =>
      call(app, "POST", `${pub(seed.havana.clientId, seed.havana.brandId)}/waitlist-offers/${offers[0]!.id}/decline`, {
        headers: { "x-alkao-waitlist-token": token },
      }),
    ));
    expect(attempts.map((r) => r.status).sort()).toEqual([204, 409]);
    const released = await db.pool.query(`SELECT status FROM public.ticketing_holds WHERE id = $1`, [offers[0]!.hold_id]);
    expect(released.rows[0].status).toBe("released");
    expect(await offerWaitlists(db.pool, cfg, new Date(now.getTime() + 1000))).toMatchObject({ offered: 1 });
    const statuses = await db.pool.query(`SELECT email, status FROM public.ticketing_waitlist WHERE session_id = $1 ORDER BY created_at`, [sessionId]);
    expect(statuses.rows).toEqual([{ email: "decline@example.test", status: "declined" }, { email: "next@example.test", status: "offered" }]);
    const { rows: held } = await db.pool.query<{ id: string }>(`SELECT hold_id AS id FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId]);
    for (const item of held) {
      await db.pool.query(`UPDATE public.ticketing_holds SET status = 'released', closed_at = now() WHERE id = $1 AND status = 'active'`, [item.id]);
      await db.pool.query(`DELETE FROM public.ticketing_access_tokens WHERE subject_type = 'hold' AND subject_id = $1`, [item.id]);
    }
    await db.pool.query(`DELETE FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`DELETE FROM public.ticketing_waitlist WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`UPDATE public.ticketing_sessions SET status = 'cancelled' WHERE id = $1`, [sessionId]);
  });
  it("lets a registrant withdraw with the one-time management token without exposing their address", async () => {
    const { rows: made } = await db.pool.query<{ id: string }>(
      `INSERT INTO public.ticketing_sessions (client_id, brand_id, event_id, starts_at, capacity, status) VALUES ($1, $2, $3, now() + interval '26 days', 0, 'on_sale') RETURNING id`,
      [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId],
    );
    const sessionId = made[0]!.id;
    await fill(sessionId);
    const joined = await join(sessionId, "withdraw@example.test");
    expect(joined.status).toBe(202);
    const token = joined.body.manageToken as string;
    expect(token).toBeTruthy();
    const response = await call(app, "POST", `${pub(seed.havana.clientId, seed.havana.brandId)}/sessions/${sessionId}/waitlist/withdraw`, {
      headers: { "x-alkao-waitlist-manage-token": token },
    });
    expect(response.status).toBe(204);
    const rows = await db.pool.query(`SELECT status, manage_token_hash FROM public.ticketing_waitlist WHERE session_id = $1`, [sessionId]);
    expect(rows.rows).toEqual([{ status: "withdrawn", manage_token_hash: null }]);
    await db.pool.query(`DELETE FROM public.ticketing_waitlist WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`UPDATE public.ticketing_sessions SET status = 'cancelled' WHERE id = $1`, [sessionId]);
  });
  it("expires and purges old offers, tokens and waitlist personal data after 30 days", async () => {
    const { rows: made } = await db.pool.query<{ id: string }>(
      `INSERT INTO public.ticketing_sessions (client_id, brand_id, event_id, starts_at, capacity, status)
       VALUES ($1, $2, $3, now() - interval '31 days', 1, 'on_sale') RETURNING id`,
      [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId],
    );
    const sessionId = made[0]!.id;
    const ticketType = seed.havana.types.find((t) => t.kind === "admission")!;
    const { rows: waiters } = await db.pool.query<{ id: string }>(
      `INSERT INTO public.ticketing_waitlist
         (client_id, brand_id, event_id, session_id, email, language, ticket_type_id, quantity, consent_at, status, offered_at)
       VALUES ($1, $2, $3, $4, 'retention@example.test', 'fr', $5, 1, now() - interval '31 days', 'offered', now() - interval '31 days')
       RETURNING id`,
      [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId, sessionId, ticketType.id],
    );
    const waitlistId = waiters[0]!.id;
    const hold = await withTransaction(db.pool, (tx) => createHold(tx, {
      clientId: seed.havana.clientId, brandId: seed.havana.brandId, eventId: seed.havana.eventId, sessionId,
      admissions: 1, items: [{ ticketTypeId: ticketType.id, quantity: 1, unitPriceCents: ticketType.priceCents }],
      expiresAt: new Date(Date.now() + 15 * 60_000),
    }));
    await db.pool.query(
      `INSERT INTO public.ticketing_waitlist_offers
         (client_id, brand_id, event_id, session_id, waitlist_id, hold_id, token_hash, status, created_at, expires_at, resolved_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'expired', now() - interval '31 days', now() - interval '30 days', now() - interval '30 days')`,
      [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId, sessionId, waitlistId, hold.id, "a".repeat(64)],
    );

    expect(await offerWaitlists(db.pool, { sender: outbox, publicUrl: "https://billets.alkao.test", enabled: true, tokenSecret: TEST_CREDENTIAL_SECRET }, new Date()))
      .toMatchObject({ purged: 1 });
    const remaining = await db.pool.query(`SELECT id FROM public.ticketing_waitlist WHERE id = $1`, [waitlistId]);
    const offers = await db.pool.query(`SELECT id FROM public.ticketing_waitlist_offers WHERE waitlist_id = $1`, [waitlistId]);
    const held = await db.pool.query<{ status: string }>(`SELECT status FROM public.ticketing_holds WHERE id = $1`, [hold.id]);
    expect(remaining.rows).toEqual([]);
    expect(offers.rows).toEqual([]);
    expect(held.rows).toEqual([{ status: "expired" }]);
  });
  it("expires entries of a session that started or was cancelled, and forgets them after 30 days", async () => {
    const s = seed.havana.sessionId;
    const { rows } = await db.pool.query<{ starts_at: Date }>(`SELECT starts_at FROM public.ticketing_sessions WHERE id = $1`, [s]);
    const after = new Date(rows[0]!.starts_at.getTime() + 3600_000);
    await open(s, 5);
    expect(await notify(after)).toMatchObject({ sent: 0, expired: 1 });
    expect((await entries(s)).map((e) => e.status)).toEqual(["notified", "notified", "expired"]);
    expect(await notify(new Date(rows[0]!.starts_at.getTime() + 31 * 86_400_000))).toMatchObject({ purged: 3 });
    expect(await entries(s)).toEqual([]);
  });
  it("returns tenant-scoped operations history without attendee email addresses", async () => {
    const type = seed.havana.types.find((item) => item.kind === "admission")!;
    const local = await db.pool.query<{ id: string }>(
      "INSERT INTO public.ticketing_waitlist (client_id, brand_id, event_id, session_id, email, language, ticket_type_id, quantity, consent_at, status, offered_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id",
      [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId, seed.havana.sessionId, "private-history@example.test", "fr", type.id, 2, new Date(), "offered", new Date()],
    );
    const foreignType = seed.festi.types.find((item) => item.kind === "admission")!;
    await db.pool.query(
      "INSERT INTO public.ticketing_waitlist (client_id, brand_id, event_id, session_id, email, language, ticket_type_id, quantity, consent_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [seed.festi.clientId, seed.festi.brandId, seed.festi.eventId, seed.festi.sessionId, "private-history@example.test", "fr", foreignType.id, 1, new Date()],
    );
    const owner = await tokenFor(seed.users.havanaOwner);
    const response = await call(app, "GET", `${adm(seed.havana.clientId, seed.havana.brandId)}/events/${seed.havana.eventId}/waitlist`, { token: owner });
    expect(response.status).toBe(200);
    expect(response.body.entries).toHaveLength(1);
    expect(response.body.entries[0]).toMatchObject({ id: local.rows[0]!.id, sessionId: seed.havana.sessionId, status: "offered", quantity: 2, ticketType: type.name });
    expect(response.body.entries[0]).not.toHaveProperty("email");
    await db.pool.query("DELETE FROM public.ticketing_waitlist WHERE id = $1", [local.rows[0]!.id]);
    await db.pool.query("DELETE FROM public.ticketing_waitlist WHERE email = $1 AND client_id = $2", ["private-history@example.test", seed.festi.clientId]);
  });

  it("marks a reserved offer accepted only after its linked order is paid", async () => {
    const made = await db.pool.query<{ id: string }>("INSERT INTO public.ticketing_sessions (client_id, brand_id, event_id, starts_at, capacity, status) VALUES ($1,$2,$3,now() + $4::interval,0,$5) RETURNING id", [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId, "26 days", "on_sale"]);
    const sessionId = made.rows[0]!.id;
    await fill(sessionId);
    await join(sessionId, "paid-offer@example.test");
    await open(sessionId, 1);
    const now = new Date();
    const cfg = { sender: outbox, publicUrl: "https://billets.alkao.test", enabled: true, tokenSecret: TEST_CREDENTIAL_SECRET, offerMinutes: 15 };
    expect(await offerWaitlists(db.pool, cfg, now)).toMatchObject({ offered: 1 });
    const offered = await db.pool.query<{ hold_id: string }>("SELECT hold_id FROM public.ticketing_waitlist_offers WHERE session_id = $1 AND status = $2", [sessionId, "offered"]);
    const type = seed.havana.types.find((item) => item.kind === "admission")!;
    const quoteResult = buildQuote(seed.havana.types, [{ ticketTypeId: type.id, quantity: 1 }], "CA-QC");
    if (!quoteResult.ok) throw new Error("waitlist offer quote invalid");
    const scope = { clientId: seed.havana.clientId, brandId: seed.havana.brandId };
    const orderId = await withTransaction(db.pool, async (tx) => {
      const order = await createOrderFromHold(tx, { ...scope, holdId: offered.rows[0]!.hold_id, buyer: { email: "paid-offer@example.test", fullName: "Waitlist Buyer" }, quote: quoteResult.quote, commissionCents: 0 });
      const beforePayment = await tx.query("SELECT o.status AS order_status, f.status AS offer_status, w.status AS waitlist_status FROM public.ticketing_orders o JOIN public.ticketing_waitlist_offers f ON f.hold_id = o.hold_id JOIN public.ticketing_waitlist w ON w.id = f.waitlist_id WHERE o.id = $1", [order.id]);
      expect(beforePayment.rows).toEqual([{ order_status: "pending_payment", offer_status: "offered", waitlist_status: "offered" }]);
      await recordOrderPaid(tx, scope, order.id, new Date());
      return order.id;
    });
    const result = await db.pool.query("SELECT o.status AS order_status, f.status AS offer_status, w.status AS waitlist_status FROM public.ticketing_orders o JOIN public.ticketing_waitlist_offers f ON f.hold_id = o.hold_id JOIN public.ticketing_waitlist w ON w.id = f.waitlist_id WHERE o.id = $1 AND o.client_id = $2 AND o.brand_id = $3", [orderId, scope.clientId, scope.brandId]);
    expect(result.rows).toEqual([{ order_status: "paid", offer_status: "accepted", waitlist_status: "accepted" }]);
  });

  it("commits every requested seat reservation before dispatching a FIFO offer", async () => {
    const sessionId = await createSeatedSession(2);
    await fill(sessionId);
    expect((await join(sessionId, "seated-fifo@example.test", "fr", 2)).status).toBe(202);
    await open(sessionId, 2);
    const sender = new ReservationAwareOutbox(db);
    const cfg = { sender, publicUrl: "https://billets.alkao.test", enabled: true, tokenSecret: TEST_CREDENTIAL_SECRET, offerMinutes: 15 };
    expect(await offerWaitlists(db.pool, cfg, new Date())).toMatchObject({ offered: 1, retried: 0 });
    expect(sender.sent).toHaveLength(1);
    const { rows } = await db.pool.query(
      `SELECT h.status AS hold_status, o.status AS offer_status, w.status AS waitlist_status,
              w.quantity, count(r.id)::int AS seat_count
       FROM public.ticketing_waitlist w
       JOIN public.ticketing_waitlist_offers o ON o.waitlist_id = w.id
       JOIN public.ticketing_holds h ON h.id = o.hold_id
       LEFT JOIN public.ticketing_seat_reservations r
         ON r.hold_id = h.id AND r.session_id = w.session_id AND r.status = 'held'
       WHERE w.session_id = $1
       GROUP BY h.status, o.status, w.status, w.quantity`,
      [sessionId],
    );
    expect(rows).toEqual([{
      hold_status: "active", offer_status: "offered", waitlist_status: "offered", quantity: 2, seat_count: 2,
    }]);
    const offers = await db.pool.query<{ hold_id: string }>(
      `SELECT hold_id FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId],
    );
    for (const offer of offers.rows) {
      await db.pool.query(`UPDATE public.ticketing_holds SET status = 'released' WHERE id = $1 AND status = 'active'`, [offer.hold_id]);
      await db.pool.query(`DELETE FROM public.ticketing_access_tokens WHERE subject_type = 'hold' AND subject_id = $1`, [offer.hold_id]);
    }
    await db.pool.query(`DELETE FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`DELETE FROM public.ticketing_waitlist WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`UPDATE public.ticketing_sessions SET status = 'cancelled' WHERE id = $1`, [sessionId]);
  });

  it("does not send or create a FIFO offer when the assigned seating inventory cannot satisfy the requested quantity", async () => {
    const sessionId = await createSeatedSession(1);
    await fill(sessionId);
    expect((await join(sessionId, "not-enough-seats@example.test", "fr", 2)).status).toBe(202);
    await open(sessionId, 2);
    const sender = new ReservationAwareOutbox(db);
    const cfg = { sender, publicUrl: "https://billets.alkao.test", enabled: true, tokenSecret: TEST_CREDENTIAL_SECRET, offerMinutes: 15 };
    expect(await offerWaitlists(db.pool, cfg, new Date())).toMatchObject({ offered: 0, retried: 1 });
    expect(sender.sent).toHaveLength(0);
    const state = await db.pool.query(
      `SELECT w.status, count(o.id)::int AS offers, count(h.id)::int AS holds
       FROM public.ticketing_waitlist w
       LEFT JOIN public.ticketing_waitlist_offers o ON o.waitlist_id = w.id
       LEFT JOIN public.ticketing_holds h ON h.id = o.hold_id AND h.status = 'active'
       WHERE w.session_id = $1 GROUP BY w.status`,
      [sessionId],
    );
    expect(state.rows).toEqual([{ status: "waiting", offers: 0, holds: 0 }]);
    await db.pool.query(`DELETE FROM public.ticketing_waitlist WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`UPDATE public.ticketing_sessions SET status = 'cancelled' WHERE id = $1`, [sessionId]);
  });

  // Reconstruct the durable state left by a crash immediately after the reservation commit,
  // without calling SMTP or fabricating a delivery acknowledgement.
  for (const mode of ["pending", "released", "revoked", "exhausted"] as const) {
    it("recovers a committed seated offer safely: " + mode, async () => {
      const sessionId = await createSeatedSession(2);
      const email = "restart-" + mode + "@example.test";
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 15 * 60_000);
      const scope = { clientId: seed.havana.clientId, brandId: seed.havana.brandId };
      const type = seed.havana.types.find(t => t.kind === "admission")!;
      // This fixture models a waiter that already existed before the simulated worker crash.
      // Insert it directly so repeated recovery cases do not consume the public join rate-limit.
      await db.pool.query(
        `INSERT INTO public.ticketing_waitlist
           (client_id, brand_id, event_id, session_id, email, language, ticket_type_id, quantity, consent_at)
         VALUES ($1,$2,$3,$4,$5,'fr',$6,2,$7)`,
        [scope.clientId, scope.brandId, seed.havana.eventId, sessionId, email, type.id, now],
      );
      await open(sessionId, 2);
      const fixture = await withTransaction(db.pool, async tx => {
        const w = (await tx.query<{id: string}>(
          `SELECT id FROM public.ticketing_waitlist WHERE session_id = $1 AND email = $2`, [sessionId, email],
        )).rows[0]!;
        const h = await createHold(tx, {
          ...scope, eventId: seed.havana.eventId, sessionId, admissions: 2,
          items: [{ ticketTypeId: type.id, quantity: 2, unitPriceCents: type.priceCents }], expiresAt,
        }, now);
        const seats = await tx.query<{id: string}>(
          `SELECT s.id FROM public.ticketing_seats s JOIN public.ticketing_sessions se ON se.seating_plan_id = s.seating_plan_id
           WHERE se.id = $1 ORDER BY s.id`, [sessionId],
        );
        await reserveHoldSeats(tx, scope, h.id, seats.rows.map(s => s.id));
        const token = createHmac("sha256", TEST_CREDENTIAL_SECRET).update("alkao-waitlist-offer-v1:" + w.id + ":" + h.id).digest("base64url");
        const hash = createHash("sha256").update(token).digest("hex");
        const o = (await tx.query<{id: string}>(
          `INSERT INTO public.ticketing_waitlist_offers
           (client_id, brand_id, event_id, session_id, waitlist_id, hold_id, token_hash, expires_at, delivery_next_attempt_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
          [scope.clientId, scope.brandId, seed.havana.eventId, sessionId, w.id, h.id, hash, expiresAt, now],
        )).rows[0]!;
        await tx.query(
          `INSERT INTO public.ticketing_access_tokens (token_hash, client_id, brand_id, subject_type, subject_id, expires_at)
           VALUES ($1,$2,$3,'hold',$4,$5)`, [Buffer.from(hash, "hex"), scope.clientId, scope.brandId, h.id, expiresAt],
        );
        await tx.query(`UPDATE public.ticketing_waitlist SET status = 'offered', offered_at = $2 WHERE id = $1`, [w.id, now]);
        return { holdId: h.id, offerId: o.id, token };
      });
      if (mode === "released") await db.pool.query(
        `UPDATE public.ticketing_holds SET status = 'released' WHERE id = $1`, [fixture.holdId],
      );
      if (mode === "revoked") await db.pool.query(
        `DELETE FROM public.ticketing_access_tokens WHERE subject_type = 'hold' AND subject_id = $1`, [fixture.holdId],
      );
      if (mode === "exhausted") await db.pool.query(
        `UPDATE public.ticketing_waitlist_offers SET delivery_status = 'sending', delivery_attempts = 5, delivery_claimed_at = $2 WHERE id = $1`,
        [fixture.offerId, new Date(now.getTime() - 3 * 60_000)],
      );
      const sender = new ReservationAwareOutbox(db);
      const cfg = { sender, publicUrl: "https://billets.alkao.test", enabled: true, tokenSecret: TEST_CREDENTIAL_SECRET, offerMinutes: 15 };
      // A new pool represents a replacement worker process; PostgreSQL is the only hand-off.
      const restartedPool = createPool(db.url, 5);
      let passes;
      try {
        passes = await Promise.all(Array.from({ length: 3 }, () => offerWaitlists(restartedPool, cfg, now)));
      } finally {
        await restartedPool.end();
      }
      expect(passes.reduce((n, p) => n + p.offered, 0)).toBe(mode === "pending" ? 1 : 0);
      expect(sender.sent).toHaveLength(mode === "pending" ? 1 : 0);
      if (mode === "pending") {
        expect(sender.sent[0]!.text).toContain("waitlistKey=" + fixture.token);
        expect((await offerWaitlists(db.pool, cfg, now)).offered).toBe(0);
        expect(sender.sent).toHaveLength(1);
      }
      const state = await db.pool.query(
        `SELECT o.delivery_status, o.status, h.status AS hold_status,
           (SELECT count(*)::int FROM public.ticketing_seat_reservations r WHERE r.hold_id = h.id AND r.status = 'held') AS seats
         FROM public.ticketing_waitlist_offers o JOIN public.ticketing_holds h ON h.id = o.hold_id WHERE o.id = $1`,
        [fixture.offerId],
      );
      expect(state.rows).toEqual([mode === "pending"
        ? { delivery_status: "sent", status: "offered", hold_status: "active", seats: 2 }
        : { delivery_status: "failed", status: "cancelled", hold_status: "released", seats: 0 }]);
      await db.pool.query(`UPDATE public.ticketing_holds SET status = 'released' WHERE id = $1 AND status = 'active'`, [fixture.holdId]);
      await db.pool.query(`DELETE FROM public.ticketing_access_tokens WHERE subject_type = 'hold' AND subject_id = $1`, [fixture.holdId]);
      await db.pool.query(`DELETE FROM public.ticketing_waitlist_offers WHERE id = $1`, [fixture.offerId]);
      await db.pool.query(`DELETE FROM public.ticketing_waitlist WHERE session_id = $1`, [sessionId]);
      await db.pool.query(`UPDATE public.ticketing_sessions SET status = 'cancelled' WHERE id = $1`, [sessionId]);
    });
  }

  it("serializes a concurrent expiry against a committed offer already being delivered", async () => {
    const { rows: made } = await db.pool.query<{ id: string }>(
      `INSERT INTO public.ticketing_sessions (client_id, brand_id, event_id, starts_at, capacity, status)
       VALUES ($1, $2, $3, now() + interval '26 days', 0, 'on_sale') RETURNING id`,
      [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId],
    );
    const sessionId = made[0]!.id;
    await fill(sessionId);
    const now = new Date();
    const ticketType = seed.havana.types.find((type) => type.kind === "admission")!;
    // Model a previously committed waitlist row without consuming the public join rate limit.
    await db.pool.query(
      `INSERT INTO public.ticketing_waitlist
         (client_id, brand_id, event_id, session_id, email, language, ticket_type_id, quantity, consent_at, created_at, next_attempt_at)
       VALUES ($1, $2, $3, $4, 'expiry-race@example.test', 'fr', $5, 1, $6, $6, $6)`,
      [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId, sessionId, ticketType.id, now],
    );
    await open(sessionId, 1);

    const sender = new BlockingOutbox();
    const cfg = { sender, publicUrl: "https://billets.alkao.test", enabled: true, tokenSecret: TEST_CREDENTIAL_SECRET, offerMinutes: 15 };
    const dispatch = offerWaitlists(db.pool, cfg, now);
    let expire: ReturnType<typeof offerWaitlists> | undefined;
    let expirySettled = false;
    let blockedOnHold = false;
    try {
      await Promise.race([
        sender.started,
        dispatch.then(() => { throw new Error("waitlist dispatch finished before entering sender"); }),
      ]); // Dispatch now holds the offer, waiter and hold locks.
      expire = offerWaitlists(db.pool, cfg, new Date(now.getTime() + 16 * 60_000))
        .finally(() => { expirySettled = true; });
      for (let attempt = 0; attempt < 100; attempt++) {
        const waiting = await db.pool.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM pg_stat_activity
           WHERE datname = current_database() AND wait_event_type = 'Lock'
             AND position('UPDATE public.ticketing_holds SET status = ''expired''' in query) > 0`,
        );
        if (waiting.rows[0]!.n > 0) { blockedOnHold = true; break; }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(blockedOnHold).toBe(true);
      expect(expirySettled).toBe(false);
    } finally {
      // Always release the fake SMTP gate, including assertion/SQL failures, so the suite
      // cannot strand a database transaction or hang its disposable database cleanup.
      sender.release();
      await Promise.allSettled([dispatch, ...(expire ? [expire] : [])]);
    }

    // Delivery owns the row locks first; expiry commits immediately after the delivery.
    const [sent, expired] = await Promise.all([dispatch, expire!]);
    expect(sent.offered).toBe(1);
    expect(expired.expired).toBe(1);
    expect(sender.sent).toHaveLength(1);
    const state = await db.pool.query(
      `SELECT o.status, o.delivery_status, h.status AS hold_status, w.status AS waiter_status
       FROM public.ticketing_waitlist_offers o
       JOIN public.ticketing_holds h ON h.id = o.hold_id
       JOIN public.ticketing_waitlist w ON w.id = o.waitlist_id
       WHERE o.session_id = $1`,
      [sessionId],
    );
    expect(state.rows).toEqual([{
      status: "expired", delivery_status: "sent", hold_status: "expired", waiter_status: "expired",
    }]);
    await db.pool.query(`DELETE FROM public.ticketing_access_tokens WHERE subject_type = 'hold' AND subject_id IN (SELECT hold_id FROM public.ticketing_waitlist_offers WHERE session_id = $1)`, [sessionId]);
    await db.pool.query(`DELETE FROM public.ticketing_waitlist_offers WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`DELETE FROM public.ticketing_waitlist WHERE session_id = $1`, [sessionId]);
    await db.pool.query(`UPDATE public.ticketing_sessions SET status = 'cancelled' WHERE id = $1`, [sessionId]);
  });

});

import { createHash, createHmac, randomBytes } from "node:crypto";
import { createHold, type TenantScope } from "../db/commerce.js";
import { reserveHoldSeats } from "../db/seating.js";
import { APPEARANCE_COLUMNS, appearanceOf, type LookRow } from "../db/appearance.js";
import { withTransaction, type Db } from "../db/pool.js";
import { EmailSendError, type EmailSender } from "./email.js";
import { waitlistEmail, waitlistOfferEmail } from "./templates.js";

/**
 * Run 71: the waitlist of sold-out sessions. A buyer leaves an address when a session is full;
 * when seats come back, the people waiting get one e-mail each, oldest first, and the seats
 * go to whoever buys first. Entries are deleted 30 days after their session.
 */
const MAX_ATTEMPTS = 5;
const KEEP_DAYS = 30;
const backoffMs = (attempt: number) => Math.min(60, 2 ** attempt) * 60_000;

/** Seats a session can sell now (holds past their deadline do not count as taken, nor their festival-pass seats, Run 98). */
const FREE_SEATS = `GREATEST(se.capacity - se.sold_count - (se.reserved_count - coalesce((
  SELECT sum(h.quantity) FROM public.ticketing_holds h
  WHERE h.session_id = se.id AND h.status = 'active' AND h.expires_at <= $1), 0) - coalesce((
  SELECT sum(p.quantity) FROM public.ticketing_hold_pass_seats p JOIN public.ticketing_holds h ON h.id = p.hold_id
  WHERE p.session_id = se.id AND h.status = 'active' AND h.expires_at <= $1), 0)), 0)`;

export type JoinResult = { status: "joined"; manageToken?: string } | { status: "session_not_found" } | { status: "session_not_full" };

/** Add an address to a full, upcoming session on sale. Joining twice changes nothing. */
export async function joinWaitlist(db: Db, s: TenantScope, sessionId: string, p: { email: string; language: "fr" | "en"; ticketTypeId: string; quantity: number; consent: true }, now: Date): Promise<JoinResult> {
  return withTransaction(db, async (tx) => {
    const { rows } = await tx.query<{ event_id: string; free: number }>(
      `SELECT se.event_id, ${FREE_SEATS}::int AS free
       FROM public.ticketing_sessions se
       JOIN public.ticketing_events e ON e.id = se.event_id AND e.client_id = se.client_id AND e.brand_id = se.brand_id
       WHERE se.id = $2 AND se.client_id = $3 AND se.brand_id = $4 AND se.status = 'on_sale' AND se.starts_at > $1 AND e.status = 'published'
         AND (e.sales_open_at IS NULL OR e.sales_open_at <= $1) AND (e.sales_close_at IS NULL OR e.sales_close_at > $1)`,
      [now, sessionId, s.clientId, s.brandId],
    );
    const session = rows[0];
    if (!session) return { status: "session_not_found" };
    if (session.free > 0) return { status: "session_not_full" };
    const { rows: types } = await tx.query<{ id: string; kind: string; active: boolean; pass: boolean; min_quantity: number; max_quantity: number; sales_start_at: Date | null; sales_end_at: Date | null }>(
      `SELECT id, kind, active, pass, min_quantity, max_quantity, sales_start_at, sales_end_at FROM public.ticketing_ticket_types
       WHERE id = $1 AND event_id = $2 AND client_id = $3 AND brand_id = $4`,
      [p.ticketTypeId, session.event_id, s.clientId, s.brandId],
    );
    const type = types[0];
    if (!type || type.kind !== "admission" || !type.active || type.pass || p.quantity < type.min_quantity || p.quantity > type.max_quantity
      || (type.sales_start_at && type.sales_start_at > now) || (type.sales_end_at && type.sales_end_at <= now)) return { status: "session_not_found" };
    const manageToken = randomBytes(32).toString("base64url");
    const manageHash = createHash("sha256").update(manageToken).digest("hex");
    const inserted = await tx.query<{ id: string }>(
      `INSERT INTO public.ticketing_waitlist
         (client_id, brand_id, event_id, session_id, email, language, ticket_type_id, quantity, consent_at, manage_token_hash, created_at, next_attempt_at)
       VALUES ($1, $2, $3, $4, lower(btrim($5)), $6, $7, $8, $9, $10, $9, $9)
       ON CONFLICT (session_id, email) WHERE status IN ('waiting', 'offered') DO NOTHING
       RETURNING id`,
      [s.clientId, s.brandId, session.event_id, sessionId, p.email, p.language, p.ticketTypeId, p.quantity, now, manageHash],
    );
    return { status: "joined", ...(inserted.rowCount ? { manageToken } : {}) };
  });
}
/** How many people wait for each session of an event (for /ops). */
export async function waitingCounts(db: Db, s: TenantScope, eventId: string): Promise<Map<string, number>> {
  const { rows } = await db.query<{ session_id: string; n: number }>(
    `SELECT session_id, count(*)::int AS n FROM public.ticketing_waitlist
     WHERE client_id = $1 AND brand_id = $2 AND event_id = $3 AND status = 'waiting' GROUP BY session_id`,
    [s.clientId, s.brandId, eventId],
  );
  return new Map(rows.map((r) => [r.session_id, r.n]));
}

/** Aggregate status counts for a session list; never exposes attendee addresses. */
export async function waitlistStatusCounts(db: Db, s: TenantScope, eventId: string): Promise<Map<string, Record<string, number>>> {
  const { rows } = await db.query<{ session_id: string; status: string; n: number }>(
    `SELECT session_id, status, count(*)::int AS n FROM public.ticketing_waitlist
     WHERE client_id = $1 AND brand_id = $2 AND event_id = $3 GROUP BY session_id, status`,
    [s.clientId, s.brandId, eventId],
  );
  const result = new Map<string, Record<string, number>>();
  for (const row of rows) result.set(row.session_id, { ...(result.get(row.session_id) ?? {}), [row.status]: row.n });
  return result;
}
export interface WaitlistDeliveryConfig {
  sender: EmailSender;
  publicUrl: string;
}

export interface WaitlistOfferConfig extends WaitlistDeliveryConfig {
  /** Explicit owner-approved feature switch. False by default; no offer e-mail is sent. */
  enabled?: boolean;
  offerMinutes?: number;
  /** Server-only secret used to reconstruct the same offer bearer after a worker crash. */
  tokenSecret: string;
}

const waitlistOfferToken = (secret: string, waitlistId: string, holdId: string) =>
  createHmac("sha256", secret).update("alkao-waitlist-offer-v1:" + waitlistId + ":" + holdId).digest("base64url");

type OfferDispatchResult = "offered" | "retried" | "failed";

async function dispatchPendingWaitlistOffer(
  db: Db, cfg: WaitlistOfferConfig, now: Date, offerId?: string,
): Promise<OfferDispatchResult | null> {
  // Claim in a separate committed transaction. The monotonically increasing attempt
  // number is the fencing generation: a delayed worker cannot send or acknowledge a
  // claim that another worker has recovered. No bearer or recipient data is persisted here.
  const claim = await withTransaction(db, async (tx) => {
    const filter = offerId ? "AND o.id = $2" : "";
    const params = offerId ? [now, offerId] : [now];
    const { rows } = await tx.query<{ id: string; delivery_attempts: number }>(
      `SELECT o.id, o.delivery_attempts
       FROM public.ticketing_waitlist_offers o
       WHERE o.status = 'offered' AND o.expires_at > $1
         AND ((o.delivery_status = 'pending' AND o.delivery_next_attempt_at <= $1)
           OR (o.delivery_status = 'sending' AND o.delivery_claimed_at <= $1::timestamptz - interval '2 minutes'))
         ${filter}
       ORDER BY o.delivery_next_attempt_at, o.created_at, o.id
       LIMIT 1 FOR UPDATE OF o SKIP LOCKED`,
      params,
    );
    const row = rows[0];
    if (!row) return null;
    const generation = row.delivery_attempts + 1;
    await tx.query(
      `UPDATE public.ticketing_waitlist_offers
       SET delivery_status = 'sending', delivery_claimed_at = $2,
           delivery_attempts = $3, delivery_last_error = NULL
       WHERE id = $1 AND status = 'offered'`,
      [row.id, now, generation],
    );
    return { id: row.id, generation };
  });
  if (!claim) return null;

  // This is NOT the reservation transaction: the hold and seat rows are already committed.
  // Keep the fenced offer, hold, waiter and session locked across the bounded SMTP call.
  // A competing worker cannot reclaim a slow send; release/decline/expiry cannot invalidate
  // the reservation during dispatch. A crash rolls this transaction back, leaving the
  // committed sending claim recoverable after its lease. SMTP itself is at-least-once:
  // a crash after provider acceptance can repeat the same Message-ID and bearer.
  return withTransaction(db, async (tx): Promise<OfferDispatchResult | null> => {
    const { rows } = await tx.query<LookRow & {
      offer_id: string; waitlist_id: string; hold_id: string; client_id: string; brand_id: string; event_id: string; session_id: string;
      email: string; language: "fr" | "en"; quantity: number; title: string; starts_at: Date; timezone: string | null;
      venue: string | null; city: string | null; brand_name: string; expires_at: Date; token_hash: string;
      hold_status: string; hold_expires_at: Date; hold_session_id: string; hold_quantity: number;
      waiter_status: string; waiter_session_id: string; consent_at: Date | null; session_status: string; event_status: string;
      seating_plan_id: string | null;
    }>(
      `SELECT o.id AS offer_id, o.waitlist_id, o.hold_id, o.client_id, o.brand_id, o.event_id, o.session_id,
              w.email, w.language, w.quantity, e.title, se.starts_at, v.timezone, v.name AS venue, v.city,
              br.name AS brand_name, o.expires_at, o.token_hash,
              h.status AS hold_status, h.expires_at AS hold_expires_at, h.session_id AS hold_session_id, h.quantity AS hold_quantity,
              w.status AS waiter_status, w.session_id AS waiter_session_id, w.consent_at,
              se.status AS session_status, e.status AS event_status, se.seating_plan_id, ${APPEARANCE_COLUMNS}
       FROM public.ticketing_waitlist_offers o
       JOIN public.ticketing_waitlist w ON w.id = o.waitlist_id AND w.event_id = o.event_id AND w.client_id = o.client_id AND w.brand_id = o.brand_id
       JOIN public.ticketing_holds h ON h.id = o.hold_id AND h.event_id = o.event_id AND h.client_id = o.client_id AND h.brand_id = o.brand_id
       JOIN public.ticketing_sessions se ON se.id = o.session_id AND se.event_id = o.event_id AND se.client_id = o.client_id AND se.brand_id = o.brand_id
       JOIN public.ticketing_events e ON e.id = o.event_id AND e.client_id = o.client_id AND e.brand_id = o.brand_id
       JOIN public.ticketing_venues v ON v.id = e.venue_id AND v.client_id = e.client_id AND v.brand_id = e.brand_id
       JOIN public.ticketing_brands br ON br.id = o.brand_id AND br.client_id = o.client_id
       LEFT JOIN public.ticketing_brand_settings bs ON bs.client_id = o.client_id AND bs.brand_id = o.brand_id
       WHERE o.id = $1 AND o.delivery_status = 'sending' AND o.delivery_attempts = $2 AND o.status = 'offered'
       FOR UPDATE OF o, w, h, se, e SKIP LOCKED`,
      [claim.id, claim.generation],
    );
    const row = rows[0];
    if (!row) return null;

    const fail = async (reason: string): Promise<"failed"> => {
      await tx.query(
        `UPDATE public.ticketing_holds SET status = 'released', closed_at = $2
         WHERE id = $1 AND client_id = $3 AND brand_id = $4 AND session_id = $5 AND status = 'active'`,
        [row.hold_id, now, row.client_id, row.brand_id, row.session_id],
      );
      await tx.query(
        `DELETE FROM public.ticketing_access_tokens
         WHERE subject_type = 'hold' AND subject_id = $1 AND client_id = $2 AND brand_id = $3`,
        [row.hold_id, row.client_id, row.brand_id],
      );
      await tx.query(
        `UPDATE public.ticketing_waitlist_offers
         SET status = 'cancelled', resolved_at = $2, delivery_status = 'failed', delivery_last_error = $3, delivery_claimed_at = NULL
         WHERE id = $1 AND delivery_attempts = $4 AND status = 'offered'`,
        [row.offer_id, now, reason, claim.generation],
      );
      await tx.query(
        `UPDATE public.ticketing_waitlist SET status = 'failed', offered_at = NULL, attempts = attempts + 1, last_error = $2
         WHERE id = $1 AND client_id = $3 AND brand_id = $4 AND status = 'offered'`,
        [row.waitlist_id, reason, row.client_id, row.brand_id],
      );
      return "failed";
    };

    if (claim.generation > MAX_ATTEMPTS) return fail("delivery_attempts_exhausted");
    if (row.hold_status !== "active" || row.hold_expires_at <= now || row.expires_at <= now
      || row.hold_session_id !== row.session_id || row.waiter_session_id !== row.session_id || row.hold_quantity !== row.quantity
      || row.waiter_status !== "offered" || !row.consent_at || row.session_status !== "on_sale"
      || row.event_status !== "published" || row.starts_at <= now) return fail("reservation_invalid");

    // The original HMAC-derived token must still match both hashes. Never rotate or
    // recreate access tokens while retrying: a revoked token or changed master secret fails closed.
    const token = waitlistOfferToken(cfg.tokenSecret, row.waitlist_id, row.hold_id);
    const tokenHash = createHash("sha256").update(token).digest("hex");
    if (tokenHash !== row.token_hash) return fail("offer_token_invalid");
    const access = await tx.query(
      `SELECT 1 FROM public.ticketing_access_tokens
       WHERE subject_type = 'hold' AND subject_id = $1 AND client_id = $2 AND brand_id = $3
         AND token_hash = $4 AND expires_at > $5 FOR UPDATE`,
      [row.hold_id, row.client_id, row.brand_id, Buffer.from(tokenHash, "hex"), now],
    );
    if (access.rowCount !== 1) return fail("offer_token_invalid");

    const { rows: seats } = await tx.query<{ seat_id: string }>(
      `SELECT r.seat_id FROM public.ticketing_seat_reservations r
       JOIN public.ticketing_seats seat ON seat.id = r.seat_id AND seat.seating_plan_id = r.seating_plan_id
         AND seat.event_id = r.event_id AND seat.client_id = r.client_id AND seat.brand_id = r.brand_id
       WHERE r.hold_id = $1 AND r.session_id = $2 AND r.client_id = $3 AND r.brand_id = $4
         AND r.status = 'held' AND r.seating_plan_id = $5 AND seat.active
       FOR UPDATE OF r, seat`,
      [row.hold_id, row.session_id, row.client_id, row.brand_id, row.seating_plan_id],
    );
    if (row.seating_plan_id && seats.length !== row.quantity) return fail("seat_reservation_invalid");

    const locale = row.language === "en" ? "en-CA" : "fr-CA";
    const shopUrl = new URL(
      "/acheter/" + row.client_id + "/" + row.brand_id + "/" + row.event_id + "?waitlistOffer=" + row.hold_id + "&waitlistKey=" + encodeURIComponent(token),
      cfg.publicUrl,
    ).toString();
    const content = waitlistOfferEmail({
      language: row.language, brandName: row.brand_name, eventTitle: row.title,
      when: new Intl.DateTimeFormat(locale, { dateStyle: "full", timeStyle: "short", timeZone: row.timezone || "America/Toronto" }).format(row.starts_at),
      place: [row.venue, row.city].filter(Boolean).join(", ") || null,
      shopUrl, expiresAt: row.expires_at, quantity: row.quantity, look: appearanceOf(row),
    });
    let messageId: string | null;
    try {
      messageId = await cfg.sender.send({ ...content, to: row.email, idempotencyKey: "alkao-waitlist-offer-" + row.waitlist_id });
    } catch (error) {
      const retryable = error instanceof EmailSendError ? error.retryable : true;
      const reason = retryable ? "smtp_retryable" : "smtp_permanent";
      const nextAttempt = new Date(now.getTime() + backoffMs(claim.generation));
      if (!retryable || claim.generation >= MAX_ATTEMPTS || nextAttempt >= row.expires_at) return fail(reason);
      await tx.query(
        `UPDATE public.ticketing_waitlist_offers
         SET delivery_status = 'pending', delivery_next_attempt_at = $2, delivery_claimed_at = NULL, delivery_last_error = $3
         WHERE id = $1 AND delivery_attempts = $4 AND status = 'offered'`,
        [row.offer_id, nextAttempt, reason, claim.generation],
      );
      return "retried";
    }
    // A database failure after SMTP acceptance must not be treated as SMTP rejection.
    // It rolls back this transaction, preserving the recoverable claim.
    await tx.query(
      `UPDATE public.ticketing_waitlist_offers
       SET delivery_status = 'sent', delivered_at = $2, provider_message_id = $3, delivery_last_error = NULL, delivery_claimed_at = NULL
       WHERE id = $1 AND delivery_attempts = $4 AND status = 'offered'`,
      [row.offer_id, now, messageId, claim.generation],
    );
    return "offered";
  });
}
/**
 * Issue one FIFO, time-limited offer at a time. The ordinary ALKAO hold trigger reserves the
 * requested admission capacity atomically. The feature is deliberately opt-in and disabled
 * unless an owner-approved SMTP sender is supplied.
 */
export async function offerWaitlists(db: Db, cfg: WaitlistOfferConfig, now = new Date(), limit = 50) {
  const result = { offered: 0, expired: 0, retried: 0, failed: 0, purged: 0 };
  // Keep the owner opt-in and fail closed if the signing credential is unavailable.
  if (cfg.enabled !== true || typeof cfg.tokenSecret !== "string" || cfg.tokenSecret.length < 32) return result;
  const offerMs = Math.max(5, Math.min(60, cfg.offerMinutes ?? 15)) * 60_000;

  // End sessions cannot keep active offers or bearer links. Purge personal waitlist data
  // 30 days after the session, including its offer/token rows, in one transaction.
  const lifecycle = await withTransaction(db, async (tx) => {
    const endedOffers = await tx.query<{ waitlist_id: string; hold_id: string }>(
      `UPDATE public.ticketing_waitlist_offers o SET status = 'expired', resolved_at = $1
       FROM public.ticketing_sessions se
       WHERE se.id = o.session_id AND se.client_id = o.client_id AND se.brand_id = o.brand_id
         AND o.status = 'offered' AND (se.starts_at <= $1 OR se.status IN ('cancelled', 'closed'))
       RETURNING o.waitlist_id, o.hold_id`,
      [now],
    );
    const endedHoldIds = [...new Set(endedOffers.rows.map((row) => row.hold_id))];
    if (endedHoldIds.length) {
      await tx.query(
        `UPDATE public.ticketing_holds SET status = 'expired', closed_at = $1
         WHERE id = ANY($2::uuid[]) AND status = 'active'`,
        [now, endedHoldIds],
      );
      await tx.query(
        `DELETE FROM public.ticketing_access_tokens
         WHERE subject_type = 'hold' AND subject_id = ANY($1::uuid[])`,
        [endedHoldIds],
      );
    }
    const endedWaiters = await tx.query(
      `UPDATE public.ticketing_waitlist w SET status = 'expired', offered_at = NULL, manage_token_hash = NULL
       FROM public.ticketing_sessions se
       WHERE se.id = w.session_id AND se.client_id = w.client_id AND se.brand_id = w.brand_id
         AND w.status IN ('waiting', 'offered') AND (se.starts_at <= $1 OR se.status IN ('cancelled', 'closed'))`,
      [now],
    );

    const stale = await tx.query<{ id: string }>(
      `SELECT w.id FROM public.ticketing_waitlist w
       JOIN public.ticketing_sessions se ON se.id = w.session_id AND se.client_id = w.client_id AND se.brand_id = w.brand_id
       WHERE se.starts_at < $1::timestamptz - make_interval(days => ${KEEP_DAYS})
       ORDER BY se.starts_at, w.created_at, w.id LIMIT $2
       FOR UPDATE OF w SKIP LOCKED`,
      [now, limit],
    );
    const staleIds = stale.rows.map((row) => row.id);
    if (staleIds.length) {
      const { rows: oldOffers } = await tx.query<{ hold_id: string }>(
        `SELECT hold_id FROM public.ticketing_waitlist_offers WHERE waitlist_id = ANY($1::uuid[])`,
        [staleIds],
      );
      const oldHoldIds = [...new Set(oldOffers.map((row) => row.hold_id))];
      if (oldHoldIds.length) {
        await tx.query(
          `UPDATE public.ticketing_holds SET status = 'expired', closed_at = $1
           WHERE id = ANY($2::uuid[]) AND status = 'active'`,
          [now, oldHoldIds],
        );
        await tx.query(
          `DELETE FROM public.ticketing_access_tokens
           WHERE subject_type = 'hold' AND subject_id = ANY($1::uuid[])`,
          [oldHoldIds],
        );
      }
      await tx.query(`DELETE FROM public.ticketing_waitlist_offers WHERE waitlist_id = ANY($1::uuid[])`, [staleIds]);
      await tx.query(`DELETE FROM public.ticketing_waitlist WHERE id = ANY($1::uuid[])`, [staleIds]);
    }
    return { expired: endedWaiters.rowCount ?? 0, purged: staleIds.length };
  });
  result.expired = lifecycle.expired;
  result.purged = lifecycle.purged;

  const { rows: expired } = await db.query<{ id: string; hold_id: string; waitlist_id: string; client_id: string; brand_id: string }>(
    `SELECT id, hold_id, waitlist_id, client_id, brand_id FROM public.ticketing_waitlist_offers
     WHERE status = 'offered' AND expires_at <= $1 ORDER BY expires_at, id LIMIT $2`,
    [now, limit],
  );
  for (const offer of expired) {
    await withTransaction(db, async (tx) => {
      await tx.query(
        `UPDATE public.ticketing_holds SET status = 'expired', closed_at = $1
         WHERE id = $2 AND client_id = $3 AND brand_id = $4 AND status = 'active' AND expires_at <= $1`,
        [now, offer.hold_id, offer.client_id, offer.brand_id],
      );
      await tx.query(
        `UPDATE public.ticketing_waitlist_offers SET status = 'expired', resolved_at = $1
         WHERE id = $2 AND status = 'offered'`,
        [now, offer.id],
      );
      await tx.query(
        `UPDATE public.ticketing_waitlist SET status = 'expired', offered_at = NULL, next_attempt_at = $1
         WHERE id = $2 AND status = 'offered'`,
        [now, offer.waitlist_id],
      );
    });
    result.expired++;
  }

  // Recover offers committed before a worker crash or transient SMTP failure.
  for (let i = 0; i < limit; i++) {
    const delivery = await dispatchPendingWaitlistOffer(db, cfg, now);
    if (!delivery) break;
    result[delivery]++;
  }

  for (let i = 0; i < limit; i++) {
    const outcome = await withTransaction(db, async (tx) => {
      const { rows } = await tx.query<LookRow & {
        id: string; email: string; language: "fr" | "en"; attempts: number; client_id: string; brand_id: string;
        event_id: string; session_id: string; seating_plan_id: string | null; ticket_type_id: string; quantity: number; price_cents: number;
        title: string; starts_at: Date; timezone: string | null; venue: string | null; city: string | null; brand_name: string;
      }>(
        `SELECT w.id, w.email, w.language, w.attempts, w.client_id, w.brand_id, w.event_id, w.session_id,
                w.ticket_type_id, w.quantity, se.seating_plan_id, tt.price_cents, e.title, se.starts_at, v.timezone,
                v.name AS venue, v.city, br.name AS brand_name, ${APPEARANCE_COLUMNS}
         FROM public.ticketing_waitlist w
         JOIN public.ticketing_sessions se ON se.id = w.session_id AND se.client_id = w.client_id AND se.brand_id = w.brand_id
         JOIN public.ticketing_events e ON e.id = w.event_id AND e.client_id = w.client_id AND e.brand_id = w.brand_id
         JOIN public.ticketing_venues v ON v.id = e.venue_id AND v.client_id = e.client_id AND v.brand_id = e.brand_id
         JOIN public.ticketing_brands br ON br.id = w.brand_id AND br.client_id = w.client_id
         JOIN public.ticketing_ticket_types tt ON tt.id = w.ticket_type_id AND tt.event_id = w.event_id
           AND tt.client_id = w.client_id AND tt.brand_id = w.brand_id
         LEFT JOIN public.ticketing_brand_settings bs ON bs.client_id = w.client_id AND bs.brand_id = w.brand_id
         WHERE w.status = 'waiting' AND w.next_attempt_at <= $1 AND w.consent_at IS NOT NULL
           AND se.status = 'on_sale' AND se.starts_at > $1 AND e.status = 'published'
           AND (e.sales_open_at IS NULL OR e.sales_open_at <= $1) AND (e.sales_close_at IS NULL OR e.sales_close_at > $1)
           AND tt.active AND tt.kind = 'admission' AND NOT tt.pass
           AND (tt.sales_start_at IS NULL OR tt.sales_start_at <= $1) AND (tt.sales_end_at IS NULL OR tt.sales_end_at > $1)
           AND w.quantity BETWEEN tt.min_quantity AND tt.max_quantity
           AND (tt.quantity_limit IS NULL OR tt.quantity_limit > coalesce((SELECT c.sold_count + c.reserved_count FROM public.ticketing_ticket_type_counts c WHERE c.ticket_type_id = tt.id), 0))
           AND NOT EXISTS (SELECT 1 FROM public.ticketing_waitlist_offers active_offer WHERE active_offer.session_id = se.id AND active_offer.status = 'offered')
           AND ${FREE_SEATS} >= w.quantity
         ORDER BY w.created_at, w.id LIMIT 1
         FOR UPDATE OF w, se SKIP LOCKED`,
        [now],
      );
      const row = rows[0];
      if (!row) return null;
      // Lock and choose the requested physical seats before creating the hold. The session
      // row is already locked above, so checkout and other FIFO workers cannot race this
      // inventory decision. A short inventory mismatch is deferred without creating a hold.
      const seatIds: string[] = [];
      if (row.seating_plan_id) {
        const { rows: availableSeats } = await tx.query<{ id: string }>(
          `SELECT seat.id FROM public.ticketing_seats seat
           WHERE seat.seating_plan_id = $1 AND seat.event_id = $2 AND seat.client_id = $3 AND seat.brand_id = $4
             AND seat.active
             AND NOT EXISTS (
               SELECT 1 FROM public.ticketing_seat_reservations r
               WHERE r.session_id = $5 AND r.seat_id = seat.id AND r.status IN ('held', 'assigned')
             )
           ORDER BY seat.section, seat.row_label, seat.seat_label, seat.id
           LIMIT $6 FOR UPDATE OF seat SKIP LOCKED`,
          [row.seating_plan_id, row.event_id, row.client_id, row.brand_id, row.session_id, row.quantity],
        );
        if (availableSeats.length !== row.quantity) {
          const attempts = row.attempts + 1;
          const retryable = attempts < MAX_ATTEMPTS;
          await tx.query(
            `UPDATE public.ticketing_waitlist
             SET status = $2, attempts = $3, next_attempt_at = $4, last_error = 'seat_inventory_unavailable'
             WHERE id = $1 AND status = 'waiting'`,
            [row.id, retryable ? "waiting" : "failed", attempts, new Date(now.getTime() + backoffMs(attempts))],
          );
          return { kind: "deferred" as const, retryable };
        }
        seatIds.push(...availableSeats.map((seat) => seat.id));
      }
      const expiresAt = new Date(now.getTime() + offerMs);
      const hold = await createHold(tx, {
        clientId: row.client_id, brandId: row.brand_id, eventId: row.event_id, sessionId: row.session_id,
        admissions: row.quantity,
        items: [{ ticketTypeId: row.ticket_type_id, quantity: row.quantity, unitPriceCents: row.price_cents }],
        expiresAt,
      }, now);
      await reserveHoldSeats(tx, { clientId: row.client_id, brandId: row.brand_id }, hold.id, seatIds);
      const token = waitlistOfferToken(cfg.tokenSecret, row.id, hold.id);
      const tokenHash = createHash("sha256").update(token).digest("hex");
      const accessTokenHash = Buffer.from(tokenHash, "hex"); // ticketing_access_tokens.token_hash is bytea (32 bytes).
      const { rows: offers } = await tx.query<{ id: string }>(
        `INSERT INTO public.ticketing_waitlist_offers
           (client_id, brand_id, event_id, session_id, waitlist_id, hold_id, token_hash, expires_at, delivery_next_attempt_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [row.client_id, row.brand_id, row.event_id, row.session_id, row.id, hold.id, tokenHash, expiresAt, now],
      );
      const offerId = offers[0]!.id;
      await tx.query(
        `INSERT INTO public.ticketing_access_tokens (token_hash, client_id, brand_id, subject_type, subject_id, expires_at)
         VALUES ($1,$2,$3,'hold',$4,$5)`,
        [accessTokenHash, row.client_id, row.brand_id, hold.id, expiresAt],
      );
      await tx.query(
        `UPDATE public.ticketing_waitlist SET status = 'offered', offered_at = $2 WHERE id = $1 AND status = 'waiting'`,
        [row.id, now],
      );
      return { kind: "prepared" as const, offerId };
    });
    if (!outcome) break;
    if (outcome.kind === "deferred") {
      result[outcome.retryable ? "retried" : "failed"]++;
      continue;
    }
    const delivery = await dispatchPendingWaitlistOffer(db, cfg, now, outcome.offerId);
    if (delivery) result[delivery]++;
  }
  return result;
}

/** Expire what can no longer be served, purge old entries, then e-mail the people waiting for seats that are back. */
export async function notifyWaitlists(db: Db, cfg: WaitlistDeliveryConfig, now = new Date(), limit = 50) {
  const result = { sent: 0, expired: 0, retried: 0, failed: 0, purged: 0 };
  const expired = await db.query(
    `UPDATE public.ticketing_waitlist w SET status = 'expired'
     FROM public.ticketing_sessions se
     WHERE w.status = 'waiting' AND se.id = w.session_id AND (se.starts_at <= $1 OR se.status IN ('cancelled', 'closed'))`,
    [now],
  );
  result.expired = expired.rowCount ?? 0;
  const purged = await db.query(
    `DELETE FROM public.ticketing_waitlist w USING public.ticketing_sessions se
     WHERE se.id = w.session_id AND se.starts_at < $1::timestamptz - make_interval(days => ${KEEP_DAYS})`,
    [now],
  );
  result.purged = purged.rowCount ?? 0;

  for (let i = 0; i < limit; i++) {
    const outcome = await withTransaction(db, async (tx) => {
      // The oldest person waiting for a session on sale that has seats again.
      const { rows } = await tx.query<LookRow & {
        id: string; email: string; language: "fr" | "en"; attempts: number; client_id: string; brand_id: string; event_id: string;
        title: string; starts_at: Date; timezone: string | null; venue: string | null; city: string | null; brand_name: string;
      }>(
        `SELECT w.id, w.email, w.language, w.attempts, w.client_id, w.brand_id, w.event_id,
                e.title, se.starts_at, v.timezone, v.name AS venue, v.city, br.name AS brand_name, ${APPEARANCE_COLUMNS}
         FROM public.ticketing_waitlist w
         JOIN public.ticketing_sessions se ON se.id = w.session_id AND se.client_id = w.client_id AND se.brand_id = w.brand_id
         JOIN public.ticketing_events e ON e.id = w.event_id AND e.client_id = w.client_id AND e.brand_id = w.brand_id
         JOIN public.ticketing_venues v ON v.id = e.venue_id AND v.client_id = e.client_id AND v.brand_id = e.brand_id
         JOIN public.ticketing_brands br ON br.id = w.brand_id AND br.client_id = w.client_id
         LEFT JOIN public.ticketing_brand_settings bs ON bs.client_id = w.client_id AND bs.brand_id = w.brand_id
         WHERE w.status = 'waiting' AND w.next_attempt_at <= $1 AND se.status = 'on_sale' AND se.starts_at > $1
           AND e.status = 'published' AND ${FREE_SEATS} > 0
         ORDER BY w.created_at, w.id LIMIT 1 FOR UPDATE OF w SKIP LOCKED`,
        [now],
      );
      const row = rows[0];
      if (!row) return null;
      const locale = row.language === "en" ? "en-CA" : "fr-CA";
      const content = waitlistEmail({
        language: row.language,
        brandName: row.brand_name,
        eventTitle: row.title,
        when: new Intl.DateTimeFormat(locale, { dateStyle: "full", timeStyle: "short", timeZone: row.timezone || "America/Toronto" }).format(row.starts_at),
        place: [row.venue, row.city].filter(Boolean).join(", ") || null,
        shopUrl: new URL(`/acheter/${row.client_id}/${row.brand_id}/${row.event_id}${row.language === "en" ? "?lang=en" : ""}`, cfg.publicUrl).toString(),
        look: appearanceOf(row),
      });
      try {
        const messageId = await cfg.sender.send({ ...content, to: row.email, idempotencyKey: `alkao-waitlist-${row.id}` });
        await tx.query(
          `UPDATE public.ticketing_waitlist SET status = 'notified', notified_at = $2, attempts = attempts + 1, provider_message_id = $3, last_error = NULL WHERE id = $1`,
          [row.id, now, messageId],
        );
        return "sent" as const;
      } catch (error) {
        const retryable = error instanceof EmailSendError ? error.retryable : true;
        const attempts = row.attempts + 1;
        const giveUp = !retryable || attempts >= MAX_ATTEMPTS;
        await tx.query(
          `UPDATE public.ticketing_waitlist SET status = $2, attempts = $3, next_attempt_at = $4, last_error = left($5, 500) WHERE id = $1`,
          [row.id, giveUp ? "failed" : "waiting", attempts, new Date(now.getTime() + backoffMs(attempts)), String((error as Error).message ?? error)],
        );
        return giveUp ? ("failed" as const) : ("retried" as const);
      }
    });
    if (!outcome) break;
    result[outcome]++;
  }
  return result;
}

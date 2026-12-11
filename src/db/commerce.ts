import { DomainError } from "../domain/errors.js";
import { newOrderReference } from "../domain/ids.js";
import type { Quote } from "../domain/pricing.js";
import { mapDbErrors } from "./errors.js";
import type { Tx } from "./pool.js";

/**
 * Inventory and order primitives. Every function runs inside the caller's transaction and
 * scopes every statement by client_id AND brand_id. The database triggers and CHECKs are the
 * final authority (capacity, state machines, totals); these functions only sequence writes.
 */

export interface TenantScope {
  clientId: string;
  brandId: string;
}

export interface HoldItemInput {
  ticketTypeId: string;
  quantity: number;
  unitPriceCents: number;
}

export interface CreateHoldInput extends TenantScope {
  eventId: string;
  sessionId: string;
  /** Admission count: the capacity units to reserve. */
  admissions: number;
  items: HoldItemInput[];
  expiresAt: Date;
  /** Run 36: the promo code the buyer entered, already checked as usable. */
  promoCodeId?: string | null;
  /**
   * Run 98: a festival pass's other sessions, after this one, in their order in time. Each
   * takes `admissions` seats there too (the database refuses a full one, as for this one).
   */
  passSessionIds?: string[];
  /** Run 115: seat IDs selected by the buyer; required for sessions with assigned seating. */
  seatIds?: string[];
}

/** Expire active holds past their deadline; triggers return their capacity. */
export async function expireStaleHolds(tx: Tx, now: Date, sessionId?: string): Promise<number> {
  const result = await tx.query(
    `UPDATE public.ticketing_holds SET status = 'expired'
     WHERE status = 'active' AND expires_at <= $1 AND ($2::uuid IS NULL OR session_id = $2)`,
    [now, sessionId ?? null],
  );
  return result.rowCount ?? 0;
}

export async function createHold(tx: Tx, input: CreateHoldInput, now = new Date()): Promise<{ id: string; expiresAt: Date }> {
  if (input.expiresAt <= now) throw new DomainError("invalid_hold_expiry");
  return mapDbErrors(async () => {
    // Lock every covered session before inserting the hold. The capacity trigger updates
    // ticketing_sessions; taking parent-row locks in a single stable order first prevents
    // concurrent buyers from deadlocking while upgrading their FK KEY SHARE locks.
    const sessionIds = [...new Set([input.sessionId, ...(input.passSessionIds ?? [])])].sort();
    const { rows: lockedSessions } = await tx.query(
      `SELECT id FROM public.ticketing_sessions
        WHERE id = ANY($1::uuid[]) AND event_id=$2 AND client_id=$3 AND brand_id=$4
        ORDER BY id FOR UPDATE`,
      [sessionIds, input.eventId, input.clientId, input.brandId],
    );
    if (lockedSessions.length !== sessionIds.length) throw new DomainError("session_not_found");
    for (const sessionId of sessionIds) await expireStaleHolds(tx, now, sessionId);
    const { rows } = await tx.query<{ id: string; expires_at: Date }>(
      `INSERT INTO public.ticketing_holds (client_id, brand_id, event_id, session_id, quantity, expires_at, promo_code_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, expires_at`,
      [input.clientId, input.brandId, input.eventId, input.sessionId, input.admissions, input.expiresAt, input.promoCodeId ?? null],
    );
    const hold = rows[0]!;
    // Run 98: the pass's other sessions before the items, so locks are taken session rows
    // first, then add-on stock and quotas, as when a cart ends.
    for (const passSession of input.passSessionIds ?? []) {
      await tx.query(
        `INSERT INTO public.ticketing_hold_pass_seats (hold_id, client_id, brand_id, event_id, session_id, quantity)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [hold.id, input.clientId, input.brandId, input.eventId, passSession, input.admissions],
      );
    }
    for (const item of input.items) {
      await tx.query(
        `INSERT INTO public.ticketing_hold_items
           (hold_id, client_id, brand_id, event_id, ticket_type_id, quantity, unit_price_cents)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [hold.id, input.clientId, input.brandId, input.eventId, item.ticketTypeId, item.quantity, item.unitPriceCents],
      );
    }
    return { id: hold.id, expiresAt: hold.expires_at };
  });
}

/** Release an active hold. Returns false if it was not active (already closed or unknown). */
export async function releaseHold(tx: Tx, scope: TenantScope, holdId: string): Promise<boolean> {
  const result = await tx.query(
    `UPDATE public.ticketing_holds SET status = 'released'
     WHERE id = $1 AND client_id = $2 AND brand_id = $3 AND status = 'active'`,
    [holdId, scope.clientId, scope.brandId],
  );
  return (result.rowCount ?? 0) === 1;
}

export interface BuyerInput {
  email: string;
  fullName?: string | null;
  phone?: string | null;
  /** Emails in French (default) or English (Run 16). */
  language?: "fr" | "en";
}

export interface CreateOrderInput extends TenantScope {
  holdId: string;
  buyer: BuyerInput;
  quote: Quote;
  commissionCents: number;
  /** Run 36: counts one use of the code (the database refuses it past the limit). */
  promoCodeId?: string | null;
  /** Run 49: where the buyer came from (UTM tags, landing page). */
  attribution?: Record<string, string> | null;
}

export interface CreatedOrder {
  id: string;
  reference: string;
  buyerId: string;
}

/** Create a pending order from an active, unexpired hold. Money comes from the server quote. */
export async function createOrderFromHold(tx: Tx, input: CreateOrderInput, now = new Date()): Promise<CreatedOrder> {
  return mapDbErrors(async () => {
    const { rows: holds } = await tx.query<{ event_id: string; session_id: string; status: string; expires_at: Date }>(
      `SELECT event_id, session_id, status, expires_at FROM public.ticketing_holds
       WHERE id = $1 AND client_id = $2 AND brand_id = $3
       FOR UPDATE`,
      [input.holdId, input.clientId, input.brandId],
    );
    const hold = holds[0];
    if (!hold) throw new DomainError("hold_not_found");
    if (hold.status !== "active" || hold.expires_at <= now) throw new DomainError("hold_not_active");

    const { rows: buyers } = await tx.query<{ id: string }>(
      `INSERT INTO public.ticketing_buyers (client_id, brand_id, email, full_name, phone, language)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (client_id, brand_id, email_normalized)
       DO UPDATE SET full_name = coalesce(EXCLUDED.full_name, ticketing_buyers.full_name),
                     phone = coalesce(EXCLUDED.phone, ticketing_buyers.phone),
                     language = EXCLUDED.language
       RETURNING id`,
      [input.clientId, input.brandId, input.buyer.email, input.buyer.fullName ?? null, input.buyer.phone ?? null, input.buyer.language ?? "fr"],
    );
    const buyerId = buyers[0]!.id;

    const q = input.quote;
    // Run 110: a limit per buyer counts their other orders for the same ticket: paid, or still
    // being paid (their hold not lapsed). The buyer's row, locked by the upsert above, keeps two
    // checkouts of the same buyer from both passing it.
    const { rows: limited } = await tx.query<{ id: string; name: string; limit_per_buyer: number; bought: number }>(
      `SELECT t.id, t.name, t.limit_per_buyer,
              coalesce((SELECT sum(l.quantity) FROM public.ticketing_order_lines l
                        JOIN public.ticketing_orders o ON o.id = l.order_id AND o.client_id = l.client_id AND o.brand_id = l.brand_id
                        LEFT JOIN public.ticketing_holds h ON h.id = o.hold_id
                        WHERE l.ticket_type_id = t.id AND o.buyer_id = $3
                          AND (o.status IN ('paid', 'partially_refunded')
                               OR (o.status = 'pending_payment' AND h.status = 'active' AND h.expires_at > $5))), 0)::int AS bought
       FROM public.ticketing_ticket_types t
       WHERE t.client_id = $1 AND t.brand_id = $2 AND t.id = ANY($4::uuid[]) AND t.limit_per_buyer IS NOT NULL`,
      [input.clientId, input.brandId, buyerId, q.lines.map((l) => l.ticketTypeId), now],
    );
    for (const t of limited) {
      const wanted = q.lines.filter((l) => l.ticketTypeId === t.id).reduce((n, l) => n + l.quantity, 0);
      if (t.bought + wanted > t.limit_per_buyer) {
        throw new DomainError("limit_per_buyer", { ticketTypeId: t.id, name: t.name, limit: t.limit_per_buyer, already: t.bought });
      }
    }
    let order: { id: string; reference: string } | undefined;
    for (let attempt = 0; attempt < 5 && !order; attempt++) {
      await tx.query("SAVEPOINT order_reference");
      try {
        const { rows } = await tx.query<{ id: string; reference: string }>(
          `INSERT INTO public.ticketing_orders
             (client_id, brand_id, event_id, session_id, hold_id, buyer_id, reference,
              subtotal_cents, tax_cents, total_cents, commission_cents, discount_cents, promo_code_id, attribution)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
           RETURNING id, reference`,
          [
            input.clientId, input.brandId, hold.event_id, hold.session_id, input.holdId, buyerId,
            newOrderReference(), q.subtotalCents, q.taxCents, q.totalCents, input.commissionCents,
            q.discountCents, input.promoCodeId ?? null, input.attribution ?? null,
          ],
        );
        order = rows[0];
        await tx.query("RELEASE SAVEPOINT order_reference");
      } catch (error) {
        await tx.query("ROLLBACK TO SAVEPOINT order_reference");
        if ((error as { constraint?: string }).constraint !== "ticketing_orders_reference_key") throw error;
      }
    }
    if (!order) throw new DomainError("order_reference_exhausted");

    for (const line of q.lines) {
      await tx.query(
        `INSERT INTO public.ticketing_order_lines
           (order_id, client_id, brand_id, event_id, ticket_type_id, kind, code_snapshot, name_snapshot,
            quantity, unit_price_cents, line_total_cents)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          order.id, input.clientId, input.brandId, hold.event_id, line.ticketTypeId, line.kind,
          line.code, line.name, line.quantity, line.unitPriceCents, line.lineTotalCents,
        ],
      );
    }
    for (const tax of q.taxes) {
      await tx.query(
        `INSERT INTO public.ticketing_order_taxes
           (order_id, client_id, brand_id, event_id, code, rate_ppm, taxable_cents, amount_cents)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [order.id, input.clientId, input.brandId, hold.event_id, tax.code, tax.ratePpm, tax.taxableCents, tax.amountCents],
      );
    }
    return { id: order.id, reference: order.reference, buyerId };
  });
}

/**
 * Mark a pending order paid: convert its hold (returning the reservation) and issue one
 * ticket per admission. If the hold already lapsed, issuance still has to fit in capacity
 * (sold_out otherwise). Payment verification itself belongs to Run 02.
 */
export async function recordOrderPaid(tx: Tx, scope: TenantScope, orderId: string, paidAt: Date): Promise<string[]> {
  return mapDbErrors(async () => {
    const { rows } = await tx.query<{ status: string; hold_id: string | null; session_id: string; event_id: string }>(
      `SELECT status, hold_id, session_id, event_id FROM public.ticketing_orders
       WHERE id = $1 AND client_id = $2 AND brand_id = $3
       FOR UPDATE`,
      [orderId, scope.clientId, scope.brandId],
    );
    const order = rows[0];
    if (!order) throw new DomainError("order_not_found");
    if (order.status !== "pending_payment") throw new DomainError("order_not_pending");
    // Run 10: a cancelled session issues no ticket (a late payment is refunded in full).
    const { rows: session } = await tx.query<{ status: string }>(`SELECT status FROM public.ticketing_sessions WHERE id = $1`, [order.session_id]);
    if (session[0]?.status === "cancelled") throw new DomainError("session_cancelled");

    if (order.hold_id) {
      await tx.query(
        `UPDATE public.ticketing_holds SET status = 'converted' WHERE id = $1 AND status = 'active'`,
        [order.hold_id],
      );
    }
    await tx.query(`UPDATE public.ticketing_orders SET status = 'paid', paid_at = $2 WHERE id = $1`, [orderId, paidAt]);

    const { rows: tickets } = await tx.query<{ id: string }>(
      `INSERT INTO public.ticketing_tickets
         (client_id, brand_id, event_id, session_id, order_id, order_line_id, ticket_type_id)
       SELECT l.client_id, l.brand_id, l.event_id, $2, l.order_id, l.id, l.ticket_type_id
       FROM public.ticketing_order_lines l
       CROSS JOIN LATERAL generate_series(1, l.quantity)
       WHERE l.order_id = $1 AND l.kind = 'admission'
       ORDER BY l.created_at, l.id
       RETURNING id`,
      [orderId, order.session_id],
    );
    // Run 98: a pass ticket is valid at its cart's other sessions too, each taking its seat
    // there, in the sessions' order.
    await tx.query(
      `INSERT INTO public.ticketing_ticket_pass_seats (ticket_id, client_id, brand_id, event_id, session_id)
       SELECT t.id, t.client_id, t.brand_id, t.event_id, p.session_id
       FROM public.ticketing_tickets t
       JOIN public.ticketing_ticket_types tt ON tt.id = t.ticket_type_id AND tt.client_id = t.client_id AND tt.brand_id = t.brand_id AND tt.pass
       JOIN public.ticketing_orders o ON o.id = t.order_id AND o.client_id = t.client_id AND o.brand_id = t.brand_id
       JOIN public.ticketing_hold_pass_seats p ON p.hold_id = o.hold_id AND p.client_id = o.client_id AND p.brand_id = o.brand_id
       JOIN public.ticketing_sessions s ON s.id = p.session_id
       WHERE t.id = ANY($1::uuid[])
       ORDER BY s.starts_at, s.id, t.id`,
      [tickets.map((t) => t.id)],
    );
    return tickets.map((t) => t.id);
  });
}

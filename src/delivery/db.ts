import { toApi, writeAudit } from "../db/catalog.js";
import type { TenantScope } from "../db/commerce.js";
import type { Db, Tx } from "../db/pool.js";
import { DomainError } from "../domain/errors.js";
import { APPEARANCE_COLUMNS, appearanceJoin, appearanceOf } from "../db/appearance.js";

type Queryable = Db | Tx;

/** Delivery state of an order's ticket emails, for staff. Never the link or its token. */
/** Run 100: the other dates an order's valid festival passes enter, in time order (cancelled dates aside). */
export async function orderPassDates(q: Queryable, s: TenantScope, orderId: string): Promise<Date[]> {
  const { rows } = await q.query<{ starts_at: Date }>(
    `SELECT DISTINCT se.starts_at FROM public.ticketing_ticket_pass_seats p
     JOIN public.ticketing_tickets t ON t.id = p.ticket_id AND t.client_id = p.client_id AND t.brand_id = p.brand_id
     JOIN public.ticketing_sessions se ON se.id = p.session_id
     WHERE t.order_id = $1 AND p.client_id = $2 AND p.brand_id = $3 AND t.status = 'valid' AND se.status <> 'cancelled'
     ORDER BY se.starts_at`,
    [orderId, s.clientId, s.brandId],
  );
  return rows.map((r) => r.starts_at);
}

export async function listOrderEmails(q: Queryable, s: TenantScope, orderId: string) {
  const { rows } = await q.query(
    `SELECT id, kind, status, attempts, last_error, sent_at, next_attempt_at, created_at, bounced_at
     FROM public.ticketing_email_outbox WHERE order_id = $1 AND client_id = $2 AND brand_id = $3 ORDER BY created_at, id`,
    [orderId, s.clientId, s.brandId],
  );
  return rows.map(toApi);
}

const EMAIL_REQUEST_LIMIT = 50;

/**
 * Queue the order's tickets email again (same personal link). Creates the row for an order
 * paid before email existed. Only orders with a valid ticket.
 */
export async function requestTicketsEmail(tx: Tx, s: TenantScope, orderId: string, actor: { type: "user" | "public"; id: string | null }) {
  const { rows } = await tx.query<{ event_id: string; status: string; exchange_of_order_id: string | null; valid: number; anonymized: boolean }>(
    `SELECT o.event_id, o.status, o.exchange_of_order_id,
            (SELECT count(*)::int FROM public.ticketing_tickets t
              WHERE t.order_id = o.id AND t.client_id = o.client_id AND t.brand_id = o.brand_id AND t.status = 'valid') AS valid,
            EXISTS (SELECT 1 FROM public.ticketing_buyer_erasures e WHERE e.buyer_id = o.buyer_id) AS anonymized
     FROM public.ticketing_orders o WHERE o.id = $1 AND o.client_id = $2 AND o.brand_id = $3 FOR UPDATE`,
    [orderId, s.clientId, s.brandId],
  );
  const order = rows[0];
  if (!order) throw new DomainError("order_not_found");
  if (order.anonymized) throw new DomainError("buyer_anonymized"); // Run 20: no address left
  if (!["paid", "partially_refunded"].includes(order.status) || order.valid === 0) throw new DomainError("order_has_no_valid_ticket");
  const kind = order.exchange_of_order_id ? "exchange_tickets" : "order_tickets";
  const { rows: queued } = await tx.query<{ id: string; attempts: number }>(
    `INSERT INTO public.ticketing_email_outbox (client_id, brand_id, event_id, order_id, kind)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (order_id, kind, refund_id, change_id) DO UPDATE SET status = 'pending', next_attempt_at = now(), sent_at = NULL, last_error = NULL,
       delivery_generation = ticketing_email_outbox.delivery_generation + CASE WHEN ticketing_email_outbox.status = 'pending' THEN 0 ELSE 1 END
     WHERE ticketing_email_outbox.attempts < ${EMAIL_REQUEST_LIMIT}
     RETURNING id, attempts`,
    [s.clientId, s.brandId, order.event_id, orderId, kind],
  );
  if (!queued[0]) throw new DomainError("email_resend_limit");
  await writeAudit(tx, s, actor, "order.tickets_email_requested", { type: "order", id: orderId }, { kind });
  return toApi(queued[0]);
}

/** What the buyer's ticket page shows besides the order itself. */
export async function publicOrderContext(q: Queryable, s: TenantScope, orderId: string) {
  const { rows } = await q.query(
    `SELECT br.name AS brand_name, ${APPEARANCE_COLUMNS}, e.image_url AS event_image_url, e.id AS event_id, e.title AS event_title, se.starts_at, se.ends_at, e.voucher,
            v.name AS venue_name, v.address_line1, v.city, v.timezone, o.exchange_of_order_id,
            EXISTS (SELECT 1 FROM public.ticketing_order_lines l
                    JOIN public.ticketing_ticket_types t ON t.id = l.ticket_type_id AND t.client_id = l.client_id AND t.brand_id = l.brand_id
                    WHERE l.order_id = o.id AND l.kind = 'admission' AND t.open_date) AS open_date,
            (o.status IN ('paid', 'partially_refunded')
              -- Not replaced by a later move of the same original order (Run 37).
              AND NOT EXISTS (SELECT 1 FROM public.ticketing_orders x
                              WHERE x.exchange_of_order_id = coalesce(o.exchange_of_order_id, o.id) AND x.id <> o.id AND x.created_at >= o.created_at)
              AND (EXISTS (SELECT 1 FROM public.ticketing_order_lines l
                           JOIN public.ticketing_ticket_types t ON t.id = l.ticket_type_id AND t.client_id = l.client_id AND t.brand_id = l.brand_id
                           WHERE l.order_id = o.id AND l.kind = 'admission' AND t.open_date)
                OR (o.exchange_of_order_id IS NULL
                    AND EXISTS (SELECT 1 FROM public.ticketing_order_lines l
                                JOIN public.ticketing_ticket_types t ON t.id = l.ticket_type_id AND t.client_id = l.client_id AND t.brand_id = l.brand_id
                                WHERE l.order_id = o.id AND l.kind = 'add_on' AND t.grants_session_change)))) AS can_change_session,
            (SELECT x.id FROM public.ticketing_orders x
             WHERE x.exchange_of_order_id = coalesce(o.exchange_of_order_id, o.id) AND x.id <> o.id AND x.created_at >= o.created_at
             ORDER BY x.created_at DESC LIMIT 1) AS exchanged_to_order_id
     FROM public.ticketing_orders o
     JOIN public.ticketing_brands br ON br.id = o.brand_id AND br.client_id = o.client_id
     JOIN public.ticketing_events e ON e.id = o.event_id AND e.client_id = o.client_id AND e.brand_id = o.brand_id
     JOIN public.ticketing_sessions se ON se.id = o.session_id AND se.client_id = o.client_id AND se.brand_id = o.brand_id
     JOIN public.ticketing_venues v ON v.id = e.venue_id AND v.client_id = e.client_id AND v.brand_id = e.brand_id
     ${appearanceJoin("o")}
     WHERE o.id = $1 AND o.client_id = $2 AND o.brand_id = $3`,
    [orderId, s.clientId, s.brandId],
  );
  const r = rows[0];
  if (!r) throw new DomainError("order_not_found");
  return {
    brand: { name: r.brand_name, ...appearanceOf(r) },
    event: {
      id: r.event_id,
      title: r.event_title,
      imageUrl: r.event_image_url ?? null,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      /** Run 109: a merchant voucher: valid until `endsAt`, not a show at `startsAt`. */
      voucher: Boolean(r.voucher),
      venue: { name: r.venue_name, addressLine1: r.address_line1, city: r.city, timezone: r.timezone },
    },
    exchangeOfOrderId: r.exchange_of_order_id,
    exchanged: Boolean(r.exchanged_to_order_id),
    canChangeSession: Boolean(r.can_change_session),
    /** Run 37: the change is the open-date kind (as often as needed), not Flex Météo (once). */
    openDate: Boolean(r.open_date),
  };
}

import type { TenantScope } from "../db/commerce.js";
import type { Db } from "../db/pool.js";

/** Orders that took money (refunded ones included: they still show what was refunded). */
const PAID = `o.status IN ('paid', 'partially_refunded', 'refunded') AND o.exchange_of_order_id IS NULL`;

export interface ReportFilter {
  eventId?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

function where(f: ReportFilter, first: number) {
  const clauses: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    clauses.push(sql.replace("?", `$${first + params.length - 1}`));
  };
  if (f.eventId) add("o.event_id = ?", f.eventId);
  if (f.from) add("o.paid_at >= ?", f.from);
  if (f.to) add("o.paid_at < ?", f.to);
  return { sql: clauses.map((c) => ` AND ${c}`).join(""), params };
}

/**
 * Sales for one Brand: money (gross, taxes, TAKATAK commission, refunds, net to the Client
 * before Stripe processing fees), sessions (capacity, sold, held, admitted) and ticket types.
 */
export async function salesReport(db: Db, s: TenantScope, f: ReportFilter) {
  const w = where(f, 3);
  const base = [s.clientId, s.brandId, ...w.params];
  const [totals, taxes, types, sessions, codes] = await Promise.all([
    db.query(
      `SELECT count(*)::int AS orders,
              coalesce(sum(o.subtotal_cents), 0)::bigint AS "subtotalCents",
              coalesce(sum(o.discount_cents), 0)::bigint AS "discountCents",
              coalesce(sum(o.tax_cents), 0)::bigint AS "taxCents",
              coalesce(sum(o.total_cents), 0)::bigint AS "grossCents",
              coalesce(sum(o.refunded_cents), 0)::bigint AS "refundedCents",
              coalesce(sum(o.commission_cents), 0)::bigint AS "commissionCents",
              coalesce(sum(o.commission_refunded_cents), 0)::bigint AS "commissionRefundedCents"
       FROM public.ticketing_orders o WHERE o.client_id = $1 AND o.brand_id = $2 AND ${PAID}${w.sql}`,
      base,
    ),
    db.query(
      `SELECT t.code, sum(t.amount_cents)::bigint AS "amountCents"
       FROM public.ticketing_order_taxes t JOIN public.ticketing_orders o ON o.id = t.order_id
       WHERE o.client_id = $1 AND o.brand_id = $2 AND ${PAID}${w.sql}
       GROUP BY t.code ORDER BY t.code`,
      base,
    ),
    db.query(
      // Run 101: which lines were presale tickets or festival passes.
      `SELECT l.code_snapshot AS code, l.kind, sum(l.quantity)::int AS quantity, sum(l.line_total_cents)::bigint AS "revenueCents",
              coalesce(bool_or(tt.presale_of IS NOT NULL), false) AS presale, coalesce(bool_or(tt.pass), false) AS pass
       FROM public.ticketing_order_lines l JOIN public.ticketing_orders o ON o.id = l.order_id
       LEFT JOIN public.ticketing_ticket_types tt ON tt.id = l.ticket_type_id AND tt.client_id = l.client_id AND tt.brand_id = l.brand_id
       WHERE o.client_id = $1 AND o.brand_id = $2 AND ${PAID}${w.sql}
       GROUP BY l.code_snapshot, l.kind ORDER BY l.kind, l.code_snapshot`,
      base,
    ),
    db.query(
      `SELECT s.id AS "sessionId", s.event_id AS "eventId", s.starts_at AS "startsAt", s.status, s.capacity,
              s.sold_count AS sold, s.reserved_count AS held,
              GREATEST(s.capacity - s.sold_count - s.reserved_count, 0) AS available,
              (SELECT count(*)::int FROM public.ticketing_scans sc WHERE sc.session_id = s.id AND sc.result = 'admitted') AS admitted
       FROM public.ticketing_sessions s
       WHERE s.client_id = $1 AND s.brand_id = $2 AND ($3::uuid IS NULL OR s.event_id = $3)
       ORDER BY s.starts_at`,
      [s.clientId, s.brandId, f.eventId ?? null],
    ),
    // Run 101: what each promo code or coupon brought, and what it gave away. Run 103: a
    // partner company's codes count as one line, under the company's name.
    db.query(
      `SELECT CASE WHEN p.partner IS NULL THEN p.code END AS code, p.partner, bool_or(p.public) AS public,
              count(DISTINCT p.id)::int AS "codesUsed", count(*)::int AS orders, sum(o.discount_cents)::bigint AS "discountCents",
              sum(o.total_cents)::bigint AS "grossCents", sum(o.refunded_cents)::bigint AS "refundedCents"
       FROM public.ticketing_orders o
       JOIN public.ticketing_promo_codes p ON p.id = o.promo_code_id AND p.client_id = o.client_id AND p.brand_id = o.brand_id
       WHERE o.client_id = $1 AND o.brand_id = $2 AND ${PAID}${w.sql}
       GROUP BY CASE WHEN p.partner IS NULL THEN p.code END, p.partner ORDER BY sum(o.total_cents) DESC, 1, 2`,
      base,
    ),
  ]);
  const t = totals.rows[0];
  return {
    currency: "CAD",
    filter: { eventId: f.eventId ?? null, from: f.from ?? null, to: f.to ?? null },
    totals: {
      ...t,
      taxes: Object.fromEntries(taxes.rows.map((r) => [r.code, r.amountCents])),
      // What the Client keeps before Stripe's own processing fees.
      netToClientCents: t.grossCents - t.refundedCents - (t.commissionCents - t.commissionRefundedCents),
    },
    ticketTypes: types.rows,
    sessions: sessions.rows,
    promoCodes: codes.rows,
  };
}

/**
 * Run 26: sales day by day, for the accountant. Sales count on the day they were paid; refunds
 * on the day Stripe completed them (so a refund in March of a February sale is in March).
 * Days follow the Brand's venues' time zone (America/Toronto when there is none).
 */
export async function dailyReport(db: Db, s: TenantScope, f: ReportFilter) {
  const { rows: zone } = await db.query<{ timezone: string }>(
    `SELECT timezone FROM public.ticketing_venues WHERE client_id = $1 AND brand_id = $2
     GROUP BY timezone ORDER BY count(*) DESC, timezone LIMIT 1`,
    [s.clientId, s.brandId],
  );
  const timeZone = zone[0]?.timezone ?? "America/Toronto";
  const range = (column: string, first: number) => {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (f.eventId) { params.push(f.eventId); clauses.push(`o.event_id = $${first + params.length - 1}`); }
    if (f.from) { params.push(f.from); clauses.push(`${column} >= $${first + params.length - 1}`); }
    if (f.to) { params.push(f.to); clauses.push(`${column} < $${first + params.length - 1}`); }
    return { sql: clauses.map((c) => ` AND ${c}`).join(""), params };
  };
  const paid = range("o.paid_at", 4);
  const refunded = range("r.completed_at", 4);
  const base = [s.clientId, s.brandId, timeZone];
  const [sales, taxes, refunds] = await Promise.all([
    db.query(
      `SELECT to_char((o.paid_at AT TIME ZONE $3)::date, 'YYYY-MM-DD') AS day, count(*)::int AS orders,
              sum(o.subtotal_cents)::bigint AS subtotal, sum(o.discount_cents)::bigint AS discount,
              sum(o.tax_cents)::bigint AS tax, sum(o.total_cents)::bigint AS gross,
              sum(o.commission_cents)::bigint AS commission
       FROM public.ticketing_orders o
       WHERE o.client_id = $1 AND o.brand_id = $2 AND ${PAID}${paid.sql}
       GROUP BY 1`,
      [...base, ...paid.params],
    ),
    db.query(
      `SELECT to_char((o.paid_at AT TIME ZONE $3)::date, 'YYYY-MM-DD') AS day, t.code, sum(t.amount_cents)::bigint AS amount
       FROM public.ticketing_order_taxes t
       JOIN public.ticketing_orders o ON o.id = t.order_id AND o.client_id = t.client_id AND o.brand_id = t.brand_id
       WHERE o.client_id = $1 AND o.brand_id = $2 AND ${PAID}${paid.sql}
       GROUP BY 1, 2`,
      [...base, ...paid.params],
    ),
    db.query(
      `SELECT to_char((r.completed_at AT TIME ZONE $3)::date, 'YYYY-MM-DD') AS day, count(*)::int AS refunds,
              sum(r.amount_cents)::bigint AS refunded, sum(r.commission_refund_cents)::bigint AS commission_refunded
       FROM public.ticketing_refunds r
       JOIN public.ticketing_orders o ON o.id = r.order_id AND o.client_id = r.client_id AND o.brand_id = r.brand_id
       WHERE r.client_id = $1 AND r.brand_id = $2 AND r.status = 'succeeded'${refunded.sql}
       GROUP BY 1`,
      [...base, ...refunded.params],
    ),
  ]);
  const days = new Map<string, DailyRow>();
  const row = (day: string) => {
    let r = days.get(day);
    if (!r) {
      r = { day, orders: 0, subtotalCents: 0, discountCents: 0, taxCents: 0, gstCents: 0, qstCents: 0, grossCents: 0, refunds: 0, refundedCents: 0, commissionCents: 0, commissionRefundedCents: 0, netToClientCents: 0 };
      days.set(day, r);
    }
    return r;
  };
  for (const x of sales.rows) Object.assign(row(x.day), { orders: x.orders, subtotalCents: Number(x.subtotal), discountCents: Number(x.discount), taxCents: Number(x.tax), grossCents: Number(x.gross), commissionCents: Number(x.commission) });
  for (const x of taxes.rows) {
    if (x.code === "GST") row(x.day).gstCents += Number(x.amount);
    else if (x.code === "QST") row(x.day).qstCents += Number(x.amount);
  }
  for (const x of refunds.rows) Object.assign(row(x.day), { refunds: x.refunds, refundedCents: Number(x.refunded), commissionRefundedCents: Number(x.commission_refunded) });
  const rows = [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
  for (const r of rows) r.netToClientCents = r.grossCents - r.refundedCents - (r.commissionCents - r.commissionRefundedCents);
  const totals = rows.reduce(
    (t, r) => {
      for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += r[k];
      return t;
    },
    { orders: 0, subtotalCents: 0, discountCents: 0, taxCents: 0, gstCents: 0, qstCents: 0, grossCents: 0, refunds: 0, refundedCents: 0, commissionCents: 0, commissionRefundedCents: 0, netToClientCents: 0 },
  );
  return { currency: "CAD", timeZone, filter: { eventId: f.eventId ?? null, from: f.from ?? null, to: f.to ?? null }, days: rows, totals };
}

export interface DailyRow {
  day: string;
  orders: number;
  /** At list price; gross = subtotal − discount + taxes. */
  subtotalCents: number;
  /** Run 36: taken off by promo codes, before taxes. */
  discountCents: number;
  /** All taxes; TPS (GST) and TVQ (QST) are also given apart. */
  taxCents: number;
  gstCents: number;
  qstCents: number;
  grossCents: number;
  refunds: number;
  refundedCents: number;
  commissionCents: number;
  commissionRefundedCents: number;
  netToClientCents: number;
}

export async function attendeesRows(db: Db, s: TenantScope, sessionId: string) {
  const { rows } = await db.query(
    `SELECT o.reference, k.id AS ticket_id, tt.code, tt.name, b.full_name, b.email, k.status,
            -- Run 98: a pass enters once per session; its first entry here.
            (SELECT min(sc.scanned_at) FROM public.ticketing_scans sc WHERE sc.ticket_id = k.id AND sc.result = 'admitted') AS admitted_at
     FROM public.ticketing_tickets k
     JOIN public.ticketing_orders o ON o.id = k.order_id AND o.client_id = k.client_id AND o.brand_id = k.brand_id
     JOIN public.ticketing_buyers b ON b.id = o.buyer_id AND b.client_id = o.client_id AND b.brand_id = o.brand_id
     JOIN public.ticketing_ticket_types tt ON tt.id = k.ticket_type_id AND tt.client_id = k.client_id AND tt.brand_id = k.brand_id
     WHERE k.session_id = $1 AND k.client_id = $2 AND k.brand_id = $3
     ORDER BY b.full_name NULLS LAST, o.reference, tt.sort_order, k.id`,
    [sessionId, s.clientId, s.brandId],
  );
  return rows.map((r) => [r.reference, r.ticket_id, r.code, r.name, r.full_name, r.email, r.status, r.admitted_at]);
}

export async function ordersRows(db: Db, s: TenantScope, f: ReportFilter) {
  const w = where(f, 3);
  const { rows } = await db.query(
    `SELECT o.reference, o.status, o.paid_at, b.email, o.subtotal_cents, o.tax_cents, o.total_cents,
            o.refunded_cents, o.commission_cents, o.commission_refunded_cents, o.discount_cents,
            (SELECT p.code FROM public.ticketing_promo_codes p WHERE p.id = o.promo_code_id) AS promo_code, o.attribution
     FROM public.ticketing_orders o
     JOIN public.ticketing_buyers b ON b.id = o.buyer_id AND b.client_id = o.client_id AND b.brand_id = o.brand_id
     WHERE o.client_id = $1 AND o.brand_id = $2 AND ${PAID}${w.sql}
     ORDER BY o.paid_at, o.reference`,
    [s.clientId, s.brandId, ...w.params],
  );
  return rows.map((r) => [
    r.reference, r.status, r.paid_at, r.email, r.subtotal_cents, r.tax_cents, r.total_cents,
    r.refunded_cents, r.commission_cents, r.commission_refunded_cents, r.discount_cents, r.promo_code ?? "",
    r.attribution?.source ?? "", r.attribution?.medium ?? "", r.attribution?.campaign ?? "", r.attribution?.content ?? "", r.attribution?.landing ?? "",
  ]);
}

/**
 * Run 49: orders that took money, by where they came from (utm_source, utm_medium,
 * utm_campaign); orders without tags are "direct". Revenue is net of refunds, before taxes
 * are taken out (what the buyer paid, less what was given back).
 */
export async function campaignReport(db: Db, s: TenantScope, f: ReportFilter) {
  const w = where(f, 3);
  const { rows } = await db.query(
    `SELECT coalesce(o.attribution->>'source', '') AS source, coalesce(o.attribution->>'medium', '') AS medium,
            coalesce(o.attribution->>'campaign', '') AS campaign, count(*)::int AS orders,
            coalesce(sum((SELECT sum(l.quantity) FROM public.ticketing_order_lines l WHERE l.order_id = o.id AND l.kind = 'admission')), 0)::int AS admissions,
            coalesce(sum((SELECT sum(l.line_total_cents) FROM public.ticketing_order_lines l WHERE l.order_id = o.id AND l.kind = 'add_on')), 0)::bigint AS "addOnCents",
            coalesce(sum(o.total_cents - o.refunded_cents), 0)::bigint AS "netCents"
     FROM public.ticketing_orders o
     WHERE o.client_id = $1 AND o.brand_id = $2 AND ${PAID}${w.sql}
     GROUP BY 1, 2, 3 ORDER BY "netCents" DESC, orders DESC LIMIT 500`,
    [s.clientId, s.brandId, ...w.params],
  );
  return { currency: "CAD", filter: { eventId: f.eventId ?? null, from: f.from ?? null, to: f.to ?? null }, rows };
}

/** Current voucher inventory, classified once per ticket. Reissues inherit the original sale. */
export async function voucherReport(db: Db, scope: TenantScope, eventId?: string) {
  const asOf = new Date();
  const { rows } = await db.query<{
    eventId: string; title: string; state: "outstanding" | "redeemed" | "expired" | "void";
    quantity: number; knownFaceCents: string; unvalued: number;
  }>(
    `WITH vouchers AS (
       SELECT k.event_id, e.title, sold.voucher_face_cents,
              CASE WHEN EXISTS (SELECT 1 FROM public.ticketing_scans sc WHERE sc.ticket_id = k.id AND sc.result = 'admitted') THEN 'redeemed'
                   WHEN k.status = 'void' OR root.status = 'refunded' OR se.status = 'cancelled' OR e.status = 'cancelled' THEN 'void'
                   WHEN se.ends_at <= $3 THEN 'expired'
                   ELSE 'outstanding' END AS state
         FROM public.ticketing_tickets k
         JOIN public.ticketing_orders o ON o.id = k.order_id
         JOIN public.ticketing_orders root ON root.id = coalesce(o.exchange_of_order_id, o.id)
         JOIN public.ticketing_order_lines sold ON sold.order_id = root.id AND sold.ticket_type_id = k.ticket_type_id
         JOIN public.ticketing_events e ON e.id = k.event_id
         JOIN public.ticketing_sessions se ON se.id = k.session_id
        WHERE k.client_id = $1 AND k.brand_id = $2
          AND ($4::uuid IS NULL OR k.event_id = $4)
          AND k.void_reason IS DISTINCT FROM 'reissued'
          AND coalesce(sold.voucher_at_checkout, e.voucher)
     )
     SELECT event_id AS "eventId", title, state, count(*)::int AS quantity,
            coalesce(sum(voucher_face_cents), 0)::text AS "knownFaceCents",
            count(*) FILTER (WHERE voucher_face_cents IS NULL)::int AS unvalued
       FROM vouchers GROUP BY event_id, title, state ORDER BY title, event_id, state`,
    [scope.clientId, scope.brandId, asOf, eventId ?? null],
  );
  return { asOf: asOf.toISOString(), currency: "CAD", rows };
}

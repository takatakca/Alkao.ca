import type { TicketTypeRule } from "../domain/catalog.js";
import { DomainError } from "../domain/errors.js";
import { isUuid } from "../domain/ids.js";
import { isTaxRegion, type TaxRegion } from "../domain/tax.js";
import type { TenantScope } from "./commerce.js";
import { mapDbErrors } from "./errors.js";
import type { Db, Tx } from "./pool.js";
import { APPEARANCE_COLUMNS, appearanceJoin, appearanceOf } from "./appearance.js";

/**
 * Catalog reads and writes. Every statement is scoped by client_id AND brand_id; ids from
 * the URL are never trusted alone.
 */

type Queryable = Db | Tx;
type Row = Record<string, unknown>;

const camel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
export function toApi<T extends Row>(row: T): Row {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [camel(k), v]));
}

const VENUE_COLUMNS = "id, name, address_line1, city, region, postal_code, country, timezone, tax_region, created_at, updated_at";
const EVENT_COLUMNS =
  "id, venue_id, slug, title, description, status, sales_open_at, sales_close_at, admission_opens_before_minutes, admission_closes_after_minutes, image_url, " +
  // Run 69: what a buyer wants to know before choosing.
  "category, min_age, doors_open_minutes, language, accessibility, duration_minutes, format, page, created_at, updated_at, " +
  // Run 109: a merchant voucher (its session is the validity window).
  "voucher";
const SESSION_COLUMNS = "id, event_id, starts_at, ends_at, capacity, reserved_count, sold_count, status, created_at, updated_at";
const TYPE_COLUMNS =
  "id, event_id, code, name, description, kind, price_cents, min_quantity, max_quantity, max_adults_in_order, counts_as_adult, add_on_scope, grants_session_change, open_date, active, sort_order, created_at, updated_at, stock_per_session, " +
  // Run 97: presale tickets. Run 98: festival passes.
  "presale_of, sales_end_at, quantity_limit, pass, " +
  // Run 104: price phases.
  "sales_start_at, " +
  // Run 109: a voucher's face value. Run 110: a limit per buyer.
  "value_cents, limit_per_buyer";

/** camelCase body field → column, for whitelisted updates. */
function updateSet(fields: Record<string, unknown>, allowed: Record<string, string>, startAt: number) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, value] of Object.entries(fields)) {
    const column = allowed[key];
    if (!column || value === undefined) continue;
    values.push(value);
    sets.push(`${column} = $${startAt + values.length - 1}`);
  }
  if (sets.length === 0) throw new DomainError("empty_update");
  return { sql: sets.join(", "), values };
}

async function one(q: Queryable, sql: string, params: unknown[], notFound: string): Promise<Row> {
  const { rows } = await q.query<Row>(sql, params);
  if (!rows[0]) throw new DomainError(notFound);
  return toApi(rows[0]);
}

async function many(q: Queryable, sql: string, params: unknown[]): Promise<Row[]> {
  const { rows } = await q.query<Row>(sql, params);
  return rows.map(toApi);
}

// ── Venues ──────────────────────────────────────────────────────────────────
export const listVenues = (q: Queryable, s: TenantScope) =>
  many(q, `SELECT ${VENUE_COLUMNS} FROM public.ticketing_venues WHERE client_id = $1 AND brand_id = $2 ORDER BY name`, [s.clientId, s.brandId]);

export function createVenue(q: Queryable, s: TenantScope, v: {
  name: string; addressLine1?: string | null; city?: string | null; region?: string | null;
  postalCode?: string | null; country: string; timezone: string; taxRegion: string;
}) {
  return mapDbErrors(() =>
    one(
      q,
      `INSERT INTO public.ticketing_venues (client_id, brand_id, name, address_line1, city, region, postal_code, country, timezone, tax_region)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING ${VENUE_COLUMNS}`,
      [s.clientId, s.brandId, v.name, v.addressLine1 ?? null, v.city ?? null, v.region ?? null, v.postalCode ?? null, v.country, v.timezone, v.taxRegion],
      "venue_not_found",
    ),
  );
}

export function updateVenue(q: Queryable, s: TenantScope, venueId: string, fields: Record<string, unknown>) {
  const set = updateSet(fields, {
    name: "name", addressLine1: "address_line1", city: "city", region: "region",
    postalCode: "postal_code", country: "country", timezone: "timezone", taxRegion: "tax_region",
  }, 4);
  return mapDbErrors(() =>
    one(q, `UPDATE public.ticketing_venues SET ${set.sql} WHERE id = $1 AND client_id = $2 AND brand_id = $3 RETURNING ${VENUE_COLUMNS}`,
      [venueId, s.clientId, s.brandId, ...set.values], "venue_not_found"),
  );
}

// ── Events ──────────────────────────────────────────────────────────────────
export const listEvents = (q: Queryable, s: TenantScope) =>
  many(q, `SELECT ${EVENT_COLUMNS} FROM public.ticketing_events WHERE client_id = $1 AND brand_id = $2 ORDER BY created_at DESC`, [s.clientId, s.brandId]);

export const getEvent = (q: Queryable, s: TenantScope, eventId: string) =>
  one(q, `SELECT ${EVENT_COLUMNS} FROM public.ticketing_events WHERE id = $1 AND client_id = $2 AND brand_id = $3`, [eventId, s.clientId, s.brandId], "event_not_found");

export function createEvent(q: Queryable, s: TenantScope, e: {
  venueId: string; slug: string; title: string; description?: string | null; salesOpenAt?: string | null; salesCloseAt?: string | null;
  admissionOpensBeforeMinutes?: number | undefined; admissionClosesAfterMinutes?: number | undefined; imageUrl?: string | null | undefined;
  category?: string | null | undefined; minAge?: number | null | undefined; doorsOpenMinutes?: number | null | undefined;
  language?: string | null | undefined; accessibility?: string | null | undefined;
  durationMinutes?: number | null | undefined; format?: string | null | undefined; page?: Record<string, unknown> | undefined;
  voucher?: boolean | undefined;
}) {
  return mapDbErrors(() =>
    one(
      q,
      `INSERT INTO public.ticketing_events
         (client_id, brand_id, venue_id, slug, title, description, sales_open_at, sales_close_at,
          admission_opens_before_minutes, admission_closes_after_minutes, image_url,
          category, min_age, doors_open_minutes, language, accessibility, duration_minutes, format, page, voucher)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, coalesce($9, 60), coalesce($10, 120), $11, $12, $13, $14, $15, $16, $17, $18, coalesce($19::jsonb, '{}'::jsonb), $20)
       RETURNING ${EVENT_COLUMNS}`,
      [s.clientId, s.brandId, e.venueId, e.slug, e.title, e.description ?? null, e.salesOpenAt ?? null, e.salesCloseAt ?? null,
        e.admissionOpensBeforeMinutes ?? null, e.admissionClosesAfterMinutes ?? null, e.imageUrl ?? null,
        e.category ?? null, e.minAge ?? null, e.doorsOpenMinutes ?? null, e.language ?? null, e.accessibility ?? null,
        e.durationMinutes ?? null, e.format ?? null, e.page ? JSON.stringify(e.page) : null, e.voucher ?? false],
      "event_not_found",
    ),
  );
}

export function updateEvent(q: Queryable, s: TenantScope, eventId: string, fields: Record<string, unknown>) {
  const set = updateSet(fields, {
    title: "title", description: "description", status: "status", salesOpenAt: "sales_open_at", salesCloseAt: "sales_close_at",
    admissionOpensBeforeMinutes: "admission_opens_before_minutes", admissionClosesAfterMinutes: "admission_closes_after_minutes",
    imageUrl: "image_url",
    category: "category", minAge: "min_age", doorsOpenMinutes: "doors_open_minutes", language: "language", accessibility: "accessibility",
    durationMinutes: "duration_minutes", format: "format", page: "page", voucher: "voucher",
  }, 4);
  return mapDbErrors(() =>
    one(q, `UPDATE public.ticketing_events SET ${set.sql} WHERE id = $1 AND client_id = $2 AND brand_id = $3 RETURNING ${EVENT_COLUMNS}`,
      [eventId, s.clientId, s.brandId, ...set.values], "event_not_found"),
  );
}

// ── Sessions ────────────────────────────────────────────────────────────────
export const listSessions = (q: Queryable, s: TenantScope, eventId: string) =>
  many(q, `SELECT ${SESSION_COLUMNS} FROM public.ticketing_sessions WHERE event_id = $1 AND client_id = $2 AND brand_id = $3 ORDER BY starts_at`,
    [eventId, s.clientId, s.brandId]);

export function createSession(q: Queryable, s: TenantScope, eventId: string, v: { startsAt: string; endsAt?: string | null; capacity: number }) {
  return mapDbErrors(async () => {
    // Run 109: a voucher's session is a validity window ("valide du … au …"): it needs its end.
    if (!v.endsAt) {
      const { rows } = await q.query<{ voucher: boolean }>(
        `SELECT voucher FROM public.ticketing_events WHERE id = $1 AND client_id = $2 AND brand_id = $3`, [eventId, s.clientId, s.brandId]);
      if (rows[0]?.voucher) throw new DomainError("voucher_needs_end");
    }
    return one(
      q,
      `INSERT INTO public.ticketing_sessions (client_id, brand_id, event_id, starts_at, ends_at, capacity)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${SESSION_COLUMNS}`,
      [s.clientId, s.brandId, eventId, v.startsAt, v.endsAt ?? null, v.capacity],
      "session_not_found",
    );
  });
}

export function updateSession(q: Queryable, s: TenantScope, sessionId: string, fields: Record<string, unknown>) {
  const set = updateSet(fields, { capacity: "capacity", status: "status", endsAt: "ends_at" }, 4);
  return mapDbErrors(async () => {
    try {
      return await one(q, `UPDATE public.ticketing_sessions SET ${set.sql} WHERE id = $1 AND client_id = $2 AND brand_id = $3 RETURNING ${SESSION_COLUMNS}`,
        [sessionId, s.clientId, s.brandId, ...set.values], "session_not_found");
    } catch (error) {
      if ((error as { constraint?: string }).constraint === "ticketing_sessions_capacity_ck") {
        throw new DomainError("capacity_below_committed");
      }
      throw error;
    }
  });
}

// ── Ticket types ────────────────────────────────────────────────────────────
export const listTicketTypes = (q: Queryable, s: TenantScope, eventId: string) =>
  many(q, `SELECT ${TYPE_COLUMNS},
                  -- Run 97: what a limited type has sold for the event, and holds in progress.
                  (SELECT c.sold_count FROM public.ticketing_ticket_type_counts c WHERE c.ticket_type_id = t.id) AS quota_sold,
                  (SELECT c.reserved_count FROM public.ticketing_ticket_type_counts c WHERE c.ticket_type_id = t.id) AS quota_reserved
           FROM public.ticketing_ticket_types t WHERE event_id = $1 AND client_id = $2 AND brand_id = $3 ORDER BY sort_order, code`,
    [eventId, s.clientId, s.brandId]);

export function createTicketType(q: Queryable, s: TenantScope, eventId: string, t: {
  code: string; name: string; description?: string | null; kind: string; priceCents: number; minQuantity: number; maxQuantity: number;
  maxAdultsInOrder?: number | null; countsAsAdult: boolean; addOnScope?: string | null; active: boolean; sortOrder: number;
  grantsSessionChange?: boolean | undefined;
  openDate?: boolean | undefined;
  stockPerSession?: number | null | undefined;
  presaleOf?: string | null | undefined;
  salesEndAt?: string | null | undefined;
  quantityLimit?: number | null | undefined;
  pass?: boolean | undefined;
  salesStartAt?: string | null | undefined;
  valueCents?: number | null | undefined;
  limitPerBuyer?: number | null | undefined;
}) {
  return mapDbErrors(() =>
    one(
      q,
      `INSERT INTO public.ticketing_ticket_types
         (client_id, brand_id, event_id, code, name, description, kind, price_cents, min_quantity, max_quantity,
          max_adults_in_order, counts_as_adult, add_on_scope, active, sort_order, grants_session_change, open_date, stock_per_session,
          presale_of, sales_end_at, quantity_limit, pass, sales_start_at, value_cents, limit_per_buyer)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25) RETURNING ${TYPE_COLUMNS}`,
      [s.clientId, s.brandId, eventId, t.code, t.name, t.description ?? null, t.kind, t.priceCents, t.minQuantity, t.maxQuantity,
        t.maxAdultsInOrder ?? null, t.countsAsAdult, t.addOnScope ?? null, t.active, t.sortOrder, t.grantsSessionChange ?? false, t.openDate ?? false,
        t.stockPerSession ?? null, t.presaleOf ?? null, t.salesEndAt ?? null, t.quantityLimit ?? null, t.pass ?? false, t.salesStartAt ?? null,
        t.valueCents ?? null, t.limitPerBuyer ?? null],
      "ticket_type_not_found",
    ),
  );
}

export function updateTicketType(q: Queryable, s: TenantScope, ticketTypeId: string, fields: Record<string, unknown>) {
  const set = updateSet(fields, {
    name: "name", description: "description", priceCents: "price_cents", minQuantity: "min_quantity",
    maxQuantity: "max_quantity", maxAdultsInOrder: "max_adults_in_order", active: "active", sortOrder: "sort_order",
    openDate: "open_date", stockPerSession: "stock_per_session", salesEndAt: "sales_end_at", quantityLimit: "quantity_limit",
    salesStartAt: "sales_start_at", valueCents: "value_cents", limitPerBuyer: "limit_per_buyer",
  }, 4);
  return mapDbErrors(async () => {
    const row = await one(q, `UPDATE public.ticketing_ticket_types SET ${set.sql} WHERE id = $1 AND client_id = $2 AND brand_id = $3 RETURNING ${TYPE_COLUMNS}`,
      [ticketTypeId, s.clientId, s.brandId, ...set.values], "ticket_type_not_found");
    // Run 49: a stock set (or changed) later counts what is already held and sold.
    if ("stockPerSession" in fields) await recountAddOnStock(q, s, ticketTypeId);
    // Run 97: likewise for a quantity limit set on a ticket already on sale, never below
    // what is already sold or held.
    if ("quantityLimit" in fields) {
      await recountTicketTypeQuota(q, s, ticketTypeId);
      const limit = fields.quantityLimit as number | null;
      if (limit !== null) {
        const { rows } = await q.query<{ taken: number }>(
          `SELECT (sold_count + reserved_count)::int AS taken FROM public.ticketing_ticket_type_counts WHERE ticket_type_id = $1`, [ticketTypeId]);
        if ((rows[0]?.taken ?? 0) > limit) throw new DomainError("quantity_limit_below_committed");
      }
    }
    return row;
  });
}

/**
 * Run 49: an add-on's per-session counts, rebuilt from the active holds and the orders that
 * took money (fully refunded and session-change orders aside), so a stock set on an add-on
 * already on sale starts from the truth.
 */
export async function recountAddOnStock(q: Queryable, s: TenantScope, ticketTypeId: string) {
  await q.query(`DELETE FROM public.ticketing_add_on_stock WHERE ticket_type_id = $1 AND client_id = $2 AND brand_id = $3`,
    [ticketTypeId, s.clientId, s.brandId]);
  await q.query(
    `INSERT INTO public.ticketing_add_on_stock (session_id, ticket_type_id, client_id, brand_id, event_id, reserved_count, sold_count)
     SELECT x.session_id, t.id, t.client_id, t.brand_id, t.event_id, sum(x.reserved)::int, sum(x.sold)::int
     FROM public.ticketing_ticket_types t
     JOIN (
       SELECT h.session_id, i.ticket_type_id, i.quantity AS reserved, 0 AS sold
       FROM public.ticketing_hold_items i JOIN public.ticketing_holds h ON h.id = i.hold_id
       WHERE i.ticket_type_id = $1 AND h.status = 'active'
       UNION ALL
       SELECT o.session_id, l.ticket_type_id, 0, l.quantity
       FROM public.ticketing_order_lines l JOIN public.ticketing_orders o ON o.id = l.order_id
       WHERE l.ticket_type_id = $1 AND o.status IN ('paid', 'partially_refunded') AND o.exchange_of_order_id IS NULL
     ) x ON x.ticket_type_id = t.id
     WHERE t.id = $1 AND t.client_id = $2 AND t.brand_id = $3 AND t.stock_per_session IS NOT NULL
     GROUP BY x.session_id, t.id, t.client_id, t.brand_id, t.event_id`,
    [ticketTypeId, s.clientId, s.brandId],
  );
}

/**
 * Run 97: a limited type's counts for the event, rebuilt from the active holds and the orders
 * that took money (fully refunded and session-change orders aside), as for add-on stock.
 */
export async function recountTicketTypeQuota(q: Queryable, s: TenantScope, ticketTypeId: string) {
  await q.query(`DELETE FROM public.ticketing_ticket_type_counts WHERE ticket_type_id = $1 AND client_id = $2 AND brand_id = $3`,
    [ticketTypeId, s.clientId, s.brandId]);
  await q.query(
    `INSERT INTO public.ticketing_ticket_type_counts (ticket_type_id, client_id, brand_id, event_id, reserved_count, sold_count)
     SELECT t.id, t.client_id, t.brand_id, t.event_id,
            coalesce((SELECT sum(i.quantity) FROM public.ticketing_hold_items i JOIN public.ticketing_holds h ON h.id = i.hold_id
                      WHERE i.ticket_type_id = t.id AND h.status = 'active'), 0)::int,
            coalesce((SELECT sum(l.quantity) FROM public.ticketing_order_lines l JOIN public.ticketing_orders o ON o.id = l.order_id
                      WHERE l.ticket_type_id = t.id AND o.status IN ('paid', 'partially_refunded') AND o.exchange_of_order_id IS NULL), 0)::int
     FROM public.ticketing_ticket_types t
     WHERE t.id = $1 AND t.client_id = $2 AND t.brand_id = $3 AND t.quantity_limit IS NOT NULL`,
    [ticketTypeId, s.clientId, s.brandId],
  );
}

/**
 * Run 97: what is left of each limited type of an event, by its id. Holds past their deadline
 * still count in reserved_count until swept; they never show as taken.
 */
export async function ticketTypesRemaining(q: Queryable, s: TenantScope, eventId: string, now: Date): Promise<Map<string, number>> {
  const { rows } = await q.query<{ id: string; remaining: number }>(
    `SELECT t.id, GREATEST(t.quantity_limit - coalesce(c.sold_count, 0) - (coalesce(c.reserved_count, 0) - coalesce((
              SELECT sum(i.quantity) FROM public.ticketing_hold_items i JOIN public.ticketing_holds h ON h.id = i.hold_id
              WHERE i.ticket_type_id = t.id AND h.status = 'active' AND h.expires_at <= $4), 0)), 0)::int AS remaining
     FROM public.ticketing_ticket_types t
     LEFT JOIN public.ticketing_ticket_type_counts c ON c.ticket_type_id = t.id
     WHERE t.event_id = $1 AND t.client_id = $2 AND t.brand_id = $3 AND t.quantity_limit IS NOT NULL`,
    [eventId, s.clientId, s.brandId, now],
  );
  return new Map(rows.map((r) => [r.id, Number(r.remaining)]));
}

/** Purchase rules for an event, as the domain sees them. */
export async function loadTicketTypeRules(q: Queryable, s: TenantScope, eventId: string): Promise<TicketTypeRule[]> {
  const { rows } = await q.query<{
    id: string; code: string; name: string; kind: "admission" | "add_on"; price_cents: number; min_quantity: number;
    max_quantity: number; max_adults_in_order: number | null; counts_as_adult: boolean; add_on_scope: TicketTypeRule["addOnScope"]; active: boolean;
    open_date: boolean; presale_of: string | null; sales_end_at: Date | null; quantity_limit: number | null; pass: boolean; sales_start_at: Date | null;
    value_cents: number | null; limit_per_buyer: number | null;
  }>(
    `SELECT id, code, name, kind, price_cents, min_quantity, max_quantity, max_adults_in_order, counts_as_adult, add_on_scope, active, open_date,
            presale_of, sales_end_at, quantity_limit, pass, sales_start_at, value_cents, limit_per_buyer
     FROM public.ticketing_ticket_types WHERE event_id = $1 AND client_id = $2 AND brand_id = $3 ORDER BY sort_order, code`,
    [eventId, s.clientId, s.brandId],
  );
  return rows.map((r) => ({
    id: r.id, code: r.code, name: r.name, kind: r.kind, priceCents: r.price_cents, minQuantity: r.min_quantity,
    maxQuantity: r.max_quantity, maxAdultsInOrder: r.max_adults_in_order, countsAsAdult: r.counts_as_adult,
    addOnScope: r.add_on_scope, active: r.active, openDate: r.open_date,
    presaleOf: r.presale_of, salesEndAt: r.sales_end_at, quantityLimit: r.quantity_limit, pass: r.pass, salesStartAt: r.sales_start_at,
    valueCents: r.value_cents, limitPerBuyer: r.limit_per_buyer,
  }));
}

// ── Public catalog ──────────────────────────────────────────────────────────
export interface PublicEventContext {
  id: string;
  status: "draft" | "published" | "cancelled" | "archived";
  salesOpenAt: Date | null;
  salesCloseAt: Date | null;
  taxRegion: TaxRegion;
  /** Run 109: a merchant voucher: each session sells until its end (its validity window). */
  voucher: boolean;
}

/** A published event with its venue tax region, or null when it is not public. */
export async function loadPublicEvent(q: Queryable, s: TenantScope, eventId: string): Promise<PublicEventContext | null> {
  const { rows } = await q.query<{ id: string; status: PublicEventContext["status"]; sales_open_at: Date | null; sales_close_at: Date | null; tax_region: string; voucher: boolean }>(
    `SELECT e.id, e.status, e.sales_open_at, e.sales_close_at, v.tax_region, e.voucher
     FROM public.ticketing_events e
     JOIN public.ticketing_venues v ON v.id = e.venue_id AND v.client_id = e.client_id AND v.brand_id = e.brand_id
     WHERE e.id = $1 AND e.client_id = $2 AND e.brand_id = $3 AND e.status = 'published'`,
    [eventId, s.clientId, s.brandId],
  );
  const r = rows[0];
  if (!r) return null;
  if (!isTaxRegion(r.tax_region)) throw new DomainError("unsupported_tax_region");
  return { id: r.id, status: r.status, salesOpenAt: r.sales_open_at, salesCloseAt: r.sales_close_at, taxRegion: r.tax_region, voucher: r.voucher };
}

/** Brand (Run 50: with its look) and venue shown on the hosted shop (Run 08). */
export async function loadPublicEventPlace(q: Queryable, s: TenantScope, eventId: string) {
  const { rows } = await q.query(
    `SELECT br.name AS brand_name, v.name AS venue_name, v.city, v.timezone, ${APPEARANCE_COLUMNS}
     FROM public.ticketing_events e
     JOIN public.ticketing_brands br ON br.id = e.brand_id AND br.client_id = e.client_id
     JOIN public.ticketing_venues v ON v.id = e.venue_id AND v.client_id = e.client_id AND v.brand_id = e.brand_id
     ${appearanceJoin("e")}
     WHERE e.id = $1 AND e.client_id = $2 AND e.brand_id = $3`,
    [eventId, s.clientId, s.brandId],
  );
  const r = rows[0];
  return r ? { brand: { name: r.brand_name, ...appearanceOf(r) }, venue: { name: r.venue_name, city: r.city, timezone: r.timezone } } : {};
}

export const listPublicEvents = (q: Queryable, s: TenantScope) =>
  many(
    q,
    `SELECT e.id, e.venue_id, e.slug, e.title, e.description, e.sales_open_at, e.sales_close_at, e.image_url,
            e.category, e.min_age, e.doors_open_minutes, e.language, e.accessibility, e.voucher,
            v.name AS venue_name, v.address_line1 AS venue_address, v.city AS venue_city, v.timezone AS venue_timezone
     FROM public.ticketing_events e
     JOIN public.ticketing_venues v ON v.id = e.venue_id AND v.client_id = e.client_id AND v.brand_id = e.brand_id
     WHERE e.client_id = $1 AND e.brand_id = $2 AND e.status = 'published'
     ORDER BY e.title`,
    [s.clientId, s.brandId],
  );

/** Run 116: an opaque, tenant-bound keyset cursor for the public event catalogue. */
export interface PublicEventsPageCursor {
  title: string;
  id: string;
}

export function decodePublicEventsPageCursor(value: string, scope: TenantScope): PublicEventsPageCursor | null {
  if (!/^[A-Za-z0-9_-]{1,512}$/.test(value)) return null;
  try {
    const bytes = Buffer.from(value, "base64url");
    if (bytes.toString("base64url") !== value) return null;
    const parsed: unknown = JSON.parse(bytes.toString("utf8"));
    if (!parsed || typeof parsed !== "object") return null;
    const cursor = parsed as Record<string, unknown>;
    if (cursor.v !== 1 || cursor.clientId !== scope.clientId || cursor.brandId !== scope.brandId) return null;
    if (typeof cursor.title !== "string" || cursor.title.length < 1 || cursor.title.length > 200 || cursor.title.includes("\u0000") || !isUuid(cursor.id)) return null;
    return { title: cursor.title, id: cursor.id.toLowerCase() };
  } catch {
    return null;
  }
}

function encodePublicEventsPageCursor(scope: TenantScope, event: { title: string; id: string }): string {
  return Buffer.from(JSON.stringify({
    v: 1,
    clientId: scope.clientId,
    brandId: scope.brandId,
    title: event.title,
    id: event.id,
  })).toString("base64url");
}

/**
 * A page of published events. The existing listPublicEvents remains exhaustive for older
 * clients and for SEO, venue directories and calendars. Keyset order is binary title + UUID,
 * so equal titles are stable and no offset scan is required.
 */
export async function listPublicEventsPage(
  q: Queryable,
  s: TenantScope,
  limit: number,
  cursor: PublicEventsPageCursor | null,
): Promise<{ events: Row[]; hasMore: boolean; nextCursor: string | null }> {
  const select = `SELECT e.id, e.venue_id, e.slug, e.title, e.description, e.sales_open_at, e.sales_close_at, e.image_url,
                         e.category, e.min_age, e.doors_open_minutes, e.language, e.accessibility, e.voucher,
                         v.name AS venue_name, v.address_line1 AS venue_address, v.city AS venue_city, v.timezone AS venue_timezone
                  FROM public.ticketing_events e
                  JOIN public.ticketing_venues v ON v.id = e.venue_id AND v.client_id = e.client_id AND v.brand_id = e.brand_id
                  WHERE e.client_id = $1 AND e.brand_id = $2 AND e.status = 'published'`;
  // Keep the first-page and continuation plans separate so PostgreSQL can use the partial
  // tenant/title index without an OR against a nullable cursor parameter.
  const { rows } = cursor
    ? await q.query<Row>(
        `${select}
         AND (e.title COLLATE "C", e.id) > ($3::text COLLATE "C", $4::uuid)
         ORDER BY e.title COLLATE "C", e.id
         LIMIT $5`,
        [s.clientId, s.brandId, cursor.title, cursor.id, limit + 1],
      )
    : await q.query<Row>(
        `${select}
         ORDER BY e.title COLLATE "C", e.id
         LIMIT $3`,
        [s.clientId, s.brandId, limit + 1],
      );
  const hasMore = rows.length > limit;
  const pageRows = rows.slice(0, limit);
  const events = pageRows.map(toApi);
  const last = pageRows[pageRows.length - 1];
  return {
    events,
    hasMore,
    nextCursor: hasMore && last
      ? encodePublicEventsPageCursor(s, { title: String(last.title), id: String(last.id) })
      : null,
  };
}

/**
 * Run 64: for each event of the Brand with an active admission, the lowest paid admission
 * price before taxes, or null when every active admission is free. What the platform home
 * shows as "From …" (ALKAO adds no fee: the buyer pays the price plus taxes).
 */
export async function admissionPriceFloors(q: Queryable, s: TenantScope, now: Date = new Date()): Promise<Map<string, number | null>> {
  // Run 97: a presale that has ended, or has no ticket left, is no longer a price anyone pays.
  const { rows } = await q.query<{ event_id: string; min_paid: number | null }>(
    `SELECT t.event_id, min(t.price_cents) FILTER (WHERE t.price_cents > 0) AS min_paid
     FROM public.ticketing_ticket_types t
     LEFT JOIN public.ticketing_ticket_type_counts c ON c.ticket_type_id = t.id
     WHERE t.client_id = $1 AND t.brand_id = $2 AND t.kind = 'admission' AND t.active
       AND (t.sales_end_at IS NULL OR t.sales_end_at > $3) AND (t.sales_start_at IS NULL OR t.sales_start_at <= $3)
       AND (t.quantity_limit IS NULL OR t.quantity_limit > coalesce(c.sold_count, 0) + coalesce(c.reserved_count, 0))
     GROUP BY t.event_id`,
    [s.clientId, s.brandId, now],
  );
  return new Map(rows.map((r) => [r.event_id, r.min_paid === null ? null : Number(r.min_paid)]));
}

/** Run 98: the event's sessions a pass bought now covers: on sale and still to come, in time order. */
export async function passSessions(q: Queryable, s: TenantScope, eventId: string, now: Date): Promise<SellableSession[]> {
  const { rows } = await q.query<{ id: string; event_id: string; starts_at: Date; status: SellableSession["status"] }>(
    `SELECT id, event_id, starts_at, status FROM public.ticketing_sessions
     WHERE event_id = $1 AND client_id = $2 AND brand_id = $3 AND status = 'on_sale' AND starts_at > $4
     ORDER BY starts_at, id`,
    [eventId, s.clientId, s.brandId, now],
  );
  return rows.map((r) => ({ id: r.id, eventId: r.event_id, startsAt: r.starts_at, status: r.status }));
}

/** Run 97: an event's presale and coupon, as the platform home shows them. */
export interface EventDeal {
  /** The cheapest presale ticket on sale now, against the regular ticket it undercuts. */
  presale: { priceCents: number; regularCents: number; endsAt: Date | null; remaining: number | null } | null;
  /** The public coupon that takes off the most (a percentage first). */
  coupon: { label: string | null; percent: number | null; amountCents: number | null; endsAt: Date | null } | null;
  /** Run 100: the cheapest festival pass on sale now. */
  pass?: { priceCents: number } | null;
  /** Run 109: the voucher on sale now with the biggest saving on its face value. */
  value?: { priceCents: number; valueCents: number } | null;
}

export async function eventDeals(q: Queryable, s: TenantScope, now: Date): Promise<Map<string, EventDeal>> {
  const [{ rows: presales }, { rows: coupons }, { rows: passes }, { rows: values }] = await Promise.all([
    q.query<{ event_id: string; price_cents: number; regular_cents: number; sales_end_at: Date | null; remaining: number | null }>(
      `SELECT DISTINCT ON (t.event_id) t.event_id, t.price_cents, r.price_cents AS regular_cents, t.sales_end_at,
              CASE WHEN t.quantity_limit IS NULL THEN NULL
                   ELSE GREATEST(t.quantity_limit - coalesce(c.sold_count, 0) - coalesce(c.reserved_count, 0), 0) END AS remaining
       FROM public.ticketing_ticket_types t
       JOIN public.ticketing_ticket_types r ON r.id = t.presale_of AND r.active
       LEFT JOIN public.ticketing_ticket_type_counts c ON c.ticket_type_id = t.id
       WHERE t.client_id = $1 AND t.brand_id = $2 AND t.kind = 'admission' AND t.active
         AND (t.sales_end_at IS NULL OR t.sales_end_at > $3) AND (t.sales_start_at IS NULL OR t.sales_start_at <= $3)
         AND (t.quantity_limit IS NULL OR t.quantity_limit > coalesce(c.sold_count, 0) + coalesce(c.reserved_count, 0))
       ORDER BY t.event_id, t.price_cents, t.sort_order`,
      [s.clientId, s.brandId, now],
    ),
    q.query<{ event_id: string; label: string | null; percent: number | null; amount_cents: number | null; ends_at: Date | null }>(
      `SELECT DISTINCT ON (event_id) event_id, label, percent, amount_cents, ends_at
       FROM public.ticketing_promo_codes
       WHERE client_id = $1 AND brand_id = $2 AND public AND active
         AND (starts_at IS NULL OR starts_at <= $3) AND (ends_at IS NULL OR ends_at > $3)
         AND (max_uses IS NULL OR used_count < max_uses)
       ORDER BY event_id, (kind = 'percent') DESC, coalesce(percent, 0) DESC, coalesce(amount_cents, 0) DESC, code`,
      [s.clientId, s.brandId, now],
    ),
    q.query<{ event_id: string; price_cents: number }>(
      `SELECT DISTINCT ON (t.event_id) t.event_id, t.price_cents
       FROM public.ticketing_ticket_types t
       LEFT JOIN public.ticketing_ticket_type_counts c ON c.ticket_type_id = t.id
       WHERE t.client_id = $1 AND t.brand_id = $2 AND t.kind = 'admission' AND t.pass AND t.active
         AND (t.sales_end_at IS NULL OR t.sales_end_at > $3) AND (t.sales_start_at IS NULL OR t.sales_start_at <= $3)
         AND (t.quantity_limit IS NULL OR t.quantity_limit > coalesce(c.sold_count, 0) + coalesce(c.reserved_count, 0))
       ORDER BY t.event_id, t.price_cents`,
      [s.clientId, s.brandId, now],
    ),
    // Run 109: a voucher's face value against its price, the biggest saving first.
    q.query<{ event_id: string; price_cents: number; value_cents: number }>(
      `SELECT DISTINCT ON (t.event_id) t.event_id, t.price_cents, t.value_cents
       FROM public.ticketing_ticket_types t
       LEFT JOIN public.ticketing_ticket_type_counts c ON c.ticket_type_id = t.id
       WHERE t.client_id = $1 AND t.brand_id = $2 AND t.kind = 'admission' AND t.active AND t.value_cents > t.price_cents
         AND (t.sales_end_at IS NULL OR t.sales_end_at > $3) AND (t.sales_start_at IS NULL OR t.sales_start_at <= $3)
         AND (t.quantity_limit IS NULL OR t.quantity_limit > coalesce(c.sold_count, 0) + coalesce(c.reserved_count, 0))
       ORDER BY t.event_id, (t.value_cents - t.price_cents)::numeric / t.value_cents DESC, t.price_cents`,
      [s.clientId, s.brandId, now],
    ),
  ]);
  const deals = new Map<string, EventDeal>();
  const of = (id: string) => deals.get(id) ?? (deals.set(id, { presale: null, coupon: null }), deals.get(id)!);
  for (const p of presales) {
    of(p.event_id).presale = { priceCents: Number(p.price_cents), regularCents: Number(p.regular_cents), endsAt: p.sales_end_at, remaining: p.remaining === null ? null : Number(p.remaining) };
  }
  for (const c of coupons) {
    of(c.event_id).coupon = { label: c.label, percent: c.percent, amountCents: c.amount_cents, endsAt: c.ends_at };
  }
  for (const p of passes) of(p.event_id).pass = { priceCents: Number(p.price_cents) };
  for (const v of values) of(v.event_id).value = { priceCents: Number(v.price_cents), valueCents: Number(v.value_cents) };
  return deals;
}

/** Run 106: the past events the platform home lists, at most a year back. */
export interface PastEventRow {
  id: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  venueId: string;
  venueName: string | null;
  venueCity: string | null;
  venueAddress: string | null;
  venueTimezone: string | null;
  category: string | null;
  minAge: number | null;
  language: string | null;
  /** The dates that took place, the latest first (at most six). */
  dates: Date[];
  count: number;
}

/**
 * Run 106: a published event whose dates have all taken place, the last one since `since`. A
 * cancelled or draft date never counts, and an event with a date still to come is not past.
 */
export async function listPastEvents(q: Queryable, s: TenantScope, now: Date, since: Date, limit = 24): Promise<PastEventRow[]> {
  const { rows } = await q.query<{
    id: string; title: string; description: string | null; image_url: string | null; venue_id: string; venue_name: string | null;
    venue_city: string | null; venue_address: string | null; venue_timezone: string | null; category: string | null;
    min_age: number | null; language: string | null; dates: Date[]; count: number;
  }>(
    `SELECT e.id, e.title, e.description, e.image_url, e.venue_id, v.name AS venue_name, v.city AS venue_city,
            v.address_line1 AS venue_address, v.timezone AS venue_timezone, e.category, e.min_age, e.language,
            (array_agg(s.starts_at ORDER BY s.starts_at DESC))[1:6] AS dates, count(*)::int AS count
     FROM public.ticketing_events e
     JOIN public.ticketing_venues v ON v.id = e.venue_id AND v.client_id = e.client_id AND v.brand_id = e.brand_id
     JOIN public.ticketing_sessions s ON s.event_id = e.id AND s.client_id = e.client_id AND s.brand_id = e.brand_id
       AND s.status NOT IN ('draft', 'cancelled')
     WHERE e.client_id = $1 AND e.brand_id = $2 AND e.status = 'published'
     GROUP BY e.id, v.id
     HAVING max(s.starts_at) <= $3 AND max(s.starts_at) >= $4
     ORDER BY max(s.starts_at) DESC, e.title
     LIMIT $5`,
    [s.clientId, s.brandId, now, since, limit],
  );
  return rows.map((r) => ({
    id: r.id, title: r.title, description: r.description, imageUrl: r.image_url, venueId: r.venue_id,
    venueName: r.venue_name, venueCity: r.venue_city, venueAddress: r.venue_address, venueTimezone: r.venue_timezone,
    category: r.category, minAge: r.min_age === null ? null : Number(r.min_age), language: r.language,
    dates: r.dates, count: Number(r.count),
  }));
}

/** Sessions open for sale (future, on sale), with remaining availability only. */
export const listPublicSessions = (q: Queryable, s: TenantScope, eventId: string, now: Date) =>
  many(
    q,
    // Holds past their deadline still count in reserved_count until swept; never show them as taken.
    // Run 49: what is left of each add-on that has a stock, by its id (lapsed holds aside too).
    `SELECT s.id, s.starts_at, s.ends_at,
            GREATEST(s.capacity - s.sold_count - (s.reserved_count - coalesce(lapsed.quantity, 0)), 0) AS available,
            coalesce((
              SELECT jsonb_object_agg(t.id, GREATEST(t.stock_per_session - coalesce(st.sold_count, 0)
                       - (coalesce(st.reserved_count, 0) - coalesce((
                           SELECT sum(i.quantity) FROM public.ticketing_hold_items i JOIN public.ticketing_holds h ON h.id = i.hold_id
                           WHERE h.session_id = s.id AND h.status = 'active' AND h.expires_at <= $4 AND i.ticket_type_id = t.id), 0)), 0))
              FROM public.ticketing_ticket_types t
              LEFT JOIN public.ticketing_add_on_stock st ON st.session_id = s.id AND st.ticket_type_id = t.id
              WHERE t.event_id = s.event_id AND t.kind = 'add_on' AND t.active AND t.stock_per_session IS NOT NULL
            ), '{}'::jsonb) AS add_ons_available
     FROM public.ticketing_sessions s
     LEFT JOIN LATERAL (
       -- Run 98: with the seats lapsed festival-pass carts hold here.
       SELECT (coalesce((SELECT sum(h.quantity) FROM public.ticketing_holds h
                         WHERE h.session_id = s.id AND h.status = 'active' AND h.expires_at <= $4), 0)
             + coalesce((SELECT sum(p.quantity) FROM public.ticketing_hold_pass_seats p JOIN public.ticketing_holds h ON h.id = p.hold_id
                         WHERE p.session_id = s.id AND h.status = 'active' AND h.expires_at <= $4), 0))::int AS quantity
     ) lapsed ON true
     WHERE s.event_id = $1 AND s.client_id = $2 AND s.brand_id = $3 AND s.status = 'on_sale'
       AND (s.starts_at > $4
            -- Run 109: a voucher's validity window sells until it ends.
            OR (s.ends_at > $4 AND EXISTS (SELECT 1 FROM public.ticketing_events ev WHERE ev.id = s.event_id AND ev.voucher)))
     ORDER BY s.starts_at`,
    [eventId, s.clientId, s.brandId, now],
  );

export interface SellableSession {
  id: string;
  eventId: string;
  startsAt: Date;
  /** Run 109: a voucher's validity ends here (its session sells until then). */
  endsAt?: Date | null;
  status: "draft" | "on_sale" | "paused" | "cancelled" | "closed";
}

export async function loadSession(q: Queryable, s: TenantScope, sessionId: string): Promise<SellableSession | null> {
  const { rows } = await q.query<{ id: string; event_id: string; starts_at: Date; ends_at: Date | null; status: SellableSession["status"] }>(
    `SELECT id, event_id, starts_at, ends_at, status FROM public.ticketing_sessions WHERE id = $1 AND client_id = $2 AND brand_id = $3`,
    [sessionId, s.clientId, s.brandId],
  );
  const r = rows[0];
  return r ? { id: r.id, eventId: r.event_id, startsAt: r.starts_at, endsAt: r.ends_at, status: r.status } : null;
}

// ── Orders and audit (read-only in Run 01) ──────────────────────────────────
/** LIKE pattern text with its wildcards escaped (the search is literal). */
const likeLiteral = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

const ORDER_LIST_COLUMNS = `o.id, o.reference, o.status, o.event_id, o.session_id, o.currency, o.subtotal_cents, o.tax_cents, o.total_cents,
            o.refunded_cents, o.paid_at, o.created_at, o.exchange_of_order_id, b.email AS buyer_email, b.full_name AS buyer_name`;

export const listOrders = (q: Queryable, s: TenantScope, limit: number, before?: string, search?: string) =>
  search
    ? // Each way of matching (reference prefix, email prefix, part of the name) has its own
      // index (Run 18); each branch keeps only its latest matches before they are merged.
      // References are upper case and emails are stored without spaces, so this matches
      // exactly what a case-insensitive search on the raw values would.
      many(
        q,
        `SELECT ${ORDER_LIST_COLUMNS}
         FROM (
           (SELECT r.id FROM public.ticketing_orders r
            WHERE r.client_id = $1 AND r.brand_id = $2 AND ($4::timestamptz IS NULL OR r.created_at < $4)
              AND r.reference LIKE upper($5) || '%'
            ORDER BY r.created_at DESC LIMIT $3)
           UNION
           (SELECT m.id FROM public.ticketing_orders m
            JOIN public.ticketing_buyers mb ON mb.id = m.buyer_id AND mb.client_id = m.client_id AND mb.brand_id = m.brand_id
            WHERE m.client_id = $1 AND m.brand_id = $2 AND ($4::timestamptz IS NULL OR m.created_at < $4)
              AND (mb.email_normalized LIKE lower($5) || '%' OR mb.full_name ILIKE '%' || $5 || '%')
            ORDER BY m.created_at DESC LIMIT $3)
         ) hit
         JOIN public.ticketing_orders o ON o.id = hit.id AND o.client_id = $1 AND o.brand_id = $2
         JOIN public.ticketing_buyers b ON b.id = o.buyer_id AND b.client_id = o.client_id AND b.brand_id = o.brand_id
         ORDER BY o.created_at DESC LIMIT $3`,
        [s.clientId, s.brandId, limit, before ?? null, likeLiteral(search)],
      )
    : many(
        q,
        `SELECT ${ORDER_LIST_COLUMNS}
         FROM public.ticketing_orders o
         JOIN public.ticketing_buyers b ON b.id = o.buyer_id AND b.client_id = o.client_id AND b.brand_id = o.brand_id
         WHERE o.client_id = $1 AND o.brand_id = $2 AND ($4::timestamptz IS NULL OR o.created_at < $4)
         ORDER BY o.created_at DESC LIMIT $3`,
        [s.clientId, s.brandId, limit, before ?? null],
      );

export async function getOrder(q: Queryable, s: TenantScope, orderId: string): Promise<Row> {
  const order = await one(
    q,
    `SELECT o.id, o.reference, o.status, o.event_id, o.session_id, o.currency, o.subtotal_cents, o.tax_cents, o.total_cents,
            o.commission_cents, o.refunded_cents, o.commission_refunded_cents, o.paid_at, o.created_at,
            b.email AS buyer_email, b.full_name AS buyer_name, b.phone AS buyer_phone,
            o.discount_cents, (SELECT p.code FROM public.ticketing_promo_codes p WHERE p.id = o.promo_code_id) AS promo_code,
            o.attribution
     FROM public.ticketing_orders o
     JOIN public.ticketing_buyers b ON b.id = o.buyer_id AND b.client_id = o.client_id AND b.brand_id = o.brand_id
     WHERE o.id = $1 AND o.client_id = $2 AND o.brand_id = $3`,
    [orderId, s.clientId, s.brandId],
    "order_not_found",
  );
  const params = [orderId, s.clientId, s.brandId];
  const [lines, taxes, tickets] = await Promise.all([
    many(q, `SELECT id, ticket_type_id, kind, code_snapshot, name_snapshot, quantity, unit_price_cents, line_total_cents
             FROM public.ticketing_order_lines WHERE order_id = $1 AND client_id = $2 AND brand_id = $3 ORDER BY created_at, id`, params),
    many(q, `SELECT code, rate_ppm, taxable_cents, amount_cents
             FROM public.ticketing_order_taxes WHERE order_id = $1 AND client_id = $2 AND brand_id = $3 ORDER BY code`, params),
    // Run 59: grouped by ticket type, in the catalog's order (an order's tickets share one
    // creation time, so the id alone mixed adults and children).
    many(q, `SELECT k.id, k.ticket_type_id, k.status, k.void_reason, k.voided_at,
                    COALESCE((
                      SELECT json_agg(json_build_object(
                        'sessionId', sr.session_id, 'startsAt', ss.starts_at,
                        'section', seat.section, 'rowLabel', seat.row_label, 'seatLabel', seat.seat_label
                      ) ORDER BY ss.starts_at, sr.session_id)
                      FROM public.ticketing_seat_reservations sr
                      JOIN public.ticketing_seats seat ON seat.id = sr.seat_id
                        AND seat.client_id = sr.client_id AND seat.brand_id = sr.brand_id
                      JOIN public.ticketing_sessions ss ON ss.id = sr.session_id
                        AND ss.client_id = sr.client_id AND ss.brand_id = sr.brand_id
                      WHERE sr.ticket_id = k.id AND sr.client_id = k.client_id AND sr.brand_id = k.brand_id
                        AND sr.status = 'assigned'
                    ), '[]'::json) AS seats
             FROM public.ticketing_tickets k
             LEFT JOIN public.ticketing_ticket_types tt ON tt.id = k.ticket_type_id AND tt.client_id = k.client_id AND tt.brand_id = k.brand_id
             WHERE k.order_id = $1 AND k.client_id = $2 AND k.brand_id = $3 ORDER BY tt.sort_order NULLS LAST, k.created_at, k.id`, params),
  ]);
  return { ...order, lines, taxes, tickets };
}

export const listAudit = (q: Queryable, s: TenantScope, limit: number, before?: string) =>
  many(
    q,
    `SELECT id, brand_id, actor_type, actor_id, action, entity_type, entity_id, data, created_at
     FROM public.ticketing_audit_log
     WHERE client_id = $1 AND (brand_id = $2 OR brand_id IS NULL) AND ($4::timestamptz IS NULL OR created_at < $4)
     ORDER BY created_at DESC, id DESC LIMIT $3`,
    [s.clientId, s.brandId, limit, before ?? null],
  );

export async function writeAudit(
  q: Queryable,
  s: TenantScope,
  actor: { type: "user" | "system" | "public"; id: string | null },
  action: string,
  entity: { type: string; id: string | null },
  data: Record<string, unknown> = {},
): Promise<void> {
  await q.query(
    `INSERT INTO public.ticketing_audit_log (client_id, brand_id, actor_type, actor_id, action, entity_type, entity_id, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [s.clientId, s.brandId, actor.type, actor.id, action, entity.type, entity.id, data],
  );
}

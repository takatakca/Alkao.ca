import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ZodError } from "zod";
import { DomainError } from "../domain/errors.js";
import { toDomainError } from "../db/errors.js";
import { databaseFailure, describeDatabaseFailure } from "../db/availability.js";

export interface ErrorBody {
  error: { code: string; details?: unknown };
}

/** Parse a JSON request body; malformed JSON is a client error, never a 500. */
export async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new DomainError("invalid_json");
  }
}

export function fail(c: Context, status: ContentfulStatusCode, code: string, details?: unknown) {
  return c.json<ErrorBody>({ error: details === undefined ? { code } : { code, details } }, status);
}

const STATUS_BY_CODE: Record<string, ContentfulStatusCode> = {
  empty_update: 400,
  invalid_json: 400,
  sold_out: 409,
  // Run 49
  add_on_sold_out: 409,
  stock_only_for_add_ons: 422,
  // Run 97: presale tickets and coupons.
  ticket_type_sold_out: 409,
  presale_price_not_lower: 422,
  presale_of_invalid: 422,
  presale_must_end: 422,
  quantity_limit_only_for_admissions: 422,
  quantity_limit_below_committed: 409,
  // Run 98: festival passes.
  pass_cart_mixed: 422,
  pass_no_session: 409,
  pass_cannot_change_session: 409,
  pass_not_transferable: 409,
  partner_code_private: 409,
  sales_window_invalid: 422,
  // Run 109: a voucher's face value.
  value_must_exceed_price: 422,
  voucher_needs_end: 422,
  // Run 110: this buyer already has their share of this ticket.
  limit_per_buyer: 409,
  appearance_low_contrast: 422,
  session_not_available: 409,
  // Run 72: the public sale is not open yet (a presale code may open it earlier).
  sales_not_open: 409,
  presale_code_invalid: 404,
  presale_code_exists: 409,
  presale_code_not_found: 404,
  session_not_on_sale: 409,
  capacity_below_committed: 409,
  hold_not_active: 409,
  conflict: 409,
  unknown_client: 409,
  unknown_brand: 409,
  brand_client_mismatch: 409,
  invalid_reference: 422,
  payments_not_configured: 503,
  payments_unavailable: 409,
  return_url_not_allowed: 422,
  payment_provider_error: 502,
  refund_provider_error: 502,
  refund_in_progress: 409,
  order_not_refundable: 409,
  refund_state_changed: 409,
  invalid_ticket: 422,
  credentials_not_configured: 503,
  already_exchanged: 409,
  // Run 80: an outstanding or accepted transfer makes whole-order exchange unsafe.
  order_has_transfer: 409,
  transfer_unavailable: 404,
  transfer_release_disabled: 409,
  transfer_payment_unsettled: 409,
  transfer_session_cancelled: 409,
  order_not_exchangeable: 409,
  flex_not_purchased: 409,
  // Run 06
  order_has_no_valid_ticket: 409,
  email_resend_limit: 409,
  // Run 10
  use_session_cancellation: 409,
  // Run 13
  payload_too_large: 413,
  cancellation_not_found: 404,
  nothing_to_exchange: 409,
  ticket_already_used: 409,
  // Run 20
  buyer_has_upcoming_tickets: 409,
  buyer_anonymized: 409,
  dispute_open: 409,
  // Run 36
  promo_code_invalid: 422,
  promo_code_exists: 409,
  promo_uses_below_used: 409,
  // Run 29
  too_many_sessions: 422,
  venue_time_zone_invalid: 422,
  // Run 41
  import_empty: 409,
  report_date_in_future: 422,
  // Run 42
  campaign_not_draft: 409,
  campaign_closed: 409,
  campaign_test_limit: 409,
  marketing_settings_missing: 409,
  audience_empty: 409,
  audience_changed: 409,
  // Run 44
  rate_limited: 429,
  // Run 45
  campaign_is_automation: 409,
  campaign_not_automation: 409,
  campaign_not_held: 409,
  automation_active: 409,
  // Run 46
  campaign_test_address: 400,
};

/** Domain error details safe to return to callers (never constraint or column names). */
const DETAILS_ALLOWED = new Set(["refund_provider_error", "refund_exceeds_paid", "too_many_sessions", "promo_code_invalid", "audience_changed", "appearance_low_contrast", "assistant_draft_rejected"]);

/** Map any thrown error to a stable JSON error. Unknown errors never leak details. */
/**
 * Run 113: what a buyer's browser shows while the database is out of reach. Plain, bilingual,
 * self-contained (no script, no outside file), and nothing about the cause.
 */
export const MAINTENANCE_PAGE = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Billetterie momentanément indisponible · Ticketing temporarily unavailable</title>
</head>
<body style="font-family:system-ui,sans-serif;max-width:36rem;margin:3rem auto;padding:0 1rem;line-height:1.5">
<h1>Billetterie momentanément indisponible</h1>
<p>Nous rétablissons le service. Vos billets déjà achetés restent valides. Réessayez dans quelques minutes.</p>
<hr>
<h2 lang="en">Ticketing temporarily unavailable</h2>
<p lang="en">We are restoring the service. Tickets you already bought remain valid. Please try again in a few minutes.</p>
</body>
</html>
`;

let lastOutageLog = 0;

/** Run 113/113b: 503 + Retry-After, the maintenance page for a buyer's browser, else a code. */
export function maintenanceResponse(c: Context) {
  c.header("retry-after", "60");
  const wantsPage = c.req.method === "GET" && !c.req.path.startsWith("/v1/") && (c.req.header("accept") ?? "").includes("text/html");
  return wantsPage ? c.html(MAINTENANCE_PAGE, 503) : fail(c, 503, "service_unavailable");
}

export function errorResponse(c: Context, error: unknown) {
  if (error instanceof ZodError) {
    return fail(c, 400, "invalid_request", error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
  }
  // Run 113: the database is out of reach. A 503 tells browsers, monitors and Stripe's webhook
  // retries to come back; the log names the reason once a minute, never the error's text.
  const outage = databaseFailure(error);
  if (outage) {
    const now = Date.now();
    if (now - lastOutageLog > 60_000) {
      lastOutageLog = now;
      console.error(`alkao: database unavailable (${describeDatabaseFailure(outage)})`);
    }
    return maintenanceResponse(c);
  }
  const domain = toDomainError(error);
  if (domain instanceof DomainError) {
    const status = STATUS_BY_CODE[domain.code] ?? (domain.code.endsWith("_not_found") ? 404 : 422);
    return DETAILS_ALLOWED.has(domain.code) ? fail(c, status, domain.code, domain.details) : fail(c, status, domain.code);
  }
  console.error("alkao: unhandled error", error);
  return fail(c, 500, "internal_error");
}

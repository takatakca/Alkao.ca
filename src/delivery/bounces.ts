/**
 * Run 48: an e-mail that bounced for good, or that its recipient marked as spam. Those
 * addresses leave every audience (src/db/campaigns.ts recordEmailEvent).
 *
 * Run 114: e-mail goes out over SMTP only (owner's directive, issue #122), so Resend's signed
 * webhook, which used to report these, is gone. Nothing feeds recordEmailEvent today; a later
 * reader of the SMTP server's bounce reports (DSN) will. Until then, a campaign's bounces are
 * not counted automatically: staff stop a bad address by hand (/ops → Clients → « Désabonner
 * des courriels »).
 */
export interface EmailEvent {
  /** bounce: the address refused it for good. complaint: marked as spam. */
  kind: "bounce" | "complaint";
  /** The message id ALKAO stored when sending, when the report names it. */
  emailId: string | null;
  to: string[];
  /** Short reason (never the server's full answer). */
  detail: string | null;
}

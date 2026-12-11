/** A provider-agnostic delivery failure or spam complaint that ALKAO can record. */
export interface EmailEvent {
  kind: "bounce" | "complaint";
  /** Transport message id, as ALKAO stored it when sending. */
  emailId: string | null;
  to: string[];
  /** Short reason only; never a raw SMTP transcript or personal data dump. */
  detail: string | null;
}

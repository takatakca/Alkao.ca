import { createHash } from "node:crypto";
import nodemailer, { type Transporter } from "nodemailer";
import type { SMTPTransportOptions } from "nodemailer/lib/smtp-transport";
import { z } from "zod";

/** Outgoing email: the buyer's emails, and the Brand's campaigns (Run 42). */
export interface EmailMessage {
  to: string;
  /** Display name, e.g. the Brand's name. The address is ALKAO_EMAIL_FROM. */
  fromName: string;
  subject: string;
  text: string;
  html: string;
  /** Same key for every attempt of the same message: the provider sends it once. */
  idempotencyKey: string;
  /** Run 42: extra headers (List-Unsubscribe on campaigns). */
  headers?: Record<string, string>;
  /** Run 52: inline images (the tickets' QR codes), shown in the HTML as cid:<contentId>. */
  attachments?: EmailAttachment[];
}

export interface EmailAttachment {
  filename: string;
  /** Base64. */
  content: string;
  contentType: string;
  contentId: string;
}

export class EmailSendError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message);
  }
}

export interface EmailSender {
  /** Resolves with the provider's message id. Throws EmailSendError. */
  send(message: EmailMessage): Promise<string | null>;
}

/** A Brand name as a safe "From" display name: no quotes, backslashes or line breaks. */
const displayName = (name: string) =>
  `"${name.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/["\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 100)}"`;

/**
 * Run 114 (issue #122, owner's directive of 6 December 2026): e-mail goes out over SMTP only,
 * with TLS required. There is no HTTP provider and no fallback.
 */
export interface SmtpSettings {
  host: string;
  port: number;
  /** true: TLS from the first byte (port 465). false: STARTTLS, required (port 587). */
  secure: boolean;
  user: string;
  password: string;
  /** ALKAO_EMAIL_FROM: the sending address, on a domain the SMTP server may send for. */
  from: string;
}

export const SmtpEnvSchema = z.object({
  SMTP_HOST: z.string().trim().min(1),
  SMTP_PORT: z.coerce.number().int().min(1).max(65_535).default(587),
  SMTP_SECURE: z.enum(["true", "false"]).default("false"),
  SMTP_USER: z.string().min(1),
  SMTP_PASSWORD: z.string().min(1),
  ALKAO_EMAIL_FROM: z.email(),
});

/** The SMTP settings, or null while one is missing (e-mails then wait in the queue). */
export function smtpSettingsFrom(env: NodeJS.ProcessEnv): SmtpSettings | null {
  const parsed = SmtpEnvSchema.safeParse(env);
  if (!parsed.success) return null;
  const e = parsed.data;
  return { host: e.SMTP_HOST, port: e.SMTP_PORT, secure: e.SMTP_SECURE === "true", user: e.SMTP_USER, password: e.SMTP_PASSWORD, from: e.ALKAO_EMAIL_FROM };
}

/** Connection-level failures without an SMTP reply: the outbox tries again (Run 06). */
const RETRYABLE_CODES = new Set(["ECONNECTION", "ETIMEDOUT", "ESOCKET", "EDNS", "ETLS", "EPROTOCOL", "EPROXY", "ECONNRESET", "ECONNREFUSED"]);
const PERMANENT_CODES = new Set(["EAUTH", "ENOAUTH", "ECONFIG", "EENVELOPE", "EMESSAGE"]);

export class SmtpEmailSender implements EmailSender {
  private readonly transport: Transporter;
  private readonly domain: string;

  /** `overrides` exists for tests against a local SMTP server; production passes none. */
  constructor(private readonly settings: SmtpSettings, overrides: Partial<SMTPTransportOptions> = {}) {
    this.domain = settings.from.split("@")[1] ?? "alkao.invalid";
    this.transport = nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: settings.secure,
      requireTLS: !settings.secure,
      auth: { user: settings.user, pass: settings.password },
      tls: { minVersion: "TLSv1.2" },
      connectionTimeout: 15_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
      disableFileAccess: true,
      disableUrlAccess: true,
      ...overrides,
    });
  }

  async send(m: EmailMessage): Promise<string | null> {
    // The outbox sends each message once (Run 06). The Message-ID comes from the same key on
    // every attempt, so a repeat after an unclear failure is recognisable as the same message.
    const messageId = `<${createHash("sha256").update(m.idempotencyKey).digest("hex").slice(0, 32)}@${this.domain}>`;
    try {
      const info = await this.transport.sendMail({
        from: { name: displayName(m.fromName).slice(1, -1), address: this.settings.from },
        to: m.to,
        subject: m.subject.replace(/[\r\n]+/g, " ").slice(0, 300),
        text: m.text,
        html: m.html,
        messageId,
        ...(m.headers ? { headers: m.headers } : {}),
        ...(m.attachments?.length
          ? { attachments: m.attachments.map((a) => ({ filename: a.filename, content: Buffer.from(a.content, "base64"), contentType: a.contentType, cid: a.contentId })) }
          : {}),
      });
      return typeof info.messageId === "string" ? info.messageId : messageId;
    } catch (error) {
      throw smtpError(error);
    }
  }
}

/**
 * The failure as a short, safe line (no server text: it can quote the recipient's address).
 * SMTP 4xx replies are temporary; 5xx replies are final. Without a reply, network/TLS
 * failures retry, while authentication/configuration/envelope/message errors are final.
 */
export function smtpError(error: unknown): EmailSendError {
  const e = error as { code?: unknown; responseCode?: unknown };
  const code = typeof e?.code === "string" ? e.code : "error";
  const reply = typeof e?.responseCode === "number" ? e.responseCode : null;
  const label = `smtp ${code}${reply ? ` ${reply}` : ""}`;
  if (reply !== null) return new EmailSendError(label, reply >= 400 && reply < 500);
  if (PERMANENT_CODES.has(code)) return new EmailSendError(label, false);
  if (RETRYABLE_CODES.has(code)) return new EmailSendError(label, true);
  return new EmailSendError(label, true);
}

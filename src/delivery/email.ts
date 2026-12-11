import { createHash } from "node:crypto";
import * as nodemailer from "nodemailer";

/** Outgoing email: the buyer's emails, and the Brand's campaigns (Run 42). */
export interface EmailMessage {
  to: string;
  /** Display name, e.g. the Brand's name. The address is ALKAO_EMAIL_FROM. */
  fromName: string;
  subject: string;
  text: string;
  html: string;
  /** Stable key for every attempt of the same outbox message. */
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
  /** Resolves with the transport's message id. Throws EmailSendError. */
  send(message: EmailMessage): Promise<string | null>;
}

export interface SmtpConnectionOptions {
  host: string;
  port: number;
  /** true = implicit TLS (usually 465); false = STARTTLS, still required. */
  secure: boolean;
  user: string;
  password: string;
  fromAddress: string;
}

type SmtpMail = {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  messageId: string;
  headers?: Record<string, string>;
  attachments?: Array<{ filename: string; content: Buffer; contentType: string; cid: string }>;
};

type SendMail = (mail: SmtpMail) => Promise<{ messageId?: string | null }>;

const displayName = (name: string) =>
  `"${name.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/["\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 100)}"`;

const smtpRetryable = (error: unknown): boolean => {
  const e = error as { responseCode?: unknown; code?: unknown };
  if (typeof e.responseCode === "number") return e.responseCode >= 400 && e.responseCode < 500;
  if (e.code === "EAUTH" || e.code === "EENVELOPE" || e.code === "EMESSAGE") return false;
  return true;
};

/**
 * SMTP-only transport. No HTTP e-mail provider fallback exists.
 * TLS is mandatory: implicit TLS when secure=true, STARTTLS (requireTLS) otherwise.
 */
export class SmtpEmailSender implements EmailSender {
  private readonly sendMail: SendMail;

  constructor(
    private readonly options: SmtpConnectionOptions,
    sendMail?: SendMail,
  ) {
    if (sendMail) {
      this.sendMail = sendMail;
      return;
    }
    const transport = nodemailer.createTransport({
      host: options.host,
      port: options.port,
      secure: options.secure,
      requireTLS: !options.secure,
      auth: { user: options.user, pass: options.password },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    });
    this.sendMail = (mail) => transport.sendMail(mail);
  }

  async send(m: EmailMessage): Promise<string | null> {
    const domain = this.options.fromAddress.split("@").at(-1)?.replace(/[^A-Za-z0-9.-]/g, "") || "alkao.invalid";
    const messageId = `<alkao-${createHash("sha256").update(m.idempotencyKey).digest("hex")}@${domain}>`;
    try {
      const info = await this.sendMail({
        from: `${displayName(m.fromName)} <${this.options.fromAddress}>`,
        to: m.to,
        subject: m.subject.replace(/[\r\n]+/g, " ").slice(0, 300),
        text: m.text,
        html: m.html,
        messageId,
        headers: {
          ...(m.headers ?? {}),
          "X-ALKAO-Idempotency-Key": m.idempotencyKey,
        },
        ...(m.attachments?.length
          ? {
              attachments: m.attachments.map((a) => ({
                filename: a.filename,
                content: Buffer.from(a.content, "base64"),
                contentType: a.contentType,
                cid: a.contentId,
              })),
            }
          : {}),
      });
      return info.messageId ?? messageId;
    } catch (error) {
      const e = error as Error & { responseCode?: number; code?: string };
      let detail = e.message || "SMTP transport error";
      for (const secret of [this.options.user, this.options.password]) {
        if (secret) detail = detail.split(secret).join("[redacted]");
      }
      const code = [e.responseCode, e.code].filter((v) => v !== undefined && v !== "").join(" ");
      throw new EmailSendError(`smtp${code ? ` ${code}` : ""}: ${detail}`, smtpRetryable(error));
    }
  }
}

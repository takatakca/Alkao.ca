import { createHash } from "node:crypto";
import { createServer } from "node:net";
import { SMTPServer } from "smtp-server";
import { afterEach, describe, expect, it } from "vitest";
import { EmailSendError, SmtpEmailSender, smtpError, smtpSettingsFrom, type EmailMessage, type SmtpSettings } from "../../src/delivery/email.js";

/**
 * Run 114 (issue #122): e-mail over SMTP only. Every test talks to a local SMTP server on
 * 127.0.0.1: no real e-mail ever leaves.
 */
interface Received { from: string; to: string[]; raw: string; user: string | undefined }

const servers: SMTPServer[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise<void>((resolve) => s.close(() => resolve()))));
});

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
  });

/** A local SMTP server without TLS. `rcpt` can refuse a recipient with a given reply code. */
async function localServer(opts: { rcpt?: (to: string) => number | null; password?: string } = {}) {
  const received: Received[] = [];
  const server = new SMTPServer({
    secure: false,
    disabledCommands: ["STARTTLS"],
    allowInsecureAuth: true,
    logger: false,
    onAuth(auth, _session, cb) {
      if (auth.username === "billets@alkao.test" && auth.password === (opts.password ?? "test-only-smtp-password")) return cb(null, { user: auth.username });
      return cb(new Error("Invalid credentials"));
    },
    onRcptTo(address, _session, cb) {
      const code = opts.rcpt?.(address.address) ?? null;
      if (code) return cb(Object.assign(new Error(`refused ${address.address}`), { responseCode: code }));
      return cb();
    },
    onData(stream, session, cb) {
      const chunks: Buffer[] = [];
      stream.on("data", (c: Buffer) => chunks.push(c));
      stream.on("end", () => {
        received.push({
          from: session.envelope.mailFrom ? session.envelope.mailFrom.address : "",
          to: session.envelope.rcptTo.map((r) => r.address),
          raw: Buffer.concat(chunks).toString("utf8"),
          user: typeof session.user === "string" ? session.user : undefined,
        });
        cb();
      });
    },
  });
  const port = await freePort();
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", () => resolve()));
  servers.push(server);
  return { port, received };
}

const settings = (port: number, over: Partial<SmtpSettings> = {}): SmtpSettings => ({
  host: "127.0.0.1", port, secure: false, user: "billets@alkao.test", password: "test-only-smtp-password", from: "billets@alkao.test", ...over,
});
/** Only for the local test server, which has no certificate: production never passes these. */
const PLAIN = { requireTLS: false, ignoreTLS: true };

const message: EmailMessage = {
  to: "acheteur@example.com",
  fromName: 'FESTI-ICE "Québec"\r\nBcc: x@example.com',
  subject: "Vos billets\r\nBcc: y@example.com",
  text: "T",
  html: '<p>H</p><img src="cid:billet-1@alkao">',
  idempotencyKey: "order_tickets:k-1",
  headers: { "List-Unsubscribe": "<https://billets.alkao.test/desabonnement/m1>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  attachments: [{ filename: "billet-1.gif", content: "R0lGODlhAQABAAAAACw=", contentType: "image/gif", contentId: "billet-1@alkao" }],
};

async function failure(p: Promise<unknown>): Promise<EmailSendError> {
  try {
    await p;
  } catch (e) {
    return e as EmailSendError;
  }
  throw new Error("expected a failure");
}

describe("SMTP sender", () => {
  it("sends one message: safe From and Subject, headers, inline codes, a Message-ID from the key", async () => {
    const { port, received } = await localServer();
    const id = await new SmtpEmailSender(settings(port), PLAIN).send(message);
    const expectedId = `<${createHash("sha256").update("order_tickets:k-1").digest("hex").slice(0, 32)}@alkao.test>`;
    expect(id).toBe(expectedId);
    expect(received).toHaveLength(1);
    const m = received[0]!;
    expect(m.user).toBe("billets@alkao.test");
    expect(m.from).toBe("billets@alkao.test");
    expect(m.to).toEqual(["acheteur@example.com"]);
    expect(m.raw).toContain(`Message-ID: ${expectedId}`);
    const head = m.raw.split("\r\n\r\n")[0]!.replace(/\r\n[ \t]+/g, " "); // unfolded headers
    expect(head).toMatch(/^From: .* <billets@alkao\.test>$/m);
    expect(head).not.toMatch(/^Bcc:/im);
    expect(m.raw).toContain("Subject: Vos billets Bcc: y@example.com");
    expect(m.raw).not.toMatch(/^Bcc:/im); // no header injection through the name or the subject
    expect(m.raw).toContain("List-Unsubscribe: <https://billets.alkao.test/desabonnement/m1>");
    expect(m.raw).toContain("List-Unsubscribe-Post: List-Unsubscribe=One-Click");
    expect(m.raw).toContain("Content-ID: <billet-1@alkao>");
    expect(m.raw).toContain("Content-Disposition: inline; filename=billet-1.gif");
    expect(m.raw).toMatch(/Content-Type: multipart\/related/);
    expect(m.raw).toMatch(/Content-Type: image\/gif; name=billet-1\.gif/);
  });

  it("requires TLS by default: a server without STARTTLS gets nothing and fails permanently", async () => {
    const { port, received } = await localServer();
    const e = await failure(new SmtpEmailSender(settings(port)).send(message));
    expect(e).toBeInstanceOf(EmailSendError);
    expect(e.retryable).toBe(false);
    expect(e.message).toMatch(/^smtp ETLS/);
    expect(received).toHaveLength(0);
  });

  it("retries a temporary refusal and a closed port; stops on login and final recipient refusals", async () => {
    const tempo = await localServer({ rcpt: () => 451 });
    const t = await failure(new SmtpEmailSender(settings(tempo.port), PLAIN).send(message));
    expect(t).toMatchObject({ retryable: true });
    expect(t.message).toMatch(/^smtp \S+ 451$/);

    const final = await localServer({ rcpt: () => 550 });
    const f = await failure(new SmtpEmailSender(settings(final.port), PLAIN).send(message));
    expect(f).toMatchObject({ retryable: false });
    expect(f.message).toMatch(/^smtp \S+ 550$/);
    expect(f.message).not.toContain("acheteur@example.com"); // the server's text, which can quote the address, is not kept

    const login = await localServer({ password: "another-password" });
    expect(await failure(new SmtpEmailSender(settings(login.port), PLAIN).send(message))).toMatchObject({ retryable: false, message: expect.stringMatching(/^smtp EAUTH/) });

    const closed = await freePort();
    expect(await failure(new SmtpEmailSender(settings(closed), PLAIN).send(message))).toMatchObject({ retryable: true });
  });

  it("classifies errors without their text", () => {
    expect(smtpError(Object.assign(new Error("x"), { code: "EENVELOPE", responseCode: 553 }))).toMatchObject({ retryable: false, message: "smtp EENVELOPE 553" });
    expect(smtpError(Object.assign(new Error("x"), { code: "EENVELOPE" }))).toMatchObject({ retryable: false });
    expect(smtpError(Object.assign(new Error("x"), { code: "ETIMEDOUT" }))).toMatchObject({ retryable: true });
    expect(smtpError(Object.assign(new Error("535 bad"), { code: "EAUTH", responseCode: 535 }))).toMatchObject({ retryable: false, message: "smtp EAUTH 535" });
    expect(smtpError(Object.assign(new Error("no STARTTLS"), { code: "ETLS", responseCode: 500 }))).toMatchObject({ retryable: false });
    expect(smtpError(Object.assign(new Error("auth config"), { code: "ECONFIG" }))).toMatchObject({ retryable: false, message: "smtp ECONFIG" });
    expect(smtpError(new Error("unexpected"))).toMatchObject({ retryable: true, message: "smtp error" });
  });

  it("reads its settings: STARTTLS on 587 by default, nothing while one is missing", () => {
    const env = { SMTP_HOST: "smtp.example.com", SMTP_USER: "u", SMTP_PASSWORD: "p", ALKAO_EMAIL_FROM: "billets@example.com" };
    expect(smtpSettingsFrom(env)).toEqual({ host: "smtp.example.com", port: 587, secure: false, user: "u", password: "p", from: "billets@example.com" });
    expect(smtpSettingsFrom({ ...env, SMTP_PORT: "465", SMTP_SECURE: "true" })).toMatchObject({ port: 465, secure: true });
    expect(smtpSettingsFrom({ ...env, SMTP_PASSWORD: undefined })).toBeNull();
    expect(smtpSettingsFrom({ ...env, SMTP_PORT: "0" })).toBeNull();
    expect(smtpSettingsFrom({ ...env, SMTP_SECURE: "yes" })).toBeNull();
    expect(smtpSettingsFrom({ ...env, ALKAO_EMAIL_FROM: "not-an-address" })).toBeNull();
  });
});

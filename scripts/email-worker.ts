import { z } from "zod";
import { createPool } from "../src/db/pool.js";
import { SmtpEmailSender } from "../src/delivery/email.js";
import { startEmailWorker } from "../src/delivery/worker.js";
import { deliverCampaignSms, TwilioSmsSender } from "../src/delivery/sms.js";
import { loadConfig } from "../src/config.js";

const smtpSecure = z.enum(["true", "false", "1", "0"]).transform((v) => v === "true" || v === "1");

// Sends the buyers' ticket emails. Refuses to start unless every SMTP setting is present.
const env = z
  .object({
    DATABASE_URL: z.string().min(1),
    SMTP_HOST: z.string().min(1),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535),
    SMTP_SECURE: smtpSecure,
    SMTP_USER: z.string().min(1),
    SMTP_PASSWORD: z.string().min(1),
    ALKAO_EMAIL_FROM: z.email(),
    ALKAO_PUBLIC_URL: z.url({ protocol: /^https$/ }),
    ALKAO_CREDENTIAL_MASTER_SECRET: z.string().min(32),
    ALKAO_EMAIL_MAX_AGE_HOURS: z.coerce.number().int().min(1).max(720).default(72),
    ALKAO_EMAIL_INTERVAL_SECONDS: z.coerce.number().int().min(5).max(3600).default(30),
    ALKAO_CAMPAIGN_EMAILS_PER_HOUR: z.coerce.number().int().min(1).max(100_000).default(300),
  })
  .parse(process.env);

const db = createPool(env.DATABASE_URL, 2);
const stop = startEmailWorker(
  db,
  {
    sender: new SmtpEmailSender({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      user: env.SMTP_USER,
      password: env.SMTP_PASSWORD,
      fromAddress: env.ALKAO_EMAIL_FROM,
    }),
    publicUrl: env.ALKAO_PUBLIC_URL,
    credentialMasterSecret: env.ALKAO_CREDENTIAL_MASTER_SECRET,
    maxAgeHours: env.ALKAO_EMAIL_MAX_AGE_HOURS,
    campaignEmailsPerHour: env.ALKAO_CAMPAIGN_EMAILS_PER_HOUR,
    transferInvitesEnabled: loadConfig().transferApiEnabled,
  },
  env.ALKAO_EMAIL_INTERVAL_SECONDS * 1000,
);
console.log(`alkao email worker running every ${env.ALKAO_EMAIL_INTERVAL_SECONDS}s (SMTP TLS)`);
const twilio = loadConfig().twilio;
let smsBusy = false;
const smsTimer = twilio
  ? setInterval(() => {
      if (smsBusy) return;
      smsBusy = true;
      deliverCampaignSms(db, { sender: new TwilioSmsSender(twilio.accountSid, twilio.authToken, twilio.sender) })
        .then((r) => { if (r.sent + r.skipped + r.retried + r.failed > 0) console.log(`alkao sms: ${JSON.stringify(r)}`); })
        .catch((error) => console.log(`alkao sms: ${(error as Error).message}`))
        .finally(() => { smsBusy = false; });
    }, env.ALKAO_EMAIL_INTERVAL_SECONDS * 1000)
  : null;
if (twilio) console.log("alkao sms: campaign texts on (Twilio)");
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    stop();
    if (smsTimer) clearInterval(smsTimer);
    void db.end().then(() => process.exit(0));
  });
}

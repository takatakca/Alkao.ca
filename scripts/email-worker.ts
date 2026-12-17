import { z } from "zod";
import { createPool } from "../src/db/pool.js";
import { SmtpEmailSender, SmtpEnvSchema, smtpSettingsFrom } from "../src/delivery/email.js";
import { startEmailWorker } from "../src/delivery/worker.js";
import { deliverCampaignSms, TwilioSmsSender } from "../src/delivery/sms.js";
import { loadConfig } from "../src/config.js";

// Sends the buyers' ticket emails over SMTP (Run 114). Refuses to start unless every setting
// is present.
const env = SmtpEnvSchema.extend(
  {
    DATABASE_URL: z.string().min(1),
    ALKAO_PUBLIC_URL: z.url({ protocol: /^https$/ }),
    ALKAO_CREDENTIAL_MASTER_SECRET: z.string().min(32),
    ALKAO_EMAIL_MAX_AGE_HOURS: z.coerce.number().int().min(1).max(720).default(72),
    ALKAO_EMAIL_INTERVAL_SECONDS: z.coerce.number().int().min(5).max(3600).default(30),
    ALKAO_CAMPAIGN_EMAILS_PER_HOUR: z.coerce.number().int().min(1).max(100_000).default(300),
  },
).parse(process.env);

const config = loadConfig();
const db = createPool(env.DATABASE_URL, 2);
const stop = startEmailWorker(
  db,
  {
    sender: new SmtpEmailSender(smtpSettingsFrom(process.env)!),
    publicUrl: env.ALKAO_PUBLIC_URL,
    credentialMasterSecret: env.ALKAO_CREDENTIAL_MASTER_SECRET,
    maxAgeHours: env.ALKAO_EMAIL_MAX_AGE_HOURS,
    campaignEmailsPerHour: env.ALKAO_CAMPAIGN_EMAILS_PER_HOUR,
    // The API and this worker must both opt in; default-off in loadConfig.
    transferInvitesEnabled: config.transferApiEnabled,
    newsletterConfirmationsEnabled: config.newsletterConfirmationsEnabled,
  },
  env.ALKAO_EMAIL_INTERVAL_SECONDS * 1000,
);
console.log(`alkao email worker running every ${env.ALKAO_EMAIL_INTERVAL_SECONDS}s`);
// Run 46: campaign texts too, when Twilio is configured.
const twilio = config.twilio;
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

import { z } from "zod";
import { loadConfig } from "../src/config.js";
import { createPool } from "../src/db/pool.js";
import { SmtpEmailSender, smtpSettingsFrom } from "../src/delivery/email.js";
import { runBackgroundOnce } from "../src/ops/cron.js";
import { PaymentsService } from "../src/payments/service.js";
import { StripeGateway } from "../src/payments/stripe-gateway.js";
import { TwilioSmsSender } from "../src/delivery/sms.js";

// Run 39: one pass of every background worker, then exit. For cPanel cron, every minute:
//   cd ~/alkao/current && node --env-file=.env --import tsx scripts/cron.ts
// Hosts that keep processes running use worker:sweeper, worker:email and worker:cancellations instead.
const config = loadConfig();
const email = z
  .object({
    ALKAO_EMAIL_MAX_AGE_HOURS: z.coerce.number().int().min(1).max(720).default(72),
    ALKAO_CAMPAIGN_EMAILS_PER_HOUR: z.coerce.number().int().min(1).max(100_000).default(300),
  })
  .safeParse(process.env);

// Run 114: e-mail over SMTP only; without every SMTP_* setting, e-mails wait in the queue.
const smtp = smtpSettingsFrom(process.env);

const db = createPool(config.databaseUrl, 3);
try {
  const result = await runBackgroundOnce(db, {
    email: email.success && smtp && config.publicUrl && config.credentialMasterSecret
      ? {
          sender: new SmtpEmailSender(smtp),
          publicUrl: config.publicUrl,
          credentialMasterSecret: config.credentialMasterSecret,
          maxAgeHours: email.data.ALKAO_EMAIL_MAX_AGE_HOURS,
          campaignEmailsPerHour: email.data.ALKAO_CAMPAIGN_EMAILS_PER_HOUR,
          transferInvitesEnabled: config.transferApiEnabled,
          newsletterConfirmationsEnabled: config.newsletterConfirmationsEnabled,
        }
      : null,
    sms: config.twilio ? { sender: new TwilioSmsSender(config.twilio.accountSid, config.twilio.authToken, config.twilio.sender) } : null,
    // Reserved FIFO offers remain owner-gated and OFF unless explicitly enabled after SMTP approval.
    waitlistOffersEnabled: config.waitlistOffersEnabled,
    payments: config.stripe
      ? new PaymentsService({
          db,
          gateway: StripeGateway.fromSecretKey(config.stripe.secretKey, config.stripe.webhookSecret),
          now: () => new Date(),
          onboarding: config.onboarding,
        })
      : null,
  });
  // One line per run, counts only, so the cron log stays short and holds no buyer data.
  console.log(`alkao cron ${new Date().toISOString()} ${result.ran ? JSON.stringify(result) : "skipped: another run is still working"}`);
} catch (error) {
  console.error(`alkao cron failed: ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  await db.end();
}

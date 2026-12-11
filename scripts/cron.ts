import { z } from "zod";
import { loadConfig } from "../src/config.js";
import { createPool } from "../src/db/pool.js";
import { SmtpEmailSender } from "../src/delivery/email.js";
import { runBackgroundOnce } from "../src/ops/cron.js";
import { PaymentsService } from "../src/payments/service.js";
import { StripeGateway } from "../src/payments/stripe-gateway.js";
import { TwilioSmsSender } from "../src/delivery/sms.js";

const smtpSecure = z.enum(["true", "false", "1", "0"]).transform((v) => v === "true" || v === "1");

const config = loadConfig();
const email = z
  .object({
    SMTP_HOST: z.string().min(1),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535),
    SMTP_SECURE: smtpSecure,
    SMTP_USER: z.string().min(1),
    SMTP_PASSWORD: z.string().min(1),
    ALKAO_EMAIL_FROM: z.email(),
    ALKAO_EMAIL_MAX_AGE_HOURS: z.coerce.number().int().min(1).max(720).default(72),
    ALKAO_CAMPAIGN_EMAILS_PER_HOUR: z.coerce.number().int().min(1).max(100_000).default(300),
  })
  .safeParse(process.env);

const db = createPool(config.databaseUrl, 3);
try {
  const result = await runBackgroundOnce(db, {
    email: email.success && config.publicUrl && config.credentialMasterSecret
      ? {
          sender: new SmtpEmailSender({
            host: email.data.SMTP_HOST,
            port: email.data.SMTP_PORT,
            secure: email.data.SMTP_SECURE,
            user: email.data.SMTP_USER,
            password: email.data.SMTP_PASSWORD,
            fromAddress: email.data.ALKAO_EMAIL_FROM,
          }),
          publicUrl: config.publicUrl,
          credentialMasterSecret: config.credentialMasterSecret,
          maxAgeHours: email.data.ALKAO_EMAIL_MAX_AGE_HOURS,
          campaignEmailsPerHour: email.data.ALKAO_CAMPAIGN_EMAILS_PER_HOUR,
          transferInvitesEnabled: config.transferApiEnabled,
        }
      : null,
    sms: config.twilio ? { sender: new TwilioSmsSender(config.twilio.accountSid, config.twilio.authToken, config.twilio.sender) } : null,
    payments: config.stripe
      ? new PaymentsService({
          db,
          gateway: StripeGateway.fromSecretKey(config.stripe.secretKey, config.stripe.webhookSecret),
          now: () => new Date(),
          onboarding: config.onboarding,
        })
      : null,
  });
  console.log(`alkao cron ${new Date().toISOString()} ${result.ran ? JSON.stringify(result) : "skipped: another run is still working"}`);
} catch (error) {
  console.error(`alkao cron failed: ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  await db.end();
}

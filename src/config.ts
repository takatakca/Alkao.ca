import { z } from "zod";

/** Run 62: a release id worth showing (a commit, a tag), or null: anything else is left out. */
export const buildId = (raw: string | undefined | null): string | null => {
  const v = raw?.trim();
  return v && /^[A-Za-z0-9._-]{1,64}$/.test(v) ? v : null;
};

const boolFlag = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((v) => v === "true" || v === "1");

export const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  /** Deployment switch. Off by default: merging or deploying ALKAO activates nothing. */
  ALKAO_OPERATIONAL_API_ENABLED: boolFlag,
  /** Run 80: public buyer/recipient transfer APIs. Off even when Ticketing is enabled. */
  ALKAO_TRANSFER_API_ENABLED: boolFlag,
  /** Owner-only switch for reserved FIFO waitlist offers. Off by default until SMTP and LIVE are approved. */
  ALKAO_WAITLIST_OFFERS_ENABLED: boolFlag,
  /** Run 148: newsletter confirmation delivery stays off until an explicit legal/operator release. */
  ALKAO_NEWSLETTER_CONFIRMATIONS_ENABLED: boolFlag,
  /** TAKATAK control-contract HMAC keys: "kid1:secret1,kid2:secret2" (rotation by key id). */
  ALKAO_CONTROL_KEYS: z.string().optional(),
  /** Supabase Auth: JWKS URL (asymmetric signing keys) or legacy HS256 JWT secret. */
  SUPABASE_JWKS_URL: z.url({ protocol: /^https$/ }).optional(),
  SUPABASE_JWT_SECRET: z.string().min(32).optional(),
  SUPABASE_JWT_ISSUER: z.url({ protocol: /^https$/ }).optional(),
  /** Stripe Connect platform key and the Connect webhook endpoint secret (Run 02). */
  STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_(test|live)_/).optional(),
  STRIPE_WEBHOOK_SECRET: z.string().regex(/^whsec_/).optional(),
  ALKAO_STRIPE_ONBOARDING_REFRESH_URL: z.url({ protocol: /^https$/ }).optional(),
  ALKAO_STRIPE_ONBOARDING_RETURN_URL: z.url({ protocol: /^https$/ }).optional(),
  /** Secret from which each Client's Ed25519 credential keys are derived (Run 03). Never stored. */
  ALKAO_CREDENTIAL_MASTER_SECRET: z.string().min(32).optional(),
  /** Supabase project URL and public anon key, for the Operations app's sign-in (public values). */
  SUPABASE_URL: z.url().optional(),
  SUPABASE_ANON_KEY: z.string().min(20).optional(),
  /** Origins allowed to embed /ops in an iframe (e.g. the TAKATAK dashboard), comma-separated. */
  ALKAO_OPS_FRAME_ANCESTORS: z.string().optional(),
  /** Public HTTPS URL of this deployment: hosted shop return URLs and ticket links (Run 06/08). */
  ALKAO_PUBLIC_URL: z.url({ protocol: /^https$/ }).optional(),
  /** White-label deployments may redirect only the root homepage to another HTTPS URL. */
  ALKAO_HOME_URL: z.url({ protocol: /^https$/ }).optional(),
  /** Reverse proxies in front of ALKAO (load balancer = 1, CDN + load balancer = 2, none = 0). */
  ALKAO_TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
  ALKAO_HOLD_TTL_SECONDS: z.coerce.number().int().min(60).max(1800).default(600),
  ALKAO_PUBLIC_HOLDS_PER_MINUTE: z.coerce.number().int().min(1).max(1000).default(20),
  /** Bearer token for GET /metrics (Run 24). Without it, /metrics does not exist. */
  ALKAO_METRICS_TOKEN: z.string().min(32).optional(),
  /** Run 46: text-message campaigns through Twilio (a Messaging Service, or one sending number). */
  TWILIO_ACCOUNT_SID: z.string().regex(/^AC[0-9a-f]{32}$/).optional(),
  TWILIO_AUTH_TOKEN: z.string().min(32).optional(),
  TWILIO_MESSAGING_SERVICE_SID: z.string().regex(/^MG[0-9a-f]{32}$/).optional(),
  TWILIO_FROM_NUMBER: z.string().regex(/^\+[1-9][0-9]{7,14}$/).optional(),
  /** Run 92: the writing assistant in /ops (Claude, paid per use). Off by default, and off without a key. */
  ALKAO_ASSISTANT_ENABLED: boolFlag,
  ANTHROPIC_API_KEY: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^sk-ant-[A-Za-z0-9_-]{20,}$/).optional()),
  ALKAO_ASSISTANT_MODEL: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^claude-[a-z0-9-]{2,60}$/).default("claude-opus-5-5")),
  ALKAO_ASSISTANT_DAILY_LIMIT: z.coerce.number().int().min(1).max(1000).default(30),
  /** Run 62: the release's commit, shown by /health (the Docker image sets it from SOURCE_COMMIT). */
  ALKAO_BUILD_ID: z.string().optional().transform((v) => buildId(v)),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  NODE_ENV: z.string().optional(),
}).superRefine((env, ctx) => {
  if ((env.SUPABASE_JWKS_URL || env.SUPABASE_JWT_SECRET) && !env.SUPABASE_JWT_ISSUER) {
    ctx.addIssue({ code: "custom", path: ["SUPABASE_JWT_ISSUER"], message: "SUPABASE_JWT_ISSUER is required when Supabase JWT verification is configured" });
  }
  if (env.SUPABASE_JWT_ISSUER) {
    const issuer = new URL(env.SUPABASE_JWT_ISSUER);
    if (issuer.username || issuer.password || issuer.search || issuer.hash) {
      ctx.addIssue({ code: "custom", path: ["SUPABASE_JWT_ISSUER"], message: "SUPABASE_JWT_ISSUER must not contain credentials, query or fragment" });
    }
  }
  if (env.SUPABASE_JWKS_URL && env.SUPABASE_JWT_ISSUER) {
    const jwks = new URL(env.SUPABASE_JWKS_URL);
    const issuer = new URL(env.SUPABASE_JWT_ISSUER);
    if (jwks.username || jwks.password || jwks.hash || jwks.origin !== issuer.origin) {
      ctx.addIssue({ code: "custom", path: ["SUPABASE_JWKS_URL"], message: "SUPABASE_JWKS_URL must use the issuer HTTPS origin without credentials or fragment" });
    }
  }
});

export interface Config {
  databaseUrl: string;
  operationalApiEnabled: boolean;
  transferApiEnabled: boolean;
  waitlistOffersEnabled: boolean;
  newsletterConfirmationsEnabled: boolean;
  controlKeys: Map<string, string>;
  jwt: { jwksUrl?: string; secret?: string; issuer?: string };
  holdTtlSeconds: number;
  publicHoldsPerMinute: number;
  /** `mode` (Run 32): from the key itself, so staff and buyers can be told when nothing is real. */
  stripe: { secretKey: string; webhookSecret: string; mode: "test" | "live" } | null;
  onboarding: { refreshUrl: string; returnUrl: string } | null;
  credentialMasterSecret: string | null;
  opsUi: { supabaseUrl: string | null; supabaseAnonKey: string | null; frameAncestors: string[] };
  publicUrl: string | null;
  homeUrl: string | null;
  trustedProxyHops: number;
  metricsToken: string | null;
  /** Run 46: null until the account, its token and a sender are all set. */
  twilio: { accountSid: string; authToken: string; sender: { messagingServiceSid: string } | { from: string } } | null;
  /** Run 92: null unless ALKAO_ASSISTANT_ENABLED and a key are both set. */
  assistant: { apiKey: string; model: string; dailyLimit: number } | null;
  buildId: string | null;
  port: number;
}

/** Run 32: `sk_test_…` and `rk_test_…` keys are Stripe test mode; the schema allows only test or live keys. */
export const stripeKeyMode = (key: string): "test" | "live" => (/^(sk|rk)_test_/.test(key) ? "test" : "live");

export function parseControlKeys(raw: string | undefined): Map<string, string> {
  const keys = new Map<string, string>();
  for (const part of (raw ?? "").split(",").map((s) => s.trim()).filter(Boolean)) {
    const i = part.indexOf(":");
    const kid = part.slice(0, i);
    const secret = part.slice(i + 1);
    if (i < 1 || !/^[A-Za-z0-9_.-]{1,64}$/.test(kid) || secret.length < 32) {
      throw new Error("ALKAO_CONTROL_KEYS must be 'kid:secret' pairs with secrets of at least 32 characters");
    }
    keys.set(kid, secret);
  }
  return keys;
}

/** The accepted ALKAO_OPS_FRAME_ANCESTORS origins; http://localhost for development only. */
export function frameAncestorOrigins(raw: string | undefined, nodeEnv: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(s) || (nodeEnv !== "production" && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(s)));
}

/**
 * Run 102: what the operator set, as the server reads it. Spaces around a value are dropped
 * (a pasted key often carries one), and a setting left empty counts as not set: a host such
 * as Coolify keeps a cleared variable as "", and the server must still start.
 */
export function settingsOf(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(env)) {
    const v = typeof value === "string" ? value.trim() : value;
    if (v !== undefined && v !== "") out[name] = v;
  }
  return out;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = EnvSchema.safeParse(settingsOf(env));
  // Run 102: the names of the settings to fix, never their values.
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "?")))];
    throw new Error(`ALKAO cannot start: fix ${names.join(", ")} (see npm run check:golive)`);
  }
  const e = parsed.data;
  return {
    databaseUrl: e.DATABASE_URL,
    operationalApiEnabled: e.ALKAO_OPERATIONAL_API_ENABLED,
    transferApiEnabled: e.ALKAO_TRANSFER_API_ENABLED,
    waitlistOffersEnabled: e.ALKAO_WAITLIST_OFFERS_ENABLED,
    newsletterConfirmationsEnabled: e.ALKAO_NEWSLETTER_CONFIRMATIONS_ENABLED,
    controlKeys: parseControlKeys(e.ALKAO_CONTROL_KEYS),
    jwt: {
      ...(e.SUPABASE_JWKS_URL ? { jwksUrl: e.SUPABASE_JWKS_URL } : {}),
      ...(e.SUPABASE_JWT_SECRET ? { secret: e.SUPABASE_JWT_SECRET } : {}),
      ...(e.SUPABASE_JWT_ISSUER ? { issuer: e.SUPABASE_JWT_ISSUER } : {}),
    },
    holdTtlSeconds: e.ALKAO_HOLD_TTL_SECONDS,
    publicHoldsPerMinute: e.ALKAO_PUBLIC_HOLDS_PER_MINUTE,
    stripe: e.STRIPE_SECRET_KEY && e.STRIPE_WEBHOOK_SECRET
      ? { secretKey: e.STRIPE_SECRET_KEY, webhookSecret: e.STRIPE_WEBHOOK_SECRET, mode: stripeKeyMode(e.STRIPE_SECRET_KEY) }
      : null,
    onboarding:
      e.ALKAO_STRIPE_ONBOARDING_REFRESH_URL && e.ALKAO_STRIPE_ONBOARDING_RETURN_URL
        ? { refreshUrl: e.ALKAO_STRIPE_ONBOARDING_REFRESH_URL, returnUrl: e.ALKAO_STRIPE_ONBOARDING_RETURN_URL }
        : null,
    credentialMasterSecret: e.ALKAO_CREDENTIAL_MASTER_SECRET ?? null,
    opsUi: {
      supabaseUrl: e.SUPABASE_URL ?? null,
      supabaseAnonKey: e.SUPABASE_ANON_KEY ?? null,
      frameAncestors: frameAncestorOrigins(e.ALKAO_OPS_FRAME_ANCESTORS, e.NODE_ENV),
    },
    publicUrl: e.ALKAO_PUBLIC_URL ?? null,
    homeUrl: e.ALKAO_HOME_URL ?? null,
    trustedProxyHops: e.ALKAO_TRUSTED_PROXY_HOPS,
    metricsToken: e.ALKAO_METRICS_TOKEN ?? null,
    twilio: e.TWILIO_ACCOUNT_SID && e.TWILIO_AUTH_TOKEN && (e.TWILIO_MESSAGING_SERVICE_SID || e.TWILIO_FROM_NUMBER)
      ? {
          accountSid: e.TWILIO_ACCOUNT_SID, authToken: e.TWILIO_AUTH_TOKEN,
          sender: e.TWILIO_MESSAGING_SERVICE_SID ? { messagingServiceSid: e.TWILIO_MESSAGING_SERVICE_SID } : { from: e.TWILIO_FROM_NUMBER! },
        }
      : null,
    assistant: e.ALKAO_ASSISTANT_ENABLED && e.ANTHROPIC_API_KEY
      ? { apiKey: e.ANTHROPIC_API_KEY, model: e.ALKAO_ASSISTANT_MODEL, dailyLimit: e.ALKAO_ASSISTANT_DAILY_LIMIT }
      : null,
    buildId: e.ALKAO_BUILD_ID,
    port: e.PORT,
  };
}

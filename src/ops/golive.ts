import { EnvSchema, frameAncestorOrigins, parseControlKeys, settingsOf, stripeKeyMode } from "../config.js";
import { listMigrations } from "../db/migrate.js";
import { readinessReason } from "../db/availability.js";
import { smtpSettingsFrom } from "../delivery/email.js";
import type { Db, Tx } from "../db/pool.js";

/**
 * Run 38: the go-live check (`npm run check:golive`). It reads, never writes: the settings
 * of this deployment, its database (migrations, RLS, grants, setup, background workers) and,
 * given its URL, the running service as a buyer or Stripe would reach it.
 *
 * Messages are in French, for whoever turns ALKAO on. They never contain a secret: only
 * whether it is set, and the public values (origins, sender address, key ids).
 */
export type CheckStatus = "ok" | "warn" | "fail";
export interface Check {
  area: string;
  status: CheckStatus;
  message: string;
  fix?: string;
}

const ok = (area: string, message: string): Check => ({ area, status: "ok", message });
const warn = (area: string, message: string, fix?: string): Check => ({ area, status: "warn", message, ...(fix ? { fix } : {}) });
const fail = (area: string, message: string, fix?: string): Check => ({ area, status: "fail", message, ...(fix ? { fix } : {}) });

/** A secret that looks like a placeholder or has almost no variety. */
export function weakSecret(value: string): boolean {
  return new Set(value).size < 10 || /change.?me|example|replace|placeholder|secret123|password/i.test(value);
}

const ISSUE_TEXT: Record<string, string> = {
  invalid_type: "manquante ou du mauvais type",
  too_small: "trop courte ou trop petite",
  too_big: "trop longue ou trop grande",
  invalid_format: "format invalide",
  invalid_value: "valeur non permise",
};

// ── Settings ────────────────────────────────────────────────────────────────
export function checkEnvironment(env: NodeJS.ProcessEnv): Check[] {
  const out: Check[] = [];
  const has = (k: string) => Boolean(env[k]?.trim());
  const area = {
    config: "Configuration", db: "Base de données", switch: "Mise en service", control: "Contrat de contrôle TAKATAK",
    auth: "Connexion du personnel", stripe: "Paiements Stripe", qr: "Codes QR et liens", email: "Courriels",
    monitoring: "Surveillance", embed: "Intégration au tableau de bord TAKATAK", sms: "Textos (SMS)",
  };

  // Run 102: a setting left empty counts as not set (the server starts without it).
  for (const [name, value] of Object.entries(env)) {
    if (typeof value === "string" && value.trim() === "" && name in EnvSchema.shape) {
      out.push(warn(area.config, `${name} est vide : ALKAO l'ignore`, `Donnez une valeur à ${name}, ou supprimez la variable pour garder la configuration lisible.`));
    }
  }
  // The server refuses to start on any of these: report them all, never the values.
  const parsed = EnvSchema.safeParse(settingsOf(env));
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const name = String(issue.path[0] ?? "?");
      if (!env[name]?.trim()) continue; // a missing required setting is reported below
      out.push(fail(area.config, `${name} : ${ISSUE_TEXT[issue.code] ?? "valeur refusée"}`, `Corrigez ${name} : le serveur refuse de démarrer tant qu'elle est invalide.`));
    }
  }

  out.push(has("DATABASE_URL") ? ok(area.db, "DATABASE_URL est définie") : fail(area.db, "DATABASE_URL manque", "L'adresse de la base dédiée à ALKAO (jamais celle de TAKATAK ou de FESTI-ICE)."));
  out.push(env.NODE_ENV === "production"
    ? ok(area.config, "NODE_ENV=production")
    : warn(area.config, "NODE_ENV n'est pas « production »", "NODE_ENV=production en ligne : /ops n'accepte alors aucune origine http://localhost."));

  out.push(/^(true|1)$/.test(env.ALKAO_OPERATIONAL_API_ENABLED ?? "")
    ? ok(area.switch, "API activée : les Brands dont la billetterie est active peuvent vendre")
    : warn(area.switch, "API désactivée (par défaut) : aucune vente, et /ops refuse tout", "Dernière étape, quand tout le reste est prêt : ALKAO_OPERATIONAL_API_ENABLED=true."));

  try {
    const keys = parseControlKeys(env.ALKAO_CONTROL_KEYS);
    if (keys.size === 0) out.push(fail(area.control, "ALKAO_CONTROL_KEYS manque : impossible de configurer les Clients", "Une paire kid:secret (secret de 32 caractères ou plus), aussi donnée à npm run control:apply."));
    else if ([...keys.values()].some(weakSecret)) out.push(fail(area.control, "Un secret de ALKAO_CONTROL_KEYS ressemble à un exemple", "Générez-le : openssl rand -base64 48."));
    else out.push(ok(area.control, `${keys.size} clé(s) : ${[...keys.keys()].join(", ")}`));
  } catch {
    out.push(fail(area.control, "ALKAO_CONTROL_KEYS est mal formée", "Des paires kid:secret séparées par des virgules, secrets de 32 caractères ou plus."));
  }

  out.push(has("SUPABASE_JWKS_URL") || has("SUPABASE_JWT_SECRET")
    ? ok(area.auth, "Vérification des jetons Supabase configurée")
    : fail(area.auth, "Ni SUPABASE_JWKS_URL ni SUPABASE_JWT_SECRET : personne ne peut se connecter", "Le même projet Supabase que TAKATAK, pour que le personnel garde son compte."));
  out.push(has("SUPABASE_URL") && has("SUPABASE_ANON_KEY")
    ? ok(area.auth, "Écran de connexion de /ops configuré")
    : fail(area.auth, "SUPABASE_URL ou SUPABASE_ANON_KEY manque : /ops ne peut pas afficher la connexion"));

  if (has("STRIPE_SECRET_KEY") && has("STRIPE_WEBHOOK_SECRET")) {
    out.push(stripeKeyMode(env.STRIPE_SECRET_KEY!.trim()) === "test"
      ? warn(area.stripe, "Clé de TEST : aucun vrai paiement, le bandeau « Mode test » est affiché", "Avant la première vraie vente : la clé sk_live_ et le secret du webhook live.")
      : ok(area.stripe, "Clé LIVE : les paiements sont réels"));
  } else if (has("STRIPE_SECRET_KEY") || has("STRIPE_WEBHOOK_SECRET")) {
    out.push(fail(area.stripe, "Il faut STRIPE_SECRET_KEY et STRIPE_WEBHOOK_SECRET ensemble : les paiements restent coupés"));
  } else {
    out.push(fail(area.stripe, "Paiements non configurés : seules les commandes gratuites passent", "STRIPE_SECRET_KEY et le secret du webhook Connect https://…/v1/webhooks/stripe."));
  }
  out.push(has("ALKAO_STRIPE_ONBOARDING_REFRESH_URL") && has("ALKAO_STRIPE_ONBOARDING_RETURN_URL")
    ? ok(area.stripe, "Adresses de connexion Stripe des Clients définies")
    : fail(area.stripe, "ALKAO_STRIPE_ONBOARDING_REFRESH_URL ou _RETURN_URL manque : un Client ne peut pas connecter son compte Stripe"));

  if (!has("ALKAO_CREDENTIAL_MASTER_SECRET")) out.push(fail(area.qr, "ALKAO_CREDENTIAL_MASTER_SECRET manque : ni codes QR ni liens personnels", "Générez-le : openssl rand -base64 48."));
  else if (weakSecret(env.ALKAO_CREDENTIAL_MASTER_SECRET!)) out.push(fail(area.qr, "ALKAO_CREDENTIAL_MASTER_SECRET ressemble à un exemple", "Générez-le : openssl rand -base64 48, avant la première vente."));
  else out.push(ok(area.qr, "Secret des codes QR défini. Ne le changez jamais après le lancement : tous les codes QR cesseraient de fonctionner"));
  const publicUrl = EnvSchema.shape.ALKAO_PUBLIC_URL.safeParse(env.ALKAO_PUBLIC_URL).data;
  out.push(publicUrl
    ? ok(area.qr, `Adresse publique : ${new URL(publicUrl).origin}`)
    : fail(area.qr, "ALKAO_PUBLIC_URL manque ou n'est pas en https:// : liens des courriels et retour de paiement impossibles"));

  // Run 114: e-mail over SMTP only (owner's directive, issue #122). TLS is always required.
  const smtp = smtpSettingsFrom(env as NodeJS.ProcessEnv);
  const smtpNames = ["SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "ALKAO_EMAIL_FROM"];
  if (smtp) {
    out.push(ok(area.email, `Courriels par SMTP : ${smtp.host}:${smtp.port}, ${smtp.secure ? "TLS dès la connexion" : "STARTTLS obligatoire"}, expéditeur ${smtp.from}`));
  } else {
    const missing = smtpNames.filter((n) => !has(n));
    out.push(warn(area.email, missing.length ? `${missing.join(", ")} manque ici` : "Un réglage SMTP n'est pas valide (SMTP_PORT, SMTP_SECURE ou ALKAO_EMAIL_FROM)",
      "À définir là où tourne npm run worker:email ou npm run cron : sans eux, aucun courriel de billets n'est envoyé."));
  }
  if (has("RESEND_API_KEY") || has("RESEND_WEBHOOK_SECRET")) {
    out.push(warn(area.email, "RESEND_API_KEY ou RESEND_WEBHOOK_SECRET est encore défini : ALKAO ne s'en sert plus (SMTP seulement)", "Supprimez ces réglages du serveur."));
  }
  // npm run cron reads the e-mail settings together: one bad value there and no e-mail leaves.
  const pace = Number(env.ALKAO_CAMPAIGN_EMAILS_PER_HOUR?.trim() || 300);
  if (!Number.isInteger(pace) || pace < 1 || pace > 100_000) {
    out.push(fail(area.email, "ALKAO_CAMPAIGN_EMAILS_PER_HOUR n'est pas un nombre entier de 1 à 100000 : npm run cron n'envoie alors aucun courriel, billets compris",
      "Retirez-la (300 par heure) ou donnez-lui un nombre entier."));
  } else if (smtp) {
    out.push(ok(area.email, `Campagnes : au plus ${pace} courriels par heure (ALKAO_CAMPAIGN_EMAILS_PER_HOUR)`));
  }

  if (!has("ALKAO_METRICS_TOKEN")) out.push(warn(area.monitoring, "ALKAO_METRICS_TOKEN manque : GET /metrics est coupé, donc aucune alerte", "Un jeton de 32 caractères ou plus, et les alertes de docs/ALKAO_RUNBOOK.md."));
  else if (weakSecret(env.ALKAO_METRICS_TOKEN!)) out.push(fail(area.monitoring, "ALKAO_METRICS_TOKEN ressemble à un exemple", "Générez-le : openssl rand -base64 48."));
  else out.push(ok(area.monitoring, "GET /metrics protégé par jeton"));

  // Run 46: texts are optional; half a Twilio setup is a mistake.
  const twilio = ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN"].filter(has);
  const twilioSender = has("TWILIO_MESSAGING_SERVICE_SID") ? `Messaging Service …${env.TWILIO_MESSAGING_SERVICE_SID!.trim().slice(-4)}`
    : has("TWILIO_FROM_NUMBER") ? `numéro ${env.TWILIO_FROM_NUMBER!.trim()}` : null;
  if (twilio.length === 0 && !twilioSender) {
    out.push(ok(area.sms, "Non configurés (optionnel) : les campagnes par texto attendent dans la file"));
  } else if (twilio.length < 2 || !twilioSender) {
    out.push(fail(area.sms, "Réglages Twilio incomplets : aucun texto ne part", "TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN et TWILIO_MESSAGING_SERVICE_SID (ou TWILIO_FROM_NUMBER), là où tournent le serveur et npm run cron."));
  } else if (weakSecret(env.TWILIO_AUTH_TOKEN!)) {
    out.push(fail(area.sms, "TWILIO_AUTH_TOKEN ressemble à un exemple", "Le jeton du compte, dans la console Twilio."));
  } else {
    out.push(ok(area.sms, `Twilio configuré (${twilioSender}). Webhook des réponses STOP : ${publicUrl ? new URL(publicUrl).origin : "https://…"}/v1/webhooks/twilio/sms`));
  }

  const raw = (env.ALKAO_OPS_FRAME_ANCESTORS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (raw.length === 0) {
    out.push(ok(area.embed, "Aucune (optionnel : seulement pour afficher /ops dans le tableau de bord TAKATAK)"));
  } else {
    const accepted = frameAncestorOrigins(env.ALKAO_OPS_FRAME_ANCESTORS, env.NODE_ENV);
    const ignored = raw.filter((o) => !accepted.includes(o));
    if (accepted.length) out.push(ok(area.embed, `/ops peut s'afficher dans : ${accepted.join(", ")}`));
    if (ignored.length) out.push(warn(area.embed, `Origine(s) ignorée(s) : ${ignored.join(", ")}`, "Une origine https://hôte, sans chemin ni barre finale."));
  }
  return out;
}

// ── Database ────────────────────────────────────────────────────────────────
export async function checkDatabase(q: Db | Tx, now = new Date()): Promise<Check[]> {
  const out: Check[] = [];
  const area = { db: "Base de données", security: "Sécurité des données", setup: "Clients et billetterie", workers: "Tâches de fond" };
  try {
    const { rows } = await q.query<{ v: string }>(`SELECT current_setting('server_version') AS v`);
    out.push(ok(area.db, `PostgreSQL ${rows[0]!.v} répond`));
  } catch (error) {
    out.push(fail(area.db, `Connexion impossible : ${(error as Error).message}`, "Vérifiez DATABASE_URL et que la base accepte les connexions de ce serveur."));
    return out;
  }

  // Migrations: the ALKAO runner's table, or the Supabase CLI's (by version prefix).
  const files = listMigrations().map((m) => m.name);
  const { rows: where } = await q.query<{ alkao: boolean; supa: boolean }>(
    `SELECT to_regclass('alkao_meta.schema_migrations') IS NOT NULL AS alkao, to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS supa`,
  );
  let applied: Set<string> | null = null;
  if (where[0]!.alkao) {
    applied = new Set((await q.query<{ name: string }>(`SELECT name FROM alkao_meta.schema_migrations`)).rows.map((r) => r.name));
  } else if (where[0]!.supa) {
    const versions = new Set((await q.query<{ version: string }>(`SELECT version FROM supabase_migrations.schema_migrations`)).rows.map((r) => r.version));
    applied = new Set(files.filter((f) => versions.has(f.slice(0, 14))));
  }
  if (!applied) {
    out.push(fail(area.db, "Aucune migration ALKAO appliquée", "npm run db:migrate (PostgreSQL) ou supabase db push (projet Supabase dédié)."));
    return out;
  }
  const missing = files.filter((f) => !applied.has(f));
  out.push(missing.length
    ? fail(area.db, `${missing.length} migration(s) sur ${files.length} manquante(s), à partir de ${missing[0]}`, "npm run db:migrate (PostgreSQL) ou supabase db push (Supabase), avant de démarrer ce code.")
    : ok(area.db, `Les ${files.length} migrations sont appliquées`));
  if (where[0]!.alkao) {
    const unknown = [...applied].filter((name) => !files.includes(name));
    if (unknown.length) out.push(warn(area.db, `La base a ${unknown.length} migration(s) que ce code ne connaît pas (${unknown[0]})`, "Ce code est plus ancien que la base : déployez la dernière version."));
  }

  const { rows: env } = await q.query<{ roles: string[]; trgm: boolean }>(
    `SELECT ARRAY(SELECT r FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) r WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r)) AS roles,
            EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') AS trgm`,
  );
  if (env[0]!.roles.length) out.push(fail(area.db, `Rôles Supabase manquants : ${env[0]!.roles.join(", ")}`, "Sur PostgreSQL seul : npm run db:migrate les crée (supabase/bootstrap/plain_postgres.sql). Jamais le shim de test."));
  if (!env[0]!.trgm) out.push(fail(area.db, "Extension pg_trgm absente : la recherche de commandes ne marche pas", "Elle est créée par les migrations ; vérifiez qu'elles sont toutes passées."));
  if (env[0]!.roles.length) return out;

  // The same rules as test/db/rls.test.ts, on the real database.
  const { rows: sec } = await q.query<{ no_rls: string[]; bad_policies: string[]; anon: string[]; writable: string[]; private_usage: boolean }>(
    `WITH t AS (
       SELECT c.oid, c.relname, c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relname LIKE 'ticketing\\_%'
     )
     SELECT ARRAY(SELECT relname::text FROM t WHERE NOT relrowsecurity ORDER BY 1) AS no_rls,
            ARRAY(SELECT DISTINCT tablename::text FROM pg_policies WHERE schemaname = 'public' AND tablename LIKE 'ticketing\\_%'
                  AND (cmd <> 'SELECT' OR roles <> ARRAY['authenticated']::name[]) ORDER BY 1) AS bad_policies,
            ARRAY(SELECT relname::text FROM t WHERE has_table_privilege('anon', oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') ORDER BY 1) AS anon,
            ARRAY(SELECT relname::text FROM t WHERE has_table_privilege('authenticated', oid, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') ORDER BY 1) AS writable,
            coalesce(has_schema_privilege('anon', to_regnamespace('alkao_private'), 'USAGE'), false) AS private_usage`,
  );
  const s = sec[0]!;
  const list = (names: string[]) => names.slice(0, 5).join(", ") + (names.length > 5 ? ` (+${names.length - 5})` : "");
  if (s.no_rls.length) out.push(fail(area.security, `RLS désactivée sur : ${list(s.no_rls)}`, "Réactivez-la (ALTER TABLE … ENABLE ROW LEVEL SECURITY) : chaque table ticketing_* l'exige."));
  if (s.bad_policies.length) out.push(fail(area.security, `Politiques RLS autres que la lecture par « authenticated » sur : ${list(s.bad_policies)}`, "Supprimez les politiques ajoutées à la main : ALKAO n'écrit que par le serveur."));
  if (s.anon.length) out.push(fail(area.security, `Le rôle anon (clé publique) a des droits sur : ${list(s.anon)}`, "REVOKE ALL ON TABLE … FROM PUBLIC, anon ; anon ne doit rien lire ni écrire."));
  if (s.writable.length) out.push(fail(area.security, `Le rôle authenticated peut écrire dans : ${list(s.writable)}`, "REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE … FROM authenticated."));
  if (s.private_usage) out.push(fail(area.security, "Le rôle anon peut utiliser le schéma alkao_private", "REVOKE ALL ON SCHEMA alkao_private FROM PUBLIC, anon."));
  if (!s.no_rls.length && !s.bad_policies.length && !s.anon.length && !s.writable.length && !s.private_usage) {
    out.push(ok(area.security, "RLS active partout, rien pour anon, lecture seule pour le personnel connecté"));
  }
  if (missing.length) return out;

  const { rows: setup } = await q.query<{ clients: number; brands: number; selling: number; members: number }>(
    `SELECT (SELECT count(*) FROM public.ticketing_clients WHERE status = 'active')::int AS clients,
            (SELECT count(*) FROM public.ticketing_brands WHERE status = 'active')::int AS brands,
            (SELECT count(*) FROM public.ticketing_entitlements WHERE status = 'active'
               AND (valid_from IS NULL OR valid_from <= $1) AND (valid_until IS NULL OR valid_until > $1))::int AS selling,
            (SELECT count(*) FROM public.ticketing_memberships WHERE status = 'active')::int AS members`,
    [now],
  );
  const u = setup[0]!;
  if (u.clients === 0) {
    out.push(warn(area.setup, "Aucun Client configuré", "npm run control:apply -- plan.json (docs/ALKAO_GO_LIVE.md, étape 3)."));
  } else {
    out.push(ok(area.setup, `${u.clients} Client(s), ${u.brands} Brand(s), ${u.members} membre(s) du personnel`));
    out.push(u.selling
      ? ok(area.setup, `Billetterie active pour ${u.selling} Brand(s)`)
      : warn(area.setup, "Aucune Brand n'a la billetterie active", "Dans le plan de control:apply : \"ticketing\": { \"status\": \"active\" }."));
    const { rows: unpaid } = await q.query<{ name: string }>(
      `SELECT c.name FROM public.ticketing_clients c
       WHERE c.status = 'active'
         AND EXISTS (SELECT 1 FROM public.ticketing_entitlements e WHERE e.client_id = c.id AND e.status = 'active')
         AND NOT EXISTS (SELECT 1 FROM public.ticketing_payment_accounts p WHERE p.client_id = c.id AND p.charges_enabled)
       ORDER BY c.name`,
    );
    if (unpaid.length) out.push(warn(area.setup, `Stripe pas encore terminé pour : ${unpaid.map((r) => r.name).join(", ")}`, "Un propriétaire du Client ouvre /ops → Paiements et termine la connexion Stripe."));
    // Run 44: the welcome code shown after a newsletter sign-up must work at checkout.
    const { rows: codes } = await q.query<{ brand: string; code: string }>(
      `SELECT b.name AS brand, bs.newsletter_reward_code AS code FROM public.ticketing_brand_settings bs
       JOIN public.ticketing_brands b ON b.id = bs.brand_id AND b.client_id = bs.client_id
       WHERE bs.newsletter_reward_code IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM public.ticketing_promo_codes p
                         WHERE p.client_id = bs.client_id AND p.brand_id = bs.brand_id AND p.code = bs.newsletter_reward_code AND p.active)
       ORDER BY 1`,
    );
    for (const c of codes) {
      out.push(warn(area.setup, `Le code de bienvenue ${c.code} (${c.brand}) n'existe dans aucun événement : il sera refusé à la caisse`, "/ops → Événements → l'événement → Codes promo : créez ce code."));
    }
    // Runs 50–53: each selling Brand in its own look, and a photo for the events on sale (the
    // tickets page, the shop, the e-mails and the shared links use them).
    const { rows: looks } = await q.query<{ brand: string; plain: boolean; svg: boolean; no_policy: boolean; no_photo: string[] }>(
      `SELECT b.name AS brand,
              (bs.logo_url IS NULL AND bs.accent_color IS NULL) AS plain,
              bs.refund_policy IS NULL AS no_policy,
              coalesce(bs.logo_url ~* '\\.svg([?#]|$)', false) AS svg,
              ARRAY(SELECT ev.title FROM public.ticketing_events ev
                    WHERE ev.client_id = b.client_id AND ev.brand_id = b.id AND ev.status = 'published' AND ev.image_url IS NULL
                      AND EXISTS (SELECT 1 FROM public.ticketing_sessions se
                                  WHERE se.event_id = ev.id AND se.client_id = ev.client_id AND se.brand_id = ev.brand_id
                                    AND se.status = 'on_sale' AND se.starts_at > $1)
                    ORDER BY ev.title) AS no_photo
       FROM public.ticketing_brands b
       JOIN public.ticketing_entitlements e ON e.client_id = b.client_id AND e.brand_id = b.id AND e.status = 'active'
       LEFT JOIN public.ticketing_brand_settings bs ON bs.client_id = b.client_id AND bs.brand_id = b.id
       WHERE b.status = 'active'
       ORDER BY b.name`,
      [now],
    );
    for (const lk of looks) {
      if (lk.plain) out.push(warn(area.setup, `${lk.brand} vend sans son logo ni sa couleur : billets, boutique et courriels gardent le style neutre`, "/ops → Apparence : le logo (PNG), la couleur et les coordonnées."));
      if (lk.svg) out.push(warn(area.setup, `Le logo de ${lk.brand} est un SVG : il manquera dans plusieurs logiciels de courriel`, "/ops → Apparence : mettez l'adresse d'un PNG à fond transparent."));
      // Run 65: the OPC wants the exchange and refund policy told to buyers before they buy.
      if (lk.no_policy) out.push(warn(area.setup, `${lk.brand} n'a pas de politique d'échange et de remboursement : l'OPC demande de la montrer avant la vente`, "/ops → Apparence → « Politique d'échange et de remboursement »."));
      if (lk.no_photo.length) {
        const names = lk.no_photo.slice(0, 3).join(", ") + (lk.no_photo.length > 3 ? ` (+${lk.no_photo.length - 3})` : "");
        out.push(warn(area.setup, `${lk.no_photo.length} événement(s) en vente sans photo (${lk.brand}) : ${names}`, "/ops → Événements → l'événement → « Ajouter une photo » : elle s'affiche sur les billets, la boutique, les courriels et les liens partagés."));
      }
    }
  }

  const { rows: lag } = await q.query<{ unswept: number; email_due: number | null; cancellations: number; refunds: number }>(
    `SELECT (SELECT count(*) FROM public.ticketing_holds WHERE status = 'active' AND expires_at < $1::timestamptz - interval '5 minutes')::int AS unswept,
            (SELECT extract(epoch FROM $1::timestamptz - min(next_attempt_at)) FROM public.ticketing_email_outbox
              WHERE status = 'pending' AND next_attempt_at <= $1)::float AS email_due,
            (SELECT count(*) FROM public.ticketing_session_cancellations WHERE status = 'running' AND created_at < $1::timestamptz - interval '30 minutes')::int AS cancellations,
            (SELECT count(*) FROM public.ticketing_refunds WHERE status = 'pending'
              AND (last_error IS NOT NULL OR created_at < $1::timestamptz - interval '15 minutes'))::int AS refunds`,
    [now],
  );
  const l = lag[0]!;
  const late: Check[] = [];
  // Runs 42–46: campaign e-mails, texts and sign-up confirmations that should have left.
  // Run 48: e-mails waiting for their turn (hourly pace) or for staff (held) are not late;
  // they are when nothing has gone out for 30 minutes.
  const { rows: mk } = await q.query<{ emails: number; texts: number; signups: number }>(
    `SELECT (SELECT count(*) FROM public.ticketing_campaign_messages m JOIN public.ticketing_campaigns c ON c.id = m.campaign_id
              WHERE m.status = 'pending' AND m.email IS NOT NULL AND m.next_attempt_at < $1::timestamptz - interval '30 minutes' AND c.held_at IS NULL
                AND NOT EXISTS (SELECT 1 FROM public.ticketing_campaign_messages s
                                WHERE s.status = 'sent' AND s.email IS NOT NULL AND s.sent_at > $1::timestamptz - interval '30 minutes'))::int AS emails,
            (SELECT count(*) FROM public.ticketing_campaign_messages WHERE status = 'pending' AND phone IS NOT NULL AND next_attempt_at < $1::timestamptz - interval '60 minutes')::int AS texts,
            (SELECT count(*) FROM public.ticketing_newsletter_signups WHERE email_status = 'pending' AND cancelled_at IS NULL AND next_attempt_at < $1::timestamptz - interval '10 minutes')::int AS signups`,
    [now],
  );
  const m = mk[0]!;
  if (m.emails) late.push(warn(area.workers, `${m.emails} courriel(s) de campagne en retard : npm run cron (ou worker:email) ne tourne pas ou échoue`));
  if (m.texts) late.push(warn(area.workers, `${m.texts} texto(s) de campagne en retard`, "Twilio n'est pas configuré là où tourne npm run cron, ou il refuse : voir le journal du cron."));
  // Run 48: a campaign held for its bounces or complaints waits for someone to look at it.
  const { rows: held } = await q.query<{ name: string; brand: string; reason: string }>(
    `SELECT c.name, b.name AS brand, c.held_reason AS reason FROM public.ticketing_campaigns c
     JOIN public.ticketing_brands b ON b.id = c.brand_id AND b.client_id = c.client_id
     WHERE c.held_at IS NOT NULL AND c.status IN ('draft', 'sending') ORDER BY c.held_at`,
  );
  for (const h of held) {
    late.push(warn(area.workers, `Campagne « ${h.name} » (${h.brand}) suspendue : ${h.reason === "complaints" ? "plaintes pour pourriel" : "trop d'adresses qui rebondissent"}`,
      "/ops → Campagnes → la campagne : vérifiez la liste, puis « Reprendre l'envoi » ou « Arrêter »."));
  }
  if (m.signups) late.push(warn(area.workers, `${m.signups} confirmation(s) d'inscription à l'infolettre en retard : la personne attend son courriel`));
  if (l.unswept) late.push(warn(area.workers, `${l.unswept} réservation(s) expirée(s) non libérée(s) : npm run worker:sweeper ne tourne pas`));
  if ((l.email_due ?? 0) > 600) late.push(warn(area.workers, `Un courriel attend depuis ${Math.round(l.email_due! / 60)} min : npm run worker:email ne tourne pas ou échoue`));
  if (l.cancellations) late.push(warn(area.workers, `${l.cancellations} annulation(s) de séance en cours depuis plus de 30 min`, "npm run worker:cancellations doit tourner ; voir « À traiter » dans /ops."));
  if (l.refunds) late.push(warn(area.workers, `${l.refunds} remboursement(s) bloqué(s)`, "/ops → À traiter, puis docs/ALKAO_RUNBOOK.md."));
  out.push(...(late.length ? late : [ok(area.workers, "Rien en retard (réservations, courriels, campagnes, textos, inscriptions, annulations, remboursements)")]));
  return out;
}

// ── The running service ─────────────────────────────────────────────────────
export async function checkLive(
  base: string,
  opts: { clientId?: string | undefined; brandId?: string | undefined; fetch?: typeof fetch; timeoutMs?: number } = {},
): Promise<Check[]> {
  const out: Check[] = [];
  const area = { site: "Site en ligne", security: "En-têtes de sécurité", stripe: "Paiements Stripe", auth: "Connexion du personnel", shop: "Boutique" };
  const doFetch = opts.fetch ?? fetch;
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return [fail(area.site, `Adresse invalide : ${base}`)];
  }
  const origin = url.origin;
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol === "https:") out.push(ok(area.site, `${origin} en HTTPS`));
  else if (local) out.push(ok(area.site, `${origin} (essai local, sans HTTPS)`));
  else out.push(fail(area.site, `${origin} n'est pas en HTTPS`, "Placez ALKAO derrière HTTPS : paiements, codes QR et connexion l'exigent."));

  // A network error mid-way reads as status 0, so the other checks still report.
  const get = (path: string, init: RequestInit = {}) =>
    doFetch(`${origin}${path}`, { redirect: "manual", signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000), ...init }).catch(() => Response.error());
  const json = async (r: Response) => (await r.json().catch(() => null)) as Record<string, unknown> | null;

  const health = await get("/health");
  if (health.status === 0) {
    out.push(fail(area.site, "Injoignable", "Vérifiez l'adresse, le DNS et que npm start tourne."));
    return out;
  }
  const h = await json(health);
  if (health.status !== 200 || h?.service !== "alkao") {
    out.push(fail(area.site, `/health répond ${health.status} : ce n'est pas ALKAO`));
    return out;
  }
  out.push(ok(area.site, `ALKAO répond (API ${String(h.api)}, contrat ${String(h.control)}${typeof h.build === "string" ? `, version ${h.build}` : ""})`));
  const ready = await get("/health/ready");
  // Run 113: the reason the database is down, when this build names one.
  const reason = ready.status === 200 ? null : readinessReason(await json(ready));
  out.push(ready.status === 200
    ? ok(area.site, "Base de données joignable (/health/ready)")
    : fail(area.site, `/health/ready répond ${ready.status} : la base ne répond pas${reason ? ` (${reason.code})` : ""}`, reason ? reason.fix : "Vérifiez DATABASE_URL du serveur."));
  if (url.protocol === "https:") {
    out.push(health.headers.get("strict-transport-security")
      ? ok(area.security, "HSTS actif")
      : fail(area.security, "Pas d'en-tête HSTS", "ALKAO_PUBLIC_URL doit être l'adresse https:// du serveur."));
  }

  const shop = await json(await get("/shop/config.json"));
  if (!shop?.publicUrl) out.push(fail(area.shop, "ALKAO_PUBLIC_URL n'est pas définie sur le serveur"));
  else if (shop.publicUrl !== origin) out.push(warn(area.shop, `ALKAO_PUBLIC_URL (${String(shop.publicUrl)}) n'est pas l'adresse vérifiée (${origin})`, "Les liens des courriels et le retour de paiement mèneront à ALKAO_PUBLIC_URL."));
  else out.push(ok(area.shop, "ALKAO_PUBLIC_URL correspond à cette adresse"));
  if (shop?.paymentsMode === "live") out.push(ok(area.stripe, "Mode LIVE : les paiements sont réels"));
  else if (shop?.paymentsMode === "test") out.push(warn(area.stripe, "Mode TEST : aucun vrai paiement, bandeau affiché aux acheteurs", "Avant la première vraie vente : clé sk_live_ et secret du webhook live."));
  else out.push(fail(area.stripe, "Paiements non configurés sur le serveur"));

  // Unsigned, so Stripe's signature check refuses it before anything is read or written.
  const hook = await get("/v1/webhooks/stripe", { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
  if (hook.status === 400) out.push(ok(area.stripe, "Webhook en place : les envois non signés sont refusés"));
  else if (hook.status === 503) out.push(fail(area.stripe, "Webhook coupé : paiements non configurés"));
  else out.push(fail(area.stripe, `Webhook répond ${hook.status} au lieu de 400`, "Vérifiez que /v1/webhooks/stripe arrive bien à ALKAO (proxy, chemin)."));

  // Per-buyer rate limits need the buyer's own address, not the host proxy's.
  const seen = (await json(await get("/health/client")))?.client;
  if (seen === "public") out.push(ok(area.security, "ALKAO voit l'adresse de chaque acheteur (limites par acheteur)"));
  else if (local) out.push(ok(area.security, "Adresse des acheteurs : non vérifiable en essai local"));
  else out.push(warn(area.security, `ALKAO ne voit pas l'adresse des acheteurs (${String(seen ?? "pas de réponse")}) : en pleine vente, tous partageraient la même limite de réservations`,
    "Réglez ALKAO_TRUSTED_PROXY_HOPS (0 sans proxy, 1 derrière un proxy, 2 avec un CDN devant), redémarrez, puis relancez cette vérification."));

  const ops = await json(await get("/ops/config.json"));
  const embed = Array.isArray(ops?.embedOrigins) ? (ops.embedOrigins as string[]) : [];
  out.push(ops?.supabaseUrl && ops?.supabaseAnonKey
    ? ok(area.auth, `/ops prêt${embed.length ? `, affichable dans ${embed.join(", ")}` : ""}`)
    : fail(area.auth, "/ops ne peut pas afficher la connexion (SUPABASE_URL, SUPABASE_ANON_KEY)"));

  // Run 96: a platform home sent elsewhere by ALKAO_HOME_URL reads as a bug to its visitors.
  const home = await get("/");
  const away = home.status >= 300 && home.status < 400 ? home.headers.get("location") : null;
  if (away) out.push(warn(area.shop, `La page d'accueil renvoie vers ${away}`,
    "C'est ALKAO_HOME_URL sur le serveur : retirez-le, puis redémarrez, pour afficher la page d'accueil d'ALKAO. Gardez-le seulement pour une billetterie en marque blanche."));
  else if (home.status === 200) out.push(ok(area.shop, "Page d'accueil d'ALKAO affichée"));

  const billets = await get("/billets");
  const csp = billets.headers.get("content-security-policy") ?? "";
  out.push(billets.status === 200 && csp.includes("frame-ancestors 'none'") && /noindex/.test(billets.headers.get("x-robots-tag") ?? "")
    ? ok(area.security, "/billets : politique de sécurité stricte, jamais indexé")
    : fail(area.security, "/billets n'a pas ses en-têtes de sécurité", "Un proxy les retire peut-être : ils doivent passer tels quels."));
  const metrics = await get("/metrics");
  if (metrics.status === 401) out.push(ok(area.security, "/metrics protégé par jeton"));
  else if (metrics.status === 404) out.push(warn(area.security, "/metrics coupé : aucune alerte possible", "ALKAO_METRICS_TOKEN sur le serveur."));
  else out.push(fail(area.security, `/metrics répond ${metrics.status} sans jeton`));

  if (opts.clientId && opts.brandId) {
    const path = `/v1/public/clients/${encodeURIComponent(opts.clientId)}/brands/${encodeURIComponent(opts.brandId)}`;
    const events = await get(`${path}/events`);
    const list = (await json(events))?.events;
    if (events.status === 200 && Array.isArray(list)) {
      out.push(list.length
        ? ok(area.shop, `Billetterie active : ${list.length} événement(s) publié(s)`)
        : warn(area.shop, "Billetterie active, mais aucun événement publié", "Dans /ops : créer l'événement, ses séances et types de billets, puis publier."));
      const page = await get(`/acheter/${encodeURIComponent(opts.clientId)}/${encodeURIComponent(opts.brandId)}`);
      out.push(page.status === 200 ? ok(area.shop, `Boutique : ${origin}/acheter/${opts.clientId}/${opts.brandId}`) : fail(area.shop, `/acheter répond ${page.status}`));
    } else {
      out.push(fail(area.shop, "La billetterie n'est pas active pour cette Brand",
        "ALKAO_OPERATIONAL_API_ENABLED=true, puis control:apply avec ce Client, cette Brand et \"ticketing\": { \"status\": \"active\" }."));
    }
  }
  return out;
}

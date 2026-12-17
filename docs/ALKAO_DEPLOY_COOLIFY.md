## Current guard — 2026-12-14 — NO-GO LIVE

Owner decision [#556](https://github.com/takatakca/takatak-v1/issues/556) supersedes ALL older ALKAO database cutover instructions, including #123: retain the existing shared Supabase project; do not reset, transfer, create, downgrade or change FLEXS. Prior reported organization Pro tier is unresolved; no plan change. Main `5ae2066474edcaf5f75e7ccd323186dc3bbbb5d0`: CI 49216181227 and Package 49216181163 succeeded; Deploy 49216675037 failed before Coolify, Verify skipped. New direct web/curl probes could not obtain an HTTP response; no fresh production status/SHA. #127 (818/818), #128 (820/820) and #138 (812/812) independently green, drafts only. DO NOT combine seating and FIFO before integrated synthetic PostgreSQL tests: FIFO creates an unseated hold; the deferred seat-count constraint rejects it, and an enabled sender could attempt delivery before commit. See [integration/recovery gate](ALKAO_RELEASE_GATES_20261214.md) for evidence and test matrix. Matt/operator only: verify existing app and backup/restore, privately configure deployment/DB, authorize exact-SHA deployment separately, then certify readiness and real flows. No purchases, payments, external emails, worker activation, migrations, merge or deployment in this pass. Older checkpoints below are historical, not active instructions.

# ALKAO on Coolify (Docker)

> **Current production guard — 13 December 2026, [owner scope #556](https://github.com/takatakca/takatak-v1/issues/556):** retain existing ALKAO Supabase. Coolify hosts the existing app only. Historical alternative provisioning/cutover instructions are reference only: do not create databases/apps, transfer data, reset credentials, change plans or modify FLEXS. Require approved restorable backup/PITR and isolated restore evidence before migration. No email, worker activation, sales, payments or deploy without specific owner authorization. Runtime flag defaults are not production evidence. CI #49102878763 passed on exact main 76f00be0; Deploy #49103209031 failed before Coolify, Verify skipped; Live #49190850955 returned 503. See #119.

## 5 décembre 2026 — état réel et règle de sécurité du déploiement

**ALKAO est en panne (HTTP 503), et aucun nouveau commit n'est confirmé en production.** Le workflow GitHub Deploy du SHA `5f3481d` échoue parce que `COOLIFY_WEBHOOK` et `COOLIFY_TOKEN` sont absents des secrets du dépôt. Il faut aussi corriger `DATABASE_URL` dans l'application existante après la réinitialisation du mot de passe Supabase partagée avec FLEXS, puis mettre le health check sur `/health/container`. Ne pas substituer `/health/ready` au contrôle de santé de conteneur.

Le modèle de sécurité `768283a1` ne permet que le webhook d'une seule application (HTTPS, chemin `/api/v1/deploy?uuid=<resource-uuid>`, pas de tag) et exige une réponse Coolify confirmant une mise en file pour cette UUID. Une réponse HTTP 200 ne suffit jamais à déclarer le service publié. N'exposez pas les URL de webhook ni les jetons dans GitHub ou les logs.

En lecture seule, le projet Supabase ALKAO est sain, avec **48 migrations appliquées sur 50** selon le dernier relevé du 13 décembre (à revalider) ; `20261205000100_alkao_voucher_snapshot.sql` et `20261207000100_alkao_email_delivery_generation.sql` restent en attente. Exiger une sauvegarde vérifiée avant l'exécution. Il n'existe aucun compte Stripe commerçant connecté. Les actions propriétaire et la séquence de preuves sont suivies dans **issue #119** et `docs/PREMIERE_VENTE.md`. L'ancien ticket #84 est fermé.


Coolify builds ALKAO's `Dockerfile` from GitHub and keeps one container running. The runtime has three separate functions:

- serving the site (`/`, `/acheter`, `/billets`, `/ops`, the API);
- applying migrations only when `ALKAO_MIGRATE_ON_START` is explicitly enabled;
- running background jobs only when `ALKAO_RUN_WORKERS` is explicitly enabled (expired seats, emails, texts, cancellations).

The last two switches default to off in `src/ops/container.ts`. Defaults do not attest deployed values. While external sending is forbidden, no worker or scheduled cron activation is authorized.

It is the same code as the MochaHost release ([ALKAO_DEPLOY_MOCHAHOST.md](ALKAO_DEPLOY_MOCHAHOST.md)),
started by `scripts/container.ts` instead of Passenger and cron. The generic steps (Clients,
Stripe connection, test purchase) are in [ALKAO_GO_LIVE.md](ALKAO_GO_LIVE.md).

ALKAO is **its own application** in Coolify, with its own database. It does not share
Promo Havana's application, nor TAKATAK's or FESTI-ICE's database.

## Before you start

| What | Where | Notes |
|---|---|---|
| ALKAO's database | **Existing ALKAO Supabase only** under owner decision #556 | Do not create or switch databases or reset the shared password; never use TAKATAK's Auth or FESTI-ICE's database. |
| Staff sign-in | **TAKATAK's** Supabase project | Its URL, anon key and JWKS URL, so staff keep their TAKATAK accounts |
| Payments | The Stripe platform account (Connect) | The secret key, and the signing secret of a Connect webhook |
| Emails | An SMTP server (Run 114) | Host, port, user and password; TLS required; SPF, DKIM and DMARC for the sending domain |
| An address | A subdomain pointed at the Coolify server | Coolify's test address (`…sslip.io`) is fine for the first run |

## 1. The application

- **Already running?** `alkao.ca` already answers from the Coolify server (2026-10-13). Keep
  that application. Change its settings to match this page (steps 1 and 3), then redeploy.

**Existing application only for current recovery.** Confirm the resource, current domains, source repository/branch, image and rollback before any changes. The historical `+ New` provisioning flow is not an instruction for this incident; do not create a second ALKAO application.

| Setting | Value |
|---|---|
| Build pack | **Dockerfile** |
| Ports exposed | `8787` |
| Domains | `https://<subdomain>` (Coolify gets the HTTPS certificate) |
| Health check | Path `/health/container`, port `8787` (Run 113; before, `/health/ready`) |
| Include source commit in build (Advanced) | **On**: `/health` then shows the commit that answers |

- Keep the health check on: Coolify then starts the new container and waits until it
  answers before stopping the old one.
- Run 113: `/health/container` fails when a migration of the build is missing. A database
  out of reach (password changed, paused project) keeps a running container in service: buyers
  get the maintenance page and `/health/ready` names the reason (`auth_failed`, `unreachable`…).
- Run 113b: only once the process has seen its schema. A container that starts while the
  database is out of reach stays unhealthy until it comes back, so a deploy never replaces a
  healthy container with an unproven one. Startup migrations that wait keep every route but
  `/health*` on the maintenance page, and the background jobs start after them.
  With `/health/ready` as the health check, Coolify removed the container instead, and the
  site answered a bare 503 (1–5 December 2026).
- The existing database connection lives in `DATABASE_URL`. Only the authorized operator may confirm/correct it privately using the current approved credentials. Never reset the shared Supabase password. Do not redeploy before the backup/restore and explicit release gates.
- Each merge to `main` that passes CI deploys by itself once [Automatic deployment](#automatic-deployment)
  is set up. Leave Coolify's own **Auto Deploy** off.

## 2. Database (once)

**Current ALKAO: retain the existing Supabase project, per #556.** A and B below are historical reference scenarios, not instructions to create or migrate a database.

**A. A dedicated Supabase project** (managed backups):

1. Create the project, then copy the **Session pooler** connection string (port 5432). Do not
   use the transaction pooler (port 6543): the background jobs take a session lock.
2. Download its certificate (**Database settings → SSL Configuration**).
3. In the application, **Persistent Storage → Add → File Mount**:
   - destination `/app/certs/supabase-ca.crt`;
   - content: the certificate (a public certificate, not a secret).
4. Use this `DATABASE_URL`, which keeps TLS **verified**. Never use `sslmode=no-verify`.

   ```
   postgresql://postgres.<ref>:<password>@aws-0-ca-central-1.pooler.supabase.com:5432/postgres?sslmode=verify-full&sslrootcert=/app/certs/supabase-ca.crt
   ```

**B. A PostgreSQL database in Coolify** (on the same server):

1. **+ New → Database → PostgreSQL 16**, in the same project, with no public port.
2. Use its **internal** URL as `DATABASE_URL`. It stays on the server's private network.
3. Turn on its **scheduled backups** to an S3 storage, then try a restore once.
   - Without a backup, a lost server means lost orders.

On plain PostgreSQL (B), the migrations first create what they use from Supabase: the
roles `anon`, `authenticated`, `service_role` and `auth.uid()`
(`supabase/bootstrap/plain_postgres.sql`). That file grants nothing by default. On Supabase
(A), it does nothing.

- **Never** apply `supabase/tests/supabase_shim.sql` to this database: it is for tests only.

## 3. Environment variables

In the application, **Environment Variables**. Mark the secrets as **runtime only** (not
available at build time), so they stay out of the image.

- Existing secrets must be preserved; only the authorized operator may configure them privately when required. No generation, reset, rotation or readout is authorized by this guide.
- Never paste a value in a chat, issue or commit.
- The first value is `ALKAO_OPERATIONAL_API_ENABLED=false`. ALKAO answers, but nothing is
  sold until step 6.

```bash
NODE_ENV=production
ALKAO_OPERATIONAL_API_ENABLED=false
DATABASE_URL=<step 2>

# Safe review configuration only: verify effective values; do not activate without owner authorization.
# Before migrations require approved restorable backup and isolated restore evidence.
ALKAO_MIGRATE_ON_START=false
ALKAO_RUN_WORKERS=false

ALKAO_PUBLIC_URL=https://<subdomain>
# Leave empty on the independent ALKAO platform. A white-label install may set an HTTPS homepage.
ALKAO_HOME_URL=
# Coolify's proxy is one hop. With Cloudflare's proxy in front as well: 2.
ALKAO_TRUSTED_PROXY_HOPS=1
```

The other variables are those of [ALKAO_DEPLOY_MOCHAHOST.md](ALKAO_DEPLOY_MOCHAHOST.md),
step 4, with the same values:

- staff sign-in: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWKS_URL`;
- secrets: `ALKAO_CONTROL_KEYS`, `ALKAO_CREDENTIAL_MASTER_SECRET`, `ALKAO_METRICS_TOKEN`;
- Stripe: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `ALKAO_STRIPE_ONBOARDING_REFRESH_URL`,
  `ALKAO_STRIPE_ONBOARDING_RETURN_URL` (both `https://<subdomain>/ops`);
- emails: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `ALKAO_EMAIL_FROM`.

**Several containers:** the background jobs take turns through a database lock, so two
containers with `ALKAO_RUN_WORKERS=true` never run the same pass at once. The migrations also
take turns.

**Historical reference only — do not enable while sending is prohibited.** A Coolify Scheduled Task that runs `node --import tsx scripts/cron.ts` every
minute does the same work. Keep one of the two. Both at once is harmless (same lock), but
pointless.

## 4. Deploy, then look (operator-only, after approval)

Do not dispatch or redeploy merely because CI is green. First prove a restorable backup and isolated restore; confirm current flags, resource identity, rollback image and database configuration. Only the authorized operator may release the explicitly approved SHA. Do not enable migrations, workers or sales during this restricted pass.

1. After approval, follow the deployment log. Depending on the explicitly authorized runtime flags, the container's first lines may include:

   ```
   alkao migrations applied: …        (or "alkao migrations: up to date")
   alkao container: background jobs every 60 s
   alkao listening on :8787 — …
   alkao cron … {"ran":true,…}
   ```

   - If a migration fails, the container stops with the migration's name. The previous
     container keeps serving, and the database keeps the migrations that passed.
2. Open `https://<subdomain>/health`. It answers `{"ok":true,"service":"alkao",…,"build":"<commit>"}`.
3. Open `/health/ready` (`"database":"up"`, `"schema":"current"`), then `/`, the ALKAO platform home.
   `/health/ready` is the readiness evidence, not the Coolify health check. A missing build migration makes readiness fail with `"schema":"behind"`; `/health/container` must also reject an unproven schema. A process that has already confirmed its schema may keep serving a maintenance page during a later database outage. Check both endpoints separately and never accept a maintenance page as a working sale. `"schema":"unknown"` is not evidence of `"schema":"current"`; require exact migration reconciliation before declaring this release live. Apply pending migrations only after verified backup/restore evidence and explicit authorization.

## 5. Stripe webhook (historical setup; owner authorization required)

No Stripe connection, secret, payment or webhook change is authorized by this recovery guide. After separate approval, follow the appropriate instructions as in [ALKAO_DEPLOY_MOCHAHOST.md](ALKAO_DEPLOY_MOCHAHOST.md), step 7, with the URL
`https://<subdomain>/v1/webhooks/stripe`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`,
then **Restart**.

## 6. Check, then turn on (owner gates; no activation in current pass)

Checks must not send real messages, create purchases, change permissions or publish events. The activation steps below are historical reference until separately authorized.

1. **In the container**, from the application's **Terminal** in Coolify:

   ```bash
   node --import tsx scripts/golive-check.ts
   ```

2. **From any computer**:

   ```bash
   npm run check:golive -- --url https://<subdomain>
   ```

3. **Fix every ✘.**
   - If the line "ALKAO voit l'adresse de chaque acheteur" shows ⚠, change
     `ALKAO_TRUSTED_PROXY_HOPS` (`2` behind Cloudflare), restart, and check again.
4. **Then continue with [ALKAO_GO_LIVE.md](ALKAO_GO_LIVE.md), steps 3 and 4:**
   - `control:apply` for the Clients;
   - `ALKAO_OPERATIONAL_API_ENABLED=true`, then restart;
   - the Stripe connection in `/ops`;
   - a test purchase.

## Moving an address from MochaHost (historical reference only)

No data transfer, DNS move, second app or service shutdown is authorized under #556 in this recovery. Historical scenario: applies, for example, to `billets.promohavana.ca`, which runs an older ALKAO on MochaHost.

1. **First check which database the old application uses, and whether it holds real orders.**
   - If it does, **move those orders first**. Starting on an empty database would leave
     those buyers' tickets unknown at the gate.
   - The owner decides this step. Never point ALKAO at TAKATAK's or FESTI-ICE's database.
2. Bring the Coolify application up on its test address and pass step 6.
3. In the domain's DNS, point the subdomain's `A` record at the Coolify server. Then add the
   subdomain in **Domains**.
4. Once Coolify answers on that address, stop the MochaHost application and remove its cron
   line.
   - If both run for a moment against the same database, the jobs still take turns (same lock).

## Automatic deployment

Each commit on `main` that passes CI goes live by itself:

1. the **Deploy** workflow (GitHub, **Actions**) asks Coolify to deploy `main`;
2. Coolify builds it and switches containers once `/health/container` answers;
3. **Verify deployment** waits until `https://alkao.ca/health` shows that commit (about 10 minutes at most).

A commit that fails CI never reaches alkao.ca.

**Historical setup, authorized operator only after the backup and release gates:**

1. Coolify, **Settings → Advanced**: under **API and MCP**, set **API access** to **Enabled**, then save. A self-hosted Coolify has it off by default.
2. Coolify, **Keys & Tokens → API Tokens**: create a token with the **Deploy** permission only. Copy it right away: Coolify shows it once.
3. Coolify, the ALKAO application, **Webhooks**: copy the **Deploy webhook** URL.
4. GitHub, `takatakca/Alkao.ca`, **Settings → Secrets and variables → Actions → New repository secret**:
   - `COOLIFY_WEBHOOK`: the URL from step 3;
   - `COOLIFY_TOKEN`: the token from step 2.
5. Coolify, the ALKAO application, **Advanced**: turn **Auto Deploy** off. Otherwise Coolify also deploys commits that have not passed CI.
6. GitHub, **Actions → Deploy → Run workflow** (branch `main`): the first deployment. Its **verify** job must end green.

- Keep **Include source commit in build** on (step 1): Verify deployment reads the commit from `/health`.
- If a secret is missing or refused, Deploy fails and says which one, or what Coolify answered.
- This repository is public: never put either value in a file, an issue or a chat.
- Coolify's webhook builds the latest commit of `main`. If `main` moved on while CI ran, Deploy leaves it to the newer commit's CI.
- To deploy without a new commit (after changing a variable, for example), use **Run workflow** as in step 6, or **Redeploy** in Coolify.

## Watching

The **Live** workflow (GitHub, **Actions**) checks `https://alkao.ca` every 3 hours, GET only:
the service, its database and the home page. A failed run is GitHub's e-mail to the owner.

- It also says when the commit in `/health` is not `main`'s: the latest merge is not deployed
  yet. This needs "Include source commit in build" (step 1).
- To watch another address, add it at the end of the command in `.github/workflows/live.yml`,
  once it serves ALKAO.
- From any computer: `node --import tsx scripts/live-watch.ts https://alkao.ca`.

## Rollback

1. In the application, open **Rollback**, choose the previous image, and deploy it.
2. Check `/health`: `build` shows the commit that answers.

Do not touch the database or run a schema reversal as part of image rollback. Verify that the previous image is compatible with the actual schema and has an approved, tested restore plan before any rollback. Never assume all future migrations are backward compatible.

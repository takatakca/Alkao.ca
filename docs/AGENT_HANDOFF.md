## Reprise indépendante — ALKAO — 2026-12-13 23:57 EST

**Résultat : NON LIVE / finalisation bloquée par accès opérateur. Aucun déploiement, merge, paiement, achat, reset, changement de base, envoi SMTP/courriel ou publication effectué.**

- Dépôt confirmé : `takatakca/Alkao.ca`. HEAD documentaire `76f00be0519a731157509a82ef9d7d8ff0776f72` (PR #136); CI #49102878763 SUCCESS et Package #49102878744 SUCCESS. Le commit applicatif précédent `19a3c70dd484b2c632d5a2e89c018ce8f995ca3e` a aussi les CI/Package verts.
- Le nouveau Live #49091733606 a échoué sur le SHA applicatif `19a3c70...` : le script de surveillance a reçu `/health = HTTP 503`, « aucun conteneur ALKAO en service ». La vérification Web directe de /health, /health/ready et de la racine n'est pas accessible dans cet environnement. Le dernier Live historique réussi #48988215194 servait l'ancien SHA `720e823b35b15dee5749ec343c0d765a8719e9fd`; il ne certifie pas le HEAD courant.
- Deploy #49084011403 échoue à l'étape « Ask Coolify to deploy main »; le job Verify est SKIPPED. Les notes de release et le ticket #119 indiquent que les secrets GitHub Actions `COOLIFY_WEBHOOK` et `COOLIFY_TOKEN` sont absents/vides. Intervention de Matt requise dans GitHub/Coolify, sans partager les secrets.
- #123 : transfert réel Supabase → PostgreSQL privé Coolify non prouvé. La base source Supabase est partagée avec FLEXS; aucune réinitialisation de mot de passe. La base cible `alkao-postgres` et sa sauvegarde quotidienne sont seulement rapportées dans les notes antérieures, non revalidées. Aucun restore/cutover réel; ne pas exécuter de migration sur la source.
- Deux migrations restent absentes de la source : `20261205000100_alkao_voucher_snapshot.sql` et `20261207000100_alkao_email_delivery_generation.sql`. À appliquer sur la cible uniquement après sauvegarde/restauration validée et autorisation.
- Havana existe déjà (Client/Brand/entitlement actifs); ne pas recréer. Snapshot du 13 décembre : commission persistée 3 % vs 0 % demandé (#121), un owner actif, `show_on_alkao=false`, seul événement Halloween 2026 en brouillon avec dates passées, 0 compte Stripe, 0 commande, 0 billet. Pas de programmation 2027 approuvée.
- Restent : secrets de déploiement et rétablissement Coolify par Matt; sauvegarde/restore/copie PostgreSQL et preuve readiness; SMTP TLS configuré par Matt (aucun envoi ici); Stripe plateforme + Connect/webhook; décision commission et rattachement administrateur via contrôle signé; validation TPS/TVQ; événement 2027 approuvé/publié; recette réelle de vente/billet/QR/scan/remboursement et preuve terrain avec autorisations.

**Prochaine étape sûre :** Matt configure les secrets de déploiement dans GitHub et corrige l'application Coolify/DB selon #119/#123; ensuite vérifier Deploy + Verify, /health (SHA exact), /health/ready (database up/schema current), puis reprise des gates dans `docs/PREMIERE_VENTE.md`. Ne jamais réinitialiser le mot de passe Supabase partagé, ne jamais lancer d'achat ou de courriel.

Sources vérifiées : [commit #136](https://github.com/takatakca/Alkao.ca/commit/76f00be0519a731157509a82ef9d7d8ff0776f72), [CI #49102878763](https://github.com/takatakca/Alkao.ca/actions/runs/49102878763), [Package #49102878744](https://github.com/takatakca/Alkao.ca/actions/runs/49102878744), [Deploy #49084011403](https://github.com/takatakca/Alkao.ca/actions/runs/49084011403), [Live #49091733606](https://github.com/takatakca/Alkao.ca/actions/runs/49091733606), [#119](https://github.com/takatakca/Alkao.ca/issues/119), [#123](https://github.com/takatakca/Alkao.ca/issues/123), [#121](https://github.com/takatakca/Alkao.ca/issues/121).

— ChatGPT, reprise du 13 décembre 2026.

---

# ALKAO — Agent handoff (mandatory)

## Handoff — 2026-12-11 14:46 EST — Drive laissé intact, SMTP #126

- Instruction superviseur : ne pas invoquer Google Drive ni aucun connecteur expiré dans ce passage; aucune carte Reconnect touchée, aucune reconnexion/déconnexion.
- Blocage Drive exact : les notes Google Drive ne sont pas mises à jour tant que Matt n'a pas restauré l'accès/autorisation du connecteur. Jusqu'à cette restauration, GitHub est le journal signé actif.
- main frais : `720e823b35b15dee5749ec343c0d765a8719e9fd`.
- PR #126 est la branche SMTP canonique; head courant `dd07bbdb002ee572af269a946475d00e7376e81f` au début de la vérification, CI #511 lancée. La branche a ensuite reçu les corrections d'erreur SMTP et de documentation; relire le head exact et sa CI avant toute conclusion.
- PR #134 est un doublon fonctionnel créé pendant la reprise; ne pas le fusionner. Le fermer en faveur de #126 seulement après CI exacte verte de #126.
- Production publique : `https://alkao.ca/` est lisible au 11 décembre; aucun événement n'est actuellement affiché en vente. Les endpoints `/health` et `/health/ready` n'étaient pas accessibles au vérificateur web de ce passage, donc ne pas extrapoler leur état au-delà du dernier run Live GitHub documenté.
- Aucun secret, courriel réel, achat, paiement, reset, déconnexion, merge, déploiement ou changement Coolify/DB/DNS.

Signature: ChatGPT — 2026-12-11 14:46 EST.

## Continuation checkpoint — 2026-12-11 09:25 EST

- `main` remains `720e823b35b15dee5749ec343c0d765a8719e9fd`. PR #133 remains open/draft on the same base; do not merge while #119 P0 is unresolved because a merge to main can invoke automatic deployment.
- PR #133 CI run `48666390680` failed only in `test/ops/session-batch.test.ts`: 810/811 tests passed. The single assertion was time-dependent: the test's fixed 8–9 January 2027 sessions overlapped the fixture's `now() + 30 days` on-sale session, so some generated sessions were already past at the CI execution time (2026-12-10 22:57 UTC). Typecheck, migration checks, secret checks and catalog check all passed.
- Corrected the test only: moved the status-batch fixture to 8–9 January 2035 and added a comment explaining it must remain well beyond the seed fixture's relative +30-day session. Fix commits: `4ad8c10ce7c83e5d0ff4ce8f63f2731a792c87b2` and `ec111dae501f8f0a72369f94dac233da57575152`. No application code or production behavior changed. Exact code/test head `bba2d8a6ab79e5cae0304d40dab68d4aa5db68f6` passed CI #499 (`48802625632`): 115/115 files, 811/811 tests, plus typecheck, migration, secret and container/catalog checks. The final Worklog/status-only update triggers a follow-up documentation-head CI.
- Fresh public-page probe on 2026-12-11: `https://alkao.ca/` returned the public ALKAO homepage, but the page currently says no organizer is listing an event. Direct public fetch of `/health`, `/health/ready` and `/offres` was not accessible through this read-only web vantage. This proves one successful homepage request only, not healthy database readiness, full alias availability or ticket sales.
- Google Drive was checked through integration discovery: its connector is `DISABLED_BY_ADMIN` and `NOT_AVAILABLE` in this workspace. No Google Drive file was read or changed. Continue GitHub notes; the exact Drive blocker requires an administrator to enable the integration and then the owner to connect the intended account.
- No email sent, no email action taken, no payment/purchase/refund, no password or database reset, no DNS/Coolify/secrets/production mutation, no customer data access, no PR merge or deployment. The previous Gmail draft has not been sent.
- Next: confirm latest CI for the new PR #133 head; retain it as a draft and do not merge until owner/operator resolves #119/#123 and the release gate is safe. After authorized restore/cutover and stable `/health/ready`, require strict exact-SHA Verify deployment and a completed, owner-authorized first-sale acceptance test.

## Checkpoint de rotation — 2026-12-10 17:41 EST

- Repository selected after the accessible-repository inventory and direct fetch: `takatakca/Alkao.ca`; only this repository was worked on. Current `main`: `720e823b35b15dee5749ec343c0d765a8719e9fd`.
- Production signal: scheduled Live run #179 at 2026-12-11 00:59 EST completed SUCCESS. Its log explicitly reports `/health` 200 with build `720e823b35b15dee5749ec343c0d765a8719e9fd`, `/health/ready` database=up and schema=current, and homepage 200. This is one successful sample, not sustained availability or a strict release workflow. The later public-web vantage loaded the homepage but displayed no organizer events and could not fetch the health/offres paths; do not mislabel those tool fetch failures as confirmed origin HTTP statuses.

- Production is **NOT certified 100% LIVE**. The 10 December 17:20 EST read-only probes were intermittent: `/health` returned 200 and named the current main SHA; `/health/ready` returned 200 (`database=up`, `schema=current`) on some passes and 503 on others; apex and `billets.promohavana.ca` returned 503/upstream timeouts; www aliases redirected or failed; home and `/offres` returned 200 then 503; the latest public Havana catalog request returned 503. Do not treat a single successful probe as sustained availability.
- Live run #178 was successful at 2026-12-10 09:50 UTC, but `.github/workflows/live.yml` calls `live-watch.ts --expect-build` without `--require-build`; version mismatch is a warning, not strict release attestation. The separate `Verify deployment` workflow is strict; no successful current strict verification for this head was observed.
- Current open work, none merged in this rotation: #131 restore rehearsal (CI #491 + synthetic restore workflow run #3 SUCCESS; 811/811 tests; synthetic archive only), #132 signed commission/owner exercise (CI #490 SUCCESS; 812/812; synthetic identities only), #127 assigned seating (CI #489 SUCCESS; 818/818), #126 SMTP-only (CI #488 SUCCESS; 810/810), #128 FIFO waitlist re-offer (latest CI #485 SUCCESS). These PRs remain open; tests do not authorize deployment or production changes. #130 and #124 have older base SHAs and are not release evidence.
- Owner/operator blockers: #119 requires private Coolify `DATABASE_URL`, `/health/container`, deploy-only GitHub secrets and stable service checks; #123/#124/#131 require the approved ALKAO-only source archive and same-backup manifest, actual isolated restore/data reconciliation and controlled PostgreSQL 16 cutover/rollback; #121 requires owner-confirmed signed reconciliation of Havana's 0% commission and TAKATAK membership. SMTP server settings are still Matt's; no real email is allowed. Stripe Connect and the first paid acceptance test also remain owner-gated.
- Competitor check: Eventbrite's official Dec 1, 2026 product update makes automatic waitlist offers live by ticket type and requested quantity; its Canada organizer page lists 3.7% + CAD $1.79 per paid ticket and 2.9% per order (buyer-paid by default). ALKAO's corresponding #128 waitlist and #127 seating work is still unmerged and not live. Official Quebec OPC requirements effective 12 September 2026 include resale disclosures and prompt notice of cancellations or schedule/venue changes; do not enable resale without a separate compliance review.
- No production database, Coolify setting, GitHub secret, DNS, Stripe, customer record, payment, purchase, refund, email or SMS was changed. No Drive connector was available in this session. No first sale, paid ticket, email delivery, scan, stable uptime or strict release proof is claimed.
- Next: Matt/operator completes #119/#123 and supplies an approved backup + manifest for #124/#131; then recheck stable aliases, `/health/ready`, exact SHA via strict Verify deployment. Matt separately authorizes #121 and the SMTP/Stripe/merchant test steps in `docs/PREMIERE_VENTE.md`. Keep all PRs unmerged until reviewed and authorized.

## Handoff — 2026-12-09 10:28 EST

- Latest observed `main`: `a4617256e3bfc39fdf3021712506c8fabd40daf5` (documentation commits after #129). PR #128 still points to old base SHA `5289782e`; do not merge before reconciling/rebasing on current main and running fresh CI.
- PR #128 head `96830b605a33eeb1ef6157b4c9892f6229a12878`; four missing commas in bilingual waitlist strings fixed. Prior CI #48065894258 failed in browser tests with `Invalid or unexpected token`. No workflow run for corrected SHA was visible at last check; do not mark green. Continue CI investigation and complete race/idempotency, tenant isolation, erasure/retention, browser offer/decline/withdraw, and /ops history tests.
- PR #127 head `54927367`, CI #48015461853 PASS 815/815; still draft/open/unmerged. PR #126 SMTP-only, CI #47955102223 PASS 807/807; still open/unmerged, no SMTP secrets or live send.
- #129 merged. Dedicated PostgreSQL 16 database and initial backup reported created. No approved ALKAO-only archive for #124 restore verification, no actual restore, data transfer, cutover, or production readiness proof. Last known production state: 503; fresh HTTP probe was inaccessible from this browser.
- #119/#123 require Matt/operator in existing Coolify ALKAO app: source/target DB variables and healthcheck, transfer after rehearsal, restore verification and `/health/ready`. Never guess ALKAO app #16 credentials or request/retrieve the owner's reserved credential location.
- #121: owner-requested Havana commission 0% + 0 CAD vs stored 3%; reconcile only through signed `control:apply` after master/permission review. Do not SQL-edit. Preserve current owner membership; TAKATAK Auth user is absent from Havana ALKAO membership, do not alter owner roles without Matt's approval.
- No first-sale proof: no connected merchant account, paid order, issued ticket or scan. No deployment, live migration, external email, SMS, payment or merge.
- Eventbrite benchmark: Dec 1, 2026 automatic waitlist by ticket type/quantity is LIVE; Canadian pricing page lists 3.7% + CAD $1.79 per paid ticket and 2.9% per order. ALKAO's #127/#128 are not live. Remaining gaps: advanced venue map/sections/accessibility, price tiers by section, VIP holds, best-available, printable map, section analytics, discovery/marketing/add-ons.
- GitHub WORKLOG/PROJECT_STATUS and Drive master `00 — ALKAO — LIRE EN PREMIER` updated through this checkpoint. No `TERMINÉ` email: work remains incomplete and no external send has been authorized for this checkpoint.

# ALKAO — Agent handoff (mandatory)

## Handoff — 2026-12-09 10:12 EST

- Current `main` observed: `d4987d0a3183841c78e538ac26521ae2ec410bb1` (#129 merged). PostgreSQL 16 dedicated DB and initial backup reported created; restore/copy/cutover and live health not certified. Production last documented 503.
- PR #128 head `96830b605a33eeb1ef6157b4c9892f6229a12878` after four missing commas fixed in bilingual waitlist copy. Prior CI #48065894258 failed in npm test with browser `Invalid or unexpected token`; new exact-head CI not yet observed. Continue from this head and inspect all page errors.
- PR #127 exact head `54927367` CI #48015461853 passed 815/815; draft/open/unmerged.
- PR #126 SMTP-only exact head `b5df6ce7bbf652be0bb72ae582f6f78db8e1049e`; workflow #47955102223 passed 807/807; still open/unmerged. Do not send real email; SMTP configuration and first send require owner approval.
- #119/#123 are Matt/operator-only. Existing Coolify ALKAO app settings, `SOURCE_DATABASE_URL`, private `DATABASE_URL`, backup/restore and transfer require Matt/operator. Do not access or guess ALKAO #16 credentials. No production mutations or deployments.
- No first sale proof: no connected merchant account, paid order, ticket issuance or scanner acceptance.
- Next: CI #128, full browser offer link/decline/withdraw; concurrency/idempotency and tenant isolation; erasure/retention; complete /ops history; reconcile branches with main; update GitHub + Drive. No merges/deploys until owner authorization.

# ALKAO — Agent handoff (mandatory)

## 2026-12-08 — base ALKAO vers PostgreSQL Coolify (ordre de Matt)

Chemin, état vérifié et blocages : [ALKAO_SORTIE_SUPABASE.md](ALKAO_SORTIE_SUPABASE.md).

- **Fait :** `src/ops/transfer-data.ts` + `scripts/transfer-data.ts` + test ; répétition complète sur PostgreSQL 16 local.
- **Non fait :** aucun changement en production (ni Coolify, ni Supabase). La page Coolify ne s'est pas chargée dans le navigateur ; notes Drive illisibles (connexion à refaire), donc directives Drive reprises des issues #119 et #123 et de PREMIERE_VENTE.md.
- **À confirmer par Matt :** « garder ALKAO comme projet gratuit » est lu comme : le projet Supabase reste (connexion du personnel, FLEXS), la base de la billetterie passe sur Coolify.

Signature : Claude (Cowork), 2026-12-08.

## Run 114 — SMTP only (2026-12-06, issue #122)

- **Sender:** `src/delivery/email.ts` `SmtpEmailSender`, nodemailer pinned at `10.6.2`. Options: `requireTLS` unless `secure`, TLS 1.2 or later, `disableFileAccess`/`disableUrlAccess`, 15/10/30 s timeouts. The Message-ID is `<sha256(idempotencyKey)[0..32]@from-domain>`. QR codes go as inline `Content-ID` parts. `List-Unsubscribe` headers pass through.
- **Errors:** `smtpError` keeps only `smtp <code> <reply>`, never the server's text, which can quote an address. Connection, TLS and login codes are retryable whatever the reply. Otherwise 4xx is retryable and 5xx is final. `EENVELOPE`/`EMESSAGE` without a reply are final.
- **Settings:** `SmtpEnvSchema` and `smtpSettingsFrom(env)`: `SMTP_HOST`, `SMTP_PORT` (587), `SMTP_SECURE` (`"true"`/`"false"`), `SMTP_USER`, `SMTP_PASSWORD`, `ALKAO_EMAIL_FROM`. `worker:email` refuses to start without them. `npm run cron` leaves e-mails queued.
- **Removed:** `ResendEmailSender`, `POST /v1/webhooks/resend`, `RESEND_WEBHOOK_SECRET` and `resendSignatureValid`/`emailEventOf`. `EmailEvent` and `recordEmailEvent` stay for a later DSN reader.
- **`check:golive`:** reports the SMTP host, port and TLS mode. It warns about a missing setting and about Resend leftovers.
- **Tests:** `test/delivery/smtp.test.ts` uses `smtp-server` (dev) on 127.0.0.1. It covers the message, inline codes, TLS required by default, retry classes and settings. The bounce tests now call `recordEmailEvent` directly.

Signature: Claude (Claude Code, cloud session), 2026-12-06.

## Run 113b — review fixes for Run 113 (2026-12-06)

- **High, fixed:** `/health/container` used to answer 200 whenever the database was down, so a new build with a broken migration, started during a blink, could replace a healthy container. Now it answers 200 with the database down only once this process has seen its schema (`schemaConfirmed` in `createApp`) and no startup migration is pending.
- **Medium, fixed:** `src/ops/startup.ts` `startupMigrations` (set by `startMigrations({ onPending })`). While pending, an `app.use("*")` guard answers `maintenanceResponse` for every path but `/health*`, Stripe webhooks included (Stripe retries). `scripts/container.ts` starts the jobs only once `migrations.done` resolves to true.
- **Medium, fixed:** `holdBackRefusedLogins` in `src/db/pool.ts` wraps `pool.connect`, which pg-pool's `query()` also uses. After `auth_failed`, `dns` or `tls` it replays that error for 30 s without a login. Startup migrations retry every 15 s, or 60 s for those three.
- **Low:** `/health/container` no longer names the reason (`/health/ready` still does, for the Live watch). The ENOENT certificate rule now needs a `/certs/`, `.crt` or `.pem` path ("concert" no longer matches). The `verify-deploy.yml` comment was updated.
- **Left as is (low):** pg-pool's "timeout exceeded when trying to connect" also appears when the app leaks clients, and it reads as `timeout`. No leak is known.
- **Tests:** `test/api/health-database.test.ts` (confirmed vs unproven container, pending guard with the database back, Run 70), `test/db/pool-guard.test.ts`, container unit tests (`onPending`, `done` boolean, slower setting retry) and the end-to-end start (503 container check, jobs wait).

Signature: Claude (Claude Code, cloud session), 2026-12-06.

## Checkpoint ChatGPT — 2026-12-05, after PR #118

- Repository `takatakca/Alkao.ca`, `main`: release baseline `5f3481d04aee3780c2c2bdd6700a583a55f7298e` (PR #118 merged), CI 47590450164 and Package 47590450118 SUCCESS.
- Current code task: secure Coolify deployment preflight, commits `b353924d02c353865a4403680dc4ad982cf1ac86` (WORKLOG claim) and `768283a1874a4adfc4f3ba7b0979dc19a641b682` (source). Files: `.github/workflows/deploy.yml`, `scripts/coolify-deploy-guard.mjs`, `test/ops/coolify-deploy-guard.test.ts`. Only a single HTTPS resource UUID webhook is allowed; no tag/preview dispatch; a 2xx response MUST contain one queued deployment for that exact UUID; remote text and URL are not written to the public log. The CI/Package of the source commit must be checked live before reporting validation.
- Operational diagnosis: Deploy run 47590763857 FAILED at preflight (empty GitHub secrets `COOLIFY_WEBHOOK`, `COOLIFY_TOKEN`); Live run 47586821887 FAILED (`/health` returned 503: no running healthy container). Since 2026-12-01 the Coolify `DATABASE_URL` is believed to contain the old password after the shared Supabase instance was reset for FLEXS. This is **not fixed by code**.
- Live connected Supabase read-only check on 2026-12-05: project ALKAO `ysghtkallwuoodwqgkjm` is ACTIVE_HEALTHY; database `alkao_meta.schema_migrations` has 48 rows vs 49 migration files on `main`. Exact missing file: `20261205000100_alkao_voucher_snapshot.sql`. `ticketing_payment_accounts` has 0 rows. No secrets, writes or PII were read.
- Issue [#119](https://github.com/takatakca/Alkao.ca/issues/119) NEW P0 for outage and missing configuration. Old issue #84 is CLOSED; do not refer to it as active.
- **Owner/operator action required:** correct ALKAO's `DATABASE_URL` privately on existing Coolify application, configure health check `/health/container`, redeploy `main` with source SHA, and provide GitHub Actions secrets `COOLIFY_WEBHOOK` and `COOLIFY_TOKEN` (deploy-only). Back up and verify the exact DB before applying the one pending migration. Do not reset or clone the FLEXS/shared DB, do not create a billable Supabase project. Then validate `/health` build, `/health/ready` database up and schema current, Live and Deploy+Verify.
- Further commerce blockers: no Havana Stripe Connected account, no live Connect/payment verification, no proof of SMTP delivery, no future published Havana event or audited tax decision. Treat all as pending, not simulated.
- SMTP-only clarification: older references to Resend below are historical; no Resend sender, webhook or API is used. The only active `RESEND_*` reference is the `check:golive` warning for stale server variables.
- NEXT exact independent task: check the source commit's CI, fix any red test, then advance merchant-voucher counter-code redemption or another documented NEED on issue #109 without opening a live payment gate. Preserve author history, PR #118 and TAKATAK tenant scopes. No automatic agent restart configured.


## Run 113 — database outages named; first live sale list (2026-12-05)

- **Outage of 2026-12-01.** The shared Supabase project `ysghtkallwuoodwqgkjm` (ALKAO and FLEXS) had its database password reset for FLEXS's deploy. Supavisor logs: `password authentication failed for user "postgres"` from 16:33:18 UTC, every few seconds since. Fix: owner puts the current password in Coolify `DATABASE_URL`.
- **`src/db/availability.ts`:** `databaseFailure(error)` maps connection errors to safe codes (`auth_failed` 28P01/28000, `no_database` 3D000, `too_many_connections`, `unknown_tenant`, `dns`, `unreachable`, `timeout`, `tls`); SQL errors return null. `DATABASE_FAILURE_FIX` holds the French fix; nothing ever prints the error text.
- **Health:** `/health/ready` adds `reason`. New `/health/container` (Dockerfile HEALTHCHECK): 200 when the database is down, 503 only when `schema` is `behind` (Run 70 kept). Coolify's own health-check path must be `/health/container` too, or it still removes the container.
- **Errors:** `errorResponse` turns a connection failure into 503 + `Retry-After: 60`: the bilingual `MAINTENANCE_PAGE` for HTML GETs outside `/v1/`, else `service_unavailable`. Logged once a minute with the code only.
- **Start:** `startMigrations` (src/ops/container.ts) retries migrations every 30 s when the database is out of reach; a SQL failure on a reachable database still stops the container (`fatal`).
- **Pool:** `connectionTimeoutMillis: 10_000` and a pool `error` handler (an idle connection dropped by a database restart used to crash the process).
- **Live watch / check:golive:** `readinessReason` turns `reason` into the fix line.
- **Tests:** `test/db/availability.test.ts`, `test/api/health-database.test.ts`, container unit and end-to-end tests (unreachable database: serves, names, maintenance page, no secret in the log), live-watch and gate list.
- **Production facts read on 2026-12-05 (read-only):** Havana client `2e338942-…` (commission 300 bps), brand `8556a9e4-…`, entitlement active, one owner; appearance and refund policy set, `show_on_alkao` false; only the Halloween 2026 draft (past dates); `ticketing_payment_accounts` empty; no order.
- **Scanner fact:** an offline manifest is valid 10 minutes (`MANIFEST_TTL_SECONDS`); with no network at all, the offline scanner answers `manifest_expired` after that. Lengthening it is a security decision for the owner.

Signature: Claude (Claude Code, cloud session), 2026-12-05.

## Run 112 — voucher expiry reminder (2026-11-13)

- **Queue:** `queueReminders` now runs `queueSessionReminders` (Run 23, unchanged) plus `queueVoucherExpiry`.
  - `queueVoucherExpiry` inserts outbox kind `voucher_expiry` for paid voucher orders whose session `ends_at` falls within `VOUCHER_EXPIRY_DAYS_BEFORE` (7) days.
  - Only orders paid more than 12 h ago, with a valid ticket not yet admitted. The Brand's `reminder_emails` and buyer erasures are respected.
  - One per order: the outbox's unique key.
- **Worker:** the `voucher_expiry` branch skips `session_cancelled`, `voucher_expired` (window over) and `vouchers_redeemed` (all scanned since). It sends `voucherExpiryEmail` with the unredeemed count and the QR codes.
- **Tests:** `test/delivery/voucher-expiry.test.ts` (4). The worker drops e-mails waiting more than 72 h, so delivery tests use a clock near the real one.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 111 — /offres and share links (2026-11-13)

- **Page:** `renderHome({ mode: "offres" })` forces `deals` and drops `period`.
  - Its `link()` base is `/offres` and its canonical is `${origin}/offres`.
  - The language switch stays on `/offres`.
  - There is no deals chip and no Passés switch.
  - Route: `GET /offres` in `src/api/home.ts`. It is in the sitemap and 404 on white-label installs.
- **Sharing:** `sharedUrl()` and `shareRow()` in `home-view.ts`.
  - Plain links to facebook.com/sharer, twitter.com/intent/tweet, wa.me and mailto, with `rel="noopener noreferrer"` and no third-party script, so the CSP is unchanged.
  - The copy button is `[data-copy-link]` in `home-ui/home.js`, hidden without a clipboard.
- **Tests:** `test/api/offres-page.test.ts` (4), and axe covers `/offres`.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 110 — limit per buyer (2026-11-13)

- **Model:** `ticketing_ticket_types.limit_per_buyer` (1–1000), and `TicketTypeRule.limitPerBuyer`.
- **Cart:** `validateCart` adds `above_limit_per_buyer` when one cart passes the limit.
- **Checkout** (`createOrderFromHold`, after the buyer upsert, which locks the buyer row):
  - it sums the buyer's order lines for each limited type, counting `paid`, `partially_refunded`, and `pending_payment` while their hold is active and unexpired;
  - past the limit it throws `limit_per_buyer` (409);
  - it returns no details, on purpose: checkout is anonymous, so an e-mail's purchases must never leak.
- **Known limit:** the limit is per e-mail address. A second address is a second buyer, as on Groupon. Identity checks (LIVE ID) are a later roadmap item.
- **Tests:** `test/payments/limit-per-buyer.test.ts` (4).

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 109 — merchant vouchers (2026-11-13)

- **Model:**
  - `ticketing_events.voucher`: the event's sessions are validity windows, not show times.
  - `ticketing_ticket_types.value_cents`: the face value, admissions only, above the price (`ticketing_ticket_types_value_ck` → `value_must_exceed_price`).
  - `page.terms`: the fine print.
- **Sale:**
  - `isSessionSellable` and `listPublicSessions` sell a voucher's window until it ends.
  - `createSession` requires an end for a voucher (`voucher_needs_end`).
  - The scanner window already follows the session; no gate change.
- **Display:**
  - `offerOf` (home-view) ranks presale → value → coupon.
  - Vouchers stay out of the week rail, the agenda and the Event JSON-LD.
  - The shop shows the validity, the struck value and the Terms section.
  - The tickets e-mail and page say « Bon valide jusqu'au … ».
- **Emails:** `queueReminders` skips vouchers. An expiry reminder is a NEED item (roadmap 5).
- **Not changed:** transfers of a voucher are refused once its window has begun (transfers are off by default). « Offrir un bon » is a WANT item.
- **Tests:** `test/api/vouchers.test.ts` and `test/ui/voucher-ui.test.ts`.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 108 — ALKAO Offres roadmap (2026-11-13)

- Owner's order: Groupon/Tuango/PromoRabais-style presale and discount platform; most premium and secure; recycle takatakca repos; TAKATAK-V1 stays the control plane; signed notes on GitHub and Drive before, during and after every step.
- Read `docs/ALKAO_OFFRES_ROADMAP.md` and issue #109 before starting an offers item; tick it in the issue when merged.
- `test/a11y/axe.test.ts` adds a presale and audits the spotlight and `?offres=1` in a new browser context (the home is cached 60 s by the browser).

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 107 — alkao.ca premium: presales and discounts up front, GROUPE TAKATAK (2026-11-13)

- **Owner's request (2026-11-13):** "Finish ALKAO to a premium level (presale discount for events and all). We offer discount. Promote with TAKATAK-V1 information." Report on main, signed, on GitHub and Google Drive.
- **Code:** `src/api/home-view.ts` (`dealsSection`, `toolsSection`, `takatakSection`, `offerOf`, `takatakUrl`, the `offres=1` filter, the struck regular price, deals first in the carousel, header and footer links), `src/api/home-copy.ts` (FR/EN words, FAQ `preventes`), `home-ui/home.css` (Run 107 block, header fix 1101–1300 px).
- **Rules kept:** every price, saving, end date and limit comes from the organizer's settings through the gated catalog; nothing appears without an offer on; the featured offer is the largest saving per ticket in percent, and an amount coupon (off the whole order, `src/domain/pricing.ts`) never outranks a percentage. No countdown on the home (the shop keeps its own, Run 101). Brand colours only (BRAND.md): no status colour for a saving.
- **TAKATAK information:** read-only from takatak-v1 main `ecc7d48` (`service-pages.ts`, `promotions/catalog.ts`); takatak-v1 was not changed. Its live site could not be reached from the cloud session; the routes were checked in its source and in its own proof folders.
- **Tests:** `test/api/home-deals.test.ts` (8 new Run 107 tests, Run 97 tests moved to the new section) and `test/api/home.test.ts` (spotlight from the database's prices).
- **Next:** see `docs/TASK_QUEUE.md`, Run 107.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

### CI correction — 2026-11-07

Candidate681d3de CI42361152569 passed725 tests but timed out in the unchanged English checkout test: J+25 crossed from November into December, while the test skipped the month selector. `test/ui/shop-ui.test.ts` now deliberately uses J+65 and selects its English calendar month before the existing session, free-checkout, buyer-language, QR and French-switch assertions. No application behavior, assertion or timeout was weakened. Re-run exact updated-candidate CI before merge/deployment. Earlier documentation-only scope now also includes this focused test correction.

Backup follow-through: initial public/meta archive missed private helper functions; the completed archive includes public, alkao_meta and alkao_private,330631 bytes/mode600, SHA2568739e5ff87b4503bcc1171050ba60a819ae39965ad3fe56142deae971d32c91f. Restored successfully in network-isolated disposable PostgreSQL17:48 application tables,45 migrations. Temporary restore container removed; private archive and old image retained. No production restore.

Signature: Codex — ChatGPT Work.

## Current release checkpoint — 2026-11-07

Owner-authorized sequential review, signed before/during/after notes. Baseline main `d95a50f5e2eba7e1184bd5cd4a2c32576cc05066` already includes Run106 (#106): CI 41776523038 and Package 41776522688 succeeded. Integrate historical PR #105 and Claude's completed Run106 WORKLOG commit `a1158588389348ada05848bec58dfcfc556a5ae4` in separate merge commits, preserving ancestry. Prior catalog/CI and KLEAN note branches have their file content already integrated; an old Oct8 MochaHost operations claim is historical, not new deployable application code.

Preceding pushed claim: `a8339717e444a8c20907317100abe812a9ac6983` on `codex/sequential-release-20261107`. This integration changes documentation only. Local Node22 typecheck, migration policy and secret checks pass; exact candidate/main CI is still required. No test was invented for a documentation-only edit.

**Actual host found:** Contabo VPS2, Coolify production application 16, UUID `vrwfovdfdu9xnfl3pfmrxyfd`, `takatakca/Alkao.ca`, branch main, `/Dockerfile`, port8787. Domains alkao.ca/www.alkao.ca and billets.promohavana.ca/www.billets.promohavana.ca. Separate old trial application14 is not production. `/health` reports old SHA `4b69190ad47ec487174cc0d5faff6332291b48ae`; `/health/ready` reports database up/schema current. Native last deployment `gvmtvr6be7nqbxgmehr85bhp` finished 2026-10-26. Observed workers/migrate-on-start true, transfers false; no settings changed.

**Deploy failure explained:** run41776955361 failed because both GitHub deploy secrets were absent; verify job skipped. Do not claim automatic deployment repaired by a manual native deployment. A future token/setup task remains separate; never print secret values.

**Next exact steps:** complete private same-host database backup/restore check and retain old image; compare final app diff (no dependency, Docker or migration changes since old runtime), require full exact-SHA CI, queue only the verified idle production target, verify exact `/health` SHA, ready, homepage/past filters/assets and domain aliases. Append final provider/job/SHA receipt on PR #105/new integration PR, issue #84 and the authorized Drive ledger after release; do not create a docs-deploy loop merely to embed its own SHA. Current checkpoint does not claim publication yet.

No paid ticket purchase, event publication, Stripe/Resend credential change, transfer activation, DNS change, or customer data disclosure is authorized by a repo note. Existing provider acceptance work remains separate.

Signature : Codex — ChatGPT Work.

## 2026-10-28 — automatic deployment

- Found: no merge reached alkao.ca by itself. Every `Verify deployment` since 10-22 failed, and alkao.ca moved only after a manual Coolify Redeploy (cd5f679, then 4b69190).
- `.github/workflows/deploy.yml`: after a green `CI` on a push to `main` (never a fork), check that `main` is still that commit, POST Coolify's deploy webhook with a Deploy-only token, then call `verify-deploy.yml` with the SHA.
- `verify-deploy.yml` is now `workflow_call` + `workflow_dispatch` and waits 20 × 30 s.
- Secrets `COOLIFY_WEBHOOK` and `COOLIFY_TOKEN` live only in GitHub. Owner steps: `docs/ALKAO_DEPLOY_COOLIFY.md`, "Automatic deployment". Until they are set, Deploy fails and names them.
- Coolify's own Auto Deploy stays off, so a commit that fails CI is never deployed.

## Run 106 — past events and the filter bar on alkao.ca (2026-11-04)

- `src/db/catalog.ts` `listPastEvents`: published events whose non-draft, non-cancelled dates are all over, the last one within 365 days (24 per Brand, the last 6 dates each).
- `src/api/app.ts`: `HomeBrand.past`; a Brand with only past events is still listed.
- `src/api/home-view.ts`:
  - `?periode=passes`, and `ask`, the query without date, price, sort or agenda in the past;
  - `pastCard`: "Terminé", the last date, the date count, "Voir l'événement"; no price, purchase, favourite or quick view;
  - the filter bar: « À venir / Passés » with counts, "Quand" and "Catégorie" menus (only choices with events), removable active-filter chips, "Tout effacer", sticky on wide screens (`home.css`);
  - nothing on sale but a past: "Aucun événement à venir pour le moment" and "Voir les événements passés (N)".
- Past events never enter the search data, favourites, the sitemap or JSON-LD.
- Why an event is missing from alkao.ca, and the five conditions: `docs/ALKAO_CA_VITRINE.md`.
- Tests: `test/api/home-past.test.ts` (5, with a mutation check on the cancelled-date rule) and `test/ui/home-past-ui.test.ts` (2, Chromium on a computer and a phone). `npm run qa`: 725 passed, 1 skipped (door sale at night).


## 2026-10-26 — alkao.ca back online

- Checked 2026-10-26 07:50 UTC: `https://alkao.ca/health` and `/health/ready` answer 200, build `cd5f679` (Run 105). The outage that began on October 22 (Run 102) is over.
- alkao.ca lists no event on sale yet: Halloween Havana is still a draft. promohavana.ca still sells through Weezevent.
- Owner steps left, in `docs/CE_SOIR_HAVANA.md`: live Stripe keys and webhook, Resend, Havana's Stripe onboarding, a test purchase, then publish. The 31st moves to ALKAO only if they are done by October 28.
- The full conversation since day 1 is kept by the owner, outside GitHub (this repository is public). Never commit it.


## Run 105 — the return offer (2026-10-24)

- Migration `20261125000100_alkao_return_offer.sql`: `ticketing_events.return_offer_promo_id`, an FK to a promo code of the same Brand.
- `src/db/promo.ts`:
  - `returnOfferFor` gives the offer only while it can be used: the code is active, started, not ended, not used up and not a partner code, and its event is published with a session on sale.
  - `returnOfferChoices` lists the Brand's codes (no partner codes, none that have ended).
  - `setReturnOffer` refuses a partner code (`partner_code_private`) and a code that is not the Brand's (404), and writes an audit row.
- Routes: `GET` and `PUT /v1/admin/…/events/:id/return-offer` `{ promoCodeId | null }`.
- Buyers:
  - `GET /v1/public/…/orders/:id` adds `returnOffer` to a paid or partly refunded order;
  - the tickets page shows the card "Votre prochaine sortie", whose link applies the code (`?coupon=`);
  - the tickets e-mail carries the same offer, in text and HTML (`offerLines`, absolute link from `publicUrl`).
- /ops: the "Offre de retour" picker on the event page, with what buyers see now.
- Tests: `test/payments/return-offer.test.ts` (3) and `test/ui/return-offer-ui.test.ts` (2).
- Merged cd5f679 (PR #100). alkao.ca still needs the Coolify Redeploy (Run 102).


## Run 104 — price phases (2026-10-24)

- Migration `20261124000100_alkao_price_phases.sql`:
  - `ticket_types.sales_start_at`;
  - `ticketing_ticket_types_sales_window_ck` (start < end), mapped to `sales_window_invalid` (422).
- `rulesOnSale` treats a type before its start like one after its end: hidden, and refused in a cart (`inactive_ticket_type`).
- `admissionPriceFloors` and `eventDeals` (presales and passes) leave out phases still to come.
- The public event route adds `upcoming`: `id`, `name`, `presaleOf`, `priceCents`, `salesStartAt` and `salesEndAt` of the phases to come.
- Shop:
  - `nextPhase` shows "Ensuite : 25,00 $ (dès le …)" on a presale row, only when a later phase of the same regular ticket exists. The regular price is already struck through.
  - The minute clock also reloads when a phase starts.
- /ops:
  - the presale form takes a phase name ("Lève-tôt") and an optional start;
  - `PresaleCell` shows "À venir" and "dès le …", and the start can be edited.
- `duplicate.ts` moves the start with the sessions. `events:import` accepts `salesStartAt` through `CreateTicketType`.
- Tests: `test/payments/price-phases.test.ts` (4), and the Run 104 cases in `test/ui/presale-ui.test.ts` and `test/ui/presale-ops.test.ts`.
- Merged 3f6fed5 (PR #99).


## Run 103 — codes for partner companies (2026-10-24)

- The owner's goal: presales with coupons given out through companies (sponsors, employers, shops), so the buyer saves, the organizer saves on advertising, and buyers come back. Owner guide: `docs/PREVENTES_COUPONS.md`, "Les codes pour les entreprises".
- Migration `20261123000100_alkao_partner_codes.sql`:
  - `ticketing_promo_codes.partner`;
  - `ticketing_promo_codes_partner_private_ck` keeps partner codes private. It maps to `partner_code_private` (409).
- `src/db/promo.ts`:
  - `createPartnerCodes` makes 1 to 2,000 unique codes: the prefix from the company's name, then six characters from an alphabet without 0/O or 1/I/L. A collision is drawn again, and the audit gets one row per batch.
  - `partnerBatches` sums each company up on one line.
  - `partnerCodes` feeds the file, and `setPartnerActive` switches a whole batch.
  - `listPromoCodes` now leaves partner codes out.
- Routes (`/v1/admin/…/events/:id/`):
  - `GET` and `POST partner-codes`;
  - `PATCH partner-codes` `{ partner, active }`;
  - `GET partner-codes.csv?partner=`: code, value, uses, used, end, active, and the shop link with `?coupon=`.
  - Writes need `ticketing.catalog.write`, and so does the file.
- The quote answers `offer` (the company's name), and the shop shows "Offre …".
- `salesReport.promoCodes`: a partner's codes are one row (`code: null`, `partner`, `codesUsed`).
- /ops: the "Codes pour les entreprises" section (form, table, file, switch). The dashboard shows partner rows.
- Tests: `test/payments/partner-codes.test.ts` (6), and the Run 103 case in `test/ui/presale-ops.test.ts`.
- Merged d58dec6 (PR #98). alkao.ca still needs the Coolify Redeploy (Run 102).


## Run 102 — alkao.ca down since 2026-10-22; empty settings no longer stop the server (2026-10-24)

- **Live state (2026-10-24):**
  - `https://alkao.ca/health` answers 503 "no available server" (Traefik: no healthy ALKAO container). The Live workflow is red since 2026-10-22 12:05 UTC.
  - Verify deployment at 09:36 UTC on 10-22 still saw the old build 26a48ec, schema current. The container stopped between 09:36 and 12:05; nothing in GitHub says why.
  - promohavana.ca still sells through Weezevent: Promo Havana PR #29 was never deployed.
- **Ruled out:** the merged migrations (Runs 97–99). A database built at 26a48ec with data, then migrated with `main`, boots `scripts/container.ts` with `/health/ready` 200.
- **Probable cause:** a Coolify variable cleared instead of deleted (step 4 of `CE_SOIR_HAVANA.md`: `ALKAO_HOME_URL`), or a malformed pasted key. `EnvSchema` threw a `ZodError` at boot for `""`.
- **Fix:**
  - `settingsOf` in `src/config.ts` trims values and treats empty ones as unset. A bad value throws "ALKAO cannot start: fix NAME…", with names only and never values.
  - `check:golive` warns about an empty setting instead of failing.
  - `live-watch` explains a proxy 502–504.
- **Tests:** `test/api/config.test.ts`, `test/ops/golive.test.ts`, `test/ops/live-watch.test.ts`.
- **Owner steps:** the top of `docs/CE_SOIR_HAVANA.md`. Read the Coolify logs, delete or fix the variable, Redeploy, check `/health`.
- Merged 5b02c28 (PR #97). NEXT EXACT ACTION: the operator redeploys ALKAO in Coolify, and `npm run check:golive -- --url https://alkao.ca` must pass the health lines.


## Run 101 — presale countdown, presale and coupon results (2026-10-22)

- Shop (`shop-ui/app.js`):
  - in a presale's last 48 hours, its end date becomes "Se termine dans 5 h 12 min", on the row and in the hero (`endsIn` and `presaleEnd`);
  - a minute clock runs only while a presale ends within 48 hours. At the end, the shop reloads the event, so the presale row goes away.
- Reports (`src/ops/reports.ts`, `salesReport`):
  - `ticketTypes` rows carry `presale` and `pass`;
  - new `promoCodes` rows: code, public, orders, discount, gross, refunded, under the same filters.
  - /ops shows both under "Détail des ventes".
- Tests: the Run 101 cases in `test/payments/presale-coupons.test.ts` and `test/ui/presale-ui.test.ts`.
- Merged f357d08 (PR #96).


## Run 100 — festival passes in the e-mails and on alkao.ca (2026-10-22)

- E-mails (`src/delivery/templates.ts`, `worker.ts`): the tickets and reminder e-mails take `passDates` from `orderPassDates` (`src/delivery/db.ts`), which lists the other dates of the order's valid pass tickets, cancelled dates aside. They add "Valide aussi : …" and "Votre passe entre une fois par date, avec le même code QR."
- alkao.ca:
  - `eventDeals` also returns the cheapest pass on sale;
  - a card with two dates or more shows "Passe festival · N dates" (the `is-pass` ribbon, ticket icon) when no presale or coupon is on;
  - a pass is never a deal, so it stays out of the "Préventes et rabais" rail.
- Tests: the e-mail case in `test/scanner/festival-pass.test.ts`, and the pass ribbon in `test/api/home-deals.test.ts`.
- Merged f9095a7 (PR #95).


## Run 99 — catalog files with presales, passes and coupons; coupons kept off presales (2026-10-22)

- `events:import` (`src/ops/events-import.ts`):
  - a ticket type may name its regular ticket with `presaleOfCode`. The regular tickets are created first, then each presale is checked against `CreateTicketType`, so the Run 97 rules still apply;
  - `pass: true` makes a festival pass;
  - `promoCodes` (`CreatePromoCode`) creates codes and public coupons;
  - as for the rest of the file, a code already there is kept as it is. The result lists `promoCodes: { created, kept }`.
- Migration `20261122000100_alkao_coupon_excludes_presales.sql`: `ticketing_promo_codes.excludes_presales`.
  - `discountBase` in `src/domain/pricing.ts` takes such a code off the regular-price lines only. Quote lines carry `presale`, for carts and for hold items alike (`lockHoldForCheckout`), so the quote, the hold and the checkout agree.
  - A cart of presale tickets only is refused with `promo_code_invalid` and `{ reason: "presale_only" }` (`promoApplies`).
  - /ops: "Non cumulable avec la prévente" on creation, and a toggle in the codes table.
  - Shop: the coupon says "hors prix prévente" while a presale is on, and the refusal has its own message.
- Tests:
  - Run 99 cases in `test/ops/events-import.test.ts` and `test/payments/presale-coupons.test.ts`;
  - `test/ui/presale-ui.test.ts` and `test/ui/presale-ops.test.ts`.
- Merged 7b17b0a (PR #94).


## Run 98 — festival passes (2026-10-22)

- One ticket, one QR code, valid once at every session of its event on sale when it was bought (a weekend, a three-day festival). Owner guide: `docs/PASSES_FESTIVAL.md`.
- 98a, data (migration `20261121000100_alkao_festival_passes.sql`):
  - `ticket_types.pass` (admission only, never `open_date`).
  - The order and ticket belong to the first covered session. The other sessions' seats are rows:
    - `ticketing_hold_pass_seats` while in the cart;
    - `ticketing_ticket_pass_seats` once paid.
    Triggers move `reserved_count` and `sold_count` on each session, so the capacity CHECK protects every day.
  - Locks follow the sessions' time order on creation and release. `expireStaleHolds` runs for each covered session, in order.
  - `ticketing_scans_one_admission` is now unique per (ticket, session).
  - The scanner admits a pass at a covered session (`passCovers`). Offline manifests and lookup by reference include pass tickets.
  - Refused: mixed carts (`pass_cart_mixed`), session change (`pass_cannot_change_session`), transfer (`pass_not_transferable`).
  - Cancelling one session never refunds a pass (`cancellation.ts` skips pass tickets).
- 98b, buyers and staff:
  - Shop:
    - a "Billet d'un jour / Passe festival" switch; pass mode lists the dates and what is left (the fullest date's seats);
    - a pass-only event opens on the pass;
    - the hero offers the pass, and a click switches the panel to it.
  - Tickets page: "Valide aussi" lists the other dates. The calendar file adds one entry per date.
  - /ops: the "Passe festival (toutes les dates)" checkbox, and "· passe festival" in the ticket types table. A presale of a pass stays a pass.
  - Public availability and the waitlist no longer count lapsed pass carts' seats on the other days.
- Tests: `test/scanner/festival-pass.test.ts` (7) and `test/ui/festival-pass-ui.test.ts` (2).
- Merged 21cc80d (PR #93). The import and the coupon option followed in Run 99.


## Run 97 — presales and discount coupons, for any event (2026-10-22)

- The owner's new line of business: presales with discount coupons, for all kinds of events of one to three days. That means festivals, food, clothing sales, markets and fairs. Owner guide: `docs/PREVENTES_COUPONS.md`.
- 97a, data (migration `20261120000100_alkao_presales_coupons.sql`):
  - A presale ticket is an ordinary ticket type tied to the regular one (`presale_of`). Because it is an ordinary type, holds, payments, QR codes, scans and refunds work unchanged.
    - Its price stays below the regular price. A trigger checks both rows, either way round.
    - It must end on a date (`sales_end_at`), after a quantity (`quantity_limit`), or both.
  - `quantity_limit` counts the whole event in `ticketing_ticket_type_counts`, using the same triggers as add-on stock (Run 49):
    - a cart past the limit is refused with `ticket_type_sold_out`; a payment never is;
    - lapsed holds never count, even before the sweep;
    - a full refund gives the tickets back;
    - a session change moves nothing.
    Setting a limit later recounts. It is refused below what is already sold or held (`quantity_limit_below_committed`).
  - Promo codes gain `public` and `label`. `publicCoupons` returns the codes usable now, with what is left.
  - New categories: `gastronomie`, `mode` and `marches`.
  - Duplicating an event keeps its presales, against the copy's own regular ticket. The end date moves with the sessions.
- 97b, buyers:
  - Shop:
    - the presale row comes right before its regular ticket, with the badge, the saving rounded down, the regular price struck through, its end and what is left;
    - the hero shows the presale against its own regular price, never next to "À partir de";
    - coupon cards apply in one click, and `?coupon=CODE` applies one on arrival.
  - alkao.ca:
    - each card shows a deal ribbon ("Prévente −20 %" or "Coupon −15 %");
    - a "Préventes et rabais" rail appears from four events;
    - a presale with nothing left is no longer the "À partir de" price;
    - the three categories have Unsplash photos, credited in `home-ui/CREDITS.md`. Category guessing ignores "mode" and "marche" used alone.
- 97c, /ops:
  - "Prix de prévente" makes the presale ticket from a regular one. The ticket types table shows each presale's end and its sold or held count, both editable.
  - Promo codes: "Coupon public" with a name, "Copier le lien du coupon", and a switch between public and private.
  - Run 72's early-access codes are now titled "Accès anticipé (codes de prévente)".
- Tests:
  - `test/payments/presale-coupons.test.ts` and `test/api/home-deals.test.ts`;
  - the Run 97 case in `test/api/home.test.ts`;
  - `test/ui/presale-ui.test.ts` and `test/ui/presale-ops.test.ts`.
- Merged 2939a27 (PR #92). Festival passes followed in Run 98.


## Run 96 — what still stops Havana's sale, verified live (2026-10-22)

- Live on 2026-10-22:
  - `/health` build `26a48ec`, `/health/ready` schema current;
  - `check:golive --url https://alkao.ca`: only warnings, Stripe TEST mode and `/metrics` off.
- Codex (2026-10-21) did the following:
  - provisioned Havana;
  - imported Halloween as drafts: 24 and 31 Oct, 3,000 seats each;
  - saved appearance, refund policy and return origin;
  - set Promo Havana's three ALKAO variables.
- Still blocking, owner only:
  - live `sk_live_` key for the TAKATAK platform (Codex's Stripe connector reaches another account, "ALKAO.CA");
  - live Connect webhook secret;
  - a valid Resend key (the current one returns 400);
  - Havana's Stripe onboarding in /ops.
  Then a paid child ticket, e-mail, QR scan and refund, and only then publish.
- `alkao.ca/` answers 302 to `https://promohavana.ca/billets`. That is `ALKAO_HOME_URL` on the ALKAO Coolify resource, not code. The owner calls it a bug: the operator removes it and restarts. `checkLive` now warns on a home redirect (`src/ops/golive.ts`, test in `test/ops/golive.test.ts`).
- The owner ended Weezevent on 2026-10-22: "ENLEVE WEEZEVENT C FINI". Promo Havana PR #29 takes every Weezevent link out. It is merged (`4e38f98`) but not deployed, and was merged with its `qa` check red: the job never got a runner, like `main` since 16 October. Its 242 local tests pass, and the 2 failures already on `main` remain. Until ALKAO publishes, buy buttons lead to the read-only `/billets` preview.
- NEXT EXACT ACTION, for the operator agent with Coolify access:
  - remove `ALKAO_HOME_URL`;
  - after the owner's keys, redeploy ALKAO, then publish the two sessions once the test purchase passes;
  - redeploy Promo Havana.
  The owner's steps are the table at the top of `docs/CE_SOIR_HAVANA.md`.


## Run 95 — the owner chose B: everything on ALKAO (2026-10-20)

- `docs/CE_SOIR_HAVANA.md` now follows choice B, in this order:
  1. ALKAO goes live and a test purchase succeeds;
  2. the import runs with a cautious capacity;
  3. Promo Havana gets its three ALKAO variables. It switches on its own once ALKAO has sellable dates (`resolvePublicTicketing` in promohavanaca), so the sale never stops;
  4. Weezevent closes the same day;
  5. each Saturday's capacity is raised in /ops to the real capacity minus that Saturday's Weezevent sales.
- At the gate, the tickets already sold on Weezevent stay valid. They are scanned with Weezevent's app; ALKAO tickets with /ops Scanner.
- Refund policy: Havana publishes none for Halloween. A proposed text is in step 6, waiting for the owner's approval.
- Still missing from the owner: the real capacity per evening, and approval of the policy.
- NEXT EXACT ACTION: the operator and owner follow `docs/CE_SOIR_HAVANA.md` before Friday 23 October. No code change is needed.


## Run 94 — Havana's Halloween page, ready to load, and the owner's go-live list (2026-10-18)

- Branch `claude/amazing-pascal-tppqd4`. The owner wants Havana live on alkao.ca tonight.
- `catalogs/havana-halloween-2026.json` now carries the full Run 93 page, taken only from promohavana.ca and havanaresort.ca:
  - format, summary and the notice;
  - 5 highlights, 6 gallery photos (`https://www.promohavana.ca/photos/…`), 4 steps;
  - 6 FAQ answers;
  - what each ticket includes.
  No price, date, capacity or refund policy was invented: capacity is still `--capacity`, and the policy is the owner's to write in Apparence.
- `events:import --update-page` (`src/ops/events-import.ts`): on an event already there, it takes the texts, photo, facts, page and ticket descriptions from the file, with audit rows. It never touches dates, prices or status. Without the flag, a kept event is left as /ops made it.
- `docs/CE_SOIR_HAVANA.md`: the owner's checklist (who, where, exact values):
  - the decision: Weezevent keeps selling with a separate ALKAO quota (A), or everything moves to ALKAO (B);
  - Coolify env and redeploy, the Stripe Connect webhook, `control:apply`;
  - Havana's Stripe, the import, Apparence, `check:golive` and a real test purchase.
  `docs/HAVANA_SUR_ALKAO.md` points to it.
- Live check on 2026-10-18 (`check:golive`): alkao.ca answers on an old build, Stripe is not configured, and Havana is not provisioned. promohavana.ca still sells with Weezevent.
- Test: the Run 94 test in `test/ops/events-import.test.ts`.
- NEXT EXACT ACTION: merge the Run 94 PR when green. The owner and the Coolify operator follow `docs/CE_SOIR_HAVANA.md`. Nobody without server access can make it live.


## Run 93 — the event page in full, on the model of the big ticketing sites (2026-10-18)

- Branch `claude/amazing-pascal-tppqd4`. The owner sent the Fever page of a Montréal exhibition as the reference. ALKAO keeps its own look and invents nothing: no stars or reviews, no booking fees, no discount badges, and urgency only when true.
- 93a, data:
  - Migration `20261110000100_alkao_event_page.sql` adds to `ticketing_events`:
    - `duration_minutes`;
    - `format`;
    - `page jsonb`, holding summary, notice, highlights, gallery, steps and faq.
  - The API checks it with `EventPage` in `src/contracts/api-v1.ts`: plain text, https photos, counted lists. The database checks it too: bounds, an object, 64 KB.
  - It is public with the event, kept by a duplicate, and accepted by `events:import`.
  - The public event now gives each ticket type's `description`.
- 93b, /ops: "Page de l'événement", under the event's Fiche.
  - Duration, format, summary and notice.
  - The highlights, gallery, steps and FAQ lists, each item with move up, move down and remove.
  - With the assistant on: "Rédiger la page avec l'assistant", via `POST …/events/:id/assistant/page`.
    - It writes the summary, highlights, steps and FAQ from the facts, including the refund policy.
    - It keeps the photos already chosen.
    - The same checks in code apply, plus a ceiling on the number of items.
  - The ticket types table gets "Dire ce qui est inclus", shown under "Plus d'infos".
- 93c, shop (`shop-ui/`):
  - Hero: dates as a range, the address, the facts (duration, format, summary, age, language), and a "Réserver" price card.
  - Section tabs that stay in view and follow the reading.
  - Points forts as a rail; Galerie as a mosaic opening the viewer, now with previous and next; Le jour J as a timeline; the notice under the description.
  - The venue with its Google map, loaded only when the buyer asks: `frame-src https://www.google.com` on the shop only.
  - The FAQ: the organizer's questions, then answers from the page's own facts.
  - A calendar replaces the date strip: months, days, then the hours of the day. Door sales keep the hours of the day.
  - The Continue button shows the total.
  - The Brand's rail is now "Vous aimerez aussi".
- Tests:
  - `test/api/event-page.test.ts`;
  - the Run 93 test in `test/ui/shop-ui.test.ts`, whose `pick()` helper goes month, then day, then hour;
  - in `test/ai/assistant.test.ts` and `test/ui/assistant-ui.test.ts`, the page editor and its draft;
  - axe covers the calendar.
- NEXT EXACT ACTION: merge the Run 93 PR when green. The owner fills Havana's page in /ops (photos, highlights, FAQ). Coolify #84 still blocks every deploy.

## Run 92 — executive pass: firm copy, /ops overview, writing assistant (2026-10-17)

- Branch `claude/amazing-pascal-tppqd4` → PR #86. Three parts:
  - 92a, home: firmer, factual copy (FR/EN) and a calm design (no glows, gradient text, pulses or blobs). The "Assistant ALKAO" on the home stays, with no fake typing.
  - 92b, /ops: the dashboard as an executive overview (`ops-ui/app.js`). Front only. It shows:
    - six KPI tiles, with a comparison to the period just before;
    - a daily net sales chart (SVG, with a data table);
    - the brut-to-net statement;
    - the next sessions with sold / held / free bars;
    - the ticket mix, by code: `/reports/sales` has no ticket type names.
    - The tables and CSV exports are kept under "Détail des ventes".
  - 92c, /ops: writing assistant. It drafts a campaign (e-mail or text) or an event description from the Brand's catalog.
- 92c, assistant:
  - `src/ai/writer.ts` calls Claude through `@anthropic-ai/sdk`, pinned at 0.131.0. Settings: structured output, effort `low`, `fallbacks: "default"`.
  - `src/ai/drafts.ts` builds the facts from the catalog, holds the rules, and checks every answer in code. A draft is refused for a price, a percentage, a discount or a code absent from the catalog or the brief, for a link, or for an unknown placeholder. After a refusal there is one retry, then staff get the reasons (422 `assistant_draft_rejected`).
  - No buyer or customer data is sent.
  - Routes: `POST …/assistant/campaign` and `POST …/events/:id/assistant/description`.
  - Daily ceiling per Brand: `ALKAO_ASSISTANT_DAILY_LIMIT`, counted from Journal rows `assistant.drafted`.
  - `GET …/status` returns `assistant: true|false`.
- Assistant flags: OFF by default. It needs `ALKAO_ASSISTANT_ENABLED=true` and `ANTHROPIC_API_KEY` on the server (the owner types the key). The service is paid per use; the cost table is in `docs/ASSISTANT_REDACTION.md`. `check:secrets` now also catches Anthropic keys.
- Tests: `test/ai/assistant.test.ts` and `test/ui/assistant-ui.test.ts`. They use a fake model (`test/helpers/writer.ts`) and never reach the network.
- NEXT EXACT ACTION: merge the Run 92 PR when green. Then the owner decides whether to turn the assistant on (`docs/ASSISTANT_REDACTION.md`). Coolify #84 still blocks every deploy.

## Runs 90–91 — premium buyer pages and Havana's events on alkao.ca (2026-10-17)

- Branch `claude/amazing-pascal-tppqd4` → PR #85. Front only for Run 90: no migration, no server logic, no new dependency.
  - 90a `shop-ui/`: event page as a ticket center (photo hero with zoom, sticky ticket panel, live quote, total bar, other events rail), brand list, checkout, thanks and resume screens.
  - 90b `buyer-ui/`: ticket wallet (carousel of ticket cards, full-screen gate view with Screen Wake Lock, print, offline cache v2).
  - 90c: venue pages in the home's look, compact home filter menus, full-screen photo viewer (`home-ui/home.js`), e-mail landing pages restyled (`src/api/simple-page.ts`). The shop and tickets CSP gained `font-src 'self'`.
- Run 91: `npm run events:import` (`src/ops/events-import.ts`, `scripts/events-import.ts`) loads one event from a file. `catalogs/havana-halloween-2026.json` holds Havana's owner-approved Halloween catalog (adult 25 $, child 5+ 12 $, Saturdays 14 h–22 h). Capacity is never guessed: `--capacity`. Owner steps in French: `docs/HAVANA_SUR_ALKAO.md`.
- Why Havana is not on alkao.ca: the live service has no opted-in Brand, and Havana was never provisioned in production ALKAO. Promo Havana has no `ALKAO_CLIENT_ID`/`ALKAO_BRAND_ID`, and the public API answers 404. This needs the operator (Coolify #84, `control:apply`, Stripe), then one `events:import`.
- Local QA: 88 files, 625 tests before Run 91, plus 6 for the import. `test/ui/offline-cross-tab.test.ts` needs `ALKAO_CHROMIUM_PATH=/opt/pw-browsers/chromium` in cloud containers.
- NEXT EXACT ACTION: merge PR #85 when green; operator follows `docs/HAVANA_SUR_ALKAO.md`.

## Run 89 — degraded incident archive must not blank the scanner (2026-10-16)

- Repo `takatakca/Alkao.ca`, branch `main`. Previous functional SHA `427668f7f2a5700e25b294976d0c011bc9aafe28` passed CI 38960997547 and Package 38960997727. Run 88 documentation commit `e9fe3e76a943cb1f78b9e48ed49556d24f87b8ff`; its CI was cancelled when Run 89 began, Package 38961620983 succeeded. Strict Verify deployment 38961326402 for Run 88 source **FAILURE**: live Coolify did not attest matching build SHA.
- Run 89 worklog claim `6ae3b48f5c6e14dd1d03e39c2c84d564f6e27d6d`. Functional code SHA `8b06cf8368d3a639f607d64a52610ff545fcc04f`. Files: `ops-ui/offline.js` catches failed/corrupt local incident-report archival during automatic 24-hour post-close cleanup and retains original local audit with `incidentArchiveFailed=true`; `ops-ui/app.js` displays an accessible, explicit red warning; `test/ops/offline-incidents.test.ts` checks that expired audit remains available and archiving resumes after storage recovery.
- Run 89 source `8b06cf8368d3a639f607d64a52610ff545fcc04f` passed **CI SUCCESS** 38962087021 (TypeScript, migrations, secrets, full tests) and **Package SUCCESS** 38962086850. Docs-only follow-up SHA has its own CI/Package. This is a client-only safety fix; no DB migration, customer secret, production environment variable or feature switch changed.
- Live deployment remains UNVERIFIED. Issue #84: Coolify operator must attest source SHA at `/health`, dedicated ALKAO DB and backup, authorized migrations, rotated secrets, provider Resend/Stripe and field scanner pilot. Preserve Promo Havana PR #53. Global/Brand ticket transfer switches remain default OFF.
- NEXT EXACT ACTION: verify main HEAD and Run 89 GitHub Actions; fix failures; test real offline devices and corrupted localStorage recovery; confirm Coolify/DB and release only with authorized operator. No external agent restart orchestrator was configured.


## Run 88 — durable offline reconciliation incident ledger (2026-10-16)

- Repo `takatakca/Alkao.ca`, branch `main`. Starting source/head `afa7f7f6860db42ab8f45d6010372383c48bc577`: CI 38958567201 **SUCCESS**, Package 38958567344 **SUCCESS**; strict Verify deployment 38958883411 **FAILURE** (live build SHA not attested). Separate Havana PR #53 remains active.
- Run 88 claim `8d6bd905926bff00778f666f3a2a1c2f3bcaff0a`. Feature commit `e0dbc920cbae98e2d79a19ffd3d3ae22f7957091` adds a client-side, per-session incident ledger: `ops-ui/offline.js` records sanitized credential IDs, server outcomes, dates and historical counts (never a full QR secret), offers CSV generation and archives confirmed discrepancies before mode exit; `ops-ui/app.js` displays a local incident panel and CSV export after exit. `test/ops/offline-incidents.test.ts` exercises conflicts, sanitization, legacy counts, corrupt/quota-failed storage and invalid acknowledgments; `test/ui/offline-cross-tab.test.ts` verifies real Chromium persistence across tabs/reload.
- Initial CI 38960644810 failed ONLY test TypeScript TS7016 on a multiline browser JS import; no migration or security scan ran. Follow-on commit `427668f7f2a5700e25b294976d0c011bc9aafe28` corrects the import and safeguards the 24-hour post-close automatic cleanup: archive unresolved discrepancies before deleting temporary manifest, or preserve it if local storage refuses the archival write.
- Run 88 source `427668f7f2a5700e25b294976d0c011bc9aafe28` passed full CI **SUCCESS** 38960997547 (TypeScript, migrations, secrets, unit and Chromium tests), Package **SUCCESS** 38960997727. A docs-only commit will trigger separate workflow runs. Source files `ops-ui/offline.js`, `ops-ui/app.js`, `test/ops/offline-incidents.test.ts`, `test/ui/offline-cross-tab.test.ts`; no database migration, payment/worker environment variable or production flags touched.
- **Deployment still UNVERIFIED.** Coolify issue #84: authorized operator must verify separate ALKAO DB, backups, migrations, key rotation, `SOURCE_COMMIT` in build, current `/health` SHA, readiness, Resend/Stripe and physical scanner pilots. Both transfer release flags OFF. No Coolify access or external restart orchestrator was confirmed.
- Exact next: inspect current main + newest CI/Package; resolve test failures; field-test iOS/Android devices, multi-gate reconciliation and discrepancy triage with real operator; obtain authorized Coolify backup/migration/release evidence. Preserve PR #53 without interference.


## Run 87 — multi-tab offline scan storage locks (2026-10-16)

- First Chromium test run 38957592844: TypeScript, migrations, secrets and 606/607 tests passed; one browser test failed because Vitest rewrote a dynamic import inside `page.evaluate`. Commit `fa9153282e643700de8ee15ff998774be147121c` fixes the test harness by loading the browser module in its actual HTML page. Replacement source CI **SUCCESS** 38958090144 and Package **SUCCESS** 38958090354 for `fa9153282e643700de8ee15ff998774be147121c`. Verify deployment 38958356323 queued separately and is not proof of production yet. The docs follow-up commit will have new CI/Package runs.


- Run 87 original source `cb184a49` passed CI 38956850284 and Package 38956850276. Added true Chromium two-tab Playwright integration `test/ui/offline-cross-tab.test.ts` in `6032a5303a2a7b79387da0da7e75a6c7a9b9c4bd`; initial CI 38957273249 failed ONLY new test TypeScript browser-module paths/types. Fixes `afb08df7d2543ef53cadc06d1cf1b56ce5f43157` and `88ae7715e9c7a25745558b73e4bbd02d88249c4f` use runtime module import and `globalThis` for browser types. Verify revised CI 38957592844 and Package 38957592600 before marking browser test passed.


- Repo `takatakca/Alkao.ca`, publication branch `main`. Previous Run 86 final source `9fbd33a85c2c2ec04d92bdb56bdc88d6892fb1cb`: CI 38955598793 SUCCESS, Package 38955598811 SUCCESS. Run 86 handoff commit `706425134fbb9780085bd50aa003bd568c731133` followed. Strict live Verify deployment for Run 86 source 38955922348 FAILED; `https://alkao.ca/health` did not attest the build SHA.
- Run 87 claimed by WORKLOG commit `5378e8cab0bf5b2cfcd17cb8cd1eaf863e67f84a`. Functional source commit `cb184a497470be50eed7a2e9aaf1cd5f47ce0517`. Files `ops-ui/offline.js`: new `withOfflineSessionLock(sessionId, operation, {recovery})`, acquiring the origin-scoped browser Web Lock `alkao.ops.offline.audit.<sessionId>` over the full async operation. `ops-ui/app.js`: wraps the previous same-tab FIFO in the shared Web Lock on scan, goOffline, sync and exit; if Web Locks unavailable, no NEW offline admission is allowed and staff see an online-scanner instruction; existing audit uploads and safe exit can use `recovery:true` to avoid trapping previously admitted guests. `test/ops/offline-cross-tab.test.ts`: two-tab delayed batch, unsupported browser, error-release and separate-session tests.
- Run 87 source verification: check GitHub CI run 38956850284, Package run 38956850276 and strict verifier 38956859446 for the latest result. At draft time CI and Package were in progress. Record failures truthfully and repair before claiming success. No DB migration, provider credential or feature flag changes.
- Production remains **UNVERIFIED**. Coolify issue #84: authenticated operator must verify isolated ALKAO DB, backup/restore, existing migrations, secret rotation and SOURCE_COMMIT in build, then compare live `/health` SHA and readiness with main and test Stripe/Resend + real gate scanners. Keep global and Brand transfer options OFF.
- Remaining risk: Web Locks coordinate tabs within one origin/browser profile, not separate physical gates, browsers or storage partitions. With no Web Locks, only already-stored offline admission reconciliation is allowed, not new offline admission; test real iOS/Android and embedded contexts.
- Next action: inspect latest `main`, Run 87 GitHub Actions and correct errors. Perform real Chromium/physical two-tab/terminal tests with delayed HTTP, validate multi-device scan conflicts, then operator-approved Coolify release. Preserve unrelated Promo Havana PR #53. External agent restart orchestrator unavailable.


## Run 86 — serialize same-tab offline scan, sync and exit (2026-10-16)

- Run 86 follow-up commit `9fbd33a85c2c2ec04d92bdb56bdc88d6892fb1cb` adds explicit callback types to `test/ops/offline-concurrency.test.ts` after initial CI 38955194282 failed only TS7006 on two implicit-any test callbacks. Package 38955598811 SUCCESS; revised CI 38955598793 SUCCESS (TypeScript, migrations, secrets, full tests). Strict Verify deployment 38955922348 was still running during handoff; prior live 38945162509 FAILED.


- Repository `takatakca/Alkao.ca`, branch `main`. Previous verified docs SHA `8634ea75fd871ba21a8480ca80d05fb3ba7fd68a`: CI 38944905867 SUCCESS, Package 38944905732 SUCCESS. Strict Verify deployment 38945162509 FAILURE: repeated 8 times, live `/health` does not publish build SHA (Coolify "Include Source Commit in Build").
- Run 86 claim `08ffba02cae920b2f7dc7241e2e9e53075fc8cc2`, source commit `29a5f8f213fc788653bd933d709c39fe1cae150b`. Files: `ops-ui/offline.js` new `createOfflineCoordinator` FIFO; `ops-ui/app.js` uses same per-tab FIFO for entering offline mode, background/manual synchronization, scan and exit, prevents concurrent stale read/write of localStorage, rejects local persistence failure with a "DO NOT ADMIT" instruction, never resets existing audit queue; `test/ops/offline-concurrency.test.ts` covers late HTTP acknowledgment vs new admission, premature exit and recovery after failed operation. No migration, live feature flag, customer data or provider secret changes.
- Verification: inspect CI 38955194282 and Package 38955194286 for latest source; Package was SUCCESS while CI installed Chromium when docs drafted. Do not declare code green before CI completes; fix actual errors if any. Documentation-only follow-up will start independent workflows.
- Deployment: unverified. Issue #84: authorized Coolify operator must prove dedicated ALKAO DB and backup, apply pending migrations, rotate previously leaked secrets, enable source commit in build, and attest exact live SHA and readiness; verify Stripe/Resend/multi-device offline scanning. Keep `ALKAO_TRANSFER_API_ENABLED=false` and Brand transfer opt-in OFF.
- Known limitation: FIFO prevents races in one Operations scanner tab. Multiple tabs/windows sharing the same browser profile or storage eviction/failure still require separate field/device safeguards. UI must reject unsaved admissions; no claim of cross-tab atomic storage.
- Next exact action: check source CI/Package and the new docs SHA; investigate any failing browser test; separately test cross-tab kiosk/device and degraded local storage, live Coolify authentication and SHA, then approved release. Do not touch active Promo Havana PR #53. External session restart orchestrator is not configured.


## Run 85 — prevent data loss on offline scanner exit (2026-10-16)

- Repository `takatakca/Alkao.ca`, `main`. Previous Run 84 source code `21a7031cde9ef7da4ca7077b7ab015bad00022c1` passed CI 38942936131 and Package 38942935861; Run 84 handoff commit `10b89922aef24802b1e1009e3fa17cb2b17cad5b`. Strict live Verify deployment for previous source failed again (GitHub Actions 38943283468), so no Coolify attestation.
- Run 85 worklog claim `e71b08ada6e292461680d60a2e3ce5fb43ecb251`, functional commit `62aedcd5f8b4d75644162eead67267b2be2ec69e`. Changed `ops-ui/app.js` and `test/ui/ops-ui.test.ts`. Operator cannot leave offline mode when physically admitted ticket scans remain unacknowledged: the old destructive confirmation dialog is gone. Instead display actionable error requiring reconnection + successful synchronization, keeping local queue and offline mode intact. Browser integration test purchases ticket, admits it offline, attempts to exit while disconnected (queue preserved), reconnects/synchronizes and exits with server admission persisted.
- QA source SHA `62aedcd5f8b4d75644162eead67267b2be2ec69e`: full CI **SUCCESS** 38944264243 (typecheck, migrations, secrets, integration/browser tests), Package **SUCCESS** 38944264279. A documentation-only commit will follow and trigger independent checks. No migration or production flag changes in Run 85.
- Deployment stays UNVERIFIED. Coolify production `/health` does not show build commit; issue #84 demands enabling Include Source Commit in Build, dedicating/snapshotting ALKAO DB, applying authorized migrations, rotating historically exposed credentials and proving provider/scanner workflows. Keep `ALKAO_TRANSFER_API_ENABLED=false` and per-Brand opt-in OFF until evidence.
- NEXT exact action: confirm SHA and CI/Package result; fix any browser regression; examine production verifier output, then use authorized Coolify access when available to deploy and prove live build SHA and readiness. Further P1: real device multi-gate/offline conflict pilot; retain unrelated PR #53 as separate agent work. No automatic session-restart orchestrator connected.


## Run 84 — offline gate queue and lossless reconciliation (2026-10-16)

- Repo: `takatakca/Alkao.ca`, branch `main`. Previous confirmed HEAD `3b5846a4b534d4dd162f3a00be23add0ebfc4b5f`: CI 38885842348 **SUCCESS**, Package 38885842312 **SUCCESS**; strict Verify deployment 38886146185 **FAILURE**.
- Run 84 worklog claimed at `f594d7e9833de65a4de34944c47581f886954ea6`, code commits `faf44749151a3614748d1dce1eb88a6546632190` and `21a7031cde9ef7da4ca7077b7ab015bad00022c1` (adapted existing UI and cryptographic regression tests) (check final current SHA). Changed `ops-ui/offline.js`, `ops-ui/app.js`, `test/ops/offline.test.ts`, `test/ops/offline-signature.test.ts`; added `test/ops/offline-reconciliation.test.ts`, and `test/ui/ops-ui.test.ts`.
- Fix: offline scanner now enqueues ONLY locally authenticated/admitted QR. Malformed, unsupported Ed25519, expired manifest and all other locally denied attempts cannot be replayed by the server as unattended admissions. Legacy persisted queues with no `admittedOffline: true` are filtered without submission. `syncOffline` retains the whole admission batch on HTTP errors, malformed/partial acknowledgment, bad index or unknown result; it removes entries only after all 500-or-fewer indexed results are recognized. Any locally admitted QR rejected online (already_admitted/revoked/etc.) increments an incident counter with generic wording rather than asserting another gate was responsible. New unit tests cover two gates, revoked transferred QR, bad HTTP 403, incomplete results, 501 entries and stale queued denials.
- Source code CI **SUCCESS** run 38942936131 (typecheck, migrations, secrets, all tests) and Package **SUCCESS** run 38942935861 for `21a7031cde9ef7da4ca7077b7ab015bad00022c1`. A documentation-only commit will advance HEAD and get independent checks. No migration in Run 84. Production transfer flags still default OFF.
- Deployment: live strict Verify deployment `38886146185` FAILED on previous SHA: logs explicitly say `le serveur ne publie pas le SHA du build (Include source commit in build)` on eight attempts. Issue #84 requires Coolify include source commit, clean dedicated ALKAO DB, backup, migrations, secret rotation, live Stripe/Resend/scanner acceptance; do not infer deployment from `Live` SUCCESS. No production deployment performed.
- NEXT exact action: confirm current CI/Package; repair failures; check current live `/health` SHA and `/health/ready`; coordinate authorized Coolify configuration and DB backup/migration. Independently run real mobile/browser two-gate acceptance and network-loss QA. Do not touch unrelated Promo Havana PR #53. External session orchestrator is not connected.


## Run 83 — fail-closed offline QR signature check (2026-10-16)

- Repo `takatakca/Alkao.ca`, `main`. Prior Run 82 functional SHA `7f5e7d135f35a59e9ac7e5f9d376a3f327992f63` passed CI 38884229198 and Package 38884229102. Run 82 handoff commit `217c01b27f62cd4bda056910e705a3cba21f0d68` preserved.
- Latest Run 83 source SHA `7b004ba2b408d3e0f65ed710927f6c3684503a66`. Modified `ops-ui/offline.js`: a manifest ID match can NEVER compensate for unverified Ed25519 signature. Missing WebCrypto or unsupported Ed25519 returns `signature_unavailable` and does not admit the ticket. Invalid cryptographic signatures return `invalid_signature`. `ops-ui/app.js` instructs staff to switch to online verification instead of admitting without proof.
- New `test/ops/offline-signature.test.ts` covers no WebCrypto, unsupported Ed25519, forged QR, authentic signed QR, revocation on refreshed manifest, and manifest expiry. Tests intentionally use local Node Ed25519 key pairs, not secrets or customer QR.
- Source CI **SUCCESS** 38885296988, Package **SUCCESS** 38885297040 for code SHA `7b004ba2b408d3e0f65ed710927f6c3684503a66`. The documentation commit will advance main and trigger its own CI; a green package does not attest Coolify. No database migration in Run 83, no change to buyer or payment API or Brand data.
- Production is NOT verified. Prior live strict deployment verifier failed to match `/health` build SHA; issue #84 requires Coolify source SHA, dedicated database, backups, migrations, historical secret rotation, Stripe/Resend, and pilot scanner verification. Transfers remain default OFF globally and by Brand. PR #53 belongs to a separate Havana branch.
- NEXT: verify newest `main`, CI/Package and live strict check; fix any test/browser errors. Test actual mobile browser online fallback, multiple offline gates and manifest refresh; then authorized Coolify go-live. No agent restart orchestrator exists.


## Run 82 — cancellation window transfer safety (2026-10-16)

- Repository `takatakca/Alkao.ca`, `main`. Previous Run 81 source `1debe096c9c8ad5421b7c39b1efe68ff744df8d6` passed CI 38883239557 and Package 38883239522. Run 81 docs commit `2529d343dbeb2c0a9abfa0c8a874a0d93ed7c8be` remains in history.
- Run 82 code commit `7f5e7d135f35a59e9ac7e5f9d376a3f327992f63`: `src/ops/transfer-request.ts` locks session FOR SHARE and refuses new invitations after cancellation, `src/ops/transfer-acceptance.ts` locks and checks session while recipient claims, `src/api/http.ts` maps organizer cancellation to 409, new `supabase/migrations/20261109000100_alkao_transfer_cancelled_sessions.sql` enforces insert-time check with session row lock, and `test/db/transfer-cancelled-session.test.ts` verifies pending claim rejection/QR not rotated, new request and SQL bypass rejected, and no email after cancellation.
- QA confirmed for `7f5e7d135f35a59e9ac7e5f9d376a3f327992f63`: CI SUCCESS 38884229198 (TypeScript, migrations, secrets, full tests), Package SUCCESS 38884229102. Docs-only follow-up commit will trigger its own checks.
- Production: still NOT VERIFIED. Coolify strict live SHA checks failed in prior runs; no operator access or secrets were assumed. `ALKAO_TRANSFER_API_ENABLED` and Brand transfer switches remain default OFF. Issue #84 still requires dedicated DB verification, backup, migrations, historical secret rotation, provider tests and current build SHA attestation.
- Next action: verify newest `main` and CI; correct any Run 82 failures; continue offline manifest/chargeback race tests or operator-approved Coolify deployment. Never deploy migrations against an unconfirmed shared DB, do not touch PR #53. No automatic agent restart configured.


## Run 81 — payment dispute/refund hardening (2026-10-16)

- Repository: `takatakca/Alkao.ca`, branch `main`. Previous main `e084ca7cd231cd9ffd6c885547a8ee01a92a1187`: CI 38855328040 SUCCESS; Package 38855327968 SUCCESS; strict Verify deployment 38855537560 FAILURE.
- Run 81 functional commits `7b19da340072c7c11db2049991e97e79c3fa56c9` and `1debe096c9c8ad5421b7c39b1efe68ff744df8d6`. New `src/ops/transfer-payment.ts` checks pending order refunds and disputes other than won/warning_closed/prevented. `src/ops/transfer-request.ts` locks order before ticket and blocks unsafe invitations; `src/ops/transfer-acceptance.ts` checks the same boundary after the order lock before QR rotation.
- `supabase/migrations/20261108000100_alkao_transfer_payment_guards.sql` replaces the private trigger to reject direct DB transfer creation under unsettled payments. `src/delivery/transfer-invitations.ts` defers delivery by 15 minutes without exhausting provider attempts, then sends after resolution or skips on expiry. `src/api/http.ts` maps initiation refusal to HTTP 409 without PII. `test/db/transfer-payment.test.ts` tests pending refund, direct DB write protection, no QR reissue, open/lost/won disputes, and real queued email deferred/resumed once.
- Run 81 verified source SHA `1debe096c9c8ad5421b7c39b1efe68ff744df8d6`: CI **SUCCESS** run 38883239557 (typecheck, check:migrations, check:secrets, full tests), Package **SUCCESS** 38883239522. CI for this documentation-only commit will have its own run. Strict live verification is distinct.
- No deployment or customer release authorized. `ALKAO_TRANSFER_API_ENABLED` remains OFF by default, Brands OFF by default. Latest strict production deployment evidence FAILED: no matching Coolify `/health` SHA. Issue #84 requires authorized operator to confirm separate ALKAO DB, backups, migrations, leak rotation, workers, Resend/Stripe tests and SHA.
- Next exact action: check latest CI and Package on the current main SHA; correct any failing tests; validate full refund + chargeback / cancellation and offline device races before real pilot. Re-verify Coolify and migrate ONLY after operator confirms target DB and backup. Keep PR #53 separate. No automatic agent-session restart configured.


## Run 80 — newest handoff (2026-10-16)

- More code: `f9203cec54a17bcb8d236aef98a55cc529083345` adds `test/ops/transfer-worker-gate.test.ts` (delivery default-off and once-on). `e085b59f83409a37fd6f76d585b7493d6e5f2ef8` fixes a browser selector collision by rendering `non autorisé` for transfer settings and documents `.env.example` default false.


- Repo `takatakca/Alkao.ca`, branch `main`. Source code commits `59e31276b42ff695cadf9e5d90b2221616820fc6`, `d0f11e2107f324167c7535a6ed497ceaabec30d9`, `fe6abc324b93a2c6a8b4162c3d7413da8282f893`. Documentation commit may advance main: re-read live HEAD before edits.
- Last task: Run 80, guarded transfer UX/APIs. API modules `src/api/app.ts`, `src/api/buyer-ui.ts`, `src/api/http.ts`, `src/config.ts`, `src/server.ts`; ops `src/ops/exchange.ts`, `src/ops/transfer-request.ts`; delivery `src/delivery/transfer-invitations.ts`, `src/delivery/worker.ts`, `src/ops/cron.ts`, `scripts/email-worker.ts`, `scripts/cron.ts`; UIs `buyer-ui/app.js`, `buyer-ui/styles.css`, `buyer-ui/transfer.html`, `buyer-ui/transfer.js`, `buyer-ui/transfer.css`, `ops-ui/app.js`; tests `test/api/transfers.test.ts`, `test/api/transfer-settings.test.ts`, `test/api/config.test.ts`, `test/ui/transfer-ui.test.ts`.
- Public endpoints are protected by tenant's operational gate, `ALKAO_TRANSFER_API_ENABLED` (default false), independent Brand opt-in (default false), scoped order or recipient proof, optional expiry and basic in-process rate limits. No recipient claim secret is returned to sender. Buyer email invitation delivered by Resend only once feature enabled on email worker and API, and once queue is eligible; recipient confirms and receives a unique separate QR access token. Owner/admin Brand toggle with audit. Sender QR excluded after claim, order session exchange refused.
- First CI on `59e31276` failed test expectation for a well-formed but wrong secret (404 is correct); second CI on `d0f11e21` failed test expectation for wrong tenant (404 correct). Both test assertions were corrected in later commits. Package passed on both. Run 80 full CI **SUCCESS** 38854862144 and Package **SUCCESS** 38854861945 for `e085b59f83409a37fd6f76d585b7493d6e5f2ef8`. Earlier intermediate CIs failed only test expectations and a UI selector collision, both corrected. This docs commit will advance `main` and trigger its own CI.
- Production: **UNVERIFIED**. Prior strict verify runs failed because Coolify live `/health` did not attest the Git SHA; green CI and successful `Live` probes are not a deployment. Issue #84 requires authorized operator for dedicated DB, backup, historical key rotation, migrations and Coolify source SHA. No live feature flag, billing or production DB was changed.
- NEXT exact action: inspect latest `main` SHA, GitHub CI, fix remaining assertions or browser failures if any; verify live source SHA and migrate only under authorized operation; ensure Resend real delivery, refund/chargeback and scanner offline-device safety tests; then and only then enable `ALKAO_TRANSFER_API_ENABLED=true` in API and email/cron worker and opt in a pilot Brand. Continue unrelated backlog independently. Do not touch unrelated PR #53.
- Automatic session restart/orchestrator was not configured; Actions CI and Live checks are validation jobs only.


## Run 79 — validated internal QR transfer (2026-10-15)

- Source code/main `a4994017953ed437bcfee50d740195949d9917fd`. GitHub CI 38736545944 SUCCESS (typecheck, migrations, secrets, all tests); Package 38736546000 SUCCESS.
- Run 79 initial implementation `99f94e3582b3e8c063fdadf5c0d62e090fe296f1`, corrected a tenant-scoped FK and offline scanner stale-manifest handling in `a4994017`. All new acceptance tests passed before and after the fix.
- New migration: `supabase/migrations/20261107000100_alkao_transfer_acceptance.sql`. New service: `src/ops/transfer-acceptance.ts`; changed `src/delivery/transfer-token.ts`, `src/db/credentials.ts`, `src/scanner/service.ts`, `ops-ui/offline.js`, `ops-ui/app.js`, `test/db/rls.test.ts`; tests `test/db/transfer-acceptance.test.ts` and `test/ops/offline.test.ts`.
- The recipient claim service (INTERNAL ONLY) requires scoped claim secret, live paid and unscanned ticket, brand opt-in and request expiry. Claim locks the order/ticket and atomically revokes old QR, issues fresh credential and records one accepted transfer. The original order QR read excludes transferred tickets. Online scan rechecks revocation after ticket lock. Offline scanners reject expired/missing manifest validity rather than accepting stale QR.
- Buyer-facing initiation, recipient claim page, publicly accessible recipient ticket page, signed invitation auto-delivery and full refund/browser/device E2E are NOT finished. The sender is NOT wired to the production email worker. No public transfer button is available.
- Latest strict deployment verification 38736880991 started after CI; inspect its final result. Historical checks failed because Coolify did not expose the running source SHA. Site availability is not deployment proof. Dedicated ALKAO DB, migrations, old key rotation and Coolify access remain with authorized operator, issue #84; do not change unknown production DB.
- Next exact action: inspect main SHA / latest Actions, finish gated public initiation + cancellation + recipient claim/QR routes, responsive FR/EN buyer/recipient UI, enable email delivery only after real E2E tests; confirm scanner freshness, refunds and live Coolify SHA. No autonomous agent-session restart exists.


## Run 78 — verified source and exact continuation (2026-10-15)

- Current repository `takatakca/Alkao.ca`, main. Functional source SHA `e3b1777434f72db73110d1c0889e1af84c8adff2`.
- CI run 38734506526 SUCCESS: TypeScript, migration checker, secret guard and all tests; Package 38734506570 SUCCESS. Do not mistake packaging for deployment.
- Added `src/delivery/transfer-token.ts`, `src/delivery/transfer-invitations.ts`, migration `20261106000100_alkao_transfer_invite_delivery.sql`, test `test/delivery/transfer-invitations.test.ts`; updated `src/ops/transfer-request.ts`, transfer-service and RLS tests.
- Recipient secret now reproducibly derives from server-only master secret + random request ID, scope, ticket, recipient. Only SHA-256 is retained. Creation transaction enqueues outbox row. Sender has retry, explicit recipient, state/expiry/tenant checks, key-rotation guard and no disclosure in DB.
- **Not live:** new sender is NOT registered with the automatic worker. A functional recipient claim endpoint, one-time acceptance, atomic QR rotation and rights/ownership changes, refund interaction, offline scanner verification, and responsive FR/EN buyer experience are all UNFINISHED.
- Last strict production verification 38734266563 FAILED. Site answers its probes but does not expose the current source SHA. Coolify issue #84: authorized operator must confirm separate database, backup, rotate historic leaks, run migrations, configure build SHA and provide health/Stripe test evidence. No production secrets modified.
- Next action: inspect current main SHA and CI; develop recipient-only claim acceptance with new credential, revoke prior QR and prevent sender token access, plus race/refund/offline-manifest tests. Do not send invitations or show a transfer UI before the entire chain is proven.
- Automated agent restart is NOT configured. GitHub Actions validates source and observes release only.


## Run 77 — latest execution checkpoint (2026-10-14)

- Source: `c7864c5757243ad3835ee1c22f71798240c23732`, internal `src/ops/transfer-request.ts` and `test/db/transfer-service.test.ts`, building on migration `0da240f241e8c1eb9e0fbf8d23ba72f6567d3c7b`.
- Private creation/cancellation validates the buyer order token, Client/Brand and ticket in transactions, stores only a hash of the one-time recipient secret, writes a PII-free audit entry. It DOES NOT deliver email, accept claims or change QR ownership.
- CI **SUCCESS** 38631015271 for `c7864c57`; Package **SUCCESS** 38631014226. Earlier Run 77 migration CI/Package also succeeded on `824672fa`.
- Production: NOT verified. Strict deployment check 38631011448 failed; Coolify `/health` does not attest to current source SHA. Issue #84 needs authorized operator for dedicated database, backups, secrets rotation, migrations and actual deployment.
- This docs commit advances main; check fresh HEAD and its CI rather than assuming `c7864c57` is final.
- Next: implement recipient-only verified email invitation; authenticated one-time claim; atomic new ticket + sender QR revocation + audit; tests for scan manifests/offline, concurrency and refunds. No public transfer UI until this is safe. Reference `docs/TRANSFER_PROTOCOL.md`.


## Run 77 — transfer-request safety foundation (October 14, 2026)

- Read `AGENTS.md`, `WORKLOG.md`, all five standard status documents and open PRs.
  PR #53 is a separate Havana release; do not modify its branch.
- Previous main `2fe6bc503d3c9e05f7725cff1069f12cbc89fda3` passed CI
  38627463072 and Package 38627462930. Strict deploy workflow 38627810742
  failed: `alkao.ca` responds but does not publish the expected `build` SHA.
- Claimed Run 77 in `WORKLOG.md` at `a4d87533a445042498980a6ae958743330d2b78c`.
- Code pushed `0da240f241e8c1eb9e0fbf8d23ba72f6567d3c7b`:
  `supabase/migrations/20261105000100_alkao_transfer_requests.sql`,
  `test/db/transfers.test.ts`, `test/db/rls.test.ts`.
- New schema: Brand-specific default-OFF transfer flag, server-private transfer
  intents with hashed claim secret, short expiry, one pending request per ticket,
  immutable history, tenant composite FK and admission/order eligibility guard.
- Scope is **DB foundation only**. There is intentionally no buyer-facing
  transfer button, no claim endpoint, no email or transferred ownership yet.
  Source QR stays valid until a later verified acceptance implementation.
- Code package passed (run 38630063950). Run 77 CI **passed** at commit 0da240f2 (run 38630063783), including
  TypeScript, migrations, secrets, PostgreSQL/RLS tests. Package also passed.
- No local production migration or Coolify deployment performed. Next steps:
  (1) inspect Run 77 CI and fix any concrete SQL/test error;
  (2) check final `main` SHA and strict deployment logs separately;
  (3) implement recipient email verification + atomic ticket reissuance before
      exposing a transfer feature; reference `docs/TRANSFER_PROTOCOL.md`;
  (4) Coolify owner resolves issue #84 (dedicated DB, key rotation, migration,
      source SHA in build and deployment verification). No secrets in GitHub.
- No external autonomous session orchestrator has been verified or connected.


## Run 76 verified

- Main SHA `1035bcf63941990d6e28fc8d632ddbf2b51b23eb`: CI run 38626850981 SUCCESS (typecheck, migration check, secret check, tests), Package run 38626850976 SUCCESS.
- Run 76 implementation commit `d67896fb317dcbaa6ba7aa373e5843b95b5440b8`; documentation commit advanced main, without source-code differences.
- Strict production verification triggered as run 38627287634. Confirm its final logs before marking deployed. Previous strict verification 38624485645 failed: ALKAO replied but published no build SHA.
- Next action: verify Coolify's build SHA and dedicated ALKAO DB, and implement the next P1 ticket-transfer workflow with sender revocation and recipient authorization. Do not mark transfer as complete before its tests pass.


## Run 76 — October 14, 2026

- Code pushed: d67896fb317dcbaa6ba7aa373e5843b95b5440b8.
- Updated src/api/app.ts; added src/api/order-token.ts and test/api/order-token.test.ts.
- Order GET and session exchange now reject expired tokens while retaining existing non-expiring links.
- Package succeeded. Inspect the latest CI before claiming complete validation.
- Production remains unverified: deployment check 38624485645 failed because /health did not expose a build SHA.
- Next: check latest CI, correct any failures, and continue secure ticket transfers without bypassing tenant checks.


Updated: 2026-10-14. Repository: `takatakca/Alkao.ca`, target branch `main`.
Read `AGENTS.md`, `WORKLOG.md` and this file **before** working. Historical agent notes
remain in [TAKATAK_AGENT_HANDOFF.md](TAKATAK_AGENT_HANDOFF.md).

## 2026-10-14 — Run 75 / current continuation

- Previous `main` SHA: `5743ab1d540624a63c2ead00de7addcb7edb3e34`.
  Its GitHub CI and Package both **passed** (Runs 38615140934, 38615141054).
- Claimed Run 75 in `WORKLOG.md` (commit `b73c56af08e35480cba82ccc85b780f3e42ef3a3`).
- Implemented `GET /salles/:clientId/:brandId/:venueId/agenda.ics`,
  bilingual download link, RFC 5545 escaping/folding with stable public event
  UIDs and every currently on-sale session. Direct requests go through the same
  opted-in/entitled per-Brand catalog gate. Unknown, private, white-label and
  withdrawn venues return 404. No payment changes or DB migration.
- Implementation pushed to main: `9a596345de8ede86a3d52cde8d92a006db597ba6`.
  Changes: `src/api/venue-calendar.ts`, `src/api/venue-view.ts`,
  `src/api/home.ts`, `test/api/venue-calendar.test.ts`,
  `test/api/venues.test.ts`, `test/api/gate.test.ts`,
  `.github/workflows/verify-deploy.yml`, `docs/TASK_QUEUE.md`.
- Eliminated misleading success for superseded CI in Verify deployment:
  obsolete verification exits nonzero and explicitly says no release was verified.
- Validation: GitHub Package **passed** for `9a596345`; GitHub CI
  typecheck, migrations and secret guard passed, but its full test suite
  initially failed on three **test assertions**, not implementation: counting
  an escaped title as a VEVENT and expecting unfolded URL lines. Corrected
  both tests in `ce9db10f4f707a694c69914e31f015f8513aef38`.
  Check its CI run https://github.com/takatakca/Alkao.ca/actions/runs/38623785741.
  This documentation commit advances `main` once more, so verify latest CI.
- Production status: not verified. Public site probes were unavailable through
  public web fetch; there is no evidence Coolify has run the latest SHA. Follow
  production issue #84. No secret values have been accessed or modified.
- **Exact next action:** inspect newest main SHA and CI run; if a test failed,
  read the job logs and correct it. If green, inspect strict verification logs
  for an actual SHA match (not a superseded skip). Continue the P1 buyer transfer
  only after designing a genuinely revocable, tenant-safe ownership workflow.

## Latest completed work / current task

- Run 73: FR/EN public venue directory/detail, home links and sitemap. Validated at
  `f339d3eb19a0f4e073ca89f7612c2c0bb5af5765`.
- Run 74: server-rendered venue name/organizer/city search, locale handling, accent
  normalization, strict deployment SHA checks, CI-driven verification workflow.
- Code commit initially pushed: `413f2af9388c5052ce485bd0a0e19ee2c3171291`.
  Subsequent bugfix/tests: `a790c19395a17c4335ec3c4ec648120dc7a30769`,
  locale navigation `7c6313de0af38238060cf74419466fe173187e7c`,
  corresponding test `92a5c08d04987540108b3a2c7bf4790e6b263274`.
  Workflow concurrency fix: `91515fe55ffdc227929854fa37f44d2689910fe9`.
  The handoff documentation commit itself advances main further: read GitHub HEAD
  before any write; never assume the code SHA is the newest ref.
- Verification: CI **passed** for `a790c193`; `Package` **passed** for
  `92a5c08d`. The CI for `92a5c08d` was **queued** at last observation, not
  verified green. Older CI jobs were cancelled under new concurrency policy.
- The first `Verify deployment` workflow labeled successful merely **skipped
  a superseded CI commit**, as confirmed in its logs. This is NOT proof that
  Coolify serves the latest main commit. Next step: inspect the verification
  run for the latest green CI and the actual public `/health` build SHA.
- Current task: monitor newest GitHub CI and deployment verification, fix any
  concrete failures. Continue the next independent backlog item after release
  evidence is recorded.

## Files touched in Run 74

`src/api/venue-view.ts`, `src/api/home.ts`, `home-ui/home.css`,
`test/api/venues.test.ts`, `src/ops/live-watch.ts`, `scripts/live-watch.ts`,
`test/ops/live-watch.test.ts`, `.github/workflows/verify-deploy.yml`,
`src/api/home-view.ts`, `.github/workflows/ci.yml`, `.github/workflows/package.yml`,
`AGENTS.md`, `WORKLOG.md`, these five standard docs, historical handoff and README.

## Checks and commands

- GitHub Actions CI: TypeScript, migration constraints, secret guard, Vitest using
  disposable PostgreSQL and Playwright; `.github/workflows/ci.yml`.
- Package: `.github/workflows/package.yml`, creates a MochaHost artefact; not a deploy.
- Local: `npm ci && npm run typecheck && npm run check:migrations && npm run check:secrets`
  then `npm test` with disposable test PostgreSQL as documented in README.
- Live (availability only): `node --import tsx scripts/live-watch.ts https://alkao.ca`.
- Live (strict release check):
  `node --import tsx scripts/live-watch.ts --require-build --expect-build <40-char-git-sha> https://alkao.ca`.
- CI-driven `Verify deployment`: observes exact source commit after a successful CI
  (skips superseded runs), retries briefly then **fails** if Coolify did not publish SHA.

No external code-agent orchestrator has been connected or verified. GitHub Actions
automatically checks source, packages and observes releases; it does **not** relaunch
this assistant after a chat ends. Do not claim unattended development without
a separately configured and authorized agent runner.

## Known blockers and risks

- Issue #84: production Coolify cannot be confirmed deployed from GitHub alone.
  The last observed public health response lacked `build` even though live checks
  returned healthy. Live GitHub workflow is deliberately advisory for version lag;
  strict deployment workflow rejects absent/mismatched build.
- Historical public `.env.example` leak (`c75f797`): rotate credentials at providers.
  ALKAO must use a **dedicated** database, never TAKATAK/FESTI-ICE master data.
- Coolify needs an operator with permission to inspect database and app settings:
  `ALKAO_MIGRATE_ON_START=true`, `ALKAO_RUN_WORKERS=true`, source commit in image,
  readiness path `/health/ready`, plus server-only credentials.
- No provider secrets or DB URLs in GitHub docs. Do not flip operational sales on
  without the documented go-live and Stripe test purchase.

## Exact next action

1. Check `main` head and the newest GitHub Actions CI/Package/Verify deployment runs.
2. If CI fails, inspect the failing job logs, correct a concrete cause, push and repeat.
3. If CI passes, record actual SHA and separate deployment result; continue the
   next independent ticketing roadmap task in `TASK_QUEUE.md`.
4. An authorized Coolify operator must complete issue #84 before declaring the
   current code live. Keep legacy worklog and handoff intact.

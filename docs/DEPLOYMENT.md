## Current guard — 2026-12-14 — NO-GO LIVE

Owner decision [#556](https://github.com/takatakca/takatak-v1/issues/556) supersedes ALL older ALKAO database cutover instructions, including #123: retain the existing shared Supabase project; do not reset, transfer, create, downgrade or change FLEXS. Prior reported organization Pro tier is unresolved; no plan change. Main `5ae2066474edcaf5f75e7ccd323186dc3bbbb5d0`: CI 49216181227 and Package 49216181163 succeeded; Deploy 49216675037 failed before Coolify, Verify skipped. New direct web/curl probes could not obtain an HTTP response; no fresh production status/SHA. #127 (818/818), #128 (820/820) and #138 (812/812) independently green, drafts only. DO NOT combine seating and FIFO before integrated synthetic PostgreSQL tests: FIFO creates an unseated hold; the deferred seat-count constraint rejects it, and an enabled sender could attempt delivery before commit. See [integration/recovery gate](ALKAO_RELEASE_GATES_20261214.md) for evidence and test matrix. Matt/operator only: verify existing app and backup/restore, privately configure deployment/DB, authorize exact-SHA deployment separately, then certify readiness and real flows. No purchases, payments, external emails, worker activation, migrations, merge or deployment in this pass. Older checkpoints below are historical, not active instructions.

# ALKAO — Deployment state and verification

## Scope correction — 2026-12-13 22:13 HNE

ALKAO remains on its existing Supabase database under owner decision #556. The older issue #123 plan to migrate the ALKAO database to PostgreSQL on Coolify is superseded. Coolify hosts the existing ALKAO application only; do not create a second app/database, run a data cutover, request SOURCE_DATABASE_URL, reset the shared password or change other projects. Issue #124's local restore verifier does not prove a production backup/restore.

PR #137 prior docs head d1a3b971 passed CI #531 (810/810); the next docs-only handoff commit requires its own exact-head CI. Production remains not live: main CI/Package green, Deploy #33 failed before Coolify, Live #183 observed /health 503, and no production SHA is attested. The connected Supabase organization reports Pro/tier_pro despite the Free-only owner scope; no plan changes without Matt.

## Current release gate — 2026-12-13 21:54 HNE — NOT LIVE

- Current main: 76f00be0519a731157509a82ef9d7d8ff0776f72; CI #527 and Package #172 SUCCESS.
- Deploy #33 / run 49103209031 FAILURE at Ask Coolify to deploy main; Verify SKIPPED. Existing note reports COOLIFY_WEBHOOK and COOLIFY_TOKEN absent. Last Live #183 / run 49190850955 FAILURE; /health 503, no ALKAO container in service. No production build SHA is attested.
- Direct verification attempts in this session returned no HTTP response due local DNS/resolution errors (HTTP 000), not a server HTTP status. Operator browser/Coolify access unavailable.
- Existing ALKAO Supabase project remains ACTIVE_HEALTHY on PostgreSQL 17.11.0.003; 48 migrations applied / 50 in main; 48/48 ticketing tables have RLS. Two migrations remain pending. No payment account/order/ticket; brand visibility OFF; no published/future event.
- The connected Supabase organization reports Pro/tier_pro, contradicting the #556/Drive note that ALKAO remains Free. Do not create a project, change plans, downgrade, transfer, or reset; Matt must resolve the conflict with awareness of other projects in the organization.
- Release sequence remains operator-gated: inspect existing Coolify resource/image/logs/rollback and private DATABASE_URL/TLS; configure GitHub deployment secrets privately; prove backup/PITR and isolated restore before migrations; only then, with separate authorization, Deploy/Verify exact SHA and verify /health, /health/ready, /health/container, all domains and /offres. Keep workers/email/payment activation off without separate approval.

## Continuation check — 2026-12-11 09:25 EST

Scheduled Live run #179 at 2026-12-11 00:59 EST completed SUCCESS. The log confirms `/health` 200 and exact build `720e823b35b15dee5749ec343c0d765a8719e9fd`, `/health/ready` database=up/schema=current, and homepage 200. This is one successful probe, not sustained availability or strict Verify deployment. A later public-web vantage loaded the homepage but it stated that no organizer currently lists an event; the same web vantage could not fetch `/health`, `/health/ready` or `/offres` directly. Treat those as fetch limitations, not confirmed origin HTTP statuses.

PR #133's CI #48666390680 failed one time-dependent assertion in `test/ops/session-batch.test.ts` (810/811); it was not a production or application-code failure. The fixture now uses 2035 dates, safely beyond `seedTenant`'s `now() + 30 days` on-sale record (commits `4ad8c10`, `ec111dae`). Exact code/test head `bba2d8a6ab79e5cae0304d40dab68d4aa5db68f6` passed CI #499 (`48802625632`): 115/115 test files and 811/811 tests; TypeScript, migration, secret and container/catalog checks all passed. The final documentation-only log update triggers its own CI. No main merge or production change.

Google Drive connector availability: workspace reports `DISABLED_BY_ADMIN` / `NOT_AVAILABLE`; no Drive notes could be read or updated. Enable the connector administratively and connect the intended account to resume the Drive mirror.

## Read-only checkpoint — 2026-12-10 17:41 EST

The 10 December 17:20 EST external observations are intermittent, not a stable release: `/health` returned HTTP 200 and build `720e823b35b15dee5749ec343c0d765a8719e9fd`; `/health/ready` alternated between HTTP 200 (`database=up`, `schema=current`) and HTTP 503; `alkao.ca` and `billets.promohavana.ca` also returned 503/upstream timeouts in some requests; `www` aliases redirected or failed; `/` and `/offres` returned 200 then 503; the latest public Havana catalog request returned 503. Keep issue #119 open.

Live run #178 (2026-12-10 09:50 UTC) passed an availability check. It is not strict source attestation: `live.yml` calls `live-watch.ts --expect-build` but omits `--require-build`, so an old build is a warning. The strict `Verify deployment` workflow uses `--require-build`; no successful strict verification for current `main` was observed in the current run list. A single `/health` 200 naming main does not cancel the intermittent failures.

PR/CI snapshot: #131 CI #491 and synthetic restore run #3 SUCCESS (811/811); #132 CI #490 SUCCESS (812/812); #127 CI #489 SUCCESS (818/818); #126 CI #488 SUCCESS (810/810); #128 latest CI #485 SUCCESS. All remain open; they prove code/tests, not a live release. The approved ALKAO-only archive and same-backup manifest are still needed for an actual restore. No production copy/cutover, SMTP credentials, Stripe merchant connection, purchase or scan is certified.

Next owner/operator steps remain #119 and #123: repair existing Coolify app's private database variables/health check, provide backup+manifest, prove isolated restore, carry out the guarded copy/cutover, then verify sustained readiness and exact SHA. No credentials or connection strings belong in this repository.

## New verified checkpoint — 2026-12-05

ALKAO is **not live** at latest `main`. Live workflow 47586821887: `/health` HTTP 503 (Coolify has no healthy container). Deploy workflow 47590763857 fails **before HTTP** because both GitHub repository secrets `COOLIFY_WEBHOOK` and `COOLIFY_TOKEN` are empty. The connected Supabase project is ACTIVE_HEALTHY (read only): 48 migrations applied; 49 migration files on main; only `20261205000100_alkao_voucher_snapshot.sql` remains to apply. No merchant payment accounts. Prior incident evidence: stale database password in the running application's `DATABASE_URL` after FLEXS reset a shared Supabase password. Issue #119 tracks active recovery; #84 is closed.

Security fix `768283a1`: the Deploy workflow now validates that webhook is HTTPS and names exactly one UUID via `/api/v1/deploy?uuid=...`, never an application tag, mixed resource, preview or HTTP URL. It checks Coolify's JSON reply for exactly one deployment of the expected resource UUID; 2xx alone is not release proof. GitHub Action never echoes the raw URL/token/API body. Test `test/ops/coolify-deploy-guard.test.ts`.

Required recovery sequence: operator privately corrects `DATABASE_URL` and sets health `/health/container` on the existing ALKAO Coolify app; confirms backup; configures resource webhook and deploy-only token as GitHub Actions secrets; redeploys validated main; proves `/health.build` equals desired SHA and `/health/ready` database up/schema current; checks 49th migration and all provider flows before paid launch. Do not put credentials, connection strings or private logs in GitHub. A green CI/Package is not a deployment.


## Outage and Run 113 — 2026-12-05

- **alkao.ca 503 since 2026-12-01 16:33 UTC.** Live workflow failing since 2026-12-02 03:04 UTC; last success 2026-12-01 05:53 UTC, build `750b4490c09d`, schema current.
- **Cause, from the Supabase logs:** the ALKAO project's database password was reset (FLEXS shares the project). The container's `DATABASE_URL` holds the old one, so `/health/ready` fails and Coolify removes the container.
- **Owner fix:** current password in Coolify → ALKAO → `DATABASE_URL`; health-check path `/health/container`; Redeploy. Then the agent runs Live and checks `/health` build, `/health/ready` and the home page.
- **Run 113** changes the health check so a database outage keeps the container in service with a maintenance page and a named reason. It needs the same Redeploy to go live.

Signature : Claude (Claude Code, session cloud), 2026-12-05.

## Verified target and release gate — 2026-11-07

- **Production:** Contabo VPS2 / Coolify application16, UUID `vrwfovdfdu9xnfl3pfmrxyfd`, repository `takatakca/Alkao.ca`, main, `/Dockerfile`, port8787. Domains: https://alkao.ca, https://www.alkao.ca, https://billets.promohavana.ca, https://www.billets.promohavana.ca. Application14 is an old trial, not the production target.
- **Before release:** healthy container/image `4b69190ad47ec487174cc0d5faff6332291b48ae`, matching public `/health`; `/health/ready`200/database up/schema current. Native deployment `gvmtvr6be7nqbxgmehr85bhp` finished October26. No newer release inferred from green CI.
- **Backup/rollback:** retain old image tag `codex-rollback-20261107`; private same-host backup under `/data/agent-backups/alkao/release-20261107`, mode700 directory/600 files. Require a successful backup and restoration check before publication; no customer data or connection values in GitHub. No migration/dependency/Docker delta between old runtime and current main. Preserve the existing CA mount and provider settings.
- **Automation:** Deploy41776955361 failed because `COOLIFY_WEBHOOK` and `COOLIFY_TOKEN` were absent. Manual native deployment does not prove automation repaired. No token was created or authorization broadened in this review.
- **Acceptance:** wait for exact candidate/main CI, check no active queue, deploy existing app once; require full live SHA, ready, public UI/aliases and read-only database continuity. Record resulting native job, times and SHA in final GitHub/Drive receipt. Roll back only image/application if needed; no production schema/data reversal.

Payments, e-mail, transfer/provider activation and future event publication retain their own acceptance requirements; an old Halloween deadline is not a new instruction to sell an expired event.

Signature : Codex — ChatGPT Work.

## Automatic deployment (2026-10-28)

Before this change, no merge reached alkao.ca by itself. Every `Verify deployment` run since October 22 failed, and alkao.ca changed only after a manual **Redeploy** in Coolify. Now:

- the `Deploy` workflow runs after each green `CI` on a push to `main`, checks that `main` has not moved on, and asks Coolify to deploy through its deploy webhook;
- it then runs `Verify deployment`, which waits up to about 10 minutes for `/health` to show that commit.

The owner sets this up once: the `COOLIFY_WEBHOOK` and `COOLIFY_TOKEN` repository secrets (a Deploy-only token), with Coolify's own Auto Deploy off. Steps are in [ALKAO_DEPLOY_COOLIFY.md](ALKAO_DEPLOY_COOLIFY.md#automatic-deployment). Until then, `Deploy` fails with "Automatic deployment is not set up".


## Run 89 — degraded device storage and gate safety (2026-10-16)

No new database migration or provider environment variable. The Operations offline scanner must retain its local admission audit when an old incident report cannot be parsed or written, and signal `incidentArchiveFailed` rather than crash or silently delete. Recover/copy the local device's incident data before clearing browser storage; avoid private-mode or storage-quota deployments without actual device tests. QA for source `8b06cf83` passed CI 38962087021 and Package 38962086850. It is NOT live deployment proof. Strict live verifier for earlier Run 88 source 38961326402 FAILED: live `/health` did not attest Git SHA. Coolify issue #84 remains; no deployment/transfer activation proved.


## Run 88 — no-migration offline incident ledger (2026-10-16)

The scanner now stores a local per-session, sanitized incident report in `alkao.ops.incidents.<sessionId>` on the operator's browser, distinct from the temporary offline audit. Confirmed server discrepancies survive exiting offline mode and post-close manifest cleanup; failure to archive preserves the original audit. Browser exports a CSV with credential ID, server outcome and timestamps, not signed QR bearer data, buyer email or provider secrets. Source CI 38960997547 and Package 38960997727 passed for `427668f7`. No server schema or provider configuration change in Run 88. Browser local storage can still be erased by browser/private-mode storage eviction, so real device field validation, operator report retention and backup procedures are required.
Latest strict `Verify deployment` for prior main `afa7f7f6` failed (38958883411): Coolify did not attest active SHA. Keep transfer flags OFF, do not claim deployment from green package/CI. Production issue #84 persists.


## Run 87 — Web Locks browser prerequisite for offline gates (2026-10-16)

Full Chromium test harness corrected in `fa915328` after CI 38957592844 had one browser-only import failure; final source CI 38958090144 and Package 38958090354 succeeded on `fa915328`. Live Coolify SHA still not attested.


Chromium two-tab cross-session storage test added through source `88ae7715`; typecheck corrected after first browser-test additions. Verify latest CI 38957592844 and Package 38957592600 before release.


Offline gate admission is blocked on browsers without `navigator.locks.request` (secure-context origin-scoped Web Locks). Staff must use online scanning; only the explicit `recovery:true` path can upload audit entries already saved by older versions. The existing FIFO plus exclusive session lock prevents two same-origin tabs from overwriting each other's localStorage ticket admissions while one is waiting on a network batch. Requires HTTPS and field testing on actual Safari/Android browsers and embedded operations views; no migration added. Source `cb184a49` needs CI/Package completion and the live SHA verifier is still separate. Do not override Web Lock absence to admit attendees without durable audit, and do not flip transfer flags prematurely. Coolify issue #84 remains blocked on build provenance and backed-up ALKAO-specific DB.


## Run 86 — on-device offline scanner serialization (2026-10-16)

New source `9fbd33a8` corrects test strict typings; revised CI 38955598793 SUCCESS and Package 38955598811 SUCCESS. Strict Verify deployment 38955922348 launched; prior live SHA remained missing.


The scanner source now executes same-tab offline admission, batch sync and exit serially. This prevents a network response from overwriting a newer local admission, and a failed local audit storage write must not show a green gate. No schema changes; keep existing pending runs of transfer migrations separate. Source `29a5f8f2` requires CI/Package check and real tablet/browser testing, especially multiple tabs, private browsing, and storage quotas.
Last strict deployment verifier 38945162509 FAILED on `8634ea75fd`: the live ALKAO service still did not report its build SHA after 8 attempts. GitHub package and CI alone do not deploy Coolify. Issue #84: verify distinct DB + backup and restore, migration plan, source commit build metadata, live readiness, secret rotation, payment and email providers; keep transfer switches OFF.


## Run 85 — offline scan queue cannot be discarded at exit (2026-10-16)

Operations UI source `62aedcd5` (CI 38944264243 and Package 38944264279 SUCCESS) removes "Quitter quand même ?" for unresolved admissions. When offline queue contains admitted attendees who have not been acknowledged by the server, the scanner must stay in offline mode and display a reconnection/synchronization message. Only after all queued admissions reconcile may staff leave mode. No migration is required; do not override this guard during Coolify deployment. Validate on real disconnected tablets and retry HTTP errors in pilot. Production still UNVERIFIED: exact source SHA missing from live `/health`, no separate DB/backup or authenticated provider acceptance proof (#84). Brand/global transfer switches remain OFF.


## Run 84 — offline scanner release and exact Coolify build proof (2026-10-16)

Run 84 code `faf44749` and test correction `21a7031c` passed CI 38942936131 and Package 38942935861; no database migration is needed. It prevents denied offline scans from becoming unattended server admissions on reconnection; old persisted denied scans are ignored. A locally admitted ticket is reconciled only on complete, indexed server acknowledgment; divergence (revoked/duplicate/invalid/etc.) shows as a gate incident. Confirm two-device scanner behavior before release.
Production is still NOT ATTESTED. In strict Verify deployment workflow 38886146185 all eight HTTPS probes returned `le serveur ne publie pas le SHA du build (Include source commit in build)`. `Live` only shows availability. For Coolify #84, enable "Include Source Commit in Build" or supply Docker build arg `SOURCE_COMMIT`, redeploy the authorized Git `main` SHA, verify `/health` contains that SHA and `/health/ready` succeeds, after confirming dedicated ALKAO DB, backup/restore, required additive migrations and worker/provider configuration. Do not enable transfers until Stripe, SMTP TLS and scanner acceptance pass. Never infer actual publication from GitHub Package/CI success or change unrelated PR #53.


## Run 83 — WebCrypto is mandatory for offline admission (2026-10-16)

After deploying source `7b004ba2`, unsupported Ed25519 on an offline scanner explicitly returns `signature_unavailable`; staff must reconnect and use the existing online scanner. Never configure a browser/device exception that bypasses signature verification. Maintain manifest expiry/refresh policy and inspect mobile browsers before production rollout. CI 38885296988 and Package 38885297040 passed for source `7b004ba2`. No new migration is needed for this code, but migrations from Runs 77–82 still require authorized application to the backed-up dedicated ALKAO database. The strict Coolify SHA/ready check remains the production gate (issue #84), independently of a green GitHub CI. Feature flags remain default OFF.


## Run 82 — cancellation eligibility rollout (2026-10-16)

Append `20261109000100_alkao_transfer_cancelled_sessions.sql` after Run 81's payment guards and the preceding three transfer migrations ONLY on the verified, backed-up dedicated ALKAO DB. Its private trigger locks the session row and rejects a new transfer request if the session is cancelled. The claim service now locks/reads session state and refuses a recipient claim even when the original ticket still appears valid pending worker refunds. The invitation email worker already skips cancelled sessions.
Global `ALKAO_TRANSFER_API_ENABLED` is still OFF by default, and every Brand's opt-in also defaults OFF. Code SHA `7f5e7d13` passed CI 38884229198 and Package 38884229102. Coolify live SHA remains unverified. Strict deployment evidence remains unavailable under issue #84.


## Run 81 — pending financial events block recipient transfers (2026-10-16)

Source `7b19da34` and `1debe096` add migration `20261108000100_alkao_transfer_payment_guards.sql` after the three existing transfer migrations. Run it ONLY as part of authorized migrations on the backed-up dedicated ALKAO database; the function replacement rejects new invitations during pending refunds and unresolved or lost disputes. Application and queue enforce equivalent rules while retaining pending invitations for future delivery after temporary payment disputes resolve. Secrets remain server-only.
Latest confirmed strict Verify deployment run for preceding main `e084ca7c` was FAILURE 38855537560 because live build SHA is not attested. Run 81 source CI **SUCCESS** 38883239557, Package **SUCCESS** 38883239522. The separate production verifier has not attested this SHA. A successful CI or Package is not a deployment. Leave `ALKAO_TRANSFER_API_ENABLED=false` on API and workers and all Brand opt-ins false until issue #84 is resolved with health, schema, backups, provider and scanner proof.


## Run 80 — transfer rollout remains gated and unverified (2026-10-16)

- `.env.example` explicitly sets `ALKAO_TRANSFER_API_ENABLED=false` in `e085b59f`; delivery default-off regression was added in `f9203cec`. The flag must remain off until rollout authorization.


Full source QA green: CI 38854862144 and Package 38854861945 on `e085b59f83409a37fd6f76d585b7493d6e5f2ef8`. Coolify still unverified. Code through `fe6abc32` adds full protected sender/recipient routes and static FR/EN recipient page. This is **source completion, not a live deployment**.
- The existing `Dockerfile` accepts `SOURCE_COMMIT` and sets `ALKAO_BUILD_ID`; Coolify must enable “Include Source Commit in Build” or supply the SHA so `/health` matches GitHub `main`.
- Before deployment: confirm dedicated ALKAO PostgreSQL, backup and tested restore, rotate historical leaked secrets, configure `ALKAO_CREDENTIAL_MASTER_SECRET` (stable strong key), Stripe/SMTP TLS and deploy workers. Authorized operator runs migrations `20261105000100`, `20261106000100`, `20261107000100` (with other pending migrations) against the correct database. Never migrate an unverified live DB.
- Global `ALKAO_TRANSFER_API_ENABLED` defaults to false. Keep it false in API and the `scripts/email-worker.ts` or `scripts/cron.ts` environment until `/health` proves the deployed SHA, pilot mail tests succeed, old/new signed QR and offline manifest revocation are verified, and payout/refund regressions pass. Both the API and email worker/cron must receive the explicit flag; otherwise requests may remain in the queue.
- Once authorized to activate: enable global flag on API + worker/cron, then an owner/admin authorizes its own Brand in Operations. This two-level default-OFF switch prevents unsolicited transfers during deployment. Confirm message retries, one-use claim URL, recipient-only QR, sender QR denial, cancellation, expired-claim and scanner offline freshness, cross-tenant tests before public promotion.
- **Blocked**: live SHA and actual release not verified by latest strict deployment checks; see issue #84. Do not claim green from `Live` or Package alone.


## Run 79 release evidence (2026-10-15)

Source `a4994017953ed437bcfee50d740195949d9917fd`: CI 38736545944 and Package 38736546000 succeeded. New migrations: `20261106000100_alkao_transfer_invite_delivery.sql`, `20261107000100_alkao_transfer_acceptance.sql`; run only on a backed-up dedicated ALKAO database with authorized operator. Transferring remains default OFF and mail dispatch not wired. Strict Verify deployment 38736880991 was in progress at handoff; older runs failed without public source SHA. An ALKAO HTTP response is not evidence of the requested commit. Refer to issue #84 for migration and Coolify operator approvals; no credentials in GitHub.


## Run 78 release status (2026-10-15)

Code SHA `e3b1777434f72db73110d1c0889e1af84c8adff2` passed CI and packaging. New migration `20261106000100_alkao_transfer_invite_delivery.sql` requires an authorized migration on the dedicated ALKAO database. Invitation dispatch is intentionally NOT wired to the scheduled worker, and no payment or live transfer toggle was enabled. The previous strict deployment verifier (38734266563) failed because live ALKAO did not attest its Git SHA. Do not claim latest main is deployed. Verify build SHA, schema, readiness, and backup in Coolify #84.


## Run 77 — source vs production

CI/Package passed for `c7864c57` (internal transfer foundations only). No transfer routes exposed or production migrations run here. Latest known strict deployment verification failed; the public server does not report an attested build SHA. Operator must resolve issue #84 before declaring any new `main` version live.


## Run 77 migration / rollout warning

A new migration, `20261105000100_alkao_transfer_requests.sql`, adds a
default-disabled transfer switch plus server-only request history and DB guards.
It does **not** expose a working transfer route; leave every Brand's flag OFF.
Apply only after an authorized Coolify operator has validated backups and
the dedicated ALKAO database. The migration is part of the source build and
is checked against ephemeral CI PostgreSQL; CI is not evidence that production
was migrated. Run 77 code `0da240f2` packaged successfully; CI succeeded (run 38630063783). Production check for previous main `2fe6bc50` failed because
`/health` lacks the build SHA. Issue #84 remains an external blocker.


## Verification, October 14, 2026

Run 75 at 73cfd4f1 passed CI and packaging. Strict deployment verification 38624485645 failed after eight attempts because the public /health response did not report the expected build SHA. ALKAO itself responded. Run 76 at d67896fb has no migration and passed packaging. Its live deployment is not confirmed. Coolify setup and source revision attestation remain tracked in GitHub issue #84.


Updated 2026-10-14. Do not treat a GitHub push or a MochaHost Package artifact as a deployment.
Current source: `main`; production target: `https://alkao.ca` via Coolify
(documented in [ALKAO_DEPLOY_COOLIFY.md](ALKAO_DEPLOY_COOLIFY.md)).

## Run 75 evidence

- Code `9a596345de8ede86a3d52cde8d92a006db597ba6` publishes a
  read-only `.ics` per venue after the same opt-in and tenant gate as the
  public venue page. No migration, token exchange, or payment change.
- GitHub Package passed, typecheck/migration and secret guards passed.
  Full tests initially exposed three incorrect .ics assertion assumptions, fixed
  by test-only commit `ce9db10f`. Its CI was still running at the last check;
  re-read Actions for the final documentation HEAD.
- Workflow fix: superseded CI now generates an explicit failure instead of
  reporting a successful deployment check without making one. A verified
  successful release requires an observed live `build` matching main.
- **Deployed revision remains UNVERIFIED.** Do not enable sales based on this run.

## Current evidence

- GitHub CI + Package passed for Run 73 `f339d3eb...`.
- Run 74 source initially at `413f2af...`; test correction `a790c193` passed CI.
  Latest code SHA `92a5c08d04987540108b3a2c7bf4790e6b263274` passed packaging;
  its CI was queued at the most recent check. Inspect newest documentation SHA too.
- Earlier GitHub Live check returned healthy responses, but the public `/health`
  did not publish `build`, so the installed Git revision remains **unverified**.
  A successful `Verify deployment` run for a superseded commit merely skipped the
  obsolete check (confirmed by logs); do not count it as deployment success.
- CI-driven `Verify deployment` reads GET-only health + ready + home and demands
  the exact source SHA, with limited retries. Missing/mismatched build is an
  actionable failure (not proof the service is offline).
- Site was not confirmed newly deployed in this session. Do not activate payments.

## Deployment contract

1. Confirm Coolify application's Git source `takatakca/Alkao.ca`, branch `main`.
   Verify dedicated database ownership and real-order preservation; back up first.
2. Rotate previously exposed secrets, then configure protected runtime variables
   only in Coolify, NOT on GitHub. Never reveal their values in chat or logs.
3. Configure `ALKAO_MIGRATE_ON_START=true` and `ALKAO_RUN_WORKERS=true`
   on the validated ALKAO database. Use healthcheck `/health/ready`.
4. Enable source commit inclusion in the Coolify image so `GET /health`
   returns `build` matching the desired 40-character `main` SHA.
5. Deploy the main branch: the `Deploy` workflow does it after each green CI, using the
   `COOLIFY_WEBHOOK` and `COOLIFY_TOKEN` GitHub secrets. Coolify's UI works too.
   The repository itself holds no credentials.
6. Check `GET /health` (ALKAO, same SHA), `GET /health/ready` (200, schema current
   or documented Supabase unknown), `/`, `/salles`, and a published venue page.
7. Run `npm run check:golive -- --url https://alkao.ca` from a trusted environment.
   Verify tenancy, Stripe webhook/signature, test payment, email and worker health
   before setting operational API enabled; do not skip live-payment safety.
8. For a failing deployment, inspect Coolify build logs and rollback image. Database
   migration history must remain intact; follow original production runbook.

## GitHub Actions

- `CI`: typecheck/migrations/secret guard/Vitest against disposable PostgreSQL.
- `Package`: ready-to-upload MochaHost tarball, **not** the Coolify live deployment.
- `Live`: scheduled service availability; can warn about SHA lag.
- `Deploy`: after CI success on a push to `main`, or manual dispatch. Asks Coolify to deploy
  `main`, skipping a CI run already superseded by a newer `main` commit, then runs
  `Verify deployment` for that commit.
- `Verify deployment`: called by `Deploy`, or manual dispatch (main's latest commit). Retries
  for about 10 minutes and fails unless the public endpoint has the matching SHA and
  readiness is healthy. No write to production.

## Operator-only permissions

Coolify application/environment configuration, dedicated DB validation/backups, DNS/TLS
inspection, Stripe/SMTP credentials and rotations, and actual deploy trigger if not
already configured. Avoid asking for raw credentials in conversation.

Blocker: [GitHub issue #84](https://github.com/takatakca/Alkao.ca/issues/84).

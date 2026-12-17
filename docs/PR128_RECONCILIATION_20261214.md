# PR #128 — Réconciliation 2026-12-14

2026-12-14 | ChatGPT / TAKATAK | branche existante taktak/waitlist-reoffer-120 → PR #128 | candidat de réconciliation, QA à confirmer | base de contenu main 5ae2066474edcaf5f75e7ccd323186dc3bbbb5d0 + changements FIFO du head 83289a59e9c5de87fbd5aad93192e70578f4ef97; commit à parent unique, avance rapide seulement, aucun merge | next: CI exacte, défauts reproductibles, puis revue du propriétaire.

Notes historiques de branche déplacées ici afin de préserver les journaux partagés de main sans conflit. Elles ne font pas foi pour les consignes actuelles. TAKATAK #556 : garder ALKAO sur Supabase existant. Aucun cutover, migration réelle, déploiement, courriel, paiement, achat, reset ou fusion.

Ancien head: https://github.com/takatakca/Alkao.ca/commit/83289a59e9c5de87fbd5aad93192e70578f4ef97

Conserver le correctif canonique de session-batch présent dans main : vérifier les IDs créés et ne compter que les séances futures (plutôt qu'une date fixe différente). Patch API et cron rejoués sur main et vérifiés à l'identique sur l'ancien ancêtre/head. Garde SMTP, flags waitlist off par défaut; aucune activation de courriel. Aucun code #127 ajouté. CI du candidat requise.

## Historique documentaire (diff original)

### WORKLOG.md

```diff
@@ -1,3 +1,8 @@
+2026-12-10 01:24 EST | ChatGPT | taktak/waitlist-reoffer-120 → PR #128 | verified finalisation checkpoint recorded; owner approval pending | Docs-head CI #48451580257 is COMPLETED/SUCCESS on `974e0ddb1724b3ff190a4be92b86298cee1336c7`; code-head CI #48439060049 remains SUCCESS on `57a2431abe61f881db238c0a47eaca88c093a719` (115/115 files, 820/820 tests). PR #128 remains OPEN/DRAFT/UNMERGED. No production, Coolify, migration, SMTP/SMS, payment or deployment action. Owner/operator gates remain #119/#123/#124/#121/#126/#127 and first-sale evidence. | next: wait for Matt's approval; no merge/deploy without explicit authorization.
+2026-12-10 01:23 EST | ChatGPT | taktak/waitlist-reoffer-120 → PR #128 | documentation-head CI verified; owner approval pending | Re-read the ALKAO GitHub instructions/handoff/status/task queue and Drive master note. Verified docs head `974e0ddb1724b3ff190a4be92b86298cee1336c7` has GitHub Actions CI #48451580257 COMPLETED/SUCCESS. Exact code head `57a2431abe61f881db238c0a47eaca88c093a719` remains certified by CI #48439060049 SUCCESS (115/115 files, 820/820 tests). PR #128 confirmed OPEN and DRAFT, not merged; leave unchanged for Matt. No merge, deploy, Coolify, production write/migration, SMTP/SMS, Stripe/payment or external send. Separate ALKAO-wide blockers remain owner/operator-gated: #119/#123 DB/Coolify restore and cutover, #124 approved ALKAO-only restore archive, #121 signed commission/identity reconciliation, #126 SMTP credentials/owner-approved live send, #127 seating PR owner review, and first-sale proof. Eventbrite parity backlog remains beyond #128. | next: update GitHub/Drive final notes after this checkpoint; wait for Matt's explicit PR approval and owner/operator prerequisites. Do not send TERMINÉ email while these gates remain unresolved.
+2026-12-09 19:25 EST | ChatGPT | taktak/waitlist-reoffer-120 → PR #128 | verified CI green; PR open/draft for Matt | Exact head `57a2431abe61f881db238c0a47eaca88c093a719`; CI #48439060049 SUCCESS: npm ci, Chromium, TypeScript, migration check, secret check, Docker/catalog check all passed; Vitest 115/115 files and 820/820 tests passed (123.45s). Added explicit pending_payment→paid→accepted coverage, Chromium secure offer-link resume/decline, and privacy-safe /ops history UI plus tenant isolation. Branch comparison against main `720e823b35b15dee5749ec343c0d765a8719e9fd`: 81 ahead, 0 behind; merge-base is main tip. PR #128 remains open, draft, mergeable, unmerged. No production, SMTP, payment, migration LIVE, Coolify, deployment or external sends. | next: Matt reviews/approves PR; do not merge or deploy without his explicit instruction.
+2026-12-09 14:02 EST | ChatGPT | taktak/waitlist-reoffer-120 → PR #128 | verified CI green | Latest tested head 1c1a9627ca948da4e4ed069da387e21e16cc165a; CI #48380210687 SUCCESS on exact SHA. npm ci, Chromium, typecheck, migration check, secret check, Docker/catalog check all passed; npm test: 115/115 files and 816/816 tests passed (137.64s). Corrected waitlist text hashes to hex and access-token hashes to 32-byte Buffer; RLS catalogue server-only offer table; tests for concurrent FIFO offers, idempotent retries, concurrent decline, cross-tenant denial, secure hold-link resume, 30-day retention and tenant-scoped erasure. No production, SMTP, payments, migrations LIVE, Coolify, or merge. PR remains open and unmerged. Remaining: payment-acceptance transition test and deeper /ops history UI; P0/LIVE remains Matt/operator-only.
+2026-12-09 13:45 EST | ChatGPT | taktak/waitlist-reoffer-120 → PR #128 | active | Fixed waitlist text-token hashing (Buffer→hex only for text columns; bytea access tokens unchanged), added server-only RLS catalogue coverage, simultaneous FIFO offer/idempotency and tenant-scoped decline tests, 30-day offer/token/PII retention cleanup, and tenant-scoped buyer erasure of waitlist entries. Current head 5addf505; CI not yet triggered/verified. Main 720e823 merged below; no production, SMTP, payment, migration or merge. | next: trigger CI, fix every failure, complete checkout/ops E2E and certify issue #120.
 - 2026-12-09 10:24 EST | ChatGPT | benchmark Eventbrite | analyse mise à jour | Eventbrite a rendu sa waitlist reconstruite LIVE le 1 décembre 2026 : réoffre automatique du prochain billet selon type et quantité demandée. Sa page canadienne annonce 3,7 % + 1,79 CAD par billet payé et 2,9 % par commande pour le traitement, et met en avant découverte, annonces, campagnes courriel, audience/rapports, add-ons et check-in mobile. Écart ALKAO : #128 doit certifier la même réoffre FIFO; #127 couvre les sièges mais la feuille de route manque encore plan visuel avancé (sections/aisles/accessibilité), paliers par section, holds VIP, best-available, plan imprimable et analyses par section; il faut aussi renforcer la découverte/marketing et add-ons. Ce sont des écarts à traiter, pas des fonctions LIVE attestées. Sources officielles : https://www.eventbrite.ca/product-updates/ ; https://www.eventbrite.ca/organizer/pricing/ ; https://www.eventbrite.com/features/reserved-seating/ .
 - 2026-12-09 10:18 EST | ChatGPT | issue #121 / #124 reconciliation | owner decisions remain open | #121 confirms Havana commission owner-requested 0% + 0 CAD vs persisted 3% (300 bps); do not SQL-edit, reconcile through signed `control:apply` after master/permissions verification. Existing ALKAO owner membership must not be removed; TAKATAK Auth user `takatak.ca@gmail.com` is absent from Havana memberships and must be added only through authorized signed control flow after Matt confirms. #124 restore verification requires an approved ALKAO-only archive; no certified restore or source-manifest reconciliation. No identity or commission mutation performed. #119/#123 still require Matt/operator Coolify configuration, restore/copy and health proof.
 - 2026-12-09 10:12 EST | ChatGPT | taktak/waitlist-reoffer-120 → PR #128 | correction pushed `96830b605a33eeb1ef6157b4c9892f6229a12878`; previous CI #48065894258 FAILED in `npm test` with browser `Invalid or unexpected token` errors. Review found four missing commas in the FR/EN shop copy object (`waitConsent`, `waitWithdrawn`); fixed only those separators. New CI for exact head not yet visible at checkpoint. No merge, deploy, production migration, external send, payment, or Coolify action. PR #127 remains draft/open, 815/815 tests CI #48015461853; PR #126 SMTP-only remains open, CI 807/807 (run #47955102223). Main latest `d4987d0`; PR #129 merged, dedicated PostgreSQL base created/backed up but no restore/copy or live cutover certified. #119/#123 require Matt/operator steps: source/destination DB URLs in Coolify, backup/restore, deployment. First-sale evidence still absent. Next: inspect new CI and remaining page errors, add concurrency/idempotency/tenant isolation/erasure and full browser offer tests; finish ops history UI; then refresh/rebase PRs on current main as needed. Keep all drafts unmerged until Matt authorizes.
```

### docs/AGENT_HANDOFF.md

```diff
@@ -1,5 +1,43 @@
+## Handoff — 2026-12-10 01:24 EST — documentation CI green; Matt approval pending
+
+- Re-read GitHub instructions and current Drive master note. Docs-head CI #48451580257 completed **SUCCESS** for `974e0ddb1724b3ff190a4be92b86298cee1336c7`.
+- Exact code head `57a2431abe61f881db238c0a47eaca88c093a719` remains certified by CI #48439060049 **SUCCESS**, 115/115 files and 820/820 tests.
+- PR #128 is confirmed OPEN, DRAFT and UNMERGED. Preserve this state for Matt; do not mark ready, merge, close or deploy.
+- No production/Coolify/database mutation, migration, SMTP/SMS, Stripe/payment or outbound send occurred.
+- Outstanding owner/operator gates: #119/#123 PostgreSQL/Coolify restore and cutover; #124 approved ALKAO-only archive and isolated restore; #121 signed commission/identity reconciliation; #126 SMTP configuration and approved first send; #127 owner review; first-sale proof. Do not represent these as completed.
+- Next: Matt's explicit approval of #128; separately obtain operator/owner authorization for production gates. Green CI is not LIVE certification.
+
+## Handoff — 2026-12-09 19:25 EST — Run 116 CI certified; owner review pending
+
+- PR #128 (`taktak/waitlist-reoffer-120`) exact tested head `57a2431abe61f881db238c0a47eaca88c093a719`; CI #48439060049 **SUCCESS**. Every step passed; Vitest 115/115 files, 820/820 tests (123.45 s).
+- Full CI includes npm install, Chromium, TypeScript, migration and secret guards, Docker/catalog check, and full test suite. Added final coverage for pending-payment to accepted transition, secure waitlist offer link and decline in Chromium, plus privacy-safe operations history and tenant isolation.
+- Reconciled against current `main`: compare reports 81 commits ahead / 0 behind, with merge-base exactly `720e823b35b15dee5749ec343c0d765a8719e9fd`. Branch includes all current main history; no rebase/merge of main needed.
+- PR is still open, draft and mergeable. **Do not merge, close, mark ready, deploy or alter production.** Leave it for Matt's review/approval.
+- No SMTP/real email, SMS, Stripe/payment, live migration, Coolify, deployment or production action. Waitlist email modes remain disabled by default. Green CI is not proof of production deployment or first sale.
+- Next action: wait for Matt's explicit review/approval. Only continue production steps when separately authorized and documented; owner/operator controls #119/#123, database restore/cutover, Coolify and provider secrets.
+
 # ALKAO — Agent handoff (mandatory)
 
+## Handoff — 2026-12-09 14:02 EST — CI green
+
+- Exact tested head: 1c1a9627ca948da4e4ed069da387e21e16cc165a. CI #48380210687 SUCCESS; npm ci, Chromium, typecheck, migrations, secrets, Docker/catalog passed; Vitest 115/115 files, 816/816 tests, 137.64s.
+- Corrected Buffer-vs-text hashing: waitlist management and offer hashes are hex text; ticketing_access_tokens hashes are Buffer/bytea (32 bytes). Added GET hold resume assertion for the offer link.
+- Added server-only RLS catalogue coverage, concurrent FIFO worker and retry idempotency tests, concurrent decline and cross-tenant denial, 30-day waitlist/offer/token retention, and buyer erasure scoped to Client+Brand+email. Fixed a date-dependent session-batch fixture collision.
+- Main 720e823 was merged into the branch; PR #128 remains open/unmerged. This CI green SHA predates the documentation-only checkpoint commit now being written; re-run CI on the final docs commit before certification.
+- Still outstanding for full issue #120: explicit paid-order acceptance transition/race test and deeper /ops history UI review. SMTP/checkout LIVE are not authorized here. No production, Coolify, secret, payment, migration LIVE or external email.
+- PR #127 seats CI #48015461853 remains certified 815/815 on 54927367; do not merge either PR.
+
+## Handoff — 2026-12-09 13:45 EST
+
+- Main at merge: 720e823b35b15dee5749ec343c0d765a8719e9fd; merged into PR #128 branch with a two-parent commit. Branch remains taktak/waitlist-reoffer-120 and PR #128 remains open; keep it unmerged and do not touch production.
+- PR #128: waitlist text hashes are compared as hexadecimal strings for manage_token_hash and ticketing_waitlist_offers.token_hash; ticketing_access_tokens.token_hash remains bytea/Buffer. This fixes PostgreSQL invalid-UTF8 failures on withdrawal, offer-link lookup and decline.
+- Added ticketing_waitlist_offers to the RLS catalogue as server-only. Added concurrent FIFO worker/idempotent retry coverage, concurrent decline with cross-tenant denial, 30-day offer/token/waitlist retention cleanup, and Law 25 buyer-erasure cleanup scoped to one Brand.
+- The retention worker expires offers when sessions start/cancel/close, invalidates hold tokens, and removes offers plus waitlist personal data after 30 days. Buyer anonymization releases outstanding offer holds and deletes waitlist/offer/token data only for the same Client+Brand+email.
+- New exact branch CI is not yet observed. Previous #48065894258 failed before the hex-token fix; do not reuse it as proof. Trigger fresh CI on the merged head and inspect all test jobs/logs.
+- PR #127 seats: #48015461853 SUCCESS, 815/815 on 54927367; still open/unmerged. PR #126 SMTP remains owner-gated; no live SMTP/send.
+- No external email, SMS, payment, migration, deployment, Coolify, production action or PR merge. Both waitlist email modes remain disabled by default. P0 #119/#123, restore and first-sale proof remain Matt/operator-only.
+- Complete remaining offer-checkout deep-link/payment acceptance race, browser decline/withdraw and deeper /ops history UI; verify erasure and retention tests on CI. Update PR description and issue #120 only after evidence. Keep this PR open and in draft after CI is triggered if feasible.
+
 ## Handoff — 2026-12-09 10:28 EST
 
 - Latest observed `main`: `a4617256e3bfc39fdf3021712506c8fabd40daf5` (documentation commits after #129). PR #128 still points to old base SHA `5289782e`; do not merge before reconciling/rebasing on current main and running fresh CI.
```

### docs/PROJECT_STATUS.md

```diff
@@ -1,5 +1,41 @@
+## Finalisation checkpoint — 2026-12-10 01:24 EST
+
+- Freshly verified docs-head CI #48451580257: **COMPLETED / SUCCESS** on documentation head `974e0ddb1724b3ff190a4be92b86298cee1336c7`.
+- Code certification remains CI #48439060049 **SUCCESS** on exact code head `57a2431abe61f881db238c0a47eaca88c093a719`: 115/115 test files, 820/820 tests.
+- PR #128 remains OPEN, DRAFT and UNMERGED for Matt's approval. No merge/deploy/live action has been performed.
+- Project-level completion is still blocked by owner/operator work: PostgreSQL/Coolify backup-restore-cutover and health (#119/#123); approved ALKAO-only archive and isolated restore (#124); signed commission/identity decision (#121); SMTP credentials and explicitly approved send (#126); owner review of seating PR #127; first paid sale/ticket/scan evidence. The broader Eventbrite parity backlog is not part of the certified #128 code scope.
+- No production write, migration, Coolify operation, SMTP/SMS, Stripe/payment or deployment was performed. Green CI is source certification only.
+
+## Run 116 final CI certification — 2026-12-09 19:25 EST
+
+- Exact tested head: `57a2431abe61f881db238c0a47eaca88c093a719`; GitHub Actions CI #48439060049 **SUCCESS**.
+- All workflow steps passed: `npm ci`, Chromium install, `npm run typecheck`, `npm run check:migrations`, `npm run check:secrets`, Docker/Halloween catalog check, and full `npm test`.
+- Vitest: **115/115 files, 820/820 tests passed**, 123.45 s. This certifies the final code head including the additional payment acceptance, secure offer-link/decline browser and operations-history UI tests.
+- Waitlist delivery: FIFO reservation offers use existing holds; secure tenant-scoped offer links resume holds and prefill buyer email; explicit decline releases the reserved hold; successful payment transitions the offer and waitlist to accepted. The test confirms the order remains `pending_payment` and the offer remains offered until payment.
+- Operations history: event-scoped history endpoint and `/ops` table expose ticket type, quantity, state and offer/resolution times, not attendee email. Chromium verifies the UI; API tests verify tenant separation.
+- Other regression coverage includes concurrent FIFO workers/retry idempotency, concurrent decline, cross-tenant denial, retention/erasure, and RLS server-only offer table.
+- Branch reconciliation: compare `main...taktak/waitlist-reoffer-120` reports **81 ahead, 0 behind**; merge base equals main tip `720e823b35b15dee5749ec343c0d765a8719e9fd`. No main commits are missing from the PR branch.
+- PR #128 remains **open, draft, mergeable and unmerged**, awaiting Matt's review/approval. No merge or deployment was performed.
+- No live database migration, Coolify action, SMTP send, SMS, Stripe/payment call, or production change. Waitlist email flags remain default-off pending owner-approved SMTP. This is source/CI certification, not production/live certification.
+
 # ALKAO — Project status
 
+## Run 116 continuation — 2026-12-09 14:02 EST — CI green
+
+- Exact tested head 1c1a9627ca948da4e4ed069da387e21e16cc165a; CI #48380210687 SUCCESS. npm ci, Chromium, typecheck, migration check, secret check, Docker/catalog check all green; Vitest 115/115 files and 816/816 tests passed in 137.64s.
+- Fixes: text token hashes use hex; ticketing_access_tokens bytea uses a 32-byte Buffer; secure offer link resumes hold and returns buyer email. RLS coverage lists ticketing_waitlist_offers as server-only.
+- Added concurrent FIFO offer/retry idempotency, concurrent decline, cross-tenant denial, 30-day retention/purge and buyer-erasure tests. Buyer erasure releases active offer holds and removes same-Brand waitlist/offer/access-token data.
+- PR #128 remains open/unmerged. This note is a docs-only commit after tested head; final certification requires a fresh green CI on the resulting documentation commit.
+- Still outstanding: paid-order acceptance race test and deeper /ops history UI review. No SMTP, production, Coolify, payments, migrations LIVE or deployment. P0/LIVE reserved for Matt/operator.
+
+## Run 116 continuation — 2026-12-09 13:45 EST
+
+- PR #128 branch taktak/waitlist-reoffer-120 now includes fixes for PostgreSQL text token hashes: the Node digest Buffer is hex-encoded for the three text-hash comparisons (waitlist withdrawal, offer deep-link lookup, offer decline); ticketing_access_tokens bytea hashes stay Buffer.
+- test/db/rls.test.ts now includes ticketing_waitlist_offers: none (server-only). New tests exercise four concurrent offer workers and retry idempotency, simultaneous decline (one 204, one 409), cross-tenant denial, 30-day offer/token/PII retention and buyer anonymization of same-Brand waitlist entries without deleting another tenant's data.
+- offerWaitlists now expires outstanding offers when sessions start/cancel/close and purges waitlist personal data, offer rows and hold bearer tokens after 30 days; buyer anonymization removes matching waitlist data and releases active reserved holds.
+- Main 720e823b35b15dee5749ec343c0d765a8719e9fd was merged into the branch; PR stays open/unmerged. No CI for the latest code head is yet visible. Certification is pending; no claim of green tests.
+- No production, Coolify, secrets, live migrations, payment or outbound messages. Email flags remain off. P0 #119/#123 and all LIVE work remain with Matt/operator.
+
 ## Benchmark Eventbrite — 2026-12-09
 
 Eventbrite's Dec 1, 2026 product update marks automatic waitlist offers LIVE by ticket type and requested quantity. Its Canadian organizer pricing page lists 3.7% + CAD $1.79 per paid ticket and 2.9% per order for payment processing, and highlights marketplace discovery, ads, email campaigns, audience/reporting tools, add-ons and mobile check-in. Its reserved-seating feature page advertises venue maps, sections/rows/aisles/accessibility, ticket tiers, holds, assigned-seat check-in and section analytics. ALKAO's #128 waitlist and #127 assigned-seating work are not live; the remaining parity backlog includes advanced visual map editing, section price tiers, VIP holds, best-available allocation, printable maps, section analytics and stronger event discovery/marketing/add-ons. Do not claim parity until code is certified and deployed.
```

### docs/TASK_QUEUE.md

```diff
@@ -1,5 +1,46 @@
+## Finalisation checkpoint — 2026-12-10 01:24 EST
+
+1. **Certified:** code head `57a2431abe61f881db238c0a47eaca88c093a719`, CI #48439060049 SUCCESS, 115/115 files and 820/820 tests.
+2. **Certified:** docs head `974e0ddb1724b3ff190a4be92b86298cee1336c7`, CI #48451580257 COMPLETED/SUCCESS.
+3. **Owner gate:** PR #128 remains open/draft/unmerged for Matt's approval. No merge or deployment.
+4. **Not LIVE:** no Coolify, production database, migration, SMTP/SMS, Stripe/payment or deployment action.
+5. **Still blocked:** #119/#123 DB restore/cutover/health; #124 approved isolated restore archive; #121 signed commission/identity; #126 SMTP owner approval; #127 seating owner review; first-sale proof. Broader Eventbrite parity items remain backlog.
+6. Next: await Matt's explicit PR approval and owner/operator execution of the separately gated production tasks.
+
+## Run 116 — PR #128 certified; awaiting Matt — 2026-12-09 19:25 EST
+
+1. **Done:** exact head `57a2431abe61f881db238c0a47eaca88c093a719`, CI #48439060049 SUCCESS; all checks passed; Vitest 115/115 files and 820/820 tests passed.
+2. **Done:** paid-order acceptance precondition/transition coverage; Chromium secure offer-link resume and decline; `/ops` waitlist-history UI test; tenant-isolation history test; previous FIFO concurrency/idempotency, retention, erasure and RLS coverage retained.
+3. **Done:** branch reconciled with main (`81 ahead / 0 behind`; merge-base equals main `720e823b35b15dee5749ec343c0d765a8719e9fd`).
+4. **Owner gate:** PR #128 stays open, draft and unmerged for Matt's review/approval. Do not merge, deploy or mark ready without explicit approval.
+5. **No LIVE action:** no Coolify, production DB migration/restore, SMTP/SMS send, Stripe/payment call or production change. Waitlist email flags remain default-off pending approved SMTP.
+6. Next: Matt reviews PR #128. Separate P0 #119/#123 database restore/cutover and production readiness remain owner/operator tasks; green CI is not live certification.
+
 # ALKAO — Task queue (priority ordered)
 
+## Run 116 continuation — 2026-12-09 14:02 EST
+
+1. Keep PR #128 open/unmerged. Re-run the full CI after the documentation checkpoint commit and verify the exact final SHA is green.
+2. Complete explicit paid-order acceptance transition/race coverage and deeper /ops waitlist history UI review; then update issue #120 with evidence.
+3. No SMTP, SMS, payment LIVE, migration LIVE, Coolify or production action. Both waitlist email modes remain disabled pending owner-approved SMTP.
+4. P0 #119/#123, PostgreSQL cutover/restore and first-sale checks remain Matt/operator-only.
+
+## Run 116 continuation — 2026-12-09 13:45 EST
+
+1. Trigger and certify fresh CI on the latest PR #128 head after merging current main; inspect every job and full failure logs. The old #48065894258 is not valid proof for current code.
+2. Fix any remaining typecheck, migration, RLS, API, browser, accessibility or test failures. Do not weaken existing security or regression assertions.
+3. Complete secure offer deep-link checkout, payment acceptance race, concurrent release/decline/withdraw, tenant isolation, retention/erasure and deeper /ops history E2E. Re-run full CI until green.
+4. Keep PR #128 open and unmerged; return it to draft after CI trigger if possible. No SMTP, SMS, payment, migration, deployment, Coolify or production work. Both waitlist email flags remain off until owner-approved SMTP.
+5. P0 #119/#123, PostgreSQL cutover/restore, and first-sale checks remain Matt/operator-only.
+
+## Run 116 continuation (2026-12-08)
+
+1. Certify current PR #128 CI #48065241829 on code head `c9e7f52025813aede20a715210bf1262d3598cfb`; current static checks pass, full test suite pending.
+2. Fix any CI failures; add simultaneous release/accept/decline tests, tenant isolation, erasure/retention and secure deep-link E2E; finish the operations waitlist history UI.
+3. Keep both waitlist email paths disabled until owner-approved SMTP. No live sends or payment calls.
+4. Keep PR #127 and PR #128 draft/open/unmerged until Matt approves. Resolve P0 #119 only with Matt + Coolify operator and verified backup.
+
+
 ## Run 113b — then the first live sale (2026-12-06)
 
 1. Merge Run 113b once CI `qa` is green. It goes live with the owner's next Redeploy (the `DATABASE_URL` fix, #119).
```

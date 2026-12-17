# PR #127 — Réconciliation 2026-12-14

2026-12-14 | ChatGPT / TAKATAK | branche existante taktak/finalisation-eventbrite-20261207 → PR #127 | candidat de réconciliation, QA à confirmer | base de contenu main 5ae2066474edcaf5f75e7ccd323186dc3bbbb5d0 + changements sièges du head edd4c28f740b6126ffeddea44494aca33dd8bfff; commit à parent unique, avance rapide seulement, aucun merge | next: CI exacte puis revue du propriétaire.

Notes historiques de branche déplacées ici pour conserver les journaux partagés de main sans conflit. Elles ne font pas foi pour les consignes actuelles. TAKATAK #556 : garder ALKAO sur Supabase existant. Aucun cutover, migration réelle, déploiement, courriel, paiement, achat, reset ou fusion.

Ancien head: https://github.com/takatakca/Alkao.ca/commit/edd4c28f740b6126ffeddea44494aca33dd8bfff

Le test session-batch de main contient déjà le correctif de #127 (assertion sur les IDs créés et sessions futures) et est conservé à l'identique. Patch API rejoué sans perte sur main; ancien patch reproduit le contenu du head initial à l'octet près. SMTP et autres changements main conservés; aucun code #128 ajouté. CI du candidat requise.

## Historique documentaire (diff original)

### WORKLOG.md

```diff
@@ -1,9 +1,15 @@
+- 2026-12-10 | Codex | PR #127 | réconciliation sièges avec main 720e823 sur la branche de travail | conservation des notes et du correctif de session de la PR #131. Prochaine étape : CI sur la nouvelle tête, puis revue de Matt.
 - 2026-12-09 10:24 EST | ChatGPT | benchmark Eventbrite | analyse mise à jour | Eventbrite a rendu sa waitlist reconstruite LIVE le 1 décembre 2026 : réoffre automatique du prochain billet selon type et quantité demandée. Sa page canadienne annonce 3,7 % + 1,79 CAD par billet payé et 2,9 % par commande pour le traitement, et met en avant découverte, annonces, campagnes courriel, audience/rapports, add-ons et check-in mobile. Écart ALKAO : #128 doit certifier la même réoffre FIFO; #127 couvre les sièges mais la feuille de route manque encore plan visuel avancé (sections/aisles/accessibilité), paliers par section, holds VIP, best-available, plan imprimable et analyses par section; il faut aussi renforcer la découverte/marketing et add-ons. Ce sont des écarts à traiter, pas des fonctions LIVE attestées. Sources officielles : https://www.eventbrite.ca/product-updates/ ; https://www.eventbrite.ca/organizer/pricing/ ; https://www.eventbrite.com/features/reserved-seating/ .
 - 2026-12-09 10:18 EST | ChatGPT | issue #121 / #124 reconciliation | owner decisions remain open | #121 confirms Havana commission owner-requested 0% + 0 CAD vs persisted 3% (300 bps); do not SQL-edit, reconcile through signed `control:apply` after master/permissions verification. Existing ALKAO owner membership must not be removed; TAKATAK Auth user `takatak.ca@gmail.com` is absent from Havana memberships and must be added only through authorized signed control flow after Matt confirms. #124 restore verification requires an approved ALKAO-only archive; no certified restore or source-manifest reconciliation. No identity or commission mutation performed. #119/#123 still require Matt/operator Coolify configuration, restore/copy and health proof.
 - 2026-12-09 10:12 EST | ChatGPT | taktak/waitlist-reoffer-120 → PR #128 | correction pushed `96830b605a33eeb1ef6157b4c9892f6229a12878`; previous CI #48065894258 FAILED in `npm test` with browser `Invalid or unexpected token` errors. Review found four missing commas in the FR/EN shop copy object (`waitConsent`, `waitWithdrawn`); fixed only those separators. New CI for exact head not yet visible at checkpoint. No merge, deploy, production migration, external send, payment, or Coolify action. PR #127 remains draft/open, 815/815 tests CI #48015461853; PR #126 SMTP-only remains open, CI 807/807 (run #47955102223). Main latest `d4987d0`; PR #129 merged, dedicated PostgreSQL base created/backed up but no restore/copy or live cutover certified. #119/#123 require Matt/operator steps: source/destination DB URLs in Coolify, backup/restore, deployment. First-sale evidence still absent. Next: inspect new CI and remaining page errors, add concurrency/idempotency/tenant isolation/erasure and full browser offer tests; finish ops history UI; then refresh/rebase PRs on current main as needed. Keep all drafts unmerged until Matt authorizes.
 # Work log
 
 - 2026-12-08 | claude (Cowork, cloud) | claude/alkao-coolify-postgres → PR #129 | blocked: Coolify (owner) | Sortie de Supabase pour la base : docs/ALKAO_SORTIE_SUPABASE.md, scripts/transfer-data.ts (lecture seule sur la source, cible vide, répétition par défaut), testé sur PostgreSQL 16. Constat : 503 sur toutes les routes, dernière connexion refusée à 06:50 UTC. Google Drive non lu ni écrit (connexion expirée) | next: Matt fusionne #129, puis étapes 1 à 8 du document
+
+- 2026-12-08 | ChatGPT / TAKATAK | taktak/finalisation-eventbrite-20261207 → PR #127 (draft) | active; Run 115 CI #48010264190 SUCCESS on 4471f407 | assigned seating: tenant-scoped plan, atomic holds, festival-pass seat propagation and layout editor; now verifying ticket-level assignment and seat labels in buyer wallet + online/offline scanner | next: add seat details to order/ticket API, buyer wallet, scanner manifest/results and regression tests; then FIFO waitlist re-offer #120; no merge or production
+
+- 2026-12-08 | ChatGPT / TAKATAK | taktak/finalisation-eventbrite-20261207 → PR #127 (draft) | implementation pushed; CI pending for current head | Run 115: tenant-scoped seating plans/seats, session assignment guard, atomic seat reservations in checkout, pass-seat propagation, release on hold expiry/refund, public availability API, buyer seat picker, /ops layout editor, PostgreSQL tests; Eventbrite benchmark in docs/COMPETITOR_EVENTBRITE_20261208.md | next: inspect PR #127 CI on latest head and fix all failures; no merge; then continue FIFO re-offer #120 on its existing branch
+
 - 2026-12-06 | claude (Code, cloud) | claude/alkao-run113b-health-guard → PR | done in code, local qa 808/808 green; merge after CI | Run 113b, fixes from the independent review of Run 113: a deploy can no longer replace a healthy container while the database blinks (container health stays red until this process has confirmed its schema), every non-health route shows the maintenance page while startup migrations wait, the jobs start only after them, failed logins are held back 30 s after auth_failed/dns/tls (Supabase IP-ban risk), the public health check no longer names the reason; PREMIERE_VENTE aligned with the owner's 6 December directives (Coolify PostgreSQL, SMTP, no purchase) | next: owner fixes DATABASE_URL (#119)
 - 2026-12-05 | ChatGPT (GitHub) | main → 768283a1874a4adfc4f3ba7b0979dc19a641b682 | code pushed; Package 47595152303 SUCCESS, CI 47595152171 pending, deployment blocked on credentials | Validated HTTPS single-resource Coolify deployment webhook and exact queued receipt; tests added; P0 outage issue #119 opened | next: verify latest CI/main, restore Coolify DATABASE_URL + GitHub secrets via operator, apply migration after backup
 
@@ -108,3 +114,5 @@ Format: `YYYY-MM-DD | agent | branch → PR | status | what | next step`
 - 2026-10-08 | claude (Code, cloud) | claude/amazing-pascal-tppqd4 → PR #55 | done | Run 51: tickets open without a network at the gate (service worker + copy kept on the phone) | none
 - 2026-10-08 | claude (Code, cloud) | claude/amazing-pascal-tppqd4 → PR #54 | done | Run 50: each Brand's look (logo, colour, contact, event photo) on the tickets page with a full-screen gate view, the shop and every buyer e-mail; /ops → Apparence | Havana sets its logo and colours in /ops → Apparence
 - 2026-10-08 | claude (owner setup) | default branch | done | Added the work log rule, this log and the stop reminder | every agent follows AGENTS.md › Work log rule
+
+- 2026-12-08 | ChatGPT (GitHub) | taktak/finalisation-eventbrite-20261207 → PR #127 draft | fix pushed, CI pending | Run 115: CI #47998605953 failed npm test with PostgreSQL 42703 because check_hold_seat_count initialized `target` with a CASE referencing NEW.id and NEW.hold_id across two trigger record shapes. Corrected by declaring target then assigning it inside TG_TABLE_NAME-specific IF/ELSIF branches (ticketing_holds => NEW.id; ticketing_seat_reservations => NEW.hold_id), rejecting unexpected trigger tables. Commit bd1dc579edc04b2d2fcb501f60f6afd36deb1edc. CI #48001637430 is running for this exact SHA; npm ci PASS, Chromium install in progress at note time; full test result pending. No merge, production, Coolify, or P0 #119 action. Next: inspect full CI and PostgreSQL concurrency/pass tests; then ticket/scanner seat display; then #120. Email TERMINÉ not sent.
```

### docs/PROJECT_STATUS.md

```diff
@@ -25,6 +25,17 @@ Eventbrite's Dec 1, 2026 product update marks automatic waitlist offers LIVE by
 
 # ALKAO — Project status
 
+## Run 115 — assigned seating implementation (2026-12-08; PR #127 draft)
+
+- Branch: `taktak/finalisation-eventbrite-20261207`; PR #127 head at documentation checkpoint `5639b8ed94d26463ec1bc5bf3b0a1a4954f16de2` (subsequent notes commits may advance the head; verify before reporting CI).
+- Added migration `20261208000100_alkao_assigned_seating.sql`: tenant-scoped event plans/seats, per-session plan assignment, unique live seat per session, hold/ticket reservation linkage, deferred seat-count validation, seat release on abandoned holds/refunds and ticket seat assignment.
+- Added DB seating services, admin plan/assignment/seat-availability APIs, public seat availability endpoint, buyer checkout seat picker, /ops rectangular seat-map editor, and PostgreSQL tests for hold release, concurrent double-booking and invalid seat IDs.
+- Guard: assigned seating can only be enabled on a session before sold or reserved inventory exists. Existing sessions remain general admission; no backfill.
+- Competitive benchmark: `docs/COMPETITOR_EVENTBRITE_20261208.md`. Eventbrite's official materials show a much more complete reserved-seating suite (drag/drop venue maps, sections/aisles/accessibility, tiered pricing, manual holds, best-available, printed maps and section analytics). ALKAO Run 115 is a first vertical slice, not feature parity.
+- **Validation:** PR #127 is draft and unmerged. CI was queued for an earlier head; the latest head must be checked again. No local PostgreSQL run or LIVE validation is claimed. Seat assignment display in ticket details/scanner, drag/drop layout, multi-section pricing, seat holds/blocks and section analytics remain.
+- PR #124 and #126 remain open and unchanged. Production HTTP 503 and issue #119 remain owner/operator-only. No Coolify, secrets, live migration, Stripe or merge performed.
+- **Next:** certify latest PR #127 CI, fix failures, preserve Matt's merge decision, then continue FIFO automatic waitlist re-offer #120 on its existing branch.
+
 ## Run 113b — les défauts trouvés par la relecture du Run 113, corrigés (2026-12-06)
 
 - **État vérifié** (issue #119, relevé externe du 5 décembre au soir) : le Run 113 est en ligne, build `5f3481d`. alkao.ca montre la page de maintenance au lieu d'un 503 nu. `/health/ready` répond `database: down`, `reason: auth_failed`. **La base refuse toujours le mot de passe de `DATABASE_URL` : correction du propriétaire, dans Coolify.**
```

### docs/TASK_QUEUE.md

```diff
@@ -1,5 +1,15 @@
 # ALKAO — Task queue (priority ordered)
 
+## Run 115 — assigned seating (2026-12-08)
+
+1. Check CI for the latest PR #127 head; if it fails, inspect exact logs and correct the implementation/tests. Do not merge; Matt decides.
+2. After CI is green and owner review is complete, proceed to issue #120 using the existing branch `taktak/waitlist-reoffer-120`; implement FIFO re-offer with atomic inventory, expiry, idempotency, consent and privacy tests.
+3. Continue the remaining owner roadmap only after each prior feature is verified: anti-bot/resale controls; audit add-ons before duplication; counter voucher validation; verified reviews; LIVE ID; 4CCOUNTING integration; TAKATAK marketing integration.
+4. Seat-plan follow-up after Run 115: drag/drop and multiple sections, aisles/accessibility/objects, section/seat ticket tiers, staff/VIP holds, best-available assignment, seat label on buyer ticket/scanner, printable venue map and section analytics.
+5. Keep P0 #119 out of agent scope. Matt/operator alone corrects Coolify DATABASE_URL/secrets/backup and restores production. No agent production write or merge.
+
+Run 115 source and competitive notes: `docs/COMPETITOR_EVENTBRITE_20261208.md`; implementation in draft PR #127. Current code does not yet have full Eventbrite seat-map parity or verified LIVE status.
+
 ## Run 113b — then the first live sale (2026-12-06)
 
 1. Merge Run 113b once CI `qa` is green. It goes live with the owner's next Redeploy (the `DATABASE_URL` fix, #119).
```

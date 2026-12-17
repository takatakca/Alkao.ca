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

# ALKAO — Task queue (priority ordered)

## Checkpoint 2026-12-11 — SMTP-only, tranche autonome

1. **P0 agent, issue #122 / PR #126:** branche canonique `claude/alkao-run114-smtp`, réconciliée avec `main=720e823b...`. CI précédente 810/810 verte; les derniers correctifs resserrent idempotence, erreurs SMTP et guides actifs. Aucun courriel réel.
2. **P0 owner/operator, #119/#123:** ne pas basculer DATABASE_URL/SOURCE_DATABASE_URL, workers ou API sans autorisation explicite de Matt. La base PostgreSQL dédiée créée ne vaut pas preuve de cutover.
3. **P0 owner:** secrets SMTP uniquement dans Coolify. Premier envoi externe seulement après autorisation explicite par item.
4. **LIVE connu:** run #179 du 11 décembre 00:59 EST a échantillonné `/health` 200 build `720e823b...`, `/health/ready` 200 database up/schema current et accueil 200. Cela ne prouve ni l'hôte PostgreSQL actif ni l'uptime continu.
5. Les mentions de l'ancien fournisseur plus bas sont historiques. Pour l'exploitation actuelle, `docs/PREMIERE_VENTE.md` et ce checkpoint font foi.

Signature : ChatGPT — 2026-12-11 14:39 EST.

## Current release blockers — 2026-12-12 13:55 EST

Signature textuelle : ChatGPT — continuation Alkao.ca, 2026-12-12 13:55 EST. Signature Git cryptographique non disponible dans cette session.

1. **Matt/operator — Coolify deployment (#119):** main `be5117554ca5d56fa749b5ee49c1a1489397cdf0` CI #521 SUCCESS (116/116 files, 810/810 tests), Package #169 SUCCESS. Automatic Deploy #30 failed before any network request because GitHub Actions secrets `COOLIFY_WEBHOOK` and `COOLIFY_TOKEN` are empty. Configure these privately for the single ALKAO application resource (one HTTPS UUID webhook, token Deploy-only); never share the values. Then run the authorized deploy path and require strict Verify for the exact SHA. Do not manually deploy from this session.
2. **Matt/operator — PostgreSQL #123/#124/#131:** provide approved ALKAO-only source archive plus same-snapshot manifest; perform real isolated PostgreSQL 16 restore and data/migration reconciliation; only after owner authorization perform Coolify copy/cutover/rollback and prove the runtime is using the dedicated database. Synthetic CI restore is not a real production restore.
3. **Authorized ALKAO member — Havana gate:** latest GET-only probe reports ALKAO API/readiness 200 but public Havana events 404 `ticketing_unavailable`; shop shell 200/catalog 404. Read `/v1/admin/clients/:clientId/brands/:brandId/status` using an already-authorized active member session to identify switch, Client/Brand pairing/status or entitlement denial. Never bypass or access membership without authorization.
4. **Matt — Havana #121:** decide and authorize signed reconciliation of 0% + 0 CAD commission and second-owner membership. Do not directly change SQL or identities.
5. **Matt/operator — SMTP #126/#122:** SMTP-only code PR #126 was merged by owner; server/host/from credentials still require private configuration. No email sent. Do not run SMTP tests that send externally.
6. **Matt — Stripe / public event / first sale:** configure Stripe Connect LIVE/webhook, resolve tax/commission/merchant onboarding, publish an approved future event with positive available stock; first sale, refund and QR-scan acceptance require explicit owner authorization. No purchase/refund/scan was performed.
7. **Workspace administrator — Drive:** current Google Drive connector is `DISABLED_BY_ADMIN / NOT_AVAILABLE`; enable it normally, then reconnect intended account only by user/administrator action. No workaround.
8. **Scheduler acceptance:** PR #135 was merged by owner; wait for two consecutive natural schedule runs at minute :37 on current main SHA, each confirming exact build, DB/schema and homepage. Live #181 attempt 2 was a rerun on the old SHA and does not count as a natural :37 run.

### Current proof summary
- CI #521 green on current main `be511755...`: 116/116 files, 810/810 tests. Package #169 green.
- Deploy #30 failed before network at missing-secret preflight; Verify skipped. Current main has not been proven live.
- Live #181 attempt 2 green on old SHA `720e823b...`; not a post-merge current-main proof.
- Public homepage GET: zero events listed; Havana tenant catalogue remains 404 `ticketing_unavailable`.
- PR #133 remains open/draft/unmerged and behind main. PR #126/#135 merged by owner; #127/#128/#131/#132 unchanged/open.

No email, reset, logout/disconnect, purchase/payment/refund, secrets, customer data, production write, manual deployment or tenant-gate bypass.

---
## Current blockers — 2026-12-12 13:42 EST

Signature textuelle : ChatGPT — continuation Alkao.ca, 2026-12-12 13:42 EST (non cryptographique; signature Git cryptographique non disponible).

1. **Matt/operator — Havana public gate:** newest GET-only probe confirms ALKAO API 200 and readiness 200 but public Client/Brand events 404 `ticketing_unavailable`; shop HTML 200 is only a shell, tenant catalog remains 404. Authorized member/admin must inspect the operational switch, active Client/Brand pairing and unexpired entitlement. Never bypass tenant gate or modify membership without Matt.
2. **Matt/operator — PostgreSQL/Coolify #119/#123/#124/#131:** provide approved ALKAO-only source backup plus same-snapshot manifest; run real isolated PostgreSQL 16 restore/reconciliation; owner-authorize controlled Coolify source/target configuration, copy, cutover and rollback; prove the runtime actually serves the dedicated target. Synthetic rehearsal #131 is not a real restore.
3. **Matt — scheduler PR #135:** the old main cron delivered a new natural Live #181 SUCCESS on 2026-12-12 14:55 UTC, after a ~15 h 11 min gap from #180. PR #135 remains draft/unmerged, CI #518 SUCCESS; it changes only the GET-only Live workflow cron minute 23→37. Matt authorization is required before merge; then require two consecutive natural :37 runs on main with correct SHA, DB/schema and home. No deployment of application code is part of #135.
4. **Matt — Havana commercial decisions #121:** signed 0% + 0 CAD commission reconciliation and second-owner membership must be decided through the authorized signed flow. No direct SQL or membership mutation.
5. **Matt/operator — SMTP #126 / #122:** provide private SMTP host/credentials and approve any real message separately. No email was sent.
6. **Matt — Stripe and public event:** enable Stripe Connect LIVE/webhook, complete merchant onboarding and tax/commission decisions, publish a future approved event with positive stock; first sale, refund and QR scan acceptance must be owner-authorized. No purchase/refund is performed here.
7. **Workspace admin — Drive:** Google Drive is currently `DISABLED_BY_ADMIN / NOT_AVAILABLE`; re-enable the connector normally, then connect intended Drive account to resume master-note sync. Do not bypass or reconnect from this session.

### Evidence now confirmed
- PR #133 remains OPEN/DRAFT/UNMERGED on `195988ba25c7d098c989cdfe8bcfba4a6292252e`, CI #503 SUCCESS (115/115 test files, 811/811 tests).
- PR #135 remains OPEN/DRAFT/UNMERGED on `9cb7b5f654aa178461aa86e2936d3f86ce693394`, CI #518 SUCCESS.
- Latest natural Live #181 on main `720e823b35b15dee5749ec343c0d765a8719e9fd` is SUCCESS (root, build ID, DB/schema, homepage). It does not prove cadence, PostgreSQL host or strict Verify.
- Public homepage GET still has zero events in sale. Havana public events endpoint returns 404 `ticketing_unavailable` in the latest GET-only diagnostic.
- PRs #126/#127/#128/#131/#132 remain intact, open and unmerged.

No email, reset, logout/disconnect, secret change, customer data, purchase/payment/refund, production mutation, merge, deployment or tenant-gate bypass.

---

## Session close — 2026-12-11, 14:26 EST

1. PR #133 remains **open, draft and unmerged**. The exact head before this signed status-only update, `f07427c498abdde33fd7ea34a6aa387aae0e9583`, passed CI #500 (`48803697449`), including all steps and `npm test`. CI #499 had reported 115/115 test files and 811/811 tests on the code/test head. This is repository CI evidence, not a production release.
2. Production proof remains limited: Live #179 was one healthy sample on `main` SHA `720e823b35b15dee5749ec343c0d765a8719e9fd`. The public homepage currently loads but says no organizer lists an event. Current web-vantage fetches of `/health` and `/health/ready` are inaccessible; no origin HTTP code is inferred. No strict Verify deployment, sustained uptime, first sale or ticket scan is proven.
3. Leave PR #126 (SMTP settings/secrets and real email), #127 (owner decision), #128 (waitlist/registration data), #131 (approved real archive and manifest), and #132 (Havana identity/commission) open and untouched. Do not approve or merge these gates.
4. Matt/operator blockers remain: approved ALKAO-only backup and same-snapshot manifest; real isolated PostgreSQL 16 restore and reconciliation; controlled Coolify copy/cutover/rollback; stable readiness and alias/catalog checks; exact-SHA strict Verify deployment.
5. Owner blockers remain: signed Havana 0% + 0 CAD reconciliation and membership decision; SMTP configuration; Stripe Connect and first-sale acceptance. No transaction/refund/scan is to be simulated as complete.
6. Google Drive remains `DISABLED_BY_ADMIN / NOT_AVAILABLE`. No Drive file could be read or updated. Workspace administrator must enable the connector, then the intended Drive account must be connected.

No email sent, purchase/payment/refund, reset, secret access, logout, customer-data access, production mutation, merge or deployment. Signature textuelle : ChatGPT — assistant de session, 2026-12-11 14:26 EST. La signature cryptographique Git n’est pas disponible dans cette session.

---

## Continuation — 2026-12-11

1. PR #133's code/test head `bba2d8a6` is validated: CI #499 SUCCESS, 115/115 files and 811/811 tests; TypeScript, migrations, secret checks and container/catalog check also passed. The final documentation-only status commit triggers another CI run; verify it, then retain the PR unmerged until the P0 release gate is safe.
2. Keep PR #133 draft/unmerged while P0 #119/#123 are open. A merge to `main` can start automatic deployment; do not trigger a production release against an intermittent / unproven target.
3. Owner/operator: supply the approved ALKAO-only backup and matching manifest; verify isolated PostgreSQL 16 restore/reconciliation, then perform the documented Coolify copy/cutover and rollback checks.
4. Confirm sustained `/health/ready`, catalog and all public aliases; then run strict `Verify deployment` for the exact `main` SHA and complete the owner-authorized commercial acceptance flow.
5. Google Drive update is blocked because the workspace connector is `DISABLED_BY_ADMIN` / `NOT_AVAILABLE`. Ask the workspace administrator to enable it, then connect the intended Drive account before editing the ALKAO master note.

No email, purchase, refund, reset or production mutation is authorized or performed in this continuation.

## Current P0 checkpoint — 2026-12-10

1. **Matt/operator — #119:** repair the existing Coolify application's private database connection and `/health/container` check; configure scoped deploy secrets; demand stable readiness and strict exact-SHA verification. Live #179 at 00:59 EST showed `/health` 200 on exact main SHA, `/health/ready` database=up/schema=current and homepage 200; later web-vantage fetches were inconclusive and the homepage lists no organizers. Keep #119 open until sustained health, aliases/catalog, strict Verify and the dedicated PostgreSQL cutover are proven.
2. **Matt + agent — #123/#124/#131:** provide the approved ALKAO-only backup and manifest from the same snapshot; complete a real isolated PostgreSQL 16 restore and count/migration reconciliation; only then perform the owner-run source/target configuration, copy and rollback-capable cutover. Synthetic CI restore is not a production restore.
3. **Matt — #121:** approve and execute signed `control:apply` reconciliation for the requested 0% + 0 CAD commission and membership after verifying TAKATAK master identity; do not edit SQL or remove the existing owner.
4. **Review only — #126/#127/#128/#132:** latest CI is green, but SMTP, assigned seating, waitlist re-offer and signed-owner test PRs remain open/unmerged. No live email, seating assignment, commission change or member change until review and owner authorization.
5. **First sale:** follow `docs/PREMIERE_VENTE.md` only after the P0 database/deployment work; Stripe Connect, SMTP settings, merchant onboarding, acceptance purchase/refund, QR and gate tests require the owner's explicit participation.

Do not mark production LIVE on CI alone or on one successful health request. Require sustained `/health/ready`, all aliases/catalog, the exact `main` SHA through the strict Verify deployment workflow, and a completed first-sale acceptance test.

## Run 113b — then the first live sale (2026-12-06)

1. Merge Run 113b once CI `qa` is green. It goes live with the owner's next Redeploy (the `DATABASE_URL` fix, #119).
2. Agents: SMTP (#122) and the move to PostgreSQL on Coolify (#123, PR #124) come before the 1 $ test of `docs/PREMIERE_VENTE.md`.
3. Owner: the steps marked **Matt** in `docs/PREMIERE_VENTE.md`, in order.

Signature : Claude (Claude Code, session cloud), 2026-12-06.

## Checkpoint 2026-12-05 — strict next actions

1. **P0 operator, issue #119:** existing Coolify ALKAO app: update current `DATABASE_URL` securely, health check `/health/container`, redeploy main. Do not touch shared FLEXS settings or create a new billable Supabase project. Verify SHA and readiness.
2. **P0 operator:** populate GitHub Actions `COOLIFY_WEBHOOK` (one HTTPS resource UUID, no tag) and `COOLIFY_TOKEN` (deploy permission). New `scripts/coolify-deploy-guard.mjs` validates before sending bearer token and checks the deployment UUID after 2xx.
3. **P0 with backup:** read-only Supabase verification found 48 applied migrations vs 49 source files. Apply only pending `20261205000100_alkao_voucher_snapshot.sql` to the confirmed ALKAO database after backup, through the documented migration path. Confirm `schema=current`.
4. **P1 commerce owner:** configure Stripe live Connect and webhook, SMTP TLS credentials, Havana merchant Stripe onboarding, TPS/TVQ validation and publish a future real event; test $1 order, refund and scanner before announcing launch. No fake live readiness.
5. **P1 agent, independent:** finish newest CI/Package for source `768283a1`, update release handoff; then continue issue #109 NEED: secure voucher counter-code acceptance, merchant checks or related scoped tests, no enabling of live payments.

Historical issue #84 is closed. Current outage is issue #119. Latest confirmed pre-change main `5f3481d` had green CI but Deploy failed because secrets were empty. Do not auto-retry the same failing POST without a configuration change.


## Run 113 — première vente réelle (2026-12-05)

Suivre `docs/PREMIERE_VENTE.md`, dans l'ordre. Les étapes du propriétaire d'abord :
1. Coolify → ALKAO : mot de passe actuel dans `DATABASE_URL`, contrôle de santé `/health/container`, Redeploy. L'agent vérifie avec le workflow Live.
2. Secrets `COOLIFY_WEBHOOK` et `COOLIFY_TOKEN` ; clés Stripe live et webhook Connect ; identifiants SMTP TLS ; Stripe de Havana dans /ops.
3. Comptable : TPS/TVQ. Décision : base partagée avec FLEXS.
4. Test d'acceptation à 1 $ et essai aux portes (étapes 9 et 10), vérifiés par l'agent dans la base et Stripe.
5. Prochain événement Havana publié, « Afficher sur ALKAO ».

La file des offres (issue #109, NEED 6 et suivants) attend la première vente.

Signature : Claude (Claude Code, session cloud), 2026-12-05.

## Run 112 — voucher expiry reminder (2026-11-13)

1. Done: merged into main once CI qa was green. One migration (`20261128000100_alkao_voucher_expiry.sql`) widens the e-mail outbox's kinds at the next deploy.
2. Next NEED (issue #109): 6. unredeemed-voucher liability (sold, redeemed, expired) on the dashboard and as a 4CCOUNTING-ready export.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 111 — offers page and sharing (2026-11-13)

1. Done: merged into main once CI qa was green. No migration.
2. Owner: post `https://alkao.ca/offres` (or the featured offer's share buttons) on TAKATAK's social media. /ops → Tableau de bord → Provenance des ventes then shows each network's sales.
3. Next (issue #109, NEED): 5. a reminder e-mail before a voucher expires; 6. unredeemed-voucher liability and its 4CCOUNTING export; 7. counter validation by code; 8. merchant checks with LIVE ID; 9. ALKAO offers on takatak.ca/deals; 10. verified reviews.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 110 — limit per person (2026-11-13)

1. Done: merged into main once CI qa was green. One additive migration (`20261127000100_alkao_limit_per_buyer.sql`) runs at the next deploy.
2. Next MUST (issue #109): Run 111, the `/offres` page and social sharing with UTM links.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 109 — merchant vouchers (2026-11-13)

1. Done: merged into main once CI qa was green. One additive migration (`20261126000100_alkao_vouchers.sql`) runs at the next deploy (`ALKAO_MIGRATE_ON_START=true`, or `npm run db:migrate`).
2. Owner: to sell a first voucher, follow `docs/BONS_ACHAT.md` in /ops.
3. Next MUST (issue #109): Run 110, a per-customer limit (for example 2 vouchers per person for the whole offer), kept by the database.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## ALKAO Offres — the owner's order of 2026-11-13 (issue #109)

Work in the order of `docs/ALKAO_OFFRES_ROADMAP.md`: MUST first (Run 109 merchant vouchers, Run 110 per-customer limit, Run 111 `/offres` page and social sharing), then NEED, then WANT. Every step leaves a signed note on GitHub (the PR and issue #109) and in Google Drive (« 00 — Opérations TAKATAK »), before, during and after.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 107 — alkao.ca premium (2026-11-13)

1. Done: PR #108, merged into main once CI qa was green. It goes live with the next ALKAO deploy in Coolify: **Redeploy**, or Actions → Deploy once its secrets exist (`docs/ALKAO_DEPLOY_COOLIFY.md`). Then check `/health` shows the new build.
2. Owner: for an offer to show in « Préventes et rabais », create a presale or a public coupon in /ops on a published event shown on ALKAO (`docs/PREVENTES_COUPONS.md`, `docs/ALKAO_CA_VITRINE.md`). Until then, the section explains how offers work.
3. If takatak.ca changes its discounts (FIRST10, 15 % for a year paid ahead) or its service addresses, update `takatak` in `src/api/home-copy.ts`. Source: takatak-v1 `src/lib/promotions/catalog.ts` and `src/lib/website/service-pages.ts` (read at main `ecc7d48`).
4. Later: the official TAKATAK logo files are not yet in `knowledgeAI/brand`; the TAKATAK section stays text until they are.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

### CI correction — 2026-11-07

Candidate681d3de CI42361152569 passed725 tests but timed out in the unchanged English checkout test: J+25 crossed from November into December, while the test skipped the month selector. `test/ui/shop-ui.test.ts` now deliberately uses J+65 and selects its English calendar month before the existing session, free-checkout, buyer-language, QR and French-switch assertions. No application behavior, assertion or timeout was weakened. Re-run exact updated-candidate CI before merge/deployment. Earlier documentation-only scope now also includes this focused test correction.

Backup follow-through: initial public/meta archive missed private helper functions; the completed archive includes public, alkao_meta and alkao_private,330631 bytes/mode600, SHA2568739e5ff87b4503bcc1171050ba60a819ae39965ad3fe56142deae971d32c91f. Restored successfully in network-isolated disposable PostgreSQL17:48 application tables,45 migrations. Temporary restore container removed; private archive and old image retained. No production restore.

Signature: Codex — ChatGPT Work.

## Release continuation — 2026-11-07

1. Integrate PR105 historical note and completed Run106 handoff; exact candidate/main CI must pass.
2. On confirmed production app16, finish private backup/restore verification, retain old image, then native source-aligned deploy and exact live SHA/readiness/UI proof. No schema change is expected.
3. Record signed final receipt on GitHub and authorized Drive. Future automatic deployments still need the existing Deploy workflow's missing secrets; manual success is separate.
4. Preserve existing data/provider settings. Validate live ticket/email/Stripe/transfer flow with owner-approved test scope before activation; do not publish expired Halloween dates from old notes.

Signature : Codex — ChatGPT Work.

## Automatic deployment (2026-10-28)

1. Merge the `claude/auto-deploy-coolify` PR.
2. Owner, once (`docs/ALKAO_DEPLOY_COOLIFY.md`, "Automatic deployment"): Coolify API access on, a Deploy-only API token, the deploy webhook URL, the `COOLIFY_WEBHOOK` and `COOLIFY_TOKEN` GitHub secrets, Coolify's Auto Deploy off.
3. Then **Actions → Deploy → Run workflow**: its verify job must end green.

## Run 106 — past events and the filter bar (2026-11-04)

1. Merge the Run 106 PR when CI is green.
2. Owner, in /ops, for Havana to show on alkao.ca (`docs/ALKAO_CA_VITRINE.md`):
   - create the next event with its dates and prices, then **Publier**;
   - Apparence → ALKAO → **Afficher mes événements sur ALKAO**.
3. Still the owner's: live Stripe keys and webhook, Resend, Havana's Stripe onboarding, a test purchase.


## alkao.ca back online (2026-10-26)

1. Done: `/health` 200 with build `cd5f679`.
2. Owner, by October 28 (`docs/CE_SOIR_HAVANA.md`): live Stripe keys and webhook, Resend, Havana's Stripe onboarding, a 1 $ test purchase and its refund, then publish Halloween of the 31st in /ops.
3. Otherwise Weezevent also sells the 31st, and ALKAO takes the next events.


## Run 103 — partner company codes (2026-10-24)

1. Done: merged d58dec6 (PR #98). Run 104 merged 3f6fed5 (PR #99). Run 105 (return offer) merged cd5f679 (PR #100).
2. Still first: alkao.ca back online (Run 102, Coolify Redeploy).
3. Next ideas, in the owner's direction (presales and coupons that bring buyers back):
   - price phases: done in Run 104;
   - a return coupon: done in Run 105 (one code per event, shown to every buyer); a code unique per buyer is a later option.


## Run 102 — alkao.ca back online (2026-10-24)

1. Done: merged 5b02c28 (PR #97).
2. Operator or owner, in Coolify (ALKAO): read the logs, delete the emptied variable or fix the malformed one, Redeploy. `https://alkao.ca/health` must show `"service":"alkao"` (`docs/CE_SOIR_HAVANA.md`, top).
3. Halloween on the 24th stays on Weezevent. The 31st moves to ALKAO only if steps 1 to 6 of `CE_SOIR_HAVANA.md` are done by October 28.


## Run 101 — presale countdown and results (2026-10-22)

1. Done: merged f357d08 (PR #96).
2. Owner: after a presale, read "Codes promo et coupons" in /ops → Tableau de bord to see what each coupon brought.


## Run 99 — catalog files and coupons kept off presales (2026-10-22)

1. Done: merged 7b17b0a (PR #94). Run 100 (pass dates in the e-mails and on alkao.ca) merged f9095a7 (PR #95).
2. Owner: in /ops, tick "Non cumulable avec la prévente" on a coupon meant for regular prices only (`docs/PREVENTES_COUPONS.md`).


## Run 98 — festival passes (2026-10-22)

1. Done: merged 21cc80d (PR #93). Run 99 did the import and the coupon switch.
3. Owner: create a festival pass in /ops (`docs/PASSES_FESTIVAL.md`). It goes live with the next deploy.


## Run 97 — presales and coupons (2026-10-22)

1. Done: merged 2939a27 (PR #92). Run 98 did the festival passes.
3. Owner: create the first presales and coupons in /ops (`docs/PREVENTES_COUPONS.md`). They go live with the next deploy.


## Run 96 — Havana's sale, what remains (2026-10-22)

1. Owner, privately in Coolify:
   - the live TAKATAK Stripe key and webhook secret;
   - a valid Resend key.
   Then Havana's Stripe onboarding in /ops.
2. Operator agent:
   - remove `ALKAO_HOME_URL` and redeploy ALKAO;
   - after a passing paid test ticket, publish Halloween's two sessions, with capacity 3,000 minus each Saturday's Weezevent sales;
   - redeploy Promo Havana (`main` has the Weezevent removal, PR #29, `4e38f98`).
3. Owner: close the Weezevent sale. Tickets already sold there stay valid at the gate (Weezevent app).


## Run 95 — choice B (2026-10-20)

1. Owner: give the real capacity per evening, and approve or rewrite the refund policy proposed in `docs/CE_SOIR_HAVANA.md`, step 6.
2. Operator and owner: steps 1 to 8 of `docs/CE_SOIR_HAVANA.md` before Friday 23 October. Close Weezevent the same day promohavana.ca switches to ALKAO.


## Run 94 — Havana live on alkao.ca (2026-10-18)

1. Merge the Run 94 PR when CI is green.
2. Owner: choose A (separate ALKAO quota, Weezevent keeps selling) or B (everything on ALKAO). Then give the capacity per evening and write the refund policy.
3. Coolify operator and owner: `docs/CE_SOIR_HAVANA.md`, steps 1 to 7 (8 with choice B).


## Run 93 — the event page in full (2026-10-18)

1. Merge the Run 93 PR when CI is green.
2. Owner: fill Havana's event page in /ops → Événements → Page de l'événement. It needs photos (https), highlights, Le jour J, the FAQ and the ticket descriptions. The assistant can draft the texts once it is turned on.
3. Later: buyer reviews, collected after the visit (Run 45 e-mail), before any star is shown on the page.

## Run 92 — executive pass (2026-10-17)

1. Merge the Run 92 PR (home copy, /ops overview, writing assistant) when CI is green.
2. Owner decision: turn the writing assistant on (Anthropic key, budget, model choice; `docs/ASSISTANT_REDACTION.md`). It stays off until then.
3. Next AI steps, each needing the owner's go-ahead (paid):
   - the public home assistant answering with Claude, grounded in the FAQ and the live catalog, with a separate flag and rate limit;
   - a weekly sales summary in plain words for the owner.
4. Still P0: Coolify #84, then `docs/HAVANA_SUR_ALKAO.md`.

## Runs 90–91 — buyer pages and Havana on alkao.ca (2026-10-17)

1. Merge PR #85 (Run 90 premium buyer pages, Run 91 `events:import`) when CI is green.
2. Operator: Coolify #84 (`ALKAO_MIGRATE_ON_START=true`, redeploy, `/health/ready` `"schema":"current"`).
3. Operator and owner: follow `docs/HAVANA_SUR_ALKAO.md` (provision Havana, Stripe, `events:import --capacity … --publish --list-on-alkao`, Apparence, `check:golive`, test purchase).
4. Promo Havana: set `ALKAO_URL`, `ALKAO_CLIENT_ID`, `ALKAO_BRAND_ID` in its Coolify resource once Havana exists in ALKAO.

## Run 89 — local incident report storage failure (2026-10-16)

Code `8b06cf83`: automatic post-close scanner cleanup gracefully retains original audit if incident archive storage is corrupt; accessible staff warning, and regression simulating recovery. CI 38962087021 **SUCCESS** and Package 38962086850 **SUCCESS** for code `8b06cf83`. New docs-only commit needs separate verification. Next P1: actual iOS/Android private mode/storage quota + CSV download acceptance, multi-physical-device attendance conflicts and operations remediation workflow. P0 unchanged: Coolify #84 SHA/DB/backup/migrations/key rotation/Resend/Stripe and transfer pilot, default-OFF global and Brand flags.


## Run 88 — offline incident evidence continuation (2026-10-16)

Implemented `e0dbc920` and `427668f7`: persist reconciliation incidents with redacted identifiers and per-session CSV; archive on offline exit and manifest expiry, fail closed on storage corruption/quota; browser and unit tests. CI 38960997547 and Package 38960997727 **SUCCESS** on source `427668f7`; new documentation commit has its own CI/Package runs. Next P1: real mobile/webview CSV downloads and local storage durability, multi-physical-gate reconciliation/incident response, retention and operator access procedures. P0: Coolify #84 live SOURCE_COMMIT proof, dedicated ALKAO DB backup/migrations/rotation, Resend/Stripe/scanner pilot, transfer switches OFF. Do not alter Promo Havana PR #53.


## Run 87 — cross-tab admission log safety (2026-10-16)

The real Chromium two-tab test required a browser-side module-loading fix (`fa915328`); source CI 38958090144 SUCCESS and Package 38958090354 SUCCESS for `fa915328`. Next check docs follow-up CI and strict live SHA. Initial browser CI 38957592844 failed one test-only dynamic import issue.


Verified `cb184a49` unit source CI 38956850284 and Package 38956850276. Real two-tab Chromium test added at `6032a530`, browser TypeScript fixes through `88ae7715`. Verify 38957592844 CI and 38957592600 Package; fix any failures before release.


Source `cb184a49`: use secure, origin-scoped exclusive Web Locks around each offline scan, sync, preparation and exit in addition to per-tab FIFO. Fail closed for NEW offline admission when Web Locks unsupported; permit only existing audit recovery. Unit tests `test/ops/offline-cross-tab.test.ts` simulate two tabs contending during delayed network sync, unsupported browser and error recovery. Verify latest CI 38956850284 / Package 38956850276, correct any failures. Next P1: real browser cross-tab E2E and iOS/Android embedded contexts, multi-physical-gate/clock-skew pilot, durable auditing under storage eviction and offline access policy. P0: Coolify #84 source SHA, separate DB+backup, migrations, secret rotation and Stripe/Resend/gate signoff; transfer switches OFF.


## Run 86 — scanner local audit concurrency and remaining work (2026-10-16)

Initial CI 38955194282 reported two test-only TS7006 annotations; corrected in `9fbd33a8`. Follow-up CI 38955598793 SUCCESS and Package 38955598811 SUCCESS on `9fbd33a8`. Confirm independent docs CI and strict live SHA separately.


Implemented at `29a5f8f2`: per-Operations-tab FIFO for scan, sync, offline preparation and exit; queue persistence after late network responses; failure to write to storage blocks successful admission; regression tests simulate concurrent actions and HTTP failure recovery. Verify current CI 38955194282 and Package 38955194286, correct any failures; check docs commit separately. P1 next: prevent simultaneous scanner windows on shared browser storage, test quota/privacy-mode write failures on real devices, manage offline multi-gate duplicate admissions and operator discrepancy workflow. P0: Coolify #84 — source SHA absent on live `/health`, dedicated DB, backups, migrations, provider keys and real pilot. Global/Brand transfer flags OFF. Preserve Havana PR #53.


## Run 85 — scanner audit-persistence follow-up (2026-10-16)

- Implemented `62aedcd5`: prevent exit from offline scanning until all locally admitted QR records are acknowledged by the server; show actionable error, no destructive confirmation. E2E browser test covers disconnected exit and authorized exit after sync.
- Source CI 38944264243 **SUCCESS**, Package 38944264279 **SUCCESS** at `62aedcd5`; check docs commit CI independently. P1 next: multi-scanner actual field testing and manual resolution of discrepancies (revoked, double admission, offline time drift). P0 production #84: live SHA attestation, backed-up dedicated ALKAO database, approved migrations, Stripe/Resend/scanner signoff. Global and Brand transfer switches remain OFF.


## Run 84 — offline scanner reconciliation QA and next task (2026-10-16)

- New code `faf44749` and corrected UI/crypto tests `21a7031c`: queue ONLY offline accepted QR, filter legacy denied attempts, preserve unacknowledged batches, verify per-index scan result, increment gate reconciliation incident count when offline admitted QR is later denied by server. Tests for two gates, transferred revoked QR, HTTP failures, incomplete replies, batch sizes and replay behavior.
- Run 84 code at `21a7031c` passed CI 38942936131 and Package 38942935861; check documentation follow-up SHA separately. Address any new failures instead of assuming success.
- P1 acceptance: real devices and simultaneous offline gate scanners, true network interruption during batch commit, attendance discrepancy response and operator training. P0 release: issue #84, enable Coolify Include Source Commit in Build, attest `/health` SHA, backup dedicated DB and run migrations under explicit operator authority, rotate historical leaked secrets and test payment/email/scanner. Keep global/Brand transfer flags OFF and Promo Havana PR #53 isolated.


## Run 83 — cryptographic offline gate (2026-10-16)

- Implemented source `7b004ba2`: fail-closed Ed25519 in offline scanner; support absent -> explicit `signature_unavailable` (online fallback), forged QR rejected, valid signed QR can pass with fresh manifest, revocations and TTL respected. Unit tests added.
- QA: source CI 38885296988 SUCCESS and Package 38885297040 SUCCESS on `7b004ba2`; check docs commit run separately. P1 next: real-device safari/android WebCrypto/Ed25519, offline multi-gate sync, scanner manifest refreshing and refund/chargeback acceptance. P0: Coolify #84 deployment SHA and backup/schema/operator approval, no activation before proof. Keep PR #53 isolated.


## Run 82 — continuation after session cancellation guard (2026-10-16)

- Run 82 `7f5e7d13`: application locks/eligibility for cancelled sessions, additive PostgreSQL trigger and regression tests. Code SHA `7f5e7d13` passed CI 38884229198 and Package 38884229102. Check separate docs follow-up checks.
- Next P1: multi-device offline scanner manifest expiration vs revoked transferred QR, pending payment provider outcomes, clearer paused invitation UI. P0: issue #84 independent Coolify SHA, dedicated database/backup, migration, key rotation, full provider pilot. Flags remain OFF. PR #53 is separate.


## Run 81 — finance/transfer safety continuation (2026-10-16)

- Implemented: order-locked pending refund and dispute gates on create/claim; SQL guard preventing bypass; mail queue defers and retries without burning provider attempts; tenant-scoped regression tests.
- QA: CI 38883239557 **SUCCESS**, Package 38883239522 **SUCCESS** for source `1debe096c9c8ad5421b7c39b1efe68ff744df8d6`; re-check CI of follow-on docs commit before claiming that newer SHA verified.
- Next independent P1: cancelled session acceptance while cancellation/refund workers run; actual refund/chargeback and offline manifest admission races; user-visible handling of deferred invitations. P0 production #84: dedicated ALKAO database backup, source SHA and health proof, approved migrations and secret rotation, Stripe/Resend pilot. Global and Brand transfer flags remain OFF; no production activation.


## Run 80 — next required execution (2026-10-16)

Extension: worker release regression `f9203cec`, UI collision fix and `.env.example` release flag `e085b59f`. Check latest CI before closing.


Run 80 source through `fe6abc32`: tenant-scoped buyer transfer prepare/list/cancel API; one-use recipient claim/new QR API; FR/EN recipient and buyer pages; opt-in admin API/UI; automatic Resend invitations through existing worker or cron gated by global OFF-by-default flag. Full CI 38854862144 and Package 38854861945 succeeded for `e085b59f`. Live release remains pending.
**P0:** Coolify #84: dedicated database backup, run all migrations, restore live build SHA attestation, rotate historical leaked credentials and verify Resend, scanner, Stripe and end-to-end on production. DO NOT turn on `ALKAO_TRANSFER_API_ENABLED` or any Brand opt-in before verified live release and operational sign-off.
**P1:** further harden transfer refund/chargeback races, cross-device/offline scanner E2E, test email provider delivery and regulatory/incident procedures. Apple/Google Wallet and assigned seats remain separate uncompleted backlog.
Next action: inspect CI run for newest main; repair failures; audit actual Coolify `/health` SHA; document operator release if verified.


## Run 79 results and remaining work — 2026-10-15

Implemented and CI validated at `a4994017`: scoped exactly-once recipient claim service, atomic old-QR revocation/new credential, sender-code suppression, scanner ticket row locking/freshness, private immutable acceptance ledger, tests. Production not verified. Public transfer initiation/cancellation and recipient claim/ticket page, email worker activation, FR/EN UX, end-to-end refund/scanner/device tests and Coolify go-live remain P1 TODO; do NOT describe transfers as available to buyers.


## Run 78 QA (2026-10-15)

Source `e3b17774`: full CI and Package passed. Default-inactive recipient mail dispatcher and private transactional invitation outbox implemented. Next mandatory P1 work: recipient-only claim validation and atomic ticket credential replacement, sender access revocation, scan-manifest freshness and accessible bilingual UI. This is not an available customer feature. Deployment remains blocked on Coolify issue #84.


## Run 77 — next required work

Default-off transfer request schema and internal invitation/cancellation service were pushed and passed CI/Package through `c7864c57`. Recipient email proof, one-time claim, transactional issuance/QR revocation, buyer UI, offline scanner policy and production deployment are NOT DONE. Implementation contract: `docs/TRANSFER_PROTOCOL.md`.


## Run 77 — Transfer request foundation

Migration `20261105000100_alkao_transfer_requests.sql` and DB/RLS tests
were pushed at `0da240f2`; CI and Package both passed.
Transfer switch is OFF by default; there is NO recipient claim, email,
QR revocation or buyer-facing UI yet. See [TRANSFER_PROTOCOL.md](TRANSFER_PROTOCOL.md)
for mandatory next steps. Production migrations are blocked pending Coolify #84.


## Run 76 QA

Source implementation and tests completed; CI and Package successful at `1035bcf6`. Production delivery still blocked by issue #84. Next planned P1 feature is recipient-verified ticket transfer; not implemented.


## Current continuation — Run 76

Run 75 CI and Package succeeded at 73cfd4f1. Run 76 (d67896fb) added expiry enforcement to order access authorization; Package succeeded, CI confirmation pending. Production still unverified (Coolify issue #84). Next P1 feature: securely claimed per-Brand buyer ticket transfer with an audit trail and revocable entry credential. Not yet available.


Updated 2026-10-14. Before starting any task, read `AGENTS.md`, the top of
`WORKLOG.md`, and open PR titles. Claim a distinct item; do not duplicate active work.

| Priority | Task | State | Acceptance criterion |
| --- | --- | --- | --- |
| P0 | Run 74: public venue filtering, verified SHA monitoring | CI + Package passed at 5743ab1d; production unverified | Actual deploy separately verified, source SHA matches server |
| P1 | Run 75: public venue event calendar (.ics) | Source pushed; first CI test assertions fixed in ce9db10f; latest CI pending | Full CI success, live 404 controls revalidated after Coolify redeploy |
| P0 | Coolify deployment / dedicated DB / key rotation | BLOCKED — owner infrastructure; issue #84 | Dedicated DB checked, secrets rotated, /health build matches main, /health/ready healthy, payments tested before enablement |
| P1 | Buyer ticket transfer to a friend | Run 77 DB foundation pushed; NOT LIVE | Explicit opt-in per Brand, recipient email proof, owner token, atomic replacement QR, immutable audit, no resale or cross-tenant leakage, tests |
| P1 | Apple / Google Wallet | TODO — provider credentials needed for real passes | Valid signed passes, secure entitlement/refresh/revoke, check gate scan, real device/provider verification |
| P1 | Light buyer account / secure ticket discovery | TODO | Explicit buyer consent/auth, no account enumeration, tickets isolated across tenants and scoped by verified identity, privacy/export/delete |
| P2 | Assigned seats and accessible ticket options | TODO — product scope needed | Inventory atomic, no double booking, accessible options and clear buyer display |
| P2 | Virtual waiting room for large sales | TODO | Fairness, bounded queue, abuse protection, no inventory overselling |
| P2 | Continued accessibility/performance/mobile audits | CONTINUOUS | CI + supported browser/device and WCAG regressions |
| P2 | Merchant integration and deployment runbooks | CONTINUOUS | Tenant endpoints, delegated permissions, migrations and rollback documented |

Features listed as TODO are **not** represented as live. Existing waitlist (Run 71) and
presale codes (Run 72) are distinct from the unimplemented virtual waiting room.

Safe parallel work: tests, monitoring, UX, documentation, non-payment catalog features.
Never enable payment production, migrate an unknown database, import real buyer data, or
rotate secrets by guessing missing access.

Successful feature work: analyze → code → test (at least typecheck/CI/security) →
commit → publish → confirm actual deployment → update handoff.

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

## Latest post-merge release checkpoint — 2026-12-12 13:55 EST

## SMTP canonical branch — 2026-12-11 14:39 EST

- Fresh main remains `720e823b35b15dee5749ec343c0d765a8719e9fd`.
- PR #130: OPEN, mergeable, non-draft, head `ab7fa0e...`, CI #454 SUCCESS; notes-only migration checkpoint.
- PR #126 is the canonical SMTP implementation, not duplicate PR #134. Before today's refinements it was reconciled at `732ce320...` with CI 810/810 green. Today it gained: final SMTP error classification (4xx/network retry; 5xx/auth/config/envelope/message stop), cleanup of active operator guides, and provider-neutral comments/security labels. No real send or secret.
- PR #134 also had green CI but is a duplicate implementation and must not become the production path; it will be closed in favor of #126 once #126's new exact-head CI is green.
- LIVE proof unchanged: scheduled run #179 sampled health/ready/home 200 on build `720e823b...`; sustained uptime and runtime PostgreSQL host are not certified.
- No merge, deployment, Coolify variable change, DB cutover, payment, purchase, reset, disconnect, or external message is authorized/performed in this checkpoint.

Signature: ChatGPT — 2026-12-11 14:39 EST.

Signature textuelle : ChatGPT — continuation Alkao.ca, 2026-12-12 13:55 EST. Signature Git cryptographique non disponible dans cette session.

- `main` is now `be5117554ca5d56fa749b5ee49c1a1489397cdf0` after owner `takatakca` merged PR #135 (workflow-only scheduler minute 23→37) and PR #126 (SMTP-only). These were owner actions, not actions by this agent.
- CI #521 (`49012307770`) is SUCCESS on exact main SHA `be511755...`: **116/116 test files and 810/810 tests**, plus TypeScript, migration, secret and catalog/container checks. Package #169 is SUCCESS.
- Automatic Deploy #30 (`49012732257`) FAILED before any network request. Its public log shows `COOLIFY_WEBHOOK` and `COOLIFY_TOKEN` empty and preflight message `Automatic deployment is not set up`; Verify job was skipped. No deployment of `be511755...` is proven. Matt/operator must configure the two private repository secrets correctly (one ALKAO resource UUID only; Deploy-only API token); never paste values into chat.
- Live #181 attempt 2 was re-run by the owner and succeeded on the old main SHA `720e823b35b15dee5749ec343c0d765a8719e9fd`, not current `be511755...`; it proves root, old build, DB/schema and homepage at that sample only. No post-merge Live or strict Verify for the current SHA exists.
- Fresh public GET homepage still says **« Aucun organisateur n’affiche d’événement sur ALKAO pour le moment. »** Public sales catalogue is empty. Freshest Havana GET-only evidence: API/readiness 200 but Client/Brand public events 404 `ticketing_unavailable`; shop shell 200, tenant catalog 404. The authenticated admin status endpoint, requiring active membership, is the correct way for an authorized member to identify the denial reason; never bypass.
- PR #133 remains OPEN/DRAFT/UNMERGED at `e36f3d92f3bb95c7202d5dfe411291ec11ca3eb3`, with old base `720e823b...`; it is behind main. CI #519 passed on that docs head (115/115, 811/811). Do not rebase or merge autonomously.
- PR #126 and #135 are owner-merged. PR #127/#128/#131/#132 remain open/unmerged and unchanged.
- SMTP code is merged but SMTP server/credentials remain owner-configured; no emails were sent. Stripe Connect LIVE/webhook, commission/identity decisions, real public event and positive inventory, first sale/refund/scan acceptance remain owner-gated.
- Dedicated PostgreSQL source/target, approved backup + same-snapshot manifest, real isolated PG16 restore/reconciliation, Coolify cutover/rollback, runtime host proof and strict Verify remain unresolved.
- Google Drive currently `DISABLED_BY_ADMIN / NOT_AVAILABLE`. No new Drive read/write can be done until the workspace administrator restores the connector. Earlier notes recorded a temporary successful sync at 06:40 EST, but current connector inventory is disabled.
- No email, reset, logout/disconnect, purchase, payment, refund, secret access/change, PII, production write, merge or manual deploy by this session.

---
## Revalidation checkpoint — 2026-12-12 13:42 EST

Signature textuelle : ChatGPT — continuation Alkao.ca, 2026-12-12 13:42 EST (non cryptographique; signature Git cryptographique non disponible).

- `main` remains `720e823b35b15dee5749ec343c0d765a8719e9fd`.
- PR #133 remains OPEN/DRAFT/UNMERGED, head `195988ba25c7d098c989cdfe8bcfba4a6292252e`, CI #503 SUCCESS on the exact head: 115/115 test files, 811/811 tests, typecheck, migrations, secret check and catalogue/container validation.
- Latest natural scheduled Live on this exact main is now **#181** (`48988215194`), COMPLETED/SUCCESS at 2026-12-12 14:55:03 UTC (09:55 EST). Its log confirms `https://alkao.ca`, ALKAO version `720e823b35b1`, database reachable/schema current, and homepage 200. The gap since #180 (2026-12-11 23:44 UTC) was approximately 15 h 11 min. This corrects older notes that said no #181 had appeared; a single delayed sample does not certify 3-hour cadence, continuous uptime or strict Verify deployment.
- Fresh GET of `https://alkao.ca/` renders the homepage but says **« Aucun organisateur n’affiche d’événement sur ALKAO pour le moment. »** Public sale catalogue remains empty.
- Latest GET-only Havana probe today: [Promo Havana readiness run #77, attempt 6](https://github.com/takatakca/promohavanaca/actions/runs/48730952024), job `150653934240`, logs at 2026-12-12 13:41:49 UTC. It returned ALKAO API HTTP 200 and ALKAO DB readiness HTTP 200; exact public Client/Brand events GET returned HTTP 404, `ticketing_unavailable`; Havana shop HTML returned 200 but its tenant catalog returned 404. This is a real public tenant gate, not an invitation to bypass it. The parent run also fails stale Promo/Halloween/deployed-commit checks; only the ALKAO health and tenant-gate results above are relied upon.
- PR #135 is the isolated scheduler-only mitigation: OPEN/DRAFT/UNMERGED, head `9cb7b5f654aa178461aa86e2936d3f86ce693394`, CI #518 SUCCESS. Its only file changes `.github/workflows/live.yml` from cron minute 23 to minute 37 at the same 3-hour cadence. #181 arrived on main before this PR was merged; its appearance does not prove #135's mitigation. The PR explicitly requires Matt authorization before merge and two consecutive natural :37 runs afterwards. Do not merge autonomously.
- PRs #126/#127/#128/#131/#132 are still open, unmerged, with their earlier tested heads unchanged; leave intact. #126 requires private SMTP settings/owner approval for real sending; #127 organizer owner decision; #128 affects waitlist registrations/communication; #131 real approved source backup; #132 real Havana identity/commission decision.
- Google Drive inventory at this checkpoint returns `DISABLED_BY_ADMIN / NOT_AVAILABLE`, no Drive connector tools are exposed. An earlier 06:40 EST checkpoint reported the connector had temporarily become accessible and wrote/re-read the official notes; this current check cannot perform another Drive read/write. Do not reconnect or bypass admin control.
- Remaining production blockers: (1) authorized member/admin check and repair of operational switch, active Client/Brand pairing and entitlement for Havana; (2) approved ALKAO-only archive and same-snapshot manifest, real isolated PostgreSQL 16 restore/data reconciliation and controlled Coolify cutover/rollback; (3) stable aliases/readiness and strict exact-SHA Deploy→Verify; (4) owner-signed 0% + 0 CAD Havana commission and second-owner identity decision; (5) private SMTP configuration/approval; (6) Stripe Connect LIVE/webhook and published future event with real available stock; (7) owner-authorized first-sale, refund and scanner acceptance; (8) workspace administrator re-enables Drive.
- No email, reset, logout/disconnect, secret change, customer-data access, purchase/payment/refund, production write, merge, deploy, or tenant-gate bypass.

---

## Continuation checkpoint — 2026-12-11 09:25 EST

- `main` remains `720e823b35b15dee5749ec343c0d765a8719e9fd`. PR #133 remains open/draft on the same base; do not merge while #119 P0 is unresolved because a merge to main can invoke automatic deployment.
- PR #133 CI run `48666390680` failed only in `test/ops/session-batch.test.ts`: 810/811 tests passed. The single assertion was time-dependent: the test's fixed 8–9 January 2027 sessions overlapped the fixture's `now() + 30 days` on-sale session, so some generated sessions were already past at the CI execution time (2026-12-10 22:57 UTC). Typecheck, migration checks, secret checks and catalog check all passed.
- Corrected the test only: moved the status-batch fixture to 8–9 January 2035 and added a comment explaining it must remain well beyond the seed fixture's relative +30-day session. Fix commits: `4ad8c10ce7c83e5d0ff4ce8f63f2731a792c87b2` and `ec111dae501f8f0a72369f94dac233da57575152`. No application code or production behavior changed. Exact-head CI #499 (`48802625632`) passed on `bba2d8a6ab79e5cae0304d40dab68d4aa5db68f6`: 115/115 files and 811/811 tests, plus typecheck, migration, secret and container/catalog checks. The final Worklog/status-only commit below will trigger its own documentation-head CI.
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

## Benchmark Eventbrite — 2026-12-09

Eventbrite's Dec 1, 2026 product update marks automatic waitlist offers LIVE by ticket type and requested quantity. Its Canadian organizer pricing page lists 3.7% + CAD $1.79 per paid ticket and 2.9% per order for payment processing, and highlights marketplace discovery, ads, email campaigns, audience/reporting tools, add-ons and mobile check-in. Its reserved-seating feature page advertises venue maps, sections/rows/aisles/accessibility, ticket tiers, holds, assigned-seat check-in and section analytics. ALKAO's #128 waitlist and #127 assigned-seating work are not live; the remaining parity backlog includes advanced visual map editing, section price tiers, VIP holds, best-available allocation, printable maps, section analytics and stronger event discovery/marketing/add-ons. Do not claim parity until code is certified and deployed.

# ALKAO — Project status

## Business / restore blockers confirmed — 2026-12-09 10:18 EST

- Issue #121: Havana's owner-requested commission is 0% + 0 CAD, while the stored client rate is 300 bps (3%). No direct SQL change; reconcile via signed `control:apply` after checking the TAKATAK master and permissions. The existing ALKAO owner membership remains untouched. The TAKATAK Auth user `takatak.ca@gmail.com` is absent from Havana's ALKAO memberships; do not add or replace an owner without Matt's confirmation and the authorized signed flow.
- Issue #124: isolated restore verifier exists, but needs an approved ALKAO-only archive. Actual restore and source manifest reconciliation are not certified.

# ALKAO — Project status

## Checkpoint ChatGPT — 2026-12-09 10:12 EST

- PR #128 `taktak/waitlist-reoffer-120`: previous CI #48065894258 FAILED during `npm test` with browser `Invalid or unexpected token` page errors. Review identified four missing commas in the bilingual `shop-ui/app.js` waitlist translation object; corrected and pushed exact head `96830b605a33eeb1ef6157b4c9892f6229a12878`. New CI not yet observed. PR remains draft/open/unmerged.
- PR #127 seat assignment: CI #48015461853 SUCCESS, 815/815 tests and 115/115 files on `54927367`; draft/open/unmerged. No live seating activation.
- PR #126 SMTP-only: 807/807 tests, workflow #47955102223 SUCCESS; remains open/unmerged. SMTP secrets and real send remain owner-gated.
- `main` latest observed `d4987d0a3183841c78e538ac26521ae2ec410bb1` after #129. PR #129 merged; PostgreSQL 16 dedicated base and initial backup reported created, but no verified restore, data copy, cutover, or production health. `/health` last documented 503.
- P0 #119 and #123 remain Matt/operator-only: configure `SOURCE_DATABASE_URL` and private `DATABASE_URL` in existing Coolify app, keep workers/operational API off during rehearsal/copy, execute transfer only after owner step, verify restore and readiness. Do not infer that database creation/backup equals migration completion.
- First sale remains unproven: no merchant payment account, paid order, issued ticket or scanner acceptance. No deployment, migration, external email, payment, merge, or production write in this checkpoint.
- Next: inspect CI on `96830b6`; resolve all tests, concurrency/idempotency, tenant isolation, erasure/retention, browser offer/decline/withdraw, operations history; reconcile/rebase branches against latest main; owner approval before merging.

# ALKAO — Project status

## Run 114 — courriel par SMTP seulement (2026-12-06)

Directive du propriétaire du 6 décembre (issue #122) : ALKAO envoie ses courriels par SMTP, TLS obligatoire. Resend, son webhook et ses réglages sont retirés.
- Le propriétaire met les réglages `SMTP_*` dans Coolify (`docs/PREMIERE_VENTE.md`, étape 5).
- Aucun courriel réel n'a été envoyé : les tests parlent à un serveur SMTP local.
- Les rebonds ne sont plus retirés automatiquement. Le personnel arrête une adresse à la main (/ops → Clients → « Désabonner des courriels »).

Signature : Claude (Claude Code, session cloud), 2026-12-06.

## Run 113b — les défauts trouvés par la relecture du Run 113, corrigés (2026-12-06)

- **État vérifié** (issue #119, relevé externe du 5 décembre au soir) : le Run 113 est en ligne, build `5f3481d`. alkao.ca montre la page de maintenance au lieu d'un 503 nu. `/health/ready` répond `database: down`, `reason: auth_failed`. **La base refuse toujours le mot de passe de `DATABASE_URL` : correction du propriétaire, dans Coolify.**
- **Corrigé :** un déploiement démarré pendant une seconde de panne ne peut plus remplacer un conteneur sain ; rien ne tourne sur l'ancien schéma pendant que les migrations attendent ; les connexions ratées sont retenues 30 secondes pour éviter un bannissement Supabase.
- **`docs/PREMIERE_VENTE.md`** suit maintenant les directives du 6 décembre : PostgreSQL sur Coolify (#123), SMTP (#122), aucun achat. Il ajoute la question de la commission de Havana (#121).
- **Ce qui reste** est dans la liste, dans l'ordre. Les étapes du propriétaire : mot de passe de la base, secrets de déploiement, Stripe live, Stripe de Havana, serveur SMTP, comptable, commission, prochain événement, test à 1 $ et essai aux portes.

Signature : Claude (Claude Code, session cloud), 2026-12-06.

## Checkpoint 2026-12-05 — production offline, CI green through #118

GitHub `main` baseline `5f3481d04aee3780c2c2bdd6700a583a55f7298e` (merged PR #118): CI 47590450164 and Package 47590450118 SUCCESS, Deploy 47590763857 FAILURE because required GitHub Actions `COOLIFY_WEBHOOK`/`COOLIFY_TOKEN` were unset. Live 47586821887 reported `/health` HTTP 503. Supabase project ALKAO itself is healthy; its migration history is 48 of the repository's 49 SQL migrations (pending `20261205000100_alkao_voucher_snapshot.sql`), and it contains zero connected merchant payment accounts. The previous live outage is documented as stale Coolify `DATABASE_URL` after the shared Supabase password reset. **No new production deployment or live sale is verified**.

Code advancement `768283a1`: secure Coolify single-resource, HTTPS-only token delivery; verify one queued response on expected UUID, never log response bodies. Source CI pending when checkpoint drafted; do not infer release success. New blocker issue #119 supersedes closed #84. Operator access is needed to restore Coolify, rotate/correct secrets privately, back up DB before migrations, and verify live health/Stripe/Resend. See `docs/PREMIERE_VENTE.md`.


## Run 113 — alkao.ca hors ligne, la cause, et la liste de la première vente (2026-12-05)

alkao.ca répond 503 depuis le 1er décembre, 16 h 33 UTC. Le code n'est pas en cause : `750b449` (Run 112) était en ligne, base à jour (48 migrations sur 48).

- **La cause.** Le mot de passe de la base Supabase partagée avec FLEXS a été réinitialisé pour un déploiement de FLEXS. `DATABASE_URL` d'ALKAO a gardé l'ancien : le pooler refuse ALKAO (« password authentication failed »), le contrôle de santé échoue et Coolify retire le conteneur.
- **La correction** est un réglage : le mot de passe actuel dans Coolify → ALKAO → `DATABASE_URL`, puis Redeploy (`docs/PREMIERE_VENTE.md`, étape 2).
- **Run 113** fait qu'une panne de base se voit et se nomme au lieu d'effacer le site : raison nommée dans `/health/ready`, contrôle de santé `/health/container`, page de maintenance, aucun arrêt au démarrage, aucune chute du serveur sur une connexion perdue, message précis du Live et de `check:golive`.
- **La première vente réelle** a sa liste ordonnée, avec la preuve de chaque étape : `docs/PREMIERE_VENTE.md`. Les étapes restantes sont toutes des réglages ou des décisions du propriétaire, sauf les vérifications de l'agent.
- **À décider :** FLEXS et ALKAO partagent la base, le mot de passe et la clé de service (étape 8 de la liste). Recommandation : séparer avant la première vente.
- **À savoir :** sans aucun réseau, le scanner hors ligne cesse d'admettre après 10 minutes (liste expirée, par sécurité). Vérifier le réseau à chaque porte de Havana.

Signature : Claude (Claude Code, session cloud), 2026-12-05.

## Run 112 — a reminder before a voucher expires (2026-11-13)

Seven days before a voucher's validity ends, its buyer gets one e-mail: « Il vous reste 2 bons non utilisés. Ils sont valides jusqu'au … », with the QR codes. It goes only if one voucher is still unredeemed, and follows the organizer's reminder setting. Fewer forgotten vouchers means happier buyers and merchants who see them come in.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 111 — the offers page and social sharing (2026-11-13)

`/offres` lists every offer on now (presales, coupons, vouchers), with its own title and share preview, made to be posted on social media. The featured offer and `/offres` have Facebook, X, WhatsApp, e-mail and copy-link buttons. Each link is tagged with its network, so the sales report shows which network sold what. With Runs 107 to 111, the four MUST items of the offers roadmap are done.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 110 — a limit per person (2026-11-13)

An organizer or a business sets « 2 par personne » on a ticket or a voucher. ALKAO adds up all the orders of the same e-mail: paid ones, and those still being paid until their cart lapses. It refuses at checkout once the limit would be passed, even with two payments at the same moment. The shop shows the limit and stops the + button there. The refusal never says what that address bought.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 109 — merchant vouchers, as on Groupon, Tuango and PromoRabais (2026-11-13)

A restaurant, a spa, a shop or an activity sells a voucher on ALKAO:

- a face value against its price (« valeur 80 $ pour 45 $ »);
- a validity window (du… au…);
- its conditions (the fine print).

The buyer gets one QR code per voucher. The business scans it once, any time in the window, with the existing ALKAO scanner (offline too). The database refuses a value at or under the price.

What buyers see:

- **alkao.ca:** a « Bon » badge, « Valide jusqu'au … », a « Bon −43 % » ribbon and the value struck. Vouchers join « Préventes et rabais ».
- **Shop:** the validity instead of a calendar, the value and the saving, and a « Conditions de l'offre » section.
- **Tickets e-mail and page:** « Bon valide jusqu'au … ».

Owner's guide: `docs/BONS_ACHAT.md`. It goes live with the next ALKAO deploy (one additive migration).

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 108 — the offers platform roadmap; offers audited for accessibility (2026-11-13)

The owner ordered ALKAO to become a presale and discount platform like Groupon, Tuango and PromoRabais, for TAKATAK's marketing and social media. `docs/ALKAO_OFFRES_ROADMAP.md` lists what is built, then the MUST, NEED and WANT items and the takatakca repos to recycle; issue #109 tracks it. The « Préventes et rabais » spotlight and the `?offres=1` filter are now checked by axe (WCAG 2.1 AA, light and dark) on every change.

Signature: Claude (Claude Code, cloud session), 2026-11-13.

## Run 107 — alkao.ca premium: presales and discounts up front, organizers' tools, GROUPE TAKATAK (2026-11-13)

The owner asked to finish ALKAO at a premium level, with presales and discounts for events, and to promote it with TAKATAK's information. alkao.ca now puts discounts first, without inventing any:

- **Préventes et rabais**, right under the top of the page: the featured offer in full (presale price, regular price struck, the saving per ticket, its real end date, "Quantité limitée à ce prix" when the organizer set a quantity), then the other offers as cards. With no offer on, the section explains presales, early-bird tiers and coupons, and says offers appear there as soon as an organizer launches one.
- Cards strike the regular price next to "À partir de" when that price is the presale's. The carousel starts with an event on offer, and its slide says so.
- A **Préventes et rabais** filter (`?offres=1`) in the filter bar, and a **Préventes** link in the header.
- **For organizers**: the six discount tools already built (presale, price tiers, coupons, company codes, return offer, festival pass).
- **GROUPE TAKATAK**: "Faites connaître votre événement", five takatak.ca services (marketing, social media, websites, flyers and visuals, QMAPS) and TAKATAK's real discounts: 10 % on the first service (code FIRST10) and 15 % on a monthly service paid 12 months ahead; seasonal offers link to takatak.ca/deals. A GROUPE TAKATAK column in the footer.
- The help answers "Comment profiter d'une prévente ou d'un coupon?".
- Fix: from 1101 to about 1260 px, the "Connexion organisateur" button ran off the screen in French; it now stays in view. The "Mes billets" button has an accessible name on phones.

No migration, dependency or server setting. It goes live with the next ALKAO deploy in Coolify (automatic deployment still waits for its GitHub secrets).

Signature: Claude (Claude Code, cloud session), 2026-11-13.

### CI correction — 2026-11-07

Candidate681d3de CI42361152569 passed725 tests but timed out in the unchanged English checkout test: J+25 crossed from November into December, while the test skipped the month selector. `test/ui/shop-ui.test.ts` now deliberately uses J+65 and selects its English calendar month before the existing session, free-checkout, buyer-language, QR and French-switch assertions. No application behavior, assertion or timeout was weakened. Re-run exact updated-candidate CI before merge/deployment. Earlier documentation-only scope now also includes this focused test correction.

Backup follow-through: initial public/meta archive missed private helper functions; the completed archive includes public, alkao_meta and alkao_private,330631 bytes/mode600, SHA2568739e5ff87b4503bcc1171050ba60a819ae39965ad3fe56142deae971d32c91f. Restored successfully in network-isolated disposable PostgreSQL17:48 application tables,45 migrations. Temporary restore container removed; private archive and old image retained. No production restore.

Signature: Codex — ChatGPT Work.

## Verified checkpoint — 2026-11-07

Source main d95a50f includes Run106, with exact CI/Package green. The old WORKLOG active label is corrected by merging Claude's already-pushed completed note. PR105 is a historical October29 deployment note, not fresh production proof.

Current live checks: `/health` HTTP200 reports old build4b69190; readiness200 says database up/schema current. The confirmed existing production target is Coolify VPS2 application16 (`vrwfovdfdu9xnfl3pfmrxyfd`, main/Dockerfile/8787). The last automatic Deploy failed due to absent deploy secrets, so scheduled Live successes only attest availability. This source checkpoint precedes native release; use the final signed GitHub/Drive receipt for its exact outcome.

The source-to-runtime delta adds the already-reviewed past-events UI; no new migration or dependency. Existing orders and credentials must remain intact. Transfers stay off; paid/provider acceptance and publication of a real future Havana event are not implied by this release.

Signature : Codex — ChatGPT Work.

## Automatic deployment (2026-10-28)

Once the owner adds two GitHub secrets, each change merged on GitHub goes live on alkao.ca by itself, but only after every test passes. GitHub then checks that alkao.ca really serves the new version. No more manual Redeploy in Coolify.

## Run 106 — past events and a better filter bar (2026-11-04)

alkao.ca now has « À venir » and « Passés », with a count on each. Past events stay visible for a year with "Terminé", and lead to their page without selling. The filter bar adds "Quand" and "Catégorie", shows each active filter as a chip that comes off in one tap, and stays in view while scrolling. When nothing is on sale, the page says so and offers the past events.


## alkao.ca back online (2026-10-26)

alkao.ca answers again, with the latest version (Run 105). No event is on sale there yet: Halloween Havana waits for the live Stripe and Resend keys, Havana's Stripe onboarding and a test purchase. promohavana.ca keeps selling through Weezevent until then.


## Run 105 — buyers come back (2026-10-24)

Each buyer gets, with their tickets, a discount for the organizer's next event: on the tickets page and in the e-mail, with a link that applies the code. It shows only while the code can be used. The organizer picks it in one click in /ops.


## Run 104 — price phases (2026-10-24)

An organizer sells in phases: an early-bird price, then a presale, then the regular price. Each phase starts on its own date. The shop announces the next price ("Ensuite : 25,00 $") and switches over by itself when the date comes. Buyers who buy early save the most, which is what brings them in early.


## Run 103 — coupons through partner companies (2026-10-24)

An organizer gives a sponsor, an employer or a shop its own batch of unique codes, each with a personal link to the shop. The company hands them out, and the buyer sees "Offre Caisse Desjardins". The dashboard shows what each company sold. The buyer saves, the organizer gains buyers without advertising, and the partner offers its people a perk.


## Run 102 — alkao.ca outage (2026-10-24)

alkao.ca has been down since October 22: the server stopped starting, most likely because a setting was emptied in Coolify. Promo Havana still sells through Weezevent, so no sale is lost. ALKAO now starts with an empty setting and names any bad one. Getting it back online takes one Redeploy in Coolify.


## Run 101 — presales that count down, results that add up (2026-10-22)

In its last 48 hours, a presale shows the real time left ("Se termine dans 5 h 12 min"), then steps aside on its own. The organizer's dashboard shows what each coupon brought and gave away, and which tickets sold at the presale price.


## Run 100 — festival passes everywhere the buyer looks (2026-10-22)

A pass buyer finds every date in the confirmation e-mail and the reminder, as on the tickets page. alkao.ca flags the events that sell a pass.


## Run 99 — catalog files and coupons kept off presales (2026-10-22)

A whole event loads from one file: its presales, festival passes and coupons included. An organizer can keep a coupon off presale prices: it then reduces regular-price tickets only. The shop says so, and the amount paid is always the one shown.


## Run 98 — festival passes (2026-10-22)

A festival or a weekend market sells one pass for all its dates: one ticket and one QR code, entering once per date. The database keeps every date within its capacity. The shop offers the pass next to one-day tickets, and the tickets page lists every date. /ops creates a pass with one checkbox.


## Run 97 — presales and discount coupons (2026-10-22)

Organizers sell any event (festival, food, fashion, market) earlier and better:
- a presale price for a limited time or quantity, guarded by the database;
- coupons shown to every buyer, applied in one click or by a shared link.

The shop and alkao.ca show both honestly: real prices, real end dates and what is really left. /ops creates them in a few clicks. Three new categories: Gastronomie, Mode, Marchés et salons.


## Run 94 — Havana's Halloween page, ready to load (2026-10-18)

Havana's Halloween page is complete in its catalog file, from the resort's own public sites: highlights, photos, Le jour J, FAQ and what each ticket includes. One import puts it on sale on alkao.ca. Going live still needs the server side, all listed in `docs/CE_SOIR_HAVANA.md`:
- the Coolify redeploy (#84);
- Stripe platform keys and webhook;
- Havana provisioned and its Stripe connected;
- the capacity per evening and the refund policy.


## Run 93 — the event page in full (2026-10-18)

The event page now follows the structure of the big ticketing sites:
- hero with the facts and the price;
- section tabs;
- highlights, gallery, "Le jour J", description, venue with its map, FAQ;
- a booking calendar, then hours and tickets with "Plus d'infos".

Organizers fill these sections in /ops, by hand or with the assistant. Nothing is invented: no stars, fees or discounts. It goes live with the next deploy (Coolify #84).

## Run 92 — executive pass (2026-10-17)

- **Home copy:** firm and factual, with a calm design. The ALKAO assistant on the home stays.
- **/ops dashboard:** an executive overview.
- **/ops writing assistant:** drafts campaigns and event descriptions from the Brand's own catalog. The code refuses any invented price, discount, code or link. It is off by default because it is paid per use: about 0,04 $ CA per draft with Claude Opus 5.5, capped per Brand per day (`docs/ASSISTANT_REDACTION.md`). Nothing is deployed until Coolify #84.

## Runs 90–91 — premium buyer pages; Havana's catalog ready to load (2026-10-17)

The shop, the tickets wallet, the venues, the home filters and the e-mail landing pages share one premium look: photo heroes with zoom, sticky ticket panel, live totals, ticket cards with a full-screen gate view. `npm run events:import` loads Havana's owner-approved Halloween catalog in one command. Havana is still not provisioned in production ALKAO and the live service is still the old build, so alkao.ca shows no event until the operator steps in `docs/HAVANA_SUR_ALKAO.md` are done. PR #85.

## Run 89 — degraded local incident archive recovery (2026-10-16)

Source commit `8b06cf8368d3a639f607d64a52610ff545fcc04f` ensures that an automatic expiry cleanup cannot crash a scanner view when the device's incident report storage is corrupted or at quota. The original local audit remains available with `incidentArchiveFailed`, staff receive a clear on-screen warning, and once archival storage recovers, old incidents can be preserved and the temporary audit retired normally. New regression in `test/ops/offline-incidents.test.ts`. Run 89 CI **SUCCESS** 38962087021 and Package **SUCCESS** 38962086850 on source `8b06cf83`; Coolify not verified and transfers OFF.


## Run 88 — retain scanner admission discrepancies (2026-10-16)

Source commits `e0dbc920` and `427668f7` introduce a per-session local incident ledger for offline admissions disputed by server reconciliation. Instead of losing only a numeric counter when leaving offline mode, a sanitized report retains credential ID (not the signed QR), server result, offline/reconciliation timestamps and legacy counts; staff can export CSV locally. Exiting mode archives the ledger before clearing the temporary manifest; failed archive writes preserve the original audit. Expired post-close manifests likewise archive discrepancies before auto-removal. New unit and Chromium cross-tab tests. Initial CI failed a test-only TypeScript multiline import (corrected in follow-up). Full CI **SUCCESS** 38960997547 and Package **SUCCESS** 38960997727 for source SHA `427668f7f2a5700e25b294976d0c011bc9aafe28`. Production SHA remains unverified; no changes to global/Brand transfer flags.


## Run 87 — same-origin multi-tab offline audit coordination (2026-10-16)

Browser two-tab E2E initial CI 38957592844 had 606 passes and one test-only Vitest dynamic import error; fixed in `fa915328`, replacement CI 38958090144 **SUCCESS** / Package 38958090354 **SUCCESS** for source `fa9153282e643700de8ee15ff998774be147121c`.


The initial Web Locks unit source `cb184a49` passed CI 38956850284 and Package 38956850276. A real two-tab Chromium test was added and browser-specific TypeScript setup corrected through `88ae7715`; latest CI 38957592844 to be verified.


Source `cb184a497470be50eed7a2e9aaf1cd5f47ce0517`: in addition to Run 86 single-tab FIFO, offline admissions and synchronization now hold `navigator.locks` exclusive locks per session across tabs. No new offline admission is allowed when secure Web Locks support is missing; already-recorded admissions remain eligible for server reconciliation in recovery mode. Realistic unit regressions validate two independent scanner instances racing over a delayed HTTP acknowledgment, lock release after error and other sessions' independence. Check CI 38956850284 and Package 38956850276 for final outcome. No migration/production changes; Coolify live SHA unverified.


## Run 86 — offline scanner same-tab audit durability (2026-10-16)

Initial CI 38955194282 failed TS7006 in two new test callback annotations, corrected by `9fbd33a8`; replacement CI 38955598793 SUCCESS, Package 38955598811 SUCCESS for final Run 86 source SHA `9fbd33a85c2c2ec04d92bdb56bdc88d6892fb1cb`.


Source commit `29a5f8f213fc788653bd933d709c39fe1cae150b` serializes asynchronous scan admission, manual/automatic reconciliation, initial offline preparation and exit in a single FIFO per Operations browser tab, eliminating the stale-snapshot overwrite of unacknowledged audit records. If local storage rejects an admission, the UI tells staff NOT to admit the ticket rather than displaying a success. Added `test/ops/offline-concurrency.test.ts` with network delay and exit races. Check CI 38955194282 and Package 38955194286 for final validation. Multi-tab races require more safeguards; this patch does not guarantee durable write across browser storage eviction. Coolify SHA still not present in live `/health`; issue #84 open.


## Run 85 — offline gate cannot abandon unsynced admissions (2026-10-16)

Source commit `62aedcd5f8b4d75644162eead67267b2be2ec69e` removes the destructive "leave anyway" path from Operations scanner. If an offline-admitted attendee is still in the reconciliation queue, the UI retains the queue and mode and shows reconnection instructions. Browser E2E test verifies rejected exit and successful online sync followed by safe exit. CI **SUCCESS** 38944264243 and Package **SUCCESS** 38944264279 at source SHA `62aedcd5f8b4d75644162eead67267b2be2ec69e`. Production Coolify SHA remains unverified and transfer switches remain default OFF.


## Run 84 — offline admission reconciliation hardened (2026-10-16)

Source `faf44749151a3614748d1dce1eb88a6546632190`, follow-up fix `21a7031cde9ef7da4ca7077b7ab015bad00022c1`: only physically admitted, signature-verified offline scans are queued for server replay; older denied attempts are ignored on reconnection. Interrupted or incomplete batch responses no longer erase pending admissions. The server's explicit acknowledgment validates count, source index and result. Rejected local admissions (including revoked/transfer QR) count as incidents, not silently cleared. New tests in `test/ops/offline-reconciliation.test.ts` and updated signature/expiry expectations. Full source CI **SUCCESS** 38942936131 and Package **SUCCESS** 38942935861 at `21a7031cde9ef7da4ca7077b7ab015bad00022c1`. No production release verified; strict Coolify `/health` did not expose build SHA on eight checks (Verify deployment 38886146185). Transfers remain OFF by default.


## Run 83 — offline scanner cryptography safety (2026-10-16)

Source `7b004ba2b408d3e0f65ed710927f6c3684503a66` hardens the already time-limited offline gate: QR admission now requires a *verified* Ed25519 signature; absence of crypto/browser support is no longer silently treated as valid merely because the QR ID occurs in a manifest. Staff see a reconnect/use-online warning. New real cryptographic unit tests in `test/ops/offline-signature.test.ts` cover signed/forged, unsupported, revoked and expired scenarios. Full GitHub CI **SUCCESS** 38885296988 and Package **SUCCESS** 38885297040 for this SHA. No production version attested; transfer flags remain OFF.


## Run 82 — cancelled-session transfer window (2026-10-16)

Source `7f5e7d135f35a59e9ac7e5f9d376a3f327992f63` adds an application-level session row lock and a PostgreSQL trigger to refuse buyer invitations or recipient claims for cancelled sessions before asynchronous refund and voiding work finishes. New test asserts that even a still-valid ticket cannot be transferred or emailed during this gap. Migration: `20261109000100_alkao_transfer_cancelled_sessions.sql`. Source CI SUCCESS 38884229198 and Package SUCCESS 38884229102 at SHA `7f5e7d135f35a59e9ac7e5f9d376a3f327992f63`. Production Coolify SHA not verified; public transfer release stays OFF.


## Run 81 — payment-boundary transfer safety (2026-10-16)

Source commits `7b19da34`, `1debe096`: prevent new invitations and recipient QR reissues while the buyer's order has a pending refund or unresolved/lost chargeback. Enforced inside order-locked application transactions and a new private PostgreSQL trigger migration `20261108000100_alkao_transfer_payment_guards.sql`. Invitation delivery is now deferred while money is unsettled and can resume if a dispute resolves before expiry; provider failure attempt counts are preserved. New regression suite `test/db/transfer-payment.test.ts`. CI **SUCCESS** 38883239557 and Package **SUCCESS** 38883239522 for `1debe096c9c8ad5421b7c39b1efe68ff744df8d6`. Production Coolify SHA not verified; transfer feature disabled by default.


## Run 80 — public transfer workflow implemented in source (2026-10-16)

Extra commits: `f9203cec` tests worker default-off and one-time delivery; `e085b59f` fixes a dashboard selector collision and documents the default-off environment flag.


Source commits: `59e31276` (guarded REST APIs), `d0f11e21` (buyer/recipient UI and worker integration), `fe6abc324b93a2c6a8b4162c3d7413da8282f893` (organizer opt-in/audit and test fixes).
Buyer link can request/cancel transfer; recipient confirms one-use email claim and receives a separate personal ticket QR. Sender's original order excludes transferred QR and rejects whole-order session exchange. Organizer owner/admin controls Brand opt-in. Tests include two-tenant isolation and real Chromium recipient/sender flows.
**Disabled by default**: `ALKAO_TRANSFER_API_ENABLED=false`; each Brand's separate setting is also default OFF. Mail worker and cron only send transfer invitations when this same release flag is enabled. Full CI **SUCCESS** 38854862144 and Package **SUCCESS** 38854861945 at source SHA `e085b59f83409a37fd6f76d585b7493d6e5f2ef8`. Production deployment still unverified. **No verified Coolify deployment**; production activation, dedicated database/migrations, provider email delivery, backups and SHA proof remain blocked by issue #84.


## Run 79 — validated internal ticket transfer (2026-10-15)

Code SHA `a4994017953ed437bcfee50d740195949d9917fd`: GitHub CI 38736545944 SUCCESS, Package 38736546000 SUCCESS. Atomic recipient claim/credential reissue, tenant-scoped append-only acceptance, sender QR exclusion and online/offline scanner replay mitigations are present and tested. No public claim routes or client transfer UI and email sender remains inactive. New database migration requires authorized operator on dedicated ALKAO DB. Production release is NOT verified (Coolify issue #84).


## Run 78 — 2026-10-15

Source `e3b1777434f72db73110d1c0889e1af84c8adff2` passed full CI 38734506526 and Package 38734506570. Adds a private, RLS-isolated recipient-invitation outbox with deterministic server-derived one-time proofs, queued atomically with the request, and a staged retry-safe bilingual mail dispatcher. No customer mail is automatically sent and no claim or QR ownership transfer is exposed. Production Coolify SHA remains unverified; issue #84.


## Run 77 — current source state

Migration and DB/RLS tests passed CI; private transfer invitation/cancellation service `c7864c5757243ad3835ee1c22f71798240c23732` passed CI run 38631015271 and Package 38631014226. This is NOT the buyer transfer feature yet: no email, no recipient claim or QR replacement. Leave opt-in default OFF. Production is unverified; issue #84 remains blocked.


## Run 77 — Secure transfer request foundation

Code commit `0da240f241e8c1eb9e0fbf8d23ba72f6567d3c7b` introduces a
server-only `ticketing_transfer_requests` table with Brand default-OFF opt-in,
scoped composite FK, private hashed recipient secret, one pending request per
ticket, 48-hour limit and immutable status history. Tests added for tenant
isolation, invalid tickets, self-transfer and database RLS. Package succeeded;
CI passed (run 38630063783). See `docs/TRANSFER_PROTOCOL.md`. This is groundwork,
not a live buyer transfer: no recipient claim, email, QR rotation or UI exists.

Previous main `2fe6bc50` passed CI and packaging. Strict production check
failed because Coolify does not publish the current Git SHA on `/health`.
New production migration must not be applied to an unverified/shared database.


## Run 76 QA evidence

CI and Package both succeeded for SHA `1035bcf63941990d6e28fc8d632ddbf2b51b23eb`. The expiring bearer-token validation is therefore tested in GitHub. Coolify release SHA remains unverified.


## Run 76 (October 14, 2026)

Pushed d67896fb317dcbaa6ba7aa373e5843b95b5440b8: a shared authorization check for buyer order viewing and session exchanges. Expiring order access keys are rejected when their expiry is reached; existing links without expiry remain supported. Tenant-scoped regression tests added. Package succeeded. New CI result must be checked. Previous Run 75 passed CI and Package on 73cfd4f1. Production deployment is not verified: /health does not include the build SHA.


Updated: 2026-10-14. Source of truth: `takatakca/Alkao.ca`, branch `main`.
This repository is **ALKAO Ticket Hub**, a standalone ticketing engine, not the separate
ALKAO water-commerce concept. Do not replace its existing product or merge tenant databases.

## Product implemented in the repository

- Node 22, Hono, PostgreSQL + RLS, signed TAKATAK control contract and tenant entitlements.
- Catalog, session capacity, holds, Stripe Connect checkout/refunds/disputes, Québec taxes.
- Signed QR tickets, offline scanning, buyer ticket link, cancellation and notifications.
- Organizer operations (`/ops`), hosted shop (`/acheter`), FR/EN platform home and SEO.
- Marketing, waitlists and presale codes through Run 72.
- Run 73: public bilingual venue directory/detail pages, derived exclusively from gated events.
- Run 74 (code commit `413f2af9388c5052ce485bd0a0e19ee2c3171291`): server-side venue
  filtering and strict SHA-aware deployment verification (see current CI status below).

- Run 75 (code commit `9a596345de8ede86a3d52cde8d92a006db597ba6`):
  downloadable RFC 5545 .ics calendar per public venue (FR/EN), visible CTA and
  tenant-gated API, plus server-side calendar and API tests. No migration.

## Current delivery evidence

- Run 74: CI and Package confirmed successful at `5743ab1d540624a63c2ead00de7addcb7edb3e34`.
- Run 75: Package passed at `9a596345`. CI typecheck/migrations/secrets
  passed; the first full test run failed on test-only ICS line parsing assertions.
  Tests were corrected in `ce9db10f4f707a694c69914e31f015f8513aef38`.
  Its rerun was still in progress. Check CI at final main HEAD.
- Run 73: GitHub Actions CI and Package passed at `f339d3eb19a0f4e073ca89f7612c2c0bb5af5765`.
- Run 74: code changes pushed to main. CI passed for test correction `a790c193`;
  Package passed at `92a5c08d` (English venue navigation fix); newest CI was queued
  at the last check and must not be marked passed without its own result. `.github/workflows/verify-deploy.yml` runs only after a
  successful CI, and can be dispatched manually; its result is authoritative only for
  its own verification of the public service.
- The previous Live workflow on 2026-10-14 showed `/health`, `/health/ready`, and
  homepage responding but did **not** receive a build SHA from the server. No proof yet
  that Run 73/74 is deployed to the live service.

## Blocking external dependencies

See issue [#84](https://github.com/takatakca/Alkao.ca/issues/84):
confirm dedicated ALKAO database and backups, rotate values previously leaked in public
history, enable migration/start workers in Coolify, surface source commit and verify
readiness; configure payments, mail and sign-in through server-side secrets only.
Never mark the whole product launched while these prerequisites remain unresolved.

## Ownership and boundaries

TAKATAK is identity/control authority. ALKAO stores its own event/ticket/order data with
`client_id` and `brand_id` isolation. Tenant data does not flow to other Brands.
Operational APIs default off. Do not publish customer identities in client pages,
workflow logs, issues or this documentation.

Roadmap: [TASK_QUEUE.md](TASK_QUEUE.md). Exact continuation: [AGENT_HANDOFF.md](AGENT_HANDOFF.md).

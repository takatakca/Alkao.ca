# ALKAO — Audit de réconciliation PR #127 / #128 / #139
Date : 14 décembre 2026, 11:34 EST
Branche de notes : `taktak/alkao-pr127-128-audit-20261214`
Base de notes : `main=a36f9ff0d7d7ba5008de07dbf4cf05b204f55814`

## Résumé

Audit des têtes exactes et de la compatibilité effectué. **Aucun code de fonctionnalité n'a été modifié, aucune PR fusionnée/fermée, aucun déploiement, paiement, courriel, secret, code ou envoi externe.** Le rebase des PR #127 et #128 n'a pas été tenté parce qu'aucun checkout local n'est possible dans cette session (DNS GitHub indisponible) et parce que les changements se recoupent largement avec les changements du main courant. Les têtes existantes et leurs CI sont préservées.

## État exact vérifié

| Cible | Head exact | Comparaison avec main courant | CI exacte | Résultat |
|---|---|---:|---|---|
| main | `a36f9ff0d7d7ba5008de07dbf4cf05b204f55814` | — | CI #598 / 49315379535; Package #177 / 49315379542 | SUCCESS / SUCCESS |
| PR #127 sièges | `a7efbfe95aaa14c71e461de5a52b1f7ec32f9f7b` | 73 ahead / 50 behind; merge-base `720e823b35b15dee5749ec343c0d765a8719e9fd` | #540 / 49230832641 | SUCCESS, 117/117 fichiers, 818/818 tests |
| PR #128 FIFO | `21ee78815428ba4cacc160e48c4a92d61ecc7550` | 93 ahead / 50 behind; même merge-base `720e823b35b15dee5749ec343c0d765a8719e9fd` | #541 / 49230947415 | SUCCESS, 116/116 fichiers, 820/820 tests |
| PR #139 group check-in | `aa74776654911a786d91f4a0831eae6af06d0fa4` | 17 ahead / 0 behind; merge-base = main courant | #601 / 49335314801 | SUCCESS, 116/116 fichiers, 815/815 tests |

Restauration synthétique PostgreSQL :
- #127 : run 49230832603 SUCCESS (job restore 151454136420).
- #128 : run 49230947432 SUCCESS (job restore 151454497833).

PR #127 et #128 restent OPEN/DRAFT/non fusionnées. Le champ mergeable affiché par GitHub n'est pas utilisé comme preuve de réconciliation actuelle : le compare explicite à `a36f9ff0...` est la référence.

## Pourquoi le rebase n'a pas été fait

Le main courant a avancé de 50 commits depuis le merge-base `720e823b...`, modifiant 52 fichiers. **Les 52 fichiers sont également présents dans la liste des fichiers modifiés de chacune des PR #127 et #128.** Une simple copie de fichiers, un fast-forward supposé ou un remplacement d'arbre risquerait d'effacer les mises à jour récentes du main.

Tentative de checkout locale :
- `git --version` fonctionne.
- `curl https://github.com` : `Could not resolve host: github.com` (curl code 6).
- `git ls-remote https://github.com/takatakca/Alkao.ca.git HEAD` : `Could not resolve host`.

C'est un blocage réseau/checkout de cet environnement, pas un diagnostic de panne du dépôt. Les lectures GitHub API restent possibles. Aucun update_ref forcé, rebase simulé, merge de base dans une branche ou mutation des branches existantes n'a été fait.

## Incompatibilité fonctionnelle #127 + #128

### Côté sièges (#127)
- `src/db/seating.ts` (`a7efbfe...`, lignes 134–147) : `reserveHoldSeats(..., [])` refuse un hold dont la séance a un `seatingPlanId`, avec `seat_selection_count_mismatch`.
- Migration `20261208000100_alkao_assigned_seating.sql` (`a7efbfe...`, lignes 235–263) : le trigger de contrainte différé `check_hold_seat_count` exige, pour tout hold actif, exactement une réservation par admission et par séance couverte ayant un plan de sièges. Sans réservations, le commit échoue.
- Le parcours checkout de `src/api/app.ts` appelle `reserveHoldSeats` après `createHold`; cette protection est dans le chemin acheteur normal.

### Côté waitlist (#128)
- `src/delivery/waitlist.ts` (`21ee788...`, lignes 230–235) appelle `createHold` sans `seatIds` et sans `reserveHoldSeats`.
- La requête d'offre ne filtre pas les séances avec plan de sièges.
- Le même worker appelle `cfg.sender.send` avant le retour du callback de transaction (lignes 260–269). Avec la contrainte différée de #127, une offre sur séance assignée peut tenter l'envoi avant que le commit ne rejette le hold. Le client pourrait recevoir une offre dont la réservation n'a pas été validée.
- L'option d'envoi est désactivée par défaut dans #128; aucune offre réelle ni aucun courriel n'a été envoyé durant cet audit.

### Correctif requis avant intégration
1. Choisir et implémenter une allocation déterministe de sièges pour les offres FIFO, puis appeler la réservation dans la même transaction; OU, à court terme, exclure/refuser explicitement les séances avec plan de sièges.
2. Déplacer l'envoi après commit via un outbox transactionnel (ou un mécanisme post-commit idempotent); ne pas appeler SMTP dans la transaction qui crée le hold.
3. Ajouter un test combiné avec plan de sièges, quantité N, hold/offer, refus/expiration, concurrence, absence d'envoi si commit échoue, et vérification que les N sièges sont liés au hold.
4. Rejouer la suite complète et la restauration synthétique sur une branche d'intégration isolée, sans activer le sender réel.

## Check-in groupé — pas de duplication (#139)

PR #139 est déjà la branche isolée `taktak/group-checkin-safe-20261214`, head `aa747766...`, basée sur le main courant et behind 0. L'interface dans `ops-ui/app.js` permet de sélectionner les billets encore valides, confirmer la sélection ou le groupe restant, puis afficher les résultats par billet. Le test Playwright `test/ui/ops-ui.test.ts` vérifie 3 billets, une admission individuelle, puis les 2 restants en groupe, sans exposer le courriel acheteur. CI #601 est verte sur le head exact. **Aucune nouvelle interface ou branche concurrente n'a été créée.**

## Prochain pas

- Dès qu'un checkout réseau fonctionne, effectuer une vraie comparaison/rebase à trois versions sur les branches existantes #127 et #128 en conservant leurs têtes de départ et en résolvant les 52 fichiers communs; ne pas utiliser de remplacement aveugle.
- Ensuite préparer un test d'intégration commun seats + FIFO et corriger le couple réservation/outbox avant de proposer toute intégration.
- Garder #127/#128 en draft et non fusionnées; #139 reste la voie existante pour l'interface group check-in.

Liens :
- [PR #127](https://github.com/takatakca/Alkao.ca/pull/127) · [CI #540](https://github.com/takatakca/Alkao.ca/actions/runs/49230832641)
- [PR #128](https://github.com/takatakca/Alkao.ca/pull/128) · [CI #541](https://github.com/takatakca/Alkao.ca/actions/runs/49230947415)
- [PR #139](https://github.com/takatakca/Alkao.ca/pull/139) · [CI #601](https://github.com/takatakca/Alkao.ca/actions/runs/49335314801)
- [Issue #119](https://github.com/takatakca/Alkao.ca/issues/119)



## Mise à jour — 14 décembre 2026, 12:24 EST — intégration réelle créée

Le blocage checkout Git local persiste (git ls-remote échoue par résolution DNS), mais les objets GitHub API ont permis une réconciliation source contrôlée sans réécrire les branches #127/#128 :

- Branche neuve fondée directement sur le main courant : taktak/alkao-seats-fifo-reconcile-20261214.
- Draft PR #150 créée : https://github.com/takatakca/Alkao.ca/pull/150 ; HEAD exact 4d290ddfdc9ce469d4be6301bbaf1ec052ef4eee ; base exact a36f9ff0d7d7ba5008de07dbf4cf05b204f55814 ; ahead 1 / behind 0 ; 35 fichiers modifiés. PR #127 et #128 demeurent ouvertes/draft et inchangées.
- Sept fichiers partagés ont été fusionnés à trois voies (base 720e823b…, main, #127, #128) sans conflit textuel : src/api/app.ts, src/contracts/api-v1.ts, src/ops/cron.ts, ops-ui/app.js, shop-ui/app.js, test/db/rls.test.ts, test/ui/ops-ui.test.ts. Les fichiers propres aux fonctions sièges et FIFO ont été repris depuis leurs têtes respectives; les changements main récents sont conservés.
- Correctif dans src/delivery/waitlist.ts : choix/verrouillage de N sièges physiques disponibles, reserveHoldSeats dans la même transaction que le hold; manque d'inventaire => entrée différée/échouée sans hold ni offre; appel du sender seulement après commit; échec sender => libération hold/sièges + annulation offre dans une nouvelle transaction, clé idempotente stable par waitlistId.
- Tests combinés ajoutés dans test/api/waitlist.test.ts : sender de test qui vérifie via une seconde connexion que le hold/offre et les N réservations sont déjà commis; cas positif quantité 2 / 2 sièges; cas négatif quantité 2 / 1 siège avec zéro offre, zéro hold actif et zéro envoi.
- CI #604 / run 49347364809 était queued à la dernière lecture sur ce HEAD exact. Les CI sources #540 et #541 restent vertes mais ne remplacent pas le résultat du nouveau HEAD.

Limite résiduelle : dispatch post-commit idempotent, pas encore un outbox durable; un crash entre commit et appel sender peut laisser une offre/hold sans courriel. À résoudre par outbox transactionnel ou reprise idempotente prouvée avant activation. Aucun courriel réel, merge, déploiement, migration production, paiement, achat, secret ou action Coolify/DB effectué. ALKAO reste NON LIVE exact-SHA.

Prochain pas : vérifier CI #604 sur HEAD #150; corriger les échecs éventuels et ajouter/valider le mécanisme durable de reprise; maintenir #150 draft, #127/#128 ouvertes/draft, sans merge ni déploiement.


## CI update — 14 décembre 2026, 12:30 EST

- CI #604 / run 49347364809 terminé SUCCESS sur le HEAD exact 4d290ddfdc9ce469d4be6301bbaf1ec052ef4eee : 117/117 fichiers, 830/830 tests PASS.
- Étapes PASS : npm ci, Playwright Chromium, typecheck, check:migrations, check:secrets, validation du catalogue/conteneur, npm test, cleanup PostgreSQL/containers.
- La suite combinée sièges + FIFO est donc passée sur cette tête. Les logs PostgreSQL contiennent des erreurs attendues par des tests négatifs (contraintes/RLS/concurrence); le job QA et la suite complète sont SUCCESS.
- Aucun workflow Package distinct n’a été retourné pour l’événement push. PR #150 reste OPEN/DRAFT, mergeable=true, base main exact a36f9ff0d7d7ba5008de07dbf4cf05b204f55814, HEAD inchangé 4d290ddfdc9ce469d4be6301bbaf1ec052ef4eee.
- Aucun merge, déploiement, migration production, courriel réel, paiement, achat, secret ou action Coolify/DB. Risque restant : dispatch post-commit non durable; outbox transactionnel/reprise idempotente à compléter avant activation.


## Final readback — 14 décembre 2026, 12:32 EST

- Relecture GitHub finale : #127 OPEN/DRAFT HEAD a7efbfe95aaa14c71e461de5a52b1f7ec32f9f7b, #128 OPEN/DRAFT HEAD 21ee78815428ba4cacc160e48c4a92d61ecc7550, #150 OPEN/DRAFT HEAD 4d290ddfdc9ce469d4be6301bbaf1ec052ef4eee; aucune PR source fusionnée ou réécrite; #150 mergeable=true et 35 fichiers.
- Le log CI #604 confirme explicitement test/api/waitlist.test.ts : 13 tests PASS; suite complète : 117/117 fichiers, 830/830 tests PASS.
- Google Drive : nouveau Google Doc créé dans le dossier alkao, « ALKAO — Seats + FIFO integration checkpoint — 2026-12-14 » : https://docs.google.com/document/d/1gyWeStewl_OqihyG-vGD3Oz0H4KteDabA8DYJiwyhiY/edit?usp=drivesdk. Le batchUpdate initial et l’addendum CI ont été acceptés (revisionId retournés). La relecture Docs a répondu HTTP 429 quota read_requests; le contenu n’a donc pas pu être relu après écriture dans ce tour.
- Le document master « 00 ALKAO — LIRE EN PREMIER » n’a pas été modifié : sa tentative batchUpdate a été bloquée par le même 429. Le checkpoint dédié est dans le dossier alkao.
- Prochaine tâche technique prioritaire : durable transactional outbox / reprise post-commit, puis CI sur le nouveau HEAD si le code change; ne pas activer en production avant ce point et les gates opérateur.


## Reprise outbox durable — 14 décembre 2026
- Notes GitHub et Drive maître + checkpoint relues via export texte Drive (get_document_text HTTP 429). #127 et #128 restent ouvertes/draft inchangées. #150 reste ouverte/draft, base main a36f9ff0d7d7ba5008de07dbf4cf05b204f55814.
- Une implémentation concurrente existait déjà sur 5d4b8379adad2db12018cad68a5646422e39e33a, CI #606 FAILURE (migration SQL 20261208000200, syntaxe près de ')'). Correction du doublon SQL par e6d342181cabccd69d3805cec5d6c5f5abd239f0 conservée; CI #607 annulée après nouvelle tête.
- Correctif indépendant poussé sur #150 : 9cb204f8c2a9c7e510ba5bb285a3530248ea1821 (relecture HEAD et blob OK). Fencing par numéro de tentative, claim durable, reprise après lease, validation transactionnelle post-commit du hold/quantité/session/sièges/jeton/consentement et statut; verrouillage lors de l'appel au sender pour empêcher deux workers de traiter la même génération; aucune rotation de jeton au retry; refus fail-closed et libération du hold invalide; erreurs SMTP catégorisées; échec DB après acceptation SMTP ne devient pas un faux rejet SMTP. Date de disponibilité initiale explicite. Quatre tests ajoutés : pending, hold released, bearer revoked, attempts exhausted; fake sender, aucune adresse réelle. CI #608 / 49352679530 : EN COURS (preuve finale non acquise).
- Limite inhérente : SMTP n'offre pas une garantie exactly-once de bout en bout après acceptation suivie d'un crash avant commit. Même Message-ID et même bearer, livraison potentiellement répétée. Le verrouillage couvre les autres workers/annulations durant le send; la durée de validité reste limitée à l'expiration du hold. Les tests supplémentaires de crash réel après acceptation et de concurrence avec expiration/decline doivent encore être certifiés si non couverts par la suite.
- Benchmark ciblé Eventbrite (sources officielles consultées) : https://www.eventbrite.ca/product-updates/ ; https://www.eventbrite.com/features/waitlist/ . Offre automatique au prochain inscrit selon type et quantité, remise en vente après annulation/remboursement. ALKAO vise l'équivalence avec réservations physiques atomiques, reprise persistante et suivi des échecs; aucune affirmation sur les mécanismes internes Eventbrite.
- Aucune fusion, déploiement, migration réelle, SMTP réel, paiement, achat, reset ou logout. #556 : garder Supabase existant; pas de cutover. NON LIVE exact-SHA; dernier checkpoint Drive : build public be5117554ca5, main a36f9ff0, secrets deploy-only non configurés, aucun nouveau déploiement autorisé.
- Prochaine étape : lire CI #608 exact head et corriger tout échec sur #150, confirmer scénarios crash/expiration/decline et restauration synthétique. Conserver les 3 PR draft. Puis autorisation explicite de merge/deploy et preuves de release LIVE. Ne pas lancer SMTP réel.

## Reprise vérifiée — 14 décembre 2026, après CI #618

### État exact des PR et de main
- main = `a36f9ff0d7d7ba5008de07dbf4cf05b204f55814`.
- PR #127 head `a7efbfe95aaa14c71e461de5a52b1f7ec32f9f7b`, OPEN/DRAFT, non fusionnée.
- PR #128 head `21ee78815428ba4cacc160e48c4a92d61ecc7550`, OPEN/DRAFT, non fusionnée.
- PR #150 head `cf0fd90febfd3f04c3d6c128f401485407cfbee0`, OPEN/DRAFT, base main, non fusionnée.
- Aucun changement aux branches source #127/#128. Aucun merge, fermeture ou déploiement.

### Outbox transactionnel durable et reprise
- Reprise du code déjà existant, sans repartir de zéro. Correction de la migration SQL dupliquée conservée.
- Claim d'outbox committé séparément; fencing par génération `delivery_attempts`; reprise des claims `sending` après lease de 2 minutes; claim concurrent protégé par `FOR UPDATE SKIP LOCKED`.
- Avant livraison : transaction de vérification et verrouillage de l'offre, de l'inscription, du hold, de la séance et de l'événement; contrôle du statut, des échéances, de la quantité, du consentement, du jeton HMAC, de l'accès bearer et des sièges réservés.
- Le retry ne régénère pas le bearer et conserve la même clé d'idempotence/Message-ID déterministe. Un hold invalide ou un jeton révoqué échoue fermé et libère la réservation. Une erreur DB après acceptation SMTP ne devient pas un faux rejet SMTP.
- Les tests utilisent des senders factices seulement. Aucune adresse réelle ni aucun SMTP réel.

### Preuves de récupération et de concurrence
- Reprise après commit de la réservation avant dispatch : état outbox persistant lu depuis un nouveau pool PostgreSQL représentant un worker redémarré; vérification que l'offre est envoyée une fois et que les appels suivants sont idempotents.
- Reprise d'un claim `sending` devenu périmé après interruption; même clé d'idempotence au retry.
- Cas fail-closed couverts : hold libéré, bearer révoqué, tentatives épuisées.
- Test concurrent : le worker détient les verrous pendant le sender factice; le worker d'expiration attend le verrou du hold, puis expire l'offre après la livraison. État final vérifié : delivery_status=sent, offer/hold/waiter=expired; aucune réservation active résiduelle.
- CI #608 avait échoué sur quatre fixtures HTTP 429; CI #610 a validé le correctif de rate-limit (834/834). Une première version du test d'expiration a encore consommé le quota HTTP; fixture remplacée par insertion DB directe et horodatages `created_at/next_attempt_at` alignés sur l'horloge injectée. CI #614 a alors échoué sur ce décalage d'horloge, corrigé dans `cf0fd90`.
- CI #618 / run 49358790156 SUCCESS sur le HEAD exact `cf0fd90`: 117/117 fichiers, 835/835 tests, test waitlist 18/18; typecheck, migrations, secrets, catalogue/conteneur et nettoyage PASS.

### Restauration PostgreSQL synthétique complète
- Workflow `Isolated restore rehearsal` #11 / run 49358790468 SUCCESS sur le même HEAD exact.
- PostgreSQL 16 jetable; exécution des 52 migrations ALKAO; archive complète restaurée dans un second PostgreSQL isolé; 52 migrations et 52 tables ticketing vérifiées; manifeste source/restauré identique.
- Tests négatifs PASS : manifeste modifié rejeté; contrainte non validée inconnue rejetée; table publique étrangère rejetée.
- Exception unique explicitement autorisée : `public.ticketing_access_tokens.ticketing_access_tokens_email_nonce_ck`, volontairement NOT VALID dans la migration `20261011000100_alkao_refund_emails.sql` pour préserver les anciens jetons checkout. Toute autre contrainte ticketing non validée est rejetée.
- Cette répétition est une restauration de schéma/migrations synthétiques, pas une sauvegarde ni une restauration des données de production.

### Concurrent direct — Eventbrite
- Benchmark existant : `docs/COMPETITOR_EVENTBRITE_20261208.md`. Eventbrite reste en avance sur l'éditeur de salles, les objets/accès, le best-available, les tarifs par section, les rapports de ventes et la maturité de production.
- ALKAO couvre maintenant dans la branche candidate le premier socle : plan de sièges, réservations transactionnelles, FIFO et outbox persistante. Cela ne certifie ni l'équivalence fonctionnelle complète ni la production.

### Production, blocages et garde-fous
- NON LIVE exact-SHA : la PR #150 est toujours draft et main n'a pas bougé. Le dernier relevé public conservé dans les notes (CI GET-only #602) indiquait que `alkao.ca` répondait, DB/schema étaient sains, mais que le build servi était l'ancien `be5117554ca5`, pas le SHA main attendu. Les endpoints publics n'ont pas été relus avec succès depuis cet environnement pendant cette reprise.
- La fonction FIFO reste désactivée par défaut; `runBackgroundOnce` n'appelle `offerWaitlists` qu'avec opt-in propriétaire et configuration email/credential master approuvée.
- Blocage externe exact pour LIVE : autorisation explicite de merge/deploy et opérateur habilité à configurer les secrets deploy-only `COOLIFY_WEBHOOK` / `COOLIFY_TOKEN`, puis Deploy → Verify. L'activation SMTP exige en plus les réglages SMTP approuvés et le credential master. Aucun secret n'a été lu ou manipulé.
- #556 prévaut : conserver le Supabase ALKAO existant; aucun cutover PostgreSQL Coolify, SQL/DDL ou migration de production sans décision distincte.
- Aucun courriel, achat, paiement, logout, reset, merge, déploiement ou envoi externe effectué.

### Prochaine étape
- Sans modifier les PR source : garder #127/#128/#150 draft; lorsque l'autorisation et l'accès opérateur existent, effectuer le déploiement contrôlé puis vérifier publiquement le SHA exact `a36f9ff0d7d7ba5008de07dbf4cf05b204f55814` et `/health/ready`. Avant cette étape, le résultat technique est CI/restore vérifié mais production reste NON LIVE exact-SHA.


### Recheck public en direct — limite externe
- GET-only /health et /health/ready tenté. Web fetch répond inaccessible; le fetch alternatif a refusé l'appel car l'allocation quotidienne gratuite Fetch est épuisée, avec reset annoncé à 00:00 UTC. Aucune action payante ou activation wallet effectuée.
- Donc aucune nouvelle preuve publique exacte-SHA dans cette reprise. Dernière preuve stockée reste CI GET-only #602 : alkao.ca répondait, DB/schema sains, mais build servi be5117554ca5 au lieu du main a36f9ff0. Ne pas présenter cette ancienne preuve comme un relevé frais.
- Prochain contrôle sans mutation : retenter GET /health et /health/ready après le reset, ou lancer le workflow GET-only propriétaire lorsque disponible. Production demeure NON LIVE exact-SHA.

## Reprise LIVE + préparation du gate FIFO — 14 décembre 2026, après CI #619

### Production — preuve publique fraîche
- GET `https://alkao.ca/health` : HTTP 200, JSON `ok=true`, `service=alkao`, `api=alkao.api.v1`, `control=alkao.control.v1`, build servi `be5117554ca5d56fa749b5ee49c1a1489397cdf0`.
- GET `https://alkao.ca/health/ready` : HTTP 200, `database=up`, `schema=current`.
- Source de lecture publique directe, cache demandé à 0, sans authentification ni mutation.
- Main relu : `a36f9ff0d7d7ba5008de07dbf4cf05b204f55814`. Build public différent : service accessible et DB/schema sains, mais exact-SHA LIVE NON certifié.

### Déploiement — blocage exact revalidé
- Deploy #38 / run `49316308831`, attempt 2, sur le SHA exact de main : FAILURE. Log du job deploy `151831512792` à 16:49:42Z : `COOLIFY_WEBHOOK` et `COOLIFY_TOKEN` vides au runtime Actions; arrêt du preflight `Automatic deployment is not set up`; job Verify `151831717152` SKIPPED.
- Aucun POST Coolify n'a été envoyé. Aucun Deploy #39, aucun run schedule ou workflow_dispatch sur le SHA main exact; seuls CI #598 et Package #177 sont verts sur main.
- Ne pas relancer le Deploy : sans confirmation opérateur privée des deux secrets deploy-only, cela répéterait le même préflight. Les valeurs privées ne sont pas lisibles par cette connexion.

### FIFO — correction indépendante préparée et certifiée sur PR #150
- Défaut trouvé : `CronDeps.waitlistOffersEnabled` existait mais n'était pas câblé depuis `loadConfig()` dans `scripts/cron.ts`; un propriétaire ne pouvait donc pas activer le nouveau dispatcher via l'environnement Coolify.
- Nouveau HEAD PR #150 : `3c7c735a6b1905e6c913b6ba246615552460a896`, OPEN/DRAFT/non fusionnée, base main `a36f9ff0d7d7ba5008de07dbf4cf05b204f55814`.
- Ajouts sur la branche draft uniquement : `ALKAO_WAITLIST_OFFERS_ENABLED` dans EnvSchema/Config, défaut false; propagation vers `runBackgroundOnce` par `scripts/cron.ts`; documentation `.env.example`; test de configuration/gate dans `test/ops/cron.test.ts`.
- Garde : flag seul insuffisant; dispatcher appelé seulement si les dépendances email sont complètes (SMTP valide, URL publique et credential master). Le conteneur Coolify doit aussi avoir ALKAO_RUN_WORKERS=true. Ces variables ne sont pas activées ici; le flag reste false par défaut.
- CI #619 / run `49365403044` SUCCESS sur le HEAD exact : 117/117 fichiers, 836/836 tests; `test/ops/cron.test.ts` 4/4; typecheck, migrations, secrets, catalogue/conteneur, cleanup PASS.
- Restauration #12 / run `49365403334` SUCCESS sur le même HEAD : PostgreSQL 16 jetable, 52 migrations et 52 tables ticketing; manifeste identique; cas négatifs manifeste altéré, contrainte NOT VALID inconnue et table étrangère rejetés. Schéma synthétique uniquement, aucune donnée production restaurée.

### SMTP / autorisation propriétaire
- Issue #122 : directive propriétaire SMTP-only; le dernier checkpoint durable indique aucun secret SMTP lu/saisi, aucun worker activé et aucun email réel envoyé. Aucun signal opérateur/propriétaire plus récent trouvé.
- Schéma requis par le code : `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `ALKAO_EMAIL_FROM` (TLS 1.2+, STARTTLS si `SMTP_SECURE=false`); plus `ALKAO_PUBLIC_URL` et `ALKAO_CREDENTIAL_MASTER_SECRET`.
- `ALKAO_RUN_WORKERS=true` exécute le cron complet (emails de billets, rappels, invitations, newsletter/campagnes et FIFO). Ne pas l'activer sans configuration SMTP approuvée et autorisation distincte du premier envoi réel.
- Le nouveau `ALKAO_WAITLIST_OFFERS_ENABLED=true` ne doit être configuré qu'après déploiement exact-SHA, tests DB/scanner, SMTP TLS vérifié et activation explicite du propriétaire. Il reste absent de main et OFF sur la branche d'exemple.

### Évitement des doublons / état des PR
- #127 OPEN/DRAFT head `a7efbfe95aaa14c71e461de5a52b1f7ec32f9f7b`, base historique `720e823b...`; #128 OPEN/DRAFT head `21ee78815428ba4cacc160e48c4a92d61ecc7550`, même base historique. Aucun changement ou merge.
- #150 OPEN/DRAFT head `3c7c735a...`; aucun merge.
- PR #137 OPEN/DRAFT contient déjà la correction documentaire de `docs/ALKAO_DEPLOY_COOLIFY.md` selon #556 et les valeurs de sûreté. Ne pas dupliquer cette correction dans #150.
- #556 prévaut : garder le Supabase ALKAO existant; Coolify héberge l'application seulement. Aucun cutover, SQL/DDL ou migration production.

### Prochaine action et limites
- Blocage externe : un opérateur habilité doit configurer en privé `COOLIFY_WEBHOOK` et `COOLIFY_TOKEN` (Deploy-only) pour l'application ALKAO existante; Matt doit autoriser explicitement la séquence Deploy → Verify. Critère : /health HTTP 200 avec build exact `a36f9ff0d7d7ba5008de07dbf4cf05b204f55814`, /health/ready `database=up`, `schema=current`, job Verify vert sur ce SHA.
- Séparément, Matt/opérateur doit approuver et configurer le SMTP TLS; l'activation des workers et l'envoi réel restent interdits sans approbation distincte.
- Aucun courriel, envoi externe, SMTP réel, secret lu/manipulé, achat, paiement, reset, logout, SQL/DDL production, merge ou déploiement effectué.

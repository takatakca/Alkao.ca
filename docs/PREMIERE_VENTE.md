# Première vente réelle sur ALKAO : la liste, dans l'ordre (5 décembre 2026, mise à jour le 6)

> **6 décembre — directives du propriétaire** (note Drive « 00 — ALKAO — LIRE EN PREMIER », relayée dans l'issue #119) : base **PostgreSQL auto-hébergée sur Coolify**, courriel par **SMTP seulement** (plus de Resend), aucun achat, aucune modification des clés Stripe par un agent. Les étapes 5 et 8 ci-dessous suivent ces directives.

Cette liste remplace `CE_SOIR_HAVANA.md`, écrite pour l'Halloween du 31 octobre, qui est passée. Elle mène de l'état actuel à une vraie vente Havana, payée en direct, scannée aux portes et remboursable. Chaque étape a sa preuve. Les étapes **Matt** demandent ses comptes (Coolify, Stripe, serveur SMTP, GitHub, /ops) ou une décision d'affaires. Toutes les autres sont faites par l'agent.

## Où on en est (vérifié le 5 décembre, en lecture seule)

| Quoi | État | Preuve |
|---|---|---|
| Code | `main` = `750b449` (Run 112). CI `qa` verte. | GitHub Actions, CI du 13 novembre |
| Tests | 752 tests verts sur `main`, refaits le 5 décembre sur une base jetable | `npm run qa` |
| Version en ligne | `750b449` servie jusqu'au 1er décembre | workflow Live du 1er décembre, 05 h 53 UTC |
| Base de production | 48 migrations sur 48 appliquées (13 novembre, 11 h 50 UTC) | `alkao_meta.schema_migrations` |
| **alkao.ca** | **503 depuis le 1er décembre, 16 h 33 UTC.** Depuis le soir du 5 décembre : conteneur Run 113 en service (build `5f3481d`), page de maintenance, `/health/ready` = `database: down`, `reason: auth_failed` | Live en échec depuis le 2 décembre ; journaux Supabase ; relevé externe, issue #119 |
| Migrations | 48 appliquées sur 49 : `20261205000100_alkao_voucher_snapshot.sql` (PR #118) attend. Elle passera au démarrage, une fois le mot de passe corrigé | `alkao_meta.schema_migrations`, issue #119 |
| Havana dans ALKAO | Client « Promo Havana / Havana Resort » actif, commission 3 %, marque Havana Resort active, billetterie active, 1 propriétaire | tables `ticketing_clients`, `_brands`, `_entitlements`, `_memberships` |
| Apparence et politique | Logo, couleur, courriel, politique de remboursement et site de retour (`www.promohavana.ca`) enregistrés. **« Afficher sur ALKAO » décoché.** | `ticketing_brand_settings` |
| Événements | Seulement « Halloween Havana 2026 », en brouillon, dates passées. **Aucun événement à venir.** | `ticketing_events`, `_sessions` |
| Paiements | **Aucun compte Stripe branché pour Havana.** Aucune commande, aucun billet. | `ticketing_payment_accounts` = 0 |

### Pourquoi alkao.ca est en panne

Depuis le 13 novembre, FLEXS (flexs.ca) vit dans le même projet Supabase qu'ALKAO (`ysghtkallwuoodwqgkjm`). Le 1er décembre, son déploiement demandait le mot de passe de la base. Supabase ne montre pas un mot de passe existant : il a été réinitialisé. ALKAO a gardé l'ancien dans `DATABASE_URL`.

- Le pooler Supabase refuse ALKAO depuis 16 h 33 UTC : environ 3 500 refus « password authentication failed » par jour.
- Le contrôle de santé du conteneur demandait la base. Coolify a donc retiré le conteneur, et alkao.ca a répondu un 503 nu.
- Le Run 113 a changé ce comportement : depuis le 5 décembre au soir, alkao.ca montre la page de maintenance et nomme la cause (voir plus bas).

## La liste

| # | Qui | Quoi | Preuve que c'est fait |
|---|---|---|---|
| 1 | Agent | Run 113 : une panne de base se voit et se nomme. **Fait** (PR de ce document). | CI `qa` verte |
| 2 | **Matt** | Remettre alkao.ca en ligne : nouveau mot de passe dans `DATABASE_URL`, chemin du contrôle de santé, Redeploy. | Live vert, `/health` montre le SHA de `main` |
| 3 | **Matt** | Secrets GitHub `COOLIFY_WEBHOOK` et `COOLIFY_TOKEN` : chaque fusion verte se déploie seule. | Actions → Deploy vert |
| 4 | **Matt** | Clé Stripe live et webhook Connect de la plateforme TAKATAK. | `check:golive` : « Stripe en mode live », webhook vu |
| 5 | **Matt** (code fait, Run 114) | Courriel par SMTP (issue #122) : donner le serveur SMTP dans Coolify. | `check:golive` : « Courriels par SMTP », puis courriel reçu à l'étape 9 |
| 6 | **Matt** | Brancher le Stripe de Havana dans /ops → Paiements. | `charges_enabled` vrai (l'agent le lit) |
| 7 | **Comptable, Matt** | Valider TPS/TVQ telles qu'ALKAO les applique ; trancher la commission de Havana, 0 % demandée ou 3 % en base (issue #121). | Accord écrit |
| 8 | **Agent, puis Matt** | Sortir ALKAO de la base partagée avec FLEXS, vers un PostgreSQL sur Coolify (issue #123, PR #124). | `/health/ready` sur la nouvelle base, `schema: current` |
| 9 | **Matt + agent** | Test d'acceptation en direct à 1 $ : 4 billets, scans, double scan refusé, remboursement, annulation. | Contrôle de l'agent dans la base et Stripe |
| 10 | **Matt + personnel** | Essai aux portes sur de vrais téléphones, avec et sans réseau. | Compteur de la porte, aucun écart non expliqué |
| 11 | **Matt** | Créer et publier le prochain événement Havana, cocher « Afficher sur ALKAO ». | Il apparaît sur alkao.ca |
| 12 | Agent | Vérification finale en ligne et rapport. | Live vert, première commande réelle vue |

Les étapes 2 à 6 sont des réglages : aucune ne demande de code. Faites-les dans l'ordre, l'agent vérifie après chacune.

## Étape 2 — Remettre alkao.ca en ligne (Matt, 5 minutes, Coolify)

1. Coolify → application ALKAO (application16) → **Environment Variables** → `DATABASE_URL`.
2. Remplacer le mot de passe, entre `postgres.ysghtkallwuoodwqgkjm:` et `@`, par le mot de passe actuel de la base. C'est celui collé le 1er décembre dans le secret GitHub `SUPABASE_DB_PASSWORD` de FLEXS.
   - S'il contient `@`, `:`, `/`, `#`, `?` ou `%`, il doit être encodé pour une adresse (`@` devient `%40`).
   - Si personne ne l'a plus : Supabase → projet ALKAO → Database → **Reset database password**, puis mettre le nouveau à **deux** endroits, `DATABASE_URL` d'ALKAO dans Coolify et `SUPABASE_DB_PASSWORD` de FLEXS dans GitHub.
3. Coolify → ALKAO → **Health check** : chemin `/health/container` au lieu de `/health/ready`. Si le contrôle de santé de Coolify est désactivé, rien à faire : l'image utilise déjà `/health/container`.
4. **Redeploy**, sur `main`.
5. Dire à l'agent que c'est fait. Il relance le workflow Live et vérifie `/health` (SHA), `/health/ready` (`"database":"up"`, `"schema":"current"`) et la page d'accueil.

**Si `/health/ready` dit encore `unreachable` après la correction :** Supabase bannit pendant un temps les adresses qui ont raté trop de connexions. Supabase → projet ALKAO → Database → **Network bans** : retirer l'adresse du serveur Coolify. Depuis le Run 113b, ALKAO ne retente plus la connexion pendant 30 secondes après un mot de passe refusé, pour éviter ce bannissement.

**Pour que ça ne se reproduise pas :** tant que FLEXS partage le projet, toute réinitialisation du mot de passe de la base doit être reportée dans `DATABASE_URL` d'ALKAO le jour même. L'étape 8 règle la cause.

## Étape 3 — Déploiement automatique (Matt, 10 minutes)

Suivre `docs/ALKAO_DEPLOY_COOLIFY.md`, section « Automatic deployment » :
- dans Coolify, un jeton API limité au déploiement et l'adresse du webhook de déploiement d'ALKAO ;
- dans GitHub → Alkao.ca → Settings → Secrets → Actions : `COOLIFY_WEBHOOK` et `COOLIFY_TOKEN` ;
- couper l'Auto Deploy de Coolify, pour qu'un seul chemin déploie.

Preuve : Actions → **Deploy** → Run workflow, puis **Verify deployment** vert.

## Étape 4 — Stripe live (Matt, 15 minutes)

Le compte Stripe de la plateforme est celui de **GROUPE TAKATAK**, avec Connect activé. ALKAO encaisse en **charges directes** sur le compte de Havana et prélève la commission de 3 % comme frais de plateforme.

1. Stripe (mode live) → Développeurs → Clés API : copier la clé secrète `sk_live_…` dans Coolify → ALKAO → `STRIPE_SECRET_KEY`.
2. Stripe → Développeurs → Webhooks → **Ajouter une destination** → **Événements des comptes connectés**, adresse `https://alkao.ca/v1/webhooks/stripe`, avec ces événements :
   `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `account.updated`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`, `charge.dispute.funds_withdrawn`, `charge.dispute.funds_reinstated`.
3. Copier son secret `whsec_…` dans `STRIPE_WEBHOOK_SECRET`.
4. Vérifier `ALKAO_STRIPE_ONBOARDING_REFRESH_URL` et `ALKAO_STRIPE_ONBOARDING_RETURN_URL` = `https://alkao.ca/ops`.
5. Redeploy. Le bandeau « mode test » disparaît de la boutique et de /ops.

## Étape 5 — Courriels par SMTP (Matt, 10 minutes ; code fait au Run 114)

Directive du 6 décembre : SMTP seulement. **Fait par l'agent (Run 114) :** ALKAO envoie par SMTP, TLS obligatoire. Resend, son webhook et ses réglages sont retirés. Aucun courriel réel n'a été envoyé pendant le développement : les tests parlent à un serveur SMTP local.

**Matt, dans Coolify → ALKAO → Environment Variables :**
1. `SMTP_HOST`, `SMTP_PORT` (587 avec STARTTLS, ou 465 avec `SMTP_SECURE=true`), `SMTP_USER`, `SMTP_PASSWORD` : ceux du serveur d'envoi choisi (celui du domaine, ou un service SMTP).
2. `ALKAO_EMAIL_FROM` : une adresse d'un domaine dont les enregistrements SPF, DKIM et DMARC autorisent ce serveur (par exemple `billets@promohavana.ca`).
3. Supprimer `RESEND_API_KEY` et `RESEND_WEBHOOK_SECRET` s'ils existent (`check:golive` les signale).
4. Redeploy.

Preuve : `npm run check:golive` affiche « Courriels par SMTP : …, STARTTLS obligatoire », puis le courriel de billets arrive à l'étape 9.

Sans courriel, l'acheteur garde ses billets sur la page « mes billets » : un courriel raté n'annule jamais un billet. Les rebonds ne sont plus retirés automatiquement tant qu'aucun lecteur des avis de non-remise SMTP n'existe : pour les campagnes, retirer à la main une adresse qui rebondit (/ops → Clients → « Désabonner des courriels »).

## Étape 6 — Le Stripe de Havana (Matt, 10 minutes)

1. `https://alkao.ca/ops`, connexion avec le compte TAKATAK de Matt.
2. Havana Resort → **Paiements** → **Connecter Stripe**. Terminer l'inscription de l'entreprise chez Stripe : coordonnées, représentant, compte bancaire.
3. Revenir dans /ops : Paiements doit dire que les paiements et les virements sont actifs.

Preuve lue par l'agent : une ligne dans `ticketing_payment_accounts` avec `charges_enabled` et `payouts_enabled` à vrai.

## Étape 7 — TPS et TVQ (comptable de Havana)

Ce qu'ALKAO fait aujourd'hui, à faire valider :
- les prix affichés sont **avant taxes** (« à partir de 12 $ + taxes ») ;
- TPS 5 % et TVQ 9,975 %, chacune calculée sur le prix avant taxes et arrondie au cent séparément ;
- les rabais (coupons, préventes) s'appliquent avant les taxes ;
- les courriels de billets montrent le sous-total, chaque taxe et le total, mais **pas les numéros d'inscription de TPS et de TVQ de Havana**. Le comptable dit s'ils doivent y figurer ; si oui, l'agent les ajoute.

**Commission (Matt, issue #121) :** la base dit 3 % pour Havana, une note demande 0 %. Une marque interne de GROUPE TAKATAK peut être à 0 % ; il faut l'écrire, puis l'envoyer par le contrat de contrôle signé.

## Étape 8 — Sortir ALKAO de la base partagée avec FLEXS (agent, puis Matt)

FLEXS et ALKAO partagent une base, un mot de passe et une clé de service. Conséquences :
- **Panne :** une opération sur FLEXS peut couper ALKAO, comme le 1er décembre.
- **Données :** les fonctions FLEXS détiennent la clé de service du projet. Elles pourraient lire les acheteurs et les commandes de Havana dès la première vente (Loi 25 : accès limité à ceux qui en ont besoin).
- **Charge :** l'annuaire FLEXS (environ 158 000 entreprises) tourne sur la même machine.

Directive du 6 décembre : **PostgreSQL auto-hébergé sur Coolify**, sans achat. ALKAO s'y prête déjà : `npm run db:migrate` crée sur un PostgreSQL ordinaire les rôles et `auth.uid()` dont ses règles RLS ont besoin (`supabase/bootstrap/plain_postgres.sql`, Run 62), sans droit par défaut.
1. **Agent (issue #123, PR #124) :** la procédure de sauvegarde et de restauration vérifiée, et la copie de la configuration de Havana (client, marque, apparence, politique). Les droits arrivent par le contrat de contrôle signé. Rien n'est vendu aujourd'hui : il n'y a aucune commande à déplacer.
2. **Matt, dans Coolify :** une base PostgreSQL 16 dans le même projet, sans port public, puis son adresse interne dans `DATABASE_URL` d'ALKAO, et Redeploy. ALKAO y applique ses migrations au démarrage.
3. **Agent :** vérifier `/health/ready` (`schema: current`) et que FLEXS n'a plus aucun accès aux données d'ALKAO.

Faire cette étape **avant** le test de l'étape 9 : sinon le test écrit ses données dans la base qu'on quitte.

## Étape 9 — Test d'acceptation en direct à 1 $ (Matt + agent, 30 minutes)

Un vrai paiement, sur une séance de test qu'on annule à la fin. Coût net : environ 0 $ (tout est remboursé, commission comprise).

**Préparer (Matt, dans /ops) :**
1. Événements → **Nouvel événement** : « Mise en service ALKAO (test interne) », lieu Havana, catégorie au choix.
2. Une séance le jour du test, qui couvre l'heure de l'essai, capacité **10**.
3. Un type de billet « Billet test », admission, **1,00 $**, un seul passage (par défaut).
4. Publier l'événement et la séance. **Ne pas** cocher « Afficher sur ALKAO ».

**Acheter (Matt, sur son téléphone, avec sa carte) :**
5. Ouvrir la boutique de Havana, `https://alkao.ca/acheter/2e338942-75d6-4eff-9073-3cbde9260ef0/8556a9e4-7ec9-4c99-aaba-6781a3e936af`, choisir le test, acheter **4 billets** : 4,00 $ + TPS 0,20 $ + TVQ 0,40 $ = **4,60 $**.
6. Vérifier : la page « mes billets » montre 4 codes QR, et le courriel arrive avec les 4 codes.

**Scanner (voir l'étape 10 pour les téléphones) :**
7. Téléphone A, porte A, en ligne : billet 1 → **vert**.
8. Téléphone B, porte B, en ligne : billet 1 → **rouge, déjà utilisé**, avec l'heure du premier passage.
9. Téléphone B : billet 2 → **vert**.
10. /ops → Commandes → la commande → cocher le **billet 3** seulement, montant **1,15** (1 $ + taxes), **Rembourser**. Le billet coché est annulé avec le remboursement.
11. Téléphone A : billet 3 → **rouge, remboursé**.
12. Téléphone C, liste préparée hors ligne, en mode avion : billet 4 → **vert (hors ligne)**, puis le même billet 4 → **rouge**. Remettre le réseau : la synchronisation envoie le passage.
13. Téléphone A, en ligne : billet 4 → **rouge, déjà utilisé**.
14. Compteur de la porte dans /ops : **3 entrées**.

**Fermer :**
15. /ops → la séance de test → **Annuler la séance**. ALKAO rembourse le reste de la commande en entier, commission comprise, et envoie le courriel « Séance annulée ».

**Ce que l'agent vérifie, en lecture seule, et rapporte :**
- 1 commande, 4 billets, montants en cents : 400 + 20 + 40 = 460 ;
- un seul traitement par événement Stripe, même si Stripe renvoie le webhook ;
- les scans : 3 acceptés, les refus « déjà utilisé » et « remboursé », la synchronisation hors ligne ;
- les remboursements : billet 3, puis le reste à l'annulation, et la commission rendue en proportion ;
- le journal d'audit de chaque geste du personnel ;
- aucune donnée personnelle dans les codes QR ;
- dans Stripe : les remboursements et les frais de plateforme rendus.

## Étape 10 — Les portes, sur de vrais téléphones (Matt + personnel, pendant l'étape 9)

- **Trois téléphones** : au moins un iPhone (Safari) et un Android (Chrome).
- Chacun ouvre `https://alkao.ca/ops` → **Scanner**, avec un compte qui a accès à Havana. Pour le test, le compte de Matt suffit sur les trois. Pour le vrai soir, le personnel des portes reçoit un rôle « staff » dans TAKATAK, envoyé à ALKAO par le contrat de contrôle.
- Noms de porte distincts : « Porte A », « Porte B », « Porte C ».
- Le téléphone C prépare sa liste hors ligne **avec du réseau**, puis passe en mode avion. La liste vaut 10 minutes (`docs/ALKAO_SCANNER_V1.md`) : la préparer juste avant le scan.
- **À savoir pour Havana :** passé ces 10 minutes sans aucun réseau, le scanner refuse tout (« liste expirée ») plutôt que de laisser passer un billet peut-être remboursé. Un réseau qui va et vient suffit : la liste se renouvelle à chaque retour du réseau. Une porte **sans aucun réseau toute la soirée** ne fonctionnerait pas. Avant le vrai soir, vérifier le Wi-Fi ou le cellulaire à chaque porte. Si une porte n'en a pas, c'est une décision : allonger la durée de la liste pour cet événement (moins de protection contre un billet remboursé pendant la soirée), ou y mettre un point d'accès.
- Son et vibration : un bip quand ça passe, deux quand c'est refusé.

Ce qu'on accepte : tout ce qui est écrit à l'étape 9, sur les trois téléphones, et aucun écart non expliqué dans le rapport hors ligne.

Limite connue, écrite depuis le début : deux téléphones **tous deux hors ligne** peuvent laisser passer le même billet une fois chacun. Le rapport de synchronisation le montre ensuite. Le soir venu, gardez le hors-ligne pour une porte sans réseau, pas pour toutes.

## Étape 11 — La vraie vente (Matt)

1. /ops → **Nouvel événement** pour le prochain événement de Havana : dates, prix, capacité, photo, fiche. Ou envoyer ces informations à l'agent, qui prépare un fichier pour `npm run events:import`.
2. Publier l'événement et ses séances.
3. Apparence → ALKAO → cocher **Afficher mes événements sur ALKAO**.
4. promohavana.ca : ses boutons d'achat passent à ALKAO dès qu'ALKAO a des dates en vente, si `ALKAO_URL`, `ALKAO_CLIENT_ID` et `ALKAO_BRAND_ID` sont réglés sur l'application Promo Havana dans Coolify. L'agent vérifie le site après la publication.

## Étape 12 — Vérification finale (agent)

- Live vert et `/health` au SHA de `main` ;
- l'événement listé sur alkao.ca et sa boutique qui vend ;
- la première commande réelle : payée, billets émis, courriel parti ;
- le rapport à Matt, avec les preuves.

## Ce que le Run 113 change (et le 113b, après relecture indépendante)

**Run 113b, 6 décembre.** Une relecture indépendante du Run 113 a trouvé trois défauts, corrigés :
- **Un déploiement ne remplace plus un conteneur sain pendant que la base clignote.** `/health/container` reste rouge tant que ce processus n'a pas vu son schéma en place une fois. Avant, une nouvelle version dont une migration est cassée, démarrée pendant une seconde de panne, aurait passé le contrôle puis planté. Contrepartie : un conteneur qui démarre pendant une panne reste hors service jusqu'au retour de la base.
- **Rien ne tourne sur l'ancien schéma.** Tant que les migrations de démarrage attendent la base, toute route sauf `/health*` montre la page de maintenance, même si la base revient entre deux essais. Les tâches de fond démarrent seulement après les migrations.
- **Moins de connexions ratées.** Après un mot de passe refusé, une adresse introuvable ou un certificat refusé, le pool répond le même refus pendant 30 secondes sans réessayer. Les migrations retentent alors toutes les 60 secondes, au lieu de 15. Cela limite le risque d'un bannissement de l'adresse du serveur par Supabase.
- `/health/container` ne nomme plus la cause : seule `/health/ready` la donne.

**Run 113, 5 décembre :**

- **La cause est nommée.** `/health/ready` dit pourquoi la base est injoignable : `auth_failed`, `unreachable`, `timeout`, `dns`, `tls`, `unknown_tenant`, `too_many_connections` ou `no_database`. Il ne montre jamais un message, une adresse ou une valeur.
- **Le site ne disparaît plus.** Le contrôle de santé du conteneur passe à `/health/container`. Il reste vert quand la base est injoignable et rouge quand une migration de la version manque (Run 70 inchangé). Le site reste donc derrière le proxy : les acheteurs voient une page de maintenance bilingue (503, « Retry-After: 60 »), et l'API répond `service_unavailable` en 503, que Stripe réessaie.
- **Le conteneur ne s'arrête plus au démarrage.** Avec `ALKAO_MIGRATE_ON_START`, une base injoignable donne une ligne de journal claire (« ALKAO cannot reach its database (auth_failed: … DATABASE_URL …) »). Les migrations sont retentées toutes les 30 secondes. Une migration qui échoue sur une base joignable arrête encore le conteneur.
- **Une connexion perdue n'arrête plus le serveur.** Le pool de connexions journalise la perte d'une connexion inactive (redémarrage de la base) au lieu de planter. Une requête attend au plus 10 secondes une connexion.
- **Le Live et `check:golive` disent quoi faire.** Par exemple : « base injoignable (auth_failed) : la base refuse le mot de passe de DATABASE_URL… mettez le mot de passe actuel dans Coolify → ALKAO → DATABASE_URL, puis Redeploy ».

# Première vente réelle sur ALKAO : liste ordonnée et gates — état au 13 décembre 2026

> **Directives du propriétaire** : PostgreSQL auto-hébergé sur Coolify, SMTP seulement, aucun achat, aucun courriel réel sans autorisation, aucun RESET et aucune modification des clés Stripe par l'agent. La base Supabase actuelle est partagée avec FLEXS : ne jamais réinitialiser son mot de passe.

Cette liste remplace `CE_SOIR_HAVANA.md`, écrite pour l'Halloween du 31 octobre, qui est passée. Elle mène de l'état actuel à une vraie vente Havana, payée en direct, scannée aux portes et remboursable. Chaque étape a sa preuve. L'agent exécute les étapes non protégées; tout accès privé, secret, paiement, signature, décision d'affaires ou publication reste réservé à Matt/organisateur.

## Où on en est — snapshot en lecture seule, 13 décembre 2026

| Quoi | État réel | Preuve |
|---|---|---|
| Code | main = 19a3c70dd484b2c632d5a2e89c018ce8f995ca3e; CI #49083716717 SUCCESS; Package #49083716704 SUCCESS | GitHub Actions |
| Vérification restauration | PR #131 fusionnée; CI #49082850744 et rehearsal PostgreSQL 16 synthétique #49082850755 SUCCESS | GitHub Actions; aucune base réelle touchée |
| Version en ligne | Dernier Live #48988215194 réussi sur l'ancien SHA 720e823b35b15dee5749ec343c0d765a8719e9fd, le 12 décembre à 18:54 UTC. Le nouveau main n'est pas déployé/certifié. | Workflow Live; Deploy #49084011403 en échec |
| Déploiement | COOLIFY_WEBHOOK et COOLIFY_TOKEN vides; Deploy échoue avant l'appel Coolify. | Logs #49084011403 |
| Base source | Supabase ALKAO ysghtkallwuoodwqgkjm ACTIVE_HEALTHY, partagé avec FLEXS. | Connecteur Supabase, lecture seule |
| Migrations ALKAO | 48 appliquées; dernière 20261128000100_alkao_voucher_expiry.sql. Deux migrations du dépôt absentes : voucher snapshot et email delivery generation. | alkao_meta.schema_migrations + colonnes absentes |
| Havana | Client actif, Brand active, entitlement actif, 1 propriétaire actif; commission 3 % persistée. | Tables ticketing_* |
| Apparence / publication | show_on_alkao=false. | ticketing_brand_settings |
| Événements | Halloween 2026 en brouillon; deux séances passées; aucun événement futur. | ticketing_events, ticketing_sessions |
| Paiements | 0 compte Stripe, 0 commande, 0 billet. | ticketing_payment_accounts, ticketing_orders, ticketing_tickets |

### Pourquoi la première vente n'est pas prête

Le Client/Brand/entitlement Havana existent déjà; le problème n'est pas de les recréer. Le runtime ALKAO_OPERATIONAL_API_ENABLED est OFF par défaut dans src/config.ts et sa valeur Coolify actuelle n'est pas accessible ici. La Brand n'a pas opté pour l'affichage public, aucun compte Stripe n'est connecté, et le seul événement est passé/en brouillon.

La base de production reste sur le projet Supabase partagé avec FLEXS. La migration vers PostgreSQL Coolify n'est pas prouvée. Le PR #130 rapporte une base alkao-postgres créée le 8 décembre, mais cette ressource n'a pas été revalidée dans Coolify. Le PR #124 a ajouté le vérificateur de restauration; le PR #131 a testé celui-ci sur une base synthétique, pas sur la sauvegarde réelle.

**Interdiction absolue : ne pas réinitialiser le mot de passe Supabase** (projet partagé avec FLEXS), ne pas activer l'API globale, ne pas publier l'ancien événement, ne pas créer de paiement ou d'achat test sans autorisation de Matt.

## La liste

| # | Qui | Quoi | Preuve que c'est fait |
|---|---|---|---|
| 1 | Agent | Vérifier code, isolation tenant, restauration synthétique et CI. Fait pour la tranche #131. | CI #49083716717 + rehearsal #49082850755 verts |
| 2 | Matt | Configurer les secrets Coolify/GitHub de déploiement COOLIFY_WEBHOOK et COOLIFY_TOKEN; redeployer le SHA approuvé. | Deploy puis Verify verts sur le SHA exact |
| 3 | Matt | Configurer PostgreSQL Coolify et fournir les URL source/destination de façon privée; aucune réinitialisation Supabase. | /health/ready sur PostgreSQL Coolify, schema current, manifeste source égal |
| 4 | Matt | Fournir les paramètres SMTP TLS. | check:golive SMTP OK; courriel réel uniquement après autorisation |
| 5 | Matt | Configurer Stripe plateforme et connecter le compte marchand Havana. | charges_enabled et payouts_enabled vrais |
| 6 | Matt + comptable | Valider TPS/TVQ et trancher 0 % demandé vs 3 % en base. | Accord écrit |
| 7 | Matt / organisateur | Approuver le prochain événement 2027 : dates, prix, capacités, contenu; cocher ensuite Afficher sur ALKAO. | Événement futur publié et visible |
| 8 | Matt + personnel | Test d'acceptation et essai aux portes, seulement après autorisation explicite; aucun achat dans cette tranche. | Paiement, billets, courriels et scans vérifiés |
| 9 | Agent | Vérification finale exact-SHA, DB, boutique et rapport. | Live + première vente réelle vérifiée |

## Étape 2 — Base et déploiement Coolify (Matt; aucun RESET)

1. Dans Coolify, vérifier la ressource ALKAO existante et le service PostgreSQL privé alkao-postgres. Le PR #130 rapporte que la base a été créée le 8 décembre, mais son état n'a pas été revalidé le 13 décembre.
2. Le projet Supabase ysghtkallwuoodwqgkjm est partagé avec FLEXS. **Ne jamais cliquer sur Reset database password** et ne pas modifier le mot de passe source.
3. Matt fournit de façon privée SOURCE_DATABASE_URL (source Supabase actuelle) et DATABASE_URL (URL interne de alkao-postgres). Garder ALKAO_OPERATIONAL_API_ENABLED=false et ALKAO_RUN_WORKERS=false pendant la copie.
4. Avant toute copie : confirmer une sauvegarde exploitable, restaurer sur la cible vide, comparer le manifeste alkao_meta.schema_migrations et les tables/données attendues. Le script scripts/verify-postgres-restore.sh est disponible; le rehearsal PR #131 est synthétique et ne remplace pas cette restauration réelle.
5. Après validation seulement : lancer la copie documentée dans docs/ALKAO_SORTIE_SUPABASE.md, retirer SOURCE_DATABASE_URL, vérifier /health/ready (database up, schema current) et confirmer que l'application utilise PostgreSQL Coolify.
6. Si l'accès source manque, STOP et demander à Matt de fournir l'accès actuel. Aucun reset, aucune reconnexion FLEXS et aucun contournement.

## Étape 3 — Déploiement automatique (Matt)

Les secrets exacts COOLIFY_WEBHOOK et COOLIFY_TOKEN sont absents : le Deploy #49084011403 a échoué avant l'appel Coolify. Matt doit les saisir dans GitHub → Alkao.ca → Settings → Secrets → Actions, avec un webhook HTTPS limité à la ressource ALKAO et un jeton de permission Deploy uniquement. Ne jamais les lire, copier ou inscrire dans Git.

Après saisie : vérifier Deploy et Verify sur le SHA exact; ne pas considérer un HTTP 2xx seul comme preuve de mise en ligne.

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

## Étape 8 — Sortir ALKAO de la base partagée avec FLEXS (Matt + agent)

Le code de transfert et de vérification est présent sur main. PR #124 a fusionné le vérificateur de restauration; PR #131 a fusionné une répétition synthétique PostgreSQL 16, avec CI et rehearsal verts. **Aucune restauration réelle ni copie de production n'est attestée.**

État source relu le 13 décembre :
- alkao_meta.schema_migrations : 48 lignes, dernière 20261128000100_alkao_voucher_expiry.sql.
- 20261205000100_alkao_voucher_snapshot.sql : absente.
- 20261207000100_alkao_email_delivery_generation.sql : absente (delivery_generation absent).
- Les deux migrations doivent être appliquées sur la cible PostgreSQL après restauration vérifiée, pas sur la base partagée sans sauvegarde et décision de Matt.

Le PR #130 rapporte que alkao-postgres (PostgreSQL 16) a été créé dans Coolify le 8 décembre, privé et avec sauvegarde quotidienne locale; ce rapport n'a pas été revalidé. Matt fournit les URL source/destination et confirme la sauvegarde. **Aucun RESET du mot de passe partagé avec FLEXS.**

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

## Étape 11 — Le prochain événement (Matt / organisateur)

Halloween 2026 est passé : ne pas réimporter ni republier catalogs/havana-halloween-2026.json.

Matt/organisateur approuve les dates 2027, les prix, la capacité par séance, les photos et les conditions. Ensuite seulement :
1. Créer l'événement futur et ses séances dans /ops (ou préparer un import à partir des données approuvées).
2. Publier l'événement et les séances.
3. Apparence → ALKAO → cocher Afficher mes événements sur ALKAO.
4. Vérifier la boutique publique sur l'exact SHA et les mêmes prix/inventaires.
5. Configurer PromoHavana avec ALKAO_URL, ALKAO_CLIENT_ID et ALKAO_BRAND_ID uniquement après validation du flux ALKAO.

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

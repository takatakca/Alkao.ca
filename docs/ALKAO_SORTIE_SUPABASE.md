# ALKAO : remettre la base en ligne sur notre PostgreSQL (Coolify)

Ordre de Matt, 2026-12-08. Suit les issues #119 et #123. Jamais de MongoDB. Aucune suppression :
le projet Supabase reste tel quel (FLEXS y vit, et la connexion du personnel y reste).
Aucune valeur secrète dans ce dépôt, un clavardage ou un courriel : noms seulement.

## Reprise du 8 décembre 2026, 15 h à 15 h 25 (Montréal) — fait foi sur le tableau plus bas

**Le site répond encore 503.** Il reste deux collages au propriétaire (un agent ne saisit pas de mot de passe).

Fait et vérifié :
- PR #129 fusionnée (`d4987d0`) ; `CI` et `Package` verts sur ce commit. `Deploy` (GitHub) en échec.
- Base `alkao-postgres` (PostgreSQL 16) créée dans Coolify, ALKAO / production, sur vps1, accès privé, « Running ».
- Sauvegarde quotidienne (locale seulement, pas de S3) ; une sauvegarde manuelle réussie (base vide).
- `ALKAO_RUN_WORKERS=false` et `ALKAO_OPERATIONAL_API_ENABLED=false` pour la copie (avant : `true` les deux).
- `ALKAO_MIGRATE_ON_START` était déjà `true` ; le `HEALTHCHECK` du Dockerfile vise `/health/container`.
- Le déploiement automatique de `d4987d0` a échoué : image construite, `/health/container` en 503.
  Cause probable : `DATABASE_URL` vise encore l'ancienne base. Aucun redéploiement lancé depuis.

Reste au propriétaire (Coolify → `alkao-production` → Environment Variables, section Production) :
1. Créer `SOURCE_DATABASE_URL` (runtime seulement) : l'ancienne valeur de `DATABASE_URL` avec le mot de passe
   Supabase **actuel** (caractères spéciaux encodés en %). **Ne pas réinitialiser ce mot de passe** (FLEXS).
2. Remplacer `DATABASE_URL` par « Postgres URL (internal) » (`alkao-postgres` → General → Access).

Sans le mot de passe Supabase, le geste 2 seul remet le site en ligne sur une base vide, ventes fermées.

Ensuite (agent) : redéployer, vérifier `/health` et `/health/ready`, lancer la copie (répétition puis
`--apply`), retirer `SOURCE_DATABASE_URL`, remettre les deux réglages à `true`, redéployer, fermer #119.

À éclaircir : le projet Coolify ALKAO contient aussi un service Supabase auto-hébergé (« Running », vps2),
absent de ces notes ; non touché. L'application est sur vps1, alors que d'anciennes notes disent vps2.

## État vérifié le 8 décembre 2026 (vers 14 h, Montréal)

| Quoi | État | Preuve |
|---|---|---|
| alkao.ca, www, billets.promohavana.ca | **503 sur toutes les routes, `/health` compris** (page « Site not available » de l'hébergeur) | GET externes ; workflow Live de 18 h 46 UTC en échec |
| Tentatives de connexion refusées | dernière à **06 h 50 UTC** ; plus aucune ensuite | journaux supavisor |
| Cause probable | conteneur arrêté, ou redémarré sans base (Run 113b le garde alors « non sain »). **Non vérifié dans Coolify** | déduction |
| Données de production | 48 migrations sur 49 ; une trentaine de lignes (Havana : client, marque, réglages, événement) ; **0 commande, 0 billet, 0 paiement** | comptage en lecture seule |
| Liens avec FLEXS | aucune clé étrangère entre les tables `ticketing_*` et les autres | catalogue PostgreSQL |
| Répétition | PostgreSQL 16 neuf : démarrage du conteneur, `/health/ready` = `up` / `current` ; copie depuis une source à 48 migrations identique | essai local |

## Le chemin

| # | Qui | Étape | Preuve |
|---|---|---|---|
| 0 | Agent, **fait** | Outil de copie `scripts/transfer-data.ts`, testé | `test/ops/transfer-data.test.ts` |
| 0b | Matt | Fusionner la PR #129 (CI `qa` verte) : sans elle, l'outil n'est pas dans l'image. La fusion par l'agent a été refusée par le contrôle automatique | PR fusionnée |
| 1 | Matt | Coolify, projet ALKAO : **+ New → Database → PostgreSQL 16**, sans port public. Démarrer | base « Running » |
| 2 | Matt | Sur cette base : **Backups**, sauvegarde planifiée quotidienne (S3 si disponible), puis « Backup Now » | une sauvegarde réussie |
| 3 | Matt | Application ALKAO existante → **Environment Variables** : créer `SOURCE_DATABASE_URL` (runtime seulement) avec l'ancienne valeur de `DATABASE_URL` et le mot de passe Supabase **actuel** (caractères spéciaux encodés en %). Garder le montage `/app/certs/supabase-ca.crt` | variable enregistrée |
| 4 | Matt | Même écran : `DATABASE_URL` = URL **interne** de la nouvelle base ; `ALKAO_MIGRATE_ON_START=true` ; `ALKAO_RUN_WORKERS=false` et `ALKAO_OPERATIONAL_API_ENABLED=false` le temps de la copie. Ne pas toucher `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWKS_URL` ni les autres secrets | |
| 5 | Matt | Health check : chemin `/health/container`, port 8787. **Redeploy** de `main` | `/health/ready` : `database=up`, `schema=current` |
| 6 | Matt | Terminal de l'application : `node --import tsx scripts/transfer-data.ts` (répétition, n'écrit rien) | « identical. Rehearsal only » |
| 7 | Matt | `node --import tsx scripts/transfer-data.ts --apply` | « identical. COPIED. » |
| 8 | Matt | Retirer `SOURCE_DATABASE_URL`, remettre `ALKAO_RUN_WORKERS=true` (et `ALKAO_OPERATIONAL_API_ENABLED` à sa valeur d'avant), Redeploy | |
| 9 | Agent | Vérifier de l'extérieur : `/health` (SHA de `main`), `/health/ready`, accueil, Live vert ; comparer les comptes ; fermer #119 | |
| 10 | Matt puis agent | Nouvelle sauvegarde, puis essai de restauration isolé (PR #124, `scripts/verify-postgres-restore.sh`) | restauration réussie |

Facultatif, ensuite : secrets GitHub `COOLIFY_WEBHOOK` et `COOLIFY_TOKEN` (déploiement automatique,
[ALKAO_DEPLOY_COOLIFY.md](ALKAO_DEPLOY_COOLIFY.md)).

## Si le mot de passe Supabase actuel n'est pas sous la main

**Ne pas le réinitialiser sans coordination** : le déploiement de FLEXS utilise le secret GitHub
`SUPABASE_DB_PASSWORD` du même projet. Faire les étapes 1, 2, 4 et 5 : ALKAO revient en ligne sur une
base vide, ventes fermées. Les données restent intactes dans Supabase ; un agent peut les exporter en
lecture seule par le connecteur et les importer plus tard. Ne rien créer à la main dans `/ops` entre-temps :
la copie refuse une base qui contient déjà des lignes.

## Retour arrière

L'ancienne base n'est jamais modifiée. Remettre l'ancienne valeur dans `DATABASE_URL` et redéployer.
Une fois des ventes faites sur la nouvelle base, ne plus revenir en arrière sans recopier ces données.

## Sécurité de l'outil

Lecture seule sur la source (une seule photo cohérente), cible obligatoirement vide, aucune suppression,
tout ou rien, comparaison ligne à ligne, et seuls les noms de tables et les comptes sont affichés.
Le rôle de la cible doit être superutilisateur (c'est le cas du `postgres` créé par Coolify).

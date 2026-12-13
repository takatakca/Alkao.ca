# Havana Resort sur ALKAO — état courant au 13 décembre 2026

> Ce document remplace les anciennes notes Run 91/94. La liste canonique de mise en vente est `docs/PREMIERE_VENTE.md`; la migration de base est suivie dans `docs/ALKAO_SORTIE_SUPABASE.md` et l'activation de l'API dans `docs/ALKAO_GO_LIVE.md`. Ne pas réutiliser le catalogue Halloween 2026 : ses dates sont passées.

## Snapshot production en lecture seule

Base interrogée le 13 décembre 2026 dans le projet Supabase ALKAO `ysghtkallwuoodwqgkjm` (ACTIVE_HEALTHY). Aucune écriture n'a été faite.

| Contrôle | État vérifié |
|---|---|
| Client Promo Havana / Havana Resort | Actif, ID `2e338942-75d6-4eff-9073-3cbde9260ef0` |
| Brand Havana Resort | Active, ID `8556a9e4-7ec9-4c99-aaba-6781a3e936af` |
| Entitlement billetterie | Active |
| Membership propriétaire | 1 membership active, rôle owner |
| Commission persistée | 300 bps (3 %); issue #121 demande 0 %, décision non réconciliée |
| `show_on_alkao` | `false` |
| Événements | 1 : « Halloween Havana 2026 », brouillon |
| Séances | 2 brouillons, 24 et 31 octobre 2026, toutes deux passées |
| Compte Stripe Havana | 0 |
| Commandes / billets | 0 / 0 |

Le Client, la Brand et l'entitlement existent bien. **Ne pas recréer Havana** et ne pas interpréter les anciens documents « jamais créé » comme l'état actuel.

## Code et mise en production

- ALKAO `main` : `19a3c70dd484b2c632d5a2e89c018ce8f995ca3e` (PR #131 fusionnée).
- CI #49083716717 : SUCCESS; Package #49083716704 : SUCCESS.
- PR #131 ajoute la répétition synthétique PostgreSQL 16 : CI #49082850744 SUCCESS et Isolated restore rehearsal #49082850755 SUCCESS. Cela teste le vérificateur sur une base jetable; **ce n'est pas une restauration de la vraie base**.
- Deploy #49084011403 échoue avant l'appel Coolify. Logs exacts : `COOLIFY_WEBHOOK` et `COOLIFY_TOKEN` sont vides. Ces deux secrets restent réservés à Matt.
- Dernier Live réussi #48988215194 : ancien SHA `720e823b35b15dee5749ec343c0d765a8719e9fd`, le 12 décembre 2026 à 18:54 UTC. Le nouveau `main` n'est pas certifié LIVE.
- `ALKAO_OPERATIONAL_API_ENABLED` est désactivé par défaut dans `src/config.ts`. Sa valeur Coolify actuelle n'a pas été lue; ne pas l'activer avant les prérequis.

## Base et migrations

- La source reste le projet Supabase partagé avec FLEXS. Le projet est sain, mais le partage interdit toute réinitialisation non coordonnée.
- `alkao_meta.schema_migrations` : 48 migrations appliquées; dernière `20261128000100_alkao_voucher_expiry.sql`.
- Deux migrations de `main` ne sont pas présentes dans la base : `20261205000100_alkao_voucher_snapshot.sql` et `20261207000100_alkao_email_delivery_generation.sql`. Les colonnes correspondantes sont absentes.
- Le PR #130 / issue #123 rapporte qu'une base Coolify `alkao-postgres` a été créée le 8 décembre, privée, Running, avec sauvegarde quotidienne locale. Cette observation n'a pas été revalidée dans Coolify le 13 décembre; le PR #130 reste ouvert/non fusionnable.
- Aucun transfert réel Supabase → PostgreSQL Coolify, aucune restauration réelle et aucun cutover de base ne sont certifiés. Le PR #124 a ajouté le vérificateur; le PR #131 a validé son comportement sur une fixture synthétique.

## Gates encore ouverts — ne pas contourner

1. Matt configure dans Coolify et GitHub les secrets de déploiement `COOLIFY_WEBHOOK` et `COOLIFY_TOKEN` (déploiement d'une ressource exacte uniquement).
2. Matt fournit les URL source/destination de base dans Coolify et confirme la sauvegarde/restauration; **aucun RESET du mot de passe Supabase**. Le projet est partagé avec FLEXS.
3. Matt saisit les paramètres SMTP `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`; aucun courriel réel n'a été envoyé.
4. Matt configure Stripe plateforme et le compte Connect de Havana; aucun compte marchand n'existe encore.
5. Matt et le comptable tranchent la commission (3 % persistés vs 0 % demandé) et valident TPS/TVQ.
6. Matt/organisateur approuve les dates, tarifs, capacités et visuels du prochain événement 2027; aucune programmation 2027 n'est publiée dans ALKAO. Ensuite seulement, le propriétaire active « Afficher sur ALKAO ».
7. L'API opérationnelle globale reste OFF par défaut jusqu'à validation du déploiement, de la base, du SMTP, de Stripe et de l'événement.

Aucun paiement, achat test, courriel, reset, modification de base ou publication n'a été effectué pendant cette vérification.

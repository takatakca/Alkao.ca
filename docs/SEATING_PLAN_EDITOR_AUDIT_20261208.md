# ALKAO — Audit éditeur de plans de salle

Date: 2026-12-08 (EST) · Agent: ChatGPT / TAKATAK

## Résultat vérifié

- Dépôt: `takatakca/Alkao.ca`; main lu à `5289782e074ce64886e6e4617ba5eb3fc9910c1b`.
- Point de reprise `eea8c3911e7c75fe069972788b84255c51275603` confirmé comme commit existant.
- Les consignes `AGENTS.md`, `WORKLOG.md`, `docs/AGENT_HANDOFF.md`, `docs/PROJECT_STATUS.md`, `docs/TASK_QUEUE.md` et `docs/DEPLOYMENT.md` ont été relues. La priorité opérationnelle P0 est l'incident #119; l'accès Coolify/secrets/backup reste réservé au propriétaire/opérateur.
- Recherche GitHub du code: aucune occurrence de `ticketing_seats`, `seat_map`, `seat_number`, `assigned_seat` ou `seat assignment` trouvée.
- Le modèle actuel est une capacité agrégée par séance: `ticketing_sessions.capacity`, `sold_count`, `reserved_count`; les réservations sont des quantités dans `ticketing_holds`. `src/db/commerce.ts` réserve la capacité par transaction; `src/ops/reports.ts` expose capacité/vendus/réservés/disponibles.
- Aucun éditeur visuel ni attribution de siège numéroté n'a été démontré. Le terme seat dans les commentaires/SQL signifie actuellement admission/capacité, pas siège physique.

## Décision technique

Ne pas ajouter une interface graphique seule: ce serait une fausse fonctionnalité et pourrait contourner les contraintes de capacité. Un véritable éditeur exige au minimum un modèle tenant-scoped de plans/sections/rangées/sièges, une contrainte d'unicité par séance pour les sièges attribués, une réservation atomique intégrée aux holds/commandes/remboursements/passes, l'API admin avec permissions existantes, une interface accessible clavier/mobile et des tests PostgreSQL concurrents + RLS.

## État de cette rotation

- Audit du modèle et des recherches de code: effectué.
- Implémentation fonctionnelle: non effectuée.
- Tests et CI pour un changement fonctionnel: non exécutés, aucun changement de code livré.
- Production/Coolify/secrets/migrations live: non touchés.
- Réoffre automatique (#120): reste une proposition/branche de préparation distincte; pas certifiée comme fonction active.

## Suite obligatoire

1. Matt/opérateur: résoudre #119 (DATABASE_URL, secrets Coolify, sauvegarde avant migration). Ne pas contourner.
2. Sur branche dédiée, concevoir et implémenter le schéma complet des sièges, API et UI; ajouter tests RLS, concurrence, capacité, annulation/remboursement et scanner.
3. Exécuter CI complète et corriger chaque échec avant de passer à #120.
4. Aucun déploiement LIVE ni vente avant preuve du SHA, readiness et approbations commerciales.

## Courriel final

Non envoyé: le projet n'est pas terminé et les améliorations ne sont pas certifiées.

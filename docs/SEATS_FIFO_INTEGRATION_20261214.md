# ALKAO — Reconciliation intégrée sièges + FIFO
Date : 14 décembre 2026
Branche candidate : taktak/alkao-seats-fifo-reconcile-20261214
Base : main a36f9ff0d7d7ba5008de07dbf4cf05b204f55814
PR sources : #127 a7efbfe95aaa14c71e461de5a52b1f7ec32f9f7b ; #128 21ee78815428ba4cacc160e48c4a92d61ecc7550

## Reconciliation
- Les deux PR sources divergeaient du main courant (73/50 et 93/50) et chacune avait 50 commits de retard sur main, avec merge-base 720e823b35b15dee5749ec343c0d765a8719e9fd.
- Les fonctionnalités ont été réappliquées sur une branche neuve fondée sur le main courant. Sept fichiers partagés ont été fusionnés en trois voies (main, #127, #128) sans conflit textuel : src/api/app.ts, src/contracts/api-v1.ts, src/ops/cron.ts, ops-ui/app.js, shop-ui/app.js, test/db/rls.test.ts et test/ui/ops-ui.test.ts.
- Les fichiers propres à chaque fonctionnalité ont été repris de leurs têtes respectives. Les deux PR sources restent ouvertes et draft; aucune branche source n'a été réécrite.

## Sécurité sièges + FIFO
- Pour une séance avec plan de sièges, le worker sélectionne et verrouille exactement la quantité de sièges physiques libres, puis crée le hold et appelle reserveHoldSeats dans la même transaction.
- Si l'inventaire physique ne peut pas satisfaire la quantité demandée, l'entrée FIFO est différée (ou échouée après le nombre maximal de tentatives) sans hold, offre ou courriel.
- L'envoi est déplacé après le retour réussi de withTransaction/COMMIT. En cas d'échec d'envoi, une nouvelle transaction libère le hold (et ses sièges), annule l'offre et applique le retry idempotent.
- La clé d'idempotence reste stable par waitlistId.

## Tests ajoutés
- Un sender de test ouvre une seconde connexion DB et refuse l'envoi si le hold/offre et le nombre exact de réservations de sièges ne sont pas visibles après commit.
- Cas positif : offre FIFO quantité 2 avec deux sièges assignés et réservés.
- Cas négatif : inventaire d'un seul siège pour une demande de deux; aucune offre, aucun hold actif et aucun envoi.

## État et limites
- Cette branche est un candidat de code source; CI de cette nouvelle tête à attendre.
- Aucun merge, déploiement, migration en production, paiement, achat, courriel réel, SMS, secret ou changement Coolify/DB n'a été effectué.
- Le dispatch post-commit ferme la faille « envoi avant validation du hold », mais n'est pas un outbox durable : un crash du worker entre le commit et l'appel sender peut laisser une offre réservée sans courriel. Avant activation de production, remplacer ce dispatch par un outbox transactionnel dédié ou démontrer un mécanisme de reprise post-commit idempotent.
- ALKAO reste NON LIVE tant que la preuve de build SHA, /health/ready, base PostgreSQL restaurée et les autres gates owner/operator ne sont pas vérifiées.

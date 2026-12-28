# Matrice cible — exports / imports / impressions (27/12/2026)

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.** Référence commune des 4 briefs.

## Décisions globales (identiques pour tous les agents)

| # | Décision | Justification |
| :--- | :--- | :--- |
| D1 | **PDF = voie d'impression du navigateur** : une **vue d'impression** dédiée + `window.print()`. **Aucune** bibliothèque PDF, **aucune** police embarquée, **aucune** dépendance | décision `D10` de l'architecte, déjà appliquée au tableau de bord (`src/app/analytics/print/page.tsx` + `src/components/analytics/print-button.tsx`) |
| D2 | La vue d'impression porte la classe **`print-sheet`** et sa **propre** règle d'impression **noir sur blanc** (le Mode ENEO est un OLED noir : un texte clair sur papier blanc serait illisible) | même règle que `src/app/analytics/print/page.tsx` (ligne 98) |
| D3 | Le bouton d'impression est **`print:hidden`** : c'est un outil, pas une donnée du document | idem |
| D4 | **CSV = le vocabulaire du projet** : séparateur `;`, **BOM UTF-8**, **CRLF**, valeurs **échappées** (`escapeCsvValue`), montants **sans décimales** (`formatCsvAmount`), nom de fichier **daté et slugifié** (`buildCsvFileName`) | `src/lib/audit-csv.ts` — **lecture seule**, à **réutiliser**, pas à réécrire |
| D5 | Un export est **en lecture seule** : il n'écrit rien, donc il ne produit **aucune** trace d'audit (`SEC-01`) | `FCT-804` (export des rapports) |
| D6 | Un export dont le jeu de données **dépasse une page** est produit **côté serveur** (une Server Action) : le catalogue complet ne transite jamais par une page | précédent du catalogue produit (`FCT-509`) |
| D7 | Un **import** se déroule en **deux temps** : **analyse sans écriture** (rapport ligne par ligne + **motif** du refus) puis **application confirmée**, en **une seule transaction** (`RG-001`) ; validation **celle du formulaire** existant ; permission du domaine ; **une** trace `AuditLog` dans **la même transaction** | précédent du catalogue produit (`FCT-508`) |
| D8 | Un import **ne crée aucun référentiel** : une catégorie, un fournisseur ou un client **inconnu** **refuse** la ligne | idem |
| D9 | Aucun **changement de schéma**, aucune **nouvelle dépendance**, TypeScript strict, zéro TODO/FIXME/placeholder, zéro `any` | `AGENTS.md` § 2 |
| D10 | i18n **FR/EN** (parité stricte), cibles tactiles ≥ 48 × 48 px, contrastes AA, thème OLED préservé, jetons sémantiques uniquement | `I18N-03`, `NFR-07`, `UI-09` |

## Matrice

| Domaine | Export CSV | Impression (PDF) | Import CSV | Exigence | Dépôt |
| :--- | :---: | :---: | :---: | :--- | :--- |
| Comptes + matrice des permissions | ✅ | ✅ | — | `FCT-120` | `p1-socle` |
| Historique des shifts (+ Rapport Z déjà imprimable) | (existe) | ✅ | — | `FCT-311` | `p3-caisse` |
| Historique de stock : mouvements, lots, alertes | ✅ | ✅ | — | `FCT-510` | `p2-stock` |
| Référentiel : catégories + fournisseurs | ✅ | — | ✅ | `FCT-511` | `p2-stock` |
| Achats : fournisseurs, bons de commande, dettes | ✅ | ✅ | — | `FCT-604` | `p2-stock` |
| Carnet clients + dettes clients | ✅ | ✅ | ✅ | `FCT-707` | `p4-client` |
| Registre des dépenses | ✅ | ✅ | ✅ | `FCT-806` | `p4-client` |
| Journal d'audit + rapport d'anomalies | (existe) | ✅ | — | `FCT-807` | `p4-client` |

**Déjà en place, rien à faire** : tableau de bord (CSV + impression), Rapport Z (CSV + impression),
historique des shifts (CSV), catalogue produit (CSV + import), journal d'audit (CSV), anomalies (CSV),
reçu de vente (impression).

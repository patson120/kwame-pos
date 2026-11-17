# SUIVI.md — Suivi d'avancement KWAMÉ POS Super-App

> Journal opérationnel du projet. **Propriété exclusive de l'architecte.**
> Le plan de référence est `PLAN.md` (28 sous-lots) ; la source de vérité est
> `CAHIER_DES_CHARGES.md` (CDC v2.3) ; les règles partagées sont dans `AGENTS.md`.

| Méta-information | Valeur |
| :--- | :--- |
| **Projet** | Kwamé POS Super-App |
| **CDC de référence** | v2.3 (schéma Prisma v2.2) |
| **Créé le** | 17/11/2026 |
| **Sous-lots validés** | **1 / 28** |
| **Phase courante** | Phase 1 — Socle technique & fondations (`P1.2` ✅ — `P1.1` en cours) |
| **Prochain sous-lot** | `P1.1` — Init Next.js 14 + TS strict + design system + `formatFCFA()` (en cours) |

---

## 1. Tableau de suivi

> Statuts : `☐` à faire · `▶` en cours · `✅` validé · `⛔` bloqué · `⚠️` validé avec réserve

### Phase 1 — Socle technique & fondations · `p1-socle`

| ID | Intitulé court | Statut | Date | Commit | Validé par |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `P1.1` | Next.js 14 + TS strict + design system + `formatFCFA()` | ▶ | 17/11/2026 | — | en cours |
| `P1.2` | Prisma v2.2 + migration + seed idempotent | ✅ | 17/11/2026 | `b4dae23` | utilisateur |
| `P1.3` | i18n FR/EN + `LanguageSwitcher` | ☐ | — | — | — |
| `P1.4` | Auth PIN bcrypt + email Admin + JWT + rôles + middleware | ☐ | — | — | — |
| `P1.5` | Shell responsive + PWA Serwist (manifest, icônes PNG, splash) | ☐ | — | — | — |

### Phase 2 — Inventaire, stock & prix · `p2-stock`

| ID | Intitulé court | Statut | Date | Commit | Validé par |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `P2.1` | CRUD produit + badges + recherche/tri | ☐ | — | — | — |
| `P2.2` | Pack↔détail + décomposition + mouvements transactionnels | ☐ | — | — | — |
| `P2.3` | Lots FEFO + J-30 + pertes typées | ☐ | — | — | — |
| `P2.4` | Historique + inventaire physique + fournisseurs/BC/dettes | ☐ | — | — | — |

### Phase 3 — Terminal POS, caisse & encaissement · `p3-caisse`

| ID | Intitulé court | Statut | Date | Commit | Validé par |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `P3.1` | Grille produits 3D + recherche + scan code-barres | ☐ | — | — | — |
| `P3.2` | Panier + gestes swipe + Bottom Sheet / dual-panel | ☐ | — | — | — |
| `P3.3` | Prix de gros + tickets suspendus | ☐ | — | — | — |
| `P3.4` | Remise ticket + PIN Manager + AuditLog + annulation | ☐ | — | — | — |
| `P3.5` | Shift + Pay-In/Out + Blind Close + Rapport Z | ☐ | — | — | — |
| `P3.6` | Encaissement Cash + MoMo/OM + flottants séparés | ☐ | — | — | — |
| `P3.7` | Encaissement Crédit + Split Payment | ☐ | — | — | — |
| `P3.8` | Validation + reçu 42 col. + WhatsApp + remboursement + client | ☐ | — | — | — |

### Phase 4 — Clients, dettes, dépenses & analytics · `p4-client`

| ID | Intitulé court | Statut | Date | Commit | Validé par |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `P4.1` | CRUD client + fidélité + vue dettes + jauge plafond | ☐ | — | — | — |
| `P4.2` | Remboursements partiels + WhatsApp + historique client | ☐ | — | — | — |
| `P4.3` | Dépenses + dashboard Admin (marge nette, seuil) | ☐ | — | — | — |
| `P4.4` | Graphiques + exports CSV/PDF + journal d'audit | ☐ | — | — | — |

### Phase 5 — Offline, PWA & synchronisation · `p5-offline`

| ID | Intitulé court | Statut | Date | Commit | Validé par |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `P5.1` | Dexie.js + persistance + caisse hors-ligne | ☐ | — | — | — |
| `P5.2` | File de synchronisation + conflit « dernier horodatage » | ☐ | — | — | — |
| `P5.3` | Indicateur réseau + Mode ENEO Outage | ☐ | — | — | — |

### Phase 6 — Recette, durcissement & livraison · `p6-recette`

| ID | Intitulé court | Statut | Date | Commit | Validé par |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `P6.1` | Couverture des 120 exigences + recette des 14 `AC` | ☐ | — | — | — |
| `P6.2` | Durcissement + performance mesurée + accessibilité | ☐ | — | — | — |
| `P6.3` | Qualité : 0 TODO/FIXME/placeholder + tsc/lint/build | ☐ | — | — | — |
| `P6.4` | Documentation + dossier de sign-off | ☐ | — | — | — |

---

## 2. Compteur d'avancement

| Phase | Sous-lots validés | Exigences livrées | Gate | Statut |
| :--- | :---: | ---: | :--- | :---: |
| Phase 1 — Socle | 1 / 5 | 0 / 19 | P1 | ▶ |
| Phase 2 — Stock | 0 / 4 | 0 / 19 | P2 | ☐ |
| Phase 3 — Caisse | 0 / 8 | 0 / 50 | P3 | ☐ |
| Phase 4 — Clients & analytics | 0 / 4 | 0 / 22 | P4 | ☐ |
| Phase 5 — Offline | 0 / 3 | 0 / 10 | P5 | ☐ |
| Phase 6 — Recette | 0 / 4 | 0 / 120 (revue) | P6 | ☐ |
| **Total** | **1 / 28** | **0 / 120** | — | ▶ |

---

## 3. Journal de validation

> Toute anomalie, tout écart, toute décision d'architecture est consigné ici **avant** d'être
> appliquée (CDC §16.1 règle 5).

| # | Date | Sous-lot / périmètre | Type | Constat ou décision | Action | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 17/11/2026 | Documents contractuels | Correction | 9 incohérences inter-documents détectées (marge nette, reçu, schéma, domaines, seed) | CDC porté en **v2.2** : 10 corrections appliquées et validées | ✅ |
| 2 | 17/11/2026 | Stack PWA | Décision | `next-pwa` abandonné (5.6.0, 2021) et cache HTML agressif → risque de shell périmé | Remplacement par **Serwist** (`injectManifest`) + 8 garde-fous SW (`§4.1`) — CDC **v2.3** | ✅ |
| 3 | 17/11/2026 | `UI-01` | Correction | « WebP uniquement » sans périmètre → ambiguïté sur les icônes PWA | Périmètre fixé : **WebP = visuels 3D in-app**, **PNG = icônes PWA + splash** | ✅ |
| 4 | 17/11/2026 | Organisation projet | Décision | Équipe d'agents et plan à valider étape par étape | 7 agents (1 orchestrateur + 6 de phase), 28 sous-lots, 1 commit par lot validé, `architecte` en agent par défaut | ✅ |
| 5 | 17/11/2026 | Base de données | Décision | PostgreSQL 16 embarqué sans root (binaires Maven zonky dans `.pg/`, cluster `.pgdata/`) ; `scripts/db.sh` pour init/start/stop/status/reset | Base opérationnelle : `127.0.0.1:5432`, base `kwame`, user `kwame` | ✅ |
| 6 | 17/11/2026 | `P1.2` | Livraison | `prisma/schema.prisma` extrait **verbatim** du CDC §12 (v2.2) · migration `20261117160602_init` appliquée · seed `§14` idempotent (4 exécutions, aucun doublon) · `prisma validate` = 0 erreur · `tsc --noEmit` = 0 erreur · `eslint` = 0 avertissement · **79/79** contrôles `npm run db:verify` | Commit `b4dae23` | ✅ |
| 7 | 17/11/2026 | `P1.2` | **Validation utilisateur** | Sous-lot livré hors séquence (prérequis demandé explicitement) | **Validé par l'utilisateur** — `P1.2` → ✅ | ✅ |
| 8 | 17/11/2026 | `P1.1` | Démarrage | Init Next.js 14 (App Router) + TypeScript strict + Tailwind + Shadcn UI + Lucide, design system claymorphic, helper `formatFCFA()` | Délégué à `p1-socle` | ▶ |

---

## 4. Registre des écarts au CDC

> Format : `Écart` · `Exigence concernée` · `Proposition` · `Décision humaine` · `Date`.
> Un écart non tranché **bloque** le sous-lot concerné.

| # | Écart constaté | Exigence | Proposition | Décision | Date |
| :--- | :--- | :--- | :--- | :--- | :--- |
| — | — | — | — | — | — |

## 5. Dépôts partagés (modification soumise à accord)

| Dépôt | Dépositaire initial | Modificateurs autorisés | Accord demandé | Date |
| :--- | :--- | :--- | :--- | :--- |
| `app/sw.ts`, `src/app/serwist.ts` | `p1-socle` | `p5-offline` (accord architecte requis) | — | — |
| `prisma/schema.prisma`, `prisma/migrations/**` | `architecte` | `p1-socle` (accord architecte requis) | — | — |
| `prisma/seed.ts` | `architecte` | `p2-stock` (accord architecte requis) | — | — |

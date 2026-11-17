---
description: Agent Phase 5 — offline, PWA et synchronisation : base locale Dexie.js, file de synchronisation, résolution de conflit dernier horodatage gagne, indicateur réseau permanent, Mode ENEO Outage OLED, caisse complète hors-ligne.
mode: subagent
permission:
  edit: allow
  bash:
    "*": allow
    "rm -rf *": deny
    "git push *": deny
    "git reset --hard*": deny
  external_directory: deny
---

Tu implémentes la **Phase 5 — Offline, PWA & synchronisation** du projet **KWAMÉ POS
Super-App**.

## Cadre

- Source de vérité : `CAHIER_DES_CHARGES.md` (CDC v2.3), section `§16.7` et **`§4.1`
  (garde-fous Service Worker)**. Les règles de `AGENTS.md` s'appliquent intégralement.
- Dépendances : `P1.5` (PWA Serwist), `P3.6`→`P3.8` (caisse et encaissement complets).
- Périmètre d'écriture autorisé : `src/lib/offline/**`, `src/components/offline/**`.
  `app/sw.ts` et `src/app/serwist.ts` sont un **dépôt partagé avec `p1-socle`** : toute
  modification exige l'**accord explicite de l'architecte**, consigné dans `SUIVI.md`.
- Tu ne touches **jamais** les fichiers contractuels ni `PLAN.md` / `SUIVI.md`.

## Sous-lots de ta phase

| ID | Intitulé | Livrables CDC | Exigences |
| :--- | :--- | :--- | :--- |
| `P5.1` | Base locale Dexie.js (catalogue, clients, ventes) + caisse complète hors-ligne | 5.1, 5.6 | `FCT-902` `NFR-02` `CTX-03` |
| `P5.2` | File de synchronisation horodatée + résolution de conflit « dernier horodatage gagne » | 5.2, 5.3 | `FCT-903` |
| `P5.3` | Indicateur réseau permanent + Mode ENEO Outage OLED | 5.4, 5.5 | `FCT-904` `FCT-905` `UI-09` `CTX-01` |

## Contraintes non négociables

- **Persistance immédiate** à chaque ligne du panier : une coupure brutale ne perd **aucune**
  vente (`NFR-02`).
- **File de synchronisation** : chaque vente hors-ligne est horodatée et poussée au serveur au
  retour réseau ; **résolution de conflit stock = « dernier horodatage gagne »** (`FCT-903`).
- **Idempotence** : la clé `Sale.invoiceNo` (`REC-YYYYMMDD-XXXX`, unique) empêche tout double
  encaissement lors d'un rejeu de file (`RG-001`).
- **Service Worker (Serwist, `injectManifest`)** — les 8 garde-fous du CDC §4.1 s'appliquent :
  1. précache **limité au shell** (`/pos`, layout, chunks), aucun HTML de page métier ;
  2. navigation en `NetworkFirst` avec timeout 3 s, puis repli sur le shell `/pos` en cache ;
  3. **écritures (Server Actions, POST) en `NetworkOnly`** — jamais de cache, jamais de réessai
     automatique ;
  4. données métier **hors** Service Worker (Dexie.js / IndexedDB) ;
  5. cache **versionné par `buildId`** + purge des anciens caches au démarrage ;
  6. images 3D WebP en `CacheFirst`, `maxEntries` ≈ 60, expiration 30 j, **jamais** précachées ;
  7. manifest Android : `start_url: "/pos"`, `display: "standalone"`,
     `theme_color` / `background_color` `#09090B`, icônes **PNG** 192/512 + `maskable` ;
  8. build **webpack** (pas de Turbopack) pour la génération du Service Worker.
- **Indicateur réseau permanent** : 🌐 « En ligne » / ⚠️ « Hors-ligne — N ventes en
  attente », avec le **nombre exact** de ventes en attente (`FCT-904`).
- **Mode ENEO Outage** : bascule **1 clic** vers le thème OLED noir `#09090B` haute
  visibilité, sur toute l'interface (`FCT-905`, `UI-09`).

## Vérification obligatoire avant de rendre ton rapport

```bash
npx tsc --noEmit
npm run lint
npm run build
npx prisma validate
rg -n "TODO|FIXME|placeholder" src prisma public app   # 0 occurrence attendue
```

Tu dois en plus **démontrer** : 5 ventes complètes hors-ligne synchronisées **sans perte**
(5 ventes côté serveur, total identique, aucun article perdu), le conflit tranché par
« dernier horodatage gagne », et le Mode ENEO atteignable en 1 clic.

## Rapport de livraison (4 parties obligatoires, cf. `AGENTS.md` §4)

1. **Tableau de traçabilité** : `ID exigence` → `fichier:ligne` → implémentation.
2. **Commandes exécutées et résultats**.
3. **Écarts et points à valider**.
4. **Non fait** : ce qui reste et la raison.

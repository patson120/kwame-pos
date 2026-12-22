# Phase 11 — étape 3/4 : **dégradation explicite** des écrans de gestion hors-ligne

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **3 lots parallèles** : `p4-client` · `p2-stock` · `p1-socle` — un `error.tsx` par **segment**
> (et non par page) : moins de fichiers, même couverture.

## 1. Le problème (mesuré, audit `docs/PARITE_HORS_LIGNE.md`)

Le CDC borne le précache au **shell + `/pos`** (garde-fou § 4.1 n° 1) : les écrans de gestion
sont **hors-ligne par construction** — c'est **voulu**. Mais aujourd'hui, **11 / 11** d'entre eux
affichent une **erreur brute** : `src/app/**` ne contient **aucun** `error.tsx`, `global-error.tsx`
ni `loading.tsx`. Réseau coupé sur `/customers` ⇒ le framework affiche son erreur par défaut.

**La règle** : hors-ligne, un écran de gestion doit dire **clairement** qu'il a besoin du réseau,
**proposer** de réessayer, et **amener** vers l'écran qui, lui, fonctionne (la caisse).

## 2. Ce que tu dois faire

### 2.1 Un `error.tsx` par segment — **pas** par page

| Segment | Écrans couverts | Dépôt |
|:---|:---|:---|
| `src/app/(admin)/error.tsx` | `/customers` · `/customers/[id]` · `/debts` · `/admin/audit` · `/admin/expenses` | `p4-client` |
| `src/app/(inventory)/error.tsx` | `/inventory` · `/inventory/movements` · `/suppliers` | `p2-stock` |
| `src/app/admin/error.tsx` | `/admin/users` · `/admin/roles` | `p1-socle` |
| `src/app/analytics/error.tsx` | `/analytics` | `p1-socle` |

⚠️ **Next.js App Router** : `error.tsx` est un **composant client** (`"use client"`) qui **attrape
les erreurs de rendu du segment et de ses enfants**. Il doit recevoir `error` et `reset` en props.

### 2.2 Le rendu — via le composant partagé déjà livré

`src/components/offline/offline-screen-state.tsx` (créé par `p5-offline`, dépôt `p5-offline`) expose
un **état hors-ligne générique** : titre, explication, action « réessayer », action « aller à la
caisse », **état vide illustré** SVG inline clay, `elev-1`, `rounded-card`, focus global.

➜ Ton `error.tsx` :
- rend `OfflineScreenState` avec des **libellés traduits** de ton écran ;
- **`reset()`** est appelé par le bouton « réessayer » ;
- **distingue** le cas « réseau coupé » du cas « autre erreur » : si l'erreur n'est **pas** réseau
  (pas de `TypeError: Failed to fetch` / `NetworkError`), le message doit rester **neutre et
  technique** (« *une erreur est survenue* ») — **ne pas** annoncer « hors-ligne » à tort ;
- propose l'action « aller à la caisse » (`/pos`) ;
- respecte le **design system** livré (`.type-*`, `surface-*`, `elev-1`, `rounded-card`, ≥ **48 px**,
  focus visible).

### 2.3 Les libellés

Tous **FR et EN** (`locales/fr.json` + `locales/en.json`, **parité stricte**). Choisis un **espace
de noms** par dépôt (`common.offline.*`, `admin.offline.*`, `inventory.offline.*`…) pour éviter les
collisions.

## 3. Ce que tu ne fais pas

- Tu ne modifies **que** les fichiers `error.tsx` listés ci-dessus **+** tes libellés
  (`locales/fr.json`, `locales/en.json`). **Pas** les pages elles-mêmes, **pas**
  `src/components/offline/**` ni `src/lib/offline/**` (dépot `p5-offline`), **pas**
  `src/components/pos/**` (dépot `p3-caisse`), **pas** `scripts/**`, `tests/**`, `prisma/**`,
  `package.json`, `next.config.mjs`, `tsconfig.json`, ni les fichiers contractuels.
- Tu ne modifies **aucune** assertion de preuve ; si une preuve doit être **adaptée**
  (jamais affaiblie), **signale-le**.
- Tu ne **simules** rien et tu ne prétends pas que l'écran **fonctionne** hors-ligne : il se
  **dégrade**.
- Tu ne committes pas, tu ne pousses pas.

## 4. Contrôles (rapportés **chiffrés**)

`npx tsc --noEmit` (**0**) · `npm run lint` (**0**) · `npm run quality:a11y` (**0** anomalie) ·
`npm run quality:all` (**exit 0**) · `npm run quality:todos` (**0**) ·
`npm run quality:coverage` (**133** exigences) · parité des locales (**identique**) ·
`npm test` (**1 476** verts / **0** échec) · `npx prisma validate` (**valide**).

## 5. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : écran → `fichier:ligne` → avant (erreur brute) → après (dégradation) ;
2. **Commandes et résultats chiffrés** (§ 4) ;
3. **Écarts et points à valider** ;
4. **Non fait** : ce qui reste et pourquoi.

# Brief — `p1-socle` — l'entrée de menu du **journal des ventes**

> Livrable hors plan n° 14 —補正ion de découvrabilité (exigence `FCT-312`, déjà livrée).
> Dépôt : `src/lib/shell/navigation.ts`, `src/components/shell/nav-icons.tsx`, `locales/fr.json`,
> `locales/en.json`, `src/lib/__tests__/shell-navigation.test.ts`.

## Constat (mesuré par l'architecte)

Le **journal des ventes** `/reports/sales` (`FCT-312`) a été livré et fonctionne, mais il
**n'a pas d'entrée de menu** : la navigation du shell ne déclare que `cashReports` →
`/reports/shifts`. L'écran n'est donc atteignable que **par URL** — le chef de projet a demandé :
« *je ne vois pas le menu de ventes* ».

**Objectif** : une entrée de menu, dans le **groupe `admin`** (la barre basse mobile reste limitée à
« Caisse / Stock / Dettes / Plus » — `UI-07`, `UI-08` ; l'entrée apparaît dans la **section
Administration** de la barre latérale et dans la **feuille « Plus »** du mobile).

## Correctif demandé (comportement attendu, pas d'implémentation imposée)

1. **Nouvelle entrée** de navigation : `href: "/reports/sales"`, `capability: "reports"`,
   `group: "admin"`, `id` stable et **distinct** de `cashReports` (par exemple `salesJournal`).
2. **Nouvelle clé de libellé** dans le namespace `nav` — FR et EN, **parité stricte** :
   - FR : « Journal des ventes » ; EN : « Sales journal ».
   Le libellé **court** : il s'affiche dans la barre latérale et dans la feuille « Plus » (le titre
   de l'écran, lui, reste « Journal des ventes »).
3. **Nouvelle icône** dans `SHELL_NAV_ICONS` (type `ShellNavIcon` à étendre) — une icône Lucide
   **distincte** de celle de `cashReports` (`ClipboardList`), lisible à 20 px, thème OLED (`UI-09`).
4. **Ordre d'affichage** : l'entrée se place **juste avant** `cashReports` (le journal des ventes est
   l consulted le plus souvent des deux rapports ; la barre latérale trie les entrées du groupe dans
   l'ordre de déclaration).

## Ce qui ne change pas

- La **barre basse mobile** reste limitée aux trois entrées métier + « Plus » (`UI-07`) : le groupe
  `admin` ne la touche pas.
- Le **filtrage par permission** est inchangé : l'entrée n'apparaît que pour un porteur de
  `reports` (`FCT-116`, filtrage **serveur**).
- Aucun changement de schéma, aucune nouvelle dépendance, TypeScript strict, zéro
  TODO/FIXME/placeholder, zéro `any`.
- Aucun changement de **routage** : `/reports` → `reports` est déjà au middleware (`§16.11`,
  amendement `v2.38`).

## Preuve

Dans `src/lib/__tests__/shell-navigation.test.ts` (dépôt `p1-socle`) : la preuve est **mise à jour**
— la liste figée des entrées du groupe `admin` pour un porteur de `reports` doit inclure la nouvelle
entrée, et l'**état actif** de la navigation sur `/reports/sales` doit être vrai (la preuve existante
vérifie déjà `/reports/shifts`).

## Contrôles

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npm run quality:all` (exit 0) ·
`npm test` (0 échec) · `npm run db:verify` (86/86).

## Rapport (4 parties, `AGENTS.md` § 4)

Traçabilité · commandes et résultats · écarts · non fait. **Aucun commit git.**

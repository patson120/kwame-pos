# Inter — fichiers de police auto-hébergés

Polices **Inter** utilisées par l'application (exigence `UI-04` — typographie :
Inter ou Plus Jakarta Sans, chiffres tabulaires pour les montants).

Ces fichiers sont **versionnés dans le dépôt** afin que le build Next.js
n'effectue **aucun appel réseau** (`next/font/local` au lieu de
`next/font/google`) : le pipeline reste reproductible hors ligne (CI, poste
sans accès à `fonts.gstatic.com`).

## Fichiers

| Fichier | Sous-ensemble | Couverture | Taille |
| :--- | :--- | :--- | :--- |
| `Inter-Variable-latin.woff2` | `latin` | U+0000-00FF, ponctuation, symboles (`Œ`, `œ`, `€`, `—`, `°`) — couvre le **français** et l'**anglais** | 48 256 o |
| `Inter-Variable-latin-ext.woff2` | `latin-ext` | alphaphabets latins étendus (`ą`, `ć`, `č`, `ğ`, `ł`, `ř`, `ś`, `ű`, `ž`, …) | 85 068 o |

Les deux fichiers sont des **polices variables** (axe `wght` continu de 100 à
900, `numGlyphs` 518 et 879 respectivement) au format **WOFF2**.

## Provenance

- **Source** : Google Fonts — API CSS2 `fonts.googleapis.com`
  (`family=Inter:wght@100..900&display=swap`), fichiers servis par
  `fonts.gstatic.com`, famille Inter **v20**.
- **URL des fichiers** :
  - `https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2` (latin)
  - `https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa25L7SUc.woff2` (latin-ext)
- **Licence** : **SIL Open Font License 1.1** — texte intégral dans [`OFL.txt`](./OFL.txt)
  (Copyright 2020 The Inter Project Authors — <https://github.com/rsms/inter>).
  L'Inter est donc **redistribuable** et modifiable ; toute redistribution doit
  conserver la licence.

## Utilisation

`src/app/layout.tsx` déclare les deux fichiers via `next/font/local` :

- `--font-inter` : famille Inter principale (sous-ensemble `latin`) ;
- `--font-inter-latin-ext` : famille Inter étendue, assortie d'une
  `unicode-range` restreinte aux seuls caractères absents du sous-ensemble
  `latin` (les deux déclarations sont nécessaires : `next/font/local`
  attribue un nom de famille unique à tous les `@font-face` d'un même appel).

`tailwind.config.ts` compose les deux variables dans la pile `font-sans` /
`font-display`.

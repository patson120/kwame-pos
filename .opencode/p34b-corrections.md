# Instructions de correction — sous-lot `P3.4 bis` (passe F1 → F3)

> Document de consignes de l'architecte (depot de l'architecte, `.opencode/`).
> Ne modifie pas ce fichier.

## Contexte

Le sous-lot `P3.4 bis` est **livre**, en attente de validation par l'architecte.
Trois corrections (`F1`, `F2`, `F3`) restent a appliquer.

**Amendement CDC v2.13 deja applique par l'architecte** — schema Prisma **v2.9** :
le modele `SaleItem` porte desormais le champ `detailPriceAuthorized Boolean @default(false)`.
Migration `20261120061500_add_sale_item_detail_price_authorized` **deja appliquee**, base reamorcee.
`scripts/verify-db.ts` compte desormais **127** controles (2 nouveaux sur cet indicateur).
Bloc Prisma du §12 du CDC resynchronise (348 lignes).

## Perimetre d'ecriture (elargi)

Tu es desormais autorise a modifier, en plus de ton perimetre habituel :

- `src/lib/__tests__/p34-authorization.test.ts`
- `src/lib/__tests__/p33-http-proof.test.ts`

Reste interdit : `prisma/**`, `scripts/**`, `src/server/auth/**`, `src/server/users/**`,
`src/components/shell/**`, autres groupes de routes, `public/**`, `src/middleware.ts`,
documents contractuels, `PLAN.md`, `SUIVI.md`. Aucun commit, aucun push, aucun reset.

## F1 — Catalogue unique des portees d'autorisation

Tu as signale que `MANAGER_AUTHORIZATION_SCOPES` reste limite a `DISCOUNT` et `CANCEL_ITEM`,
et que `DETAIL_PRICE` est declaree a part, par necessite parce que le test
`p34-authorization.test.ts` assertait l'egalite stricte de ce tableau (hors perimetre a l'epoque).

Corrige : **une seule source de verite**.

- `MANAGER_AUTHORIZATION_SCOPES` contient les **trois** portees (`DISCOUNT`, `CANCEL_ITEM`, `DETAIL_PRICE`).
- L'ensemble des portees autorisees est **derive** de ce tableau (pas de constante parallele).
- Supprime la constante separee si elle devient inutile (zero code mort).
- Mets a jour `src/lib/__tests__/p34-authorization.test.ts` : assertion sur les trois portees,
  plus verification que `DETAIL_PRICE` exige une liaison de ligne et que les deux autres ne l'exigent pas.

## F2 — La preuve HTTP `P33` doit etre rejouable

Tu as signale que la preuve `P33` cree une vente au numero fige `SUSP-19990101-8888` :
un second passage sans `db:reset` bute sur le conflit d'unicite. Une preuve doit etre **rejouable**.

Corrige `src/lib/__tests__/p33-http-proof.test.ts` : numero **unique a chaque execution**
(par exemple derive d'un horodatage ou d'un identifiant aleatoire, en conservant le format
`SUSP-YYYYMMDD-XXXX` attendu par la preuve), **ou** nettoyage des lignes creees dans son `afterAll`.

Critere de recette : la preuve passe **deux fois de suite** sans `db:reset` intermediaire.

## F3 — L'indicateur `detailPriceAuthorized` (CDC v2.13)

Le champ existe desormais en base. Utilise-le conformement a l'amendement :

1. A la **suspension**, la ligne deroguee est enregistree avec `detailPriceAuthorized = true`
   et `isWholesale = false` (les deux indicateurs sont **exclusifs** : le controle de coherence
   `verify-db` l'exige). Une ligne **non deroguee** est enregistree avec `detailPriceAuthorized = false`.
2. A la **reprise** d'un ticket suspendu, la ligne deroguee **reste identifiable** : le badge
   « Prix detail applique (autorise) » et la mention « deroguee par {responsable} » doivent etre
   **restitues** (donnee issue de `SaleItem.detailPriceAuthorized` : la derogation **survit** au ticket).
3. Le badge doit apparaitre dans : le panier, le popover de ligne, l'apercu de suspension
   et la liste « Tickets (N) ».
4. Coherence : `unitPrice` = prix detail applique, `isWholesale = false`,
   `detailPriceAuthorized = true` — les controles `verify-db` restent verts.
5. La trace `LINE_DETAIL_PRICE_AUTHORIZED` reste inchangee (motif signe + responsable),
   sans jamais de PIN ni de hash ; ajoute si necessaire le fait que la ligne est **figee**
   comme deroguee.

## Controles a executer (et a rapporter chiffres)

- `npx tsc --noEmit`
- `npm run lint`
- `npm run build`
- `npx prisma validate`
- `npm test`
- `npm run quality:todos` (**0 occurrence**)
- `npm run db:reset` puis `npm run db:verify` (**127/127**)
- parite i18n FR/EN
- preuves HTTP `P33` (**14/14**, desormais rejouable **deux fois de suite**), `P34` (**8/8**)
  et `P34b` rejouees **une par une** contre `npm run start` en build de production.

## Rapport (4 parties)

1. **Tracabilite** : `F1`, `F2`, `F3` -> `fichier:ligne` -> implementation,
   plus non-regression `RG-008`, `FCT-309`, `SEC-01`.
2. **Commandes executees et resultats** chiffres.
3. **Ecarts et points a valider** restants (ou « aucun »).
4. **Non fait** et pourquoi.

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md`.

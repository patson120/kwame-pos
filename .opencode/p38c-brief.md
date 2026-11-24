# Sous-lot `P3.8c` — **Remboursement d'une vente** (`REFUNDED`)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P3.8c` (3ᵉ sous-lot issu de `P3.8`, scindé par l'architecte — `SUIVI.md` #73)
- **Intitulé** : **Remboursement** d'une vente (`REFUNDED`) : PIN Manager + réintégration du stock + `AuditLog`
- **Livrables CDC** : §3.20, `FCT-408`, `RG-022`, `RG-025`, `RG-001`, `SEC-01`, `SEC-02`
- **Exigences exactes** : `FCT-408`, `RG-001`, `RG-022`, `RG-025`, `SEC-01`, `SEC-02`, `NFR-06`
- **Dépendances livrées** : `P3.8a` (`17f56e6` — transaction unique, `Sale`/`SaleItem`/`PaymentDetail`, fidélité, dette, flottants) · `P3.8b` (`6599ae0` — reçu ESC/POS, panneau du reçu) · `P3.7` (`d9aad46` — crédit, split payment) · `P3.6` (`1e73766` — modes de paiement, flottants) · `P3.5` (`6789888` — shift, Pay-In/Out, Blind Close, Rapport Z) · `P3.4` (`3941e4d` — **PIN Manager**, jeton HMAC, portée `DISCOUNT`/`CANCEL_ITEM`) · `P3.4 bis` (`e984e5f` — portée `DETAIL_PRICE`, liaison de ligne) · `P2.2`/`P2.3` (`8f8dbc0`/`c43b39c` — moteur FEFO, lots, pertes)

Texte CDC (`FCT-408`, amendé en **v2.16** et précisé en **v2.19**) :
> Remboursement **total** d'une vente (`status = REFUNDED`) avec PIN Manager (portée `REFUND`) + **réintégration du stock** (mouvement `SALE_CANCEL`) + `AuditLog`. Le remboursement restitue les **points de fidélité** gagnés par la vente, **solde la dette de crédit** ouverte par la vente, et réintègre **chaque mode de paiement** dans son solde (espèces du tiroir, `Shift.momoFloat`, `Shift.orangeFloat`). Le **remboursement partiel** d'une dette client relève de `RG-017` et du carnet de dettes (`FCT-704`).
> **Précisions d'exécution (CDC v2.19)** : le remboursement exige un **shift ouvert** (l'argent sort d'un tiroir identifié) et s'écrit dans **un seul mouvement de caisse** de type `REFUND` sur le shift **courant** ; la vente remboursée **sort du chiffre d'affaires** (agrégat commercial) mais **reste dans l'agrégat de caisse** de son shift d'origine (l'argent y est entré, il en ressort au remboursement) ; la réintégration en stock crée un **lot de restitution** à péremption fournie par l'opérateur, afin que l'invariant « Σ lots = stock » reste vérifiable.

## 2. Amendement CDC v2.19 — déjà appliqué par l'architecte (ne pas refaire)

- `CAHIER_DES_CHARGES.md` → **v2.19** : `FCT-408` (précisions d'exécution), `RG-022` (`expectedCash = startingCash + ventes Cash + Pay-In − Pay-Out − remboursements Cash`), `§16.11` (**`/pos/refunds` → `checkout`**), commentaire `ShiftCashMovement.type` → `"PAY_IN" | "PAY_OUT" | "REFUND"`.
- `prisma/schema.prisma` : **seul le commentaire** du champ `type` a changé — **aucune migration**, **aucun changement de schéma** (`PRISMA v2.11` inchangé). Bloc §12 resynchronisé verbatim (`.opencode/check-cdc-schema.py` = OK).
- Renvois de version (`AGENTS.md`, `MASTER_PROMPT.md`, `PLAN.md`, `SUIVI.md`).
- **Interdits** : `prisma/**`, `scripts/**`, documents contractuels, `PLAN.md`, `SUIVI.md`.

## 3. Décisions de l'architecte (`D1` → `D12`) — **impératives**

**D1 — Périmètre.** Remboursement **total** d'une seule vente. Pas de remboursement **partiel** (→ `P4.2`, `RG-017`/`FCT-704`). Vente **éligible** : `status = PAID`, `soldAt ≠ null`. Ticket `OPEN` (suspendu) : **non remboursable**. Vente déjà `REFUNDED` : refus `sale-already-refunded`. Une vente **sans shift ouvert** au moment du remboursement : refus `shift-closed` (l'argent doit sortir d'un tiroir identifié).

**D2 — PIN Manager : nouvelle portée `REFUND`.** Ajoute `REFUND` au catalogue `MANAGER_AUTHORIZATION_SCOPES` (`src/lib/manager-authorization.ts`) et à la table de propriétés (`satisfies Record<…>` ⇒ le compilateur refuse toute divergence). L'autorisation est **liée à la vente** : ajoute une liaison de **vente** au mécanisme de liaison (aujourd'hui lié à une **ligne**) — `requiresSaleBinding: true` pour `REFUND`, avec l'identifiant de la vente visée dans la charge utile **signée**. Un jeton `REFUND` Emit pour une vente ne peut donc **pas** servir à rembourser une autre vente. Mécanisme inchangé par ailleurs : HMAC-SHA256, **5 min**, **usage unique**, **motif scellé dans la signature** (`E1`), **consommation fail-closed**, limiteur anti-force brute de `P1.4`, PIN comparé en **bcrypt** contre les comptes **actifs**.

**D3 — Qui valide.** Le demandeur a la permission `checkout`. La **validation** exige le PIN d'un compte **actif** portant la permission **`management`** (MANAGER/ADMIN) — un caissier ne peut donc **pas** s'auto-valider. Le **motif** est **obligatoire** et **signé** ; il est revérifié à l'usage. Erreurs **génériques** (jamais de PIN, de hash ou de donnée de paiement dans le jeton, le message ou le journal).

**D4 — Une seule transaction** (`RG-001`) : vente + stock + lots + dette + fidélité + flottants + mouvement de caisse + `AuditLog`. Isolation `Serializable`, reprise bornée sur `P2002`/`P2034`, comme `P3.8a`. **Zéro** écriture via le client Prisma global dans cette opération.

**D5 — Stock.** Pour chaque `SaleItem` de produit **suivi** (`trackStock`) :
- `Product.currentStock` **incrémenté** (décrémentation conditionnelle inversée : jamais de stock négatif) ;
- un `StockMovement` de type **`SALE_CANCEL`**, **quantité positive** (= quantité vendue), `unitCost` = **`SaleItem.unitCost`** (le coût **figé** de la vente, `RG-026` — et non le `costPrice` courant), `saleId` = la vente, `reason` = numéro de reçu, `userId` = l'acteur ;
- **réintégration en lot** : un **lot de restitution** (`ProductBatch`) par produit, `quantity` = quantité restituée, `expirationDate` = **date fournie par l'opérateur** (**obligatoire**, validée — même exigence que le lot d'ouverture du surplus d'inventaire, `FCT-507`), `batchNumber` **déterministe** (`REST-<invoiceNo>-<index de ligne>`). L'invariant « **Σ lots = currentStock** » (contrôlé par `db:verify`) doit rester **vrai** après remboursement.
- Un produit **non suivi** (`trackStock = false`) n'est ni réintégré ni mouvementé (cohérent avec `P3.8a`).

**D6 — Fidélité.** `Customer.loyaltyPoints` **restitué** : `decrement` de `Sale.loyaltyPointsEarned`, **plancher 0** (le solde ne devient **jamais** négatif). `Sale.loyaltyPointsEarned` et `Sale.loyaltyPointsBalanceAfter` (CDC v2.18) restent **inchangés** : ce sont des faits de la vente.

**D7 — Dette de crédit.** Si la vente a ouvert une `Debt` (mode **crédit**), elle est **soldée** : `status = PAID`, `paidAmount = totalAmount`. **Aucune suppression** (l'historique reste lisible). La dette disparaît donc de l'encours (`RG-015` ne compte que `PENDING`/`PARTIAL`/`OVERDUE`). Le **remboursement partiel** d'une dette client reste `P4.2`.

**D8 — Modes de paiement.** Chaque mode est réintégré dans **son** solde :
- **espèces** → un **`ShiftCashMovement` de type `REFUND`** sur le **shift courant**, `amount` = **part espèces nette** de la vente (`Σ PaymentDetail[CASH]`, montants **nets** — le tendered et la monnaie ne sont pas le net), `reason` = le **motif signé**, `userId` = l'acteur ;
- **MTN MoMo** → `Shift.momoFloat` **décrémenté** du montant MoMo ; **Orange Money** → `Shift.orangeFloat` décrémenté ; si le flottant est **insuffisant** → refus explicite `insufficient-momo-float` / `insufficient-orange-float` (on ne rend pas ce que la caisse n'a pas encaissé) ;
- **crédit** → **aucun** mouvement d'argent : la dette est soldée (`D7`) ;
- les espèces ne rejoignent **jamais** un flottant mobile et un flottant mobile n'est **jamais** touché par une remise en espèces (`RG-025`).

**D9 — Deux agrégats distincts (point Accounting).** `src/server/cash/shift-math.ts` sert aujourd'hui **un seul** filtre (`isPaidSale`). Il faut **deux** notions :
- **agrégat de caisse** (ce qui est réellement entré/sorti du tiroir) : la vente **restée encaissée** compte **même si elle est désormais `REFUNDED`** (l'argent est entré dans son shift) ; le remboursement est une **sortie** (`ShiftCashMovement` type `REFUND`) ;
- **agrégat commercial / chiffre d'affaires** : les ventes `REFUNDED` sont **exclues** (une vente remboursée n'est pas du CA).
Aucune vente ne doit être **comptée deux fois** : le reçu d'encaissement d'une vente remboursée et le mouvement de remboursement ne peuvent pas se compenser dans le **même** shift. Test obligatoire (voir `D11`).

**D10 — `AuditLog`.** Action **`SALE_REFUNDED`**, **liste blanche** : `saleId`, `invoiceNo`, `totalAmount`, `cashAmount`, `momoAmount`, `orangeAmount`, `creditAmount`, `reason` (motif **signé**), `loyaltyPointsRestored`, `stockRestored`, `authorId`, horodatage. **Jamais** de PIN, de hash, de référence mobile ni de donnée sensible. Écrit dans la **même transaction** que l'opération métier. `AuditLog` reste **append-only** (`SEC-01`) : **0** `update`/`delete`/`deleteMany`.

**D11 — Tests obligatoires** (fichier `src/lib/__tests__/p38c-*.test.ts` + preuve HTTP opt-in `P38C_HTTP_PROOF=1`) :
1. **caisse, même shift** : vente cash 11 500 puis remboursement → attendu du tiroir du shift = **0** (et **non** −11 500) ;
2. **caisse, shifts différents** : vente dans un shift **clôturé**, remboursement dans le shift courant → attendu de l'ancien shift = **+11 500**, attendu du nouveau = **−11 500** ;
3. **chiffre d'affaires** : après remboursement, le CA de la période est **0** pour cette vente (agrégat commercial) ;
4. **stock** : `currentStock` réintégré, mouvements `SALE_CANCEL` **positifs** au `unitCost` figé, **lot de restitution** créé, invariant « Σ lots = currentStock » **vrai** ;
5. **fidélité** : points restitués, solde **plancher 0** (un solde inférieur aux points gagnés ne descend pas sous 0) ;
6. **dette de crédit** : dette `PAID`, `paidAmount = totalAmount`, encours du client **réduit** ;
7. **flottants** : MoMo/OM décrémentés ; refus si flottant **insuffisant** ;
8. **gardes** : sans jeton → refus ; jeton d'une **autre portée** → refus ; jeton `REFUND` lié à **une autre vente** → refus ; jeton **rejoué** → refus ; motif non concordant → refus ; vente déjà `REFUNDED` → refus ; ticket `OPEN` → refus ; **pas** de shift ouvert → refus ;
9. **audit** : une entrée `SALE_REFUNDED`, en liste blanche, sans donnée sensible ; `AuditLog` **append-only** ;
10. **atomicité** : rollback intégral si une étape échoue (aucun stock réintégré, aucune dette soldée, aucun flottant décrémenté, aucune vente passée en `REFUNDED`).

**D12 — Écran.** Route **`/pos/refunds`** (permission `checkout`, §16.11 — rattachement déjà fait) :
- liste des ventes remboursables (`PAID`), **30 derniers jours**, **recherche par numéro de reçu** ou **client** (nom/téléphone) ;
- action « Rembourser » → saisie du **motif** → **PIN Manager** (portée `REFUND`, **liée à la vente**) → **récapitulatif** de ce qui va être remboursé (montants par mode, points restitués, dette soldée, articles réintégrés) → confirmation ;
- **aucun reçu imprimable** dans ce sous-lot (le **reçu de remboursement** relève de `P4.2`/`FCT-704`) : un récapitulatif à l'écran suffit ;
- **accessibilité** : cibles ≥ 48 px, libellés **traduits** (namespace i18n dédié `refunds` — FR/EN **strictement symétriques**), `aria-live` sur l'état, **aucun bouton désactivé** hors opération en cours (`AD-08`), motif et PIN jamais journalisés.
- **Entrée de navigation** : « Remboursements » → `/pos/refunds`, capability `checkout`. Le fichier `src/lib/shell/navigation.ts` et `src/components/shell/nav-icons.tsx` appartiennent à `p1-socle` : **accord architecte accordé pour ce sous-lot** (à consigner dans `SUIVI.md` §5 par l'architecte) — modifie **uniquement** ces deux fichiers et le namespace `nav`, rien d'autre.

## 4. Périmètre de fichiers

**Écriture autorisée** : `src/app/(pos)/**` · `src/components/pos/**` · `src/server/sales/**` · `src/server/cash/**` · `src/lib/pos-*.ts` · `src/lib/manager-authorization.ts` · `src/lib/__tests__/p38c-*.test.ts` · `locales/fr.json` et `locales/en.json` (namespace **`refunds`** + `nav` + `pos` au besoin) · `src/lib/shell/navigation.ts` et `src/components/shell/nav-icons.tsx` (accord ci-dessus).

**Interdit** : `prisma/**` · `scripts/**` · `src/lib/**` hors `pos-*` et `manager-authorization.ts` · `src/server/{auth,users,stock,purchase,customers,analytics}/**` · `src/components/shell/**` **saute** les deux fichiers expressément autorisés ci-dessus · autres groupes de routes · `public/**` · `src/middleware.ts` · documents contractuels · `PLAN.md` · `SUIVI.md` · `vitest.config.ts` · aucune dépendance npm nouvelle.

## 5. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` · `npm run quality:todos` (**0**) · `npm run db:reset` puis `npm run db:verify` (**132/132**) · parité i18n · preuves HTTP **une par une** : `P38C` (ta preuve, opt-in), puis non-régression `P38B` (5/5), `P38A` (9/9), `P37` (10/10), `P36` (12/12), `P33` (14/14), `P34` (8/8), `P34b` (7/7).

> **Règle de protocole (`PLAN.md` §3)** : après **tout** `npm run db:reset`, **redémarrer le serveur** (`npm run start`, en tâche de fond) avant de rejouer une preuve HTTP. Les preuves se rejouent **une par une**.

## 6. Rapport (4 parties)

1. **Traçabilité** : `FCT-408`, `RG-001`, `RG-022`, `RG-025`, `SEC-01`, `SEC-02`, `NFR-06` → `fichier:ligne` → implémentation (+ `D1`→`D12`).
2. **Commandes exécutées et résultats chiffrés** (dont les 10 tests obligatoires de `D11`).
3. **Écarts et points à valider** restants (ou « aucun »).
4. **Non fait** et pourquoi (attendu : reçu de remboursement et remboursement **partiel** → `P4.2` ; carnet de dettes → `P4.1` ; dashboard → `P4.3`).

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md`/`SUIVI.md`.

# Brief `P13.3` — `p3-caisse` — lecture de console pour l'écran `/admin/registers`

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Sous-lot `P13.3` — phase 13. Complément **serveur** du lot `P13.3` (l'écran est
> livré par `p1-socle` en parallèle).

---

## 0. Mandat

Livrer **une seule** fonction de lecture : la **console des caisses** que
l'écran `/admin/registers` consommera.

Vous ne livrez **pas** l'interface (dépôt `p1-socle`).

---

## 1. Contrat **strict** (consommé tel quel par l'écran)

Dans `src/server/cash/shifts.ts` (dépôt `p3-caisse`), ajouter :

```ts
/** Caisse affichée dans la console d'administration des caisses. */
export interface AdminRegisterView {
  /** Identifiant de la caisse. */
  readonly id: string;
  /** Nom de la caisse. */
  readonly name: string;
  /** `false` si la caisse est désactivée (elle reste affichée : `FCT-207`). */
  readonly isActive: boolean;
  /** `true` si un shift est ouvert sur cette caisse. */
  readonly hasOpenShift: boolean;
  /** Nombre de shifts portés par la caisse (historique). */
  readonly shiftCount: number;
  /** **Volume de ventes** de la caisse. */
  readonly salesCount: number;
}

/**
 * Liste les caisses pour la console d'administration — `FCT-206`.
 * ...
 */
export async function listRegistersForAdmin(): Promise<AdminRegisterView[]>
```

- Tri : **par nom** (ascendant), comme `listRegisters()`.
- **Toutes** les caisses sont renvoyées, y compris les **désactivées** (une
  caisse qui a servi reste visible : `FCT-207`).
- Les **comptes** (`shiftCount`, `salesCount`) sont calculés **en base**
  (`_count` / agrégation), **pas** en JS : aucun `findMany` de toutes les
  ventes en mémoire.
- **Aucune écriture** : fonction **lectrice** pure.

---

## 2. Contraintes

- TypeScript **strict**, zéro `any` implicite, zéro TODO/FIXME/placeholder.
- Ne modifie **que** `src/server/cash/shifts.ts` (et, si tu le juges
  indispensable, `src/server/cash/guards.ts` — **pas** d'autre chose).
- Ne touche **pas** : `src/lib/**` · `src/app/**` · `src/components/**` ·
  `src/server/auth/**` · `prisma/**` · `scripts/**` · `docs/**` · `locales/**` ·
  les fichiers contractuels (CDC, `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`,
  `TEMPLATE_RECU.md`, `PLAN.md`, `SUIVI.md`).
- Aucun commit git.

---

## 3. Contrôles

```
npx tsc --noEmit    # 0 erreur pour VOS fichiers (le dépôt de `p1-socle` peut
                    # être en cours : signale explicitement tout écart)
npm run lint        # 0 avertissement
npm run quality:todos
```

---

## 4. Rapport (les **4** parties, `AGENTS.md` § 4)

1. Tableau de traçabilité (`FCT-206`, `FCT-207`, `NFR-01`) → `fichier:ligne`.
2. Commandes exécutées et résultats réels.
3. Écarts et points à valider.
4. Non fait et raison.

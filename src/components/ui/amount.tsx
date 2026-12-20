import * as React from "react";

import { formatFCFA, type FCFAAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Affichage canonique d'un montant en FCFA — `RG-029` + `UI-04`.
 *
 * Ce composant est le **point d'entrée unique** pour afficher un montant dans
 * l'application : il applique simultanément
 *  - le formatage `formatFCFA()` (FCFA sans décimales, séparateur de milliers en
 *    espace insécable) ;
 *  - les chiffres **tabulaires** (`font-variant-numeric: tabular-nums`) qui
 *    alignent les colonnes de montants (caisse, tickets, rapports) et évitent
 *    tout « jitter » de largeur lors des mises à jour.
 *
 * ## Rôle typographique (`CDC v2.32` § 4.3, n° 4)
 *
 * Le montant porte le rôle `body` par défaut et le rôle `title` dans les
 * contextes de mise en avant (total de ticket, solde d'une fiche). Le rôle
 * est **écrasé** par une classe de taille passée par l'appelant : la
 * primitive ne verrouille jamais la taille d'un montant.
 *
 * Les montants sont acceptés en `Prisma.Decimal`, `number` ou `string` : aucune
 * conversion en `Float` n'est effectuée.
 */
export interface AmountProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Montant à afficher. */
  readonly value: FCFAAmount | null | undefined;
  /** Masque le suffixe ` FCFA` (utile dans les tableaux à colonne « montant »). */
  readonly withCurrency?: boolean;
  /** Rôle typographique du montant (`body` par défaut). */
  readonly size?: "body" | "title";
}

const Amount = React.forwardRef<HTMLSpanElement, AmountProps>(
  ({ className, value, withCurrency = true, size = "body", ...props }, ref) => (
    <span
      ref={ref}
      className={cn(
        "text-amount tabular-nums",
        size === "title" ? "type-title" : "type-body",
        className,
      )}
      {...props}
    >
      {formatFCFA(value, { withCurrency })}
    </span>
  ),
);
Amount.displayName = "Amount";

export { Amount };

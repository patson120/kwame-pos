"use client";

import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";

import { ExpenseForm } from "@/components/expenses/expense-form";
import { SkeletonRows } from "@/components/analytics/pattern-kit";

/**
 * **Section de saisie et de registre** des dépenses — `FCT-801`, `D5`, `D6`
 * de l'architecte (sous-lot `P4.3`), et `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## Le **squelette** couvre le rechargement du registre (`P10.3`)
 *
 * L'enregistrement d'une dépense **rafraîchit** le registre : le serveur
 * relit la dépense, et l'écran doit refléter l'état réel en base. Le
 * rafraîchissement est fait dans une **transition** React — le composant sait
 * donc que le registre est en cours de rechargement, et pose un
 * **squelette** à sa place le temps du calcul.
 *
 * ## La donnée reste **côté serveur**
 *
 * Le registre lui-même est rendu **par le serveur** : il est passé en
 * `children` par la page. Le composant n'affiche jamais de donnée calculée
 * par lui — il ne fait que masquer le registre le temps du rechargement,
 * puis le laisse apparaître.
 *
 * ## Les écritures restent **des Server Actions** (`NFR-03`)
 *
 * Le formulaire déclenche la Server Action des dépenses, dont la permission
 * `management` est revérifiée côté serveur (`D4`). Le composant ne touche
 * **jamais** à la base.
 */

/** Propriétés de la section des dépenses. */
export interface ExpenseSectionProps {
  /** Date du jour d'affaires, pré-remplie dans le champ « date ». */
  readonly today: string;
  /** Registre des dépenses, rendu par le serveur. */
  readonly children: ReactNode;
}

/**
 * Section de saisie et de registre des dépenses.
 *
 * @param props Propriétés de la section.
 * @returns La section.
 */
export function ExpenseSection({ today, children }: ExpenseSectionProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  /**
   * Rafraîchit le registre après l'enregistrement d'une dépense.
   */
  function refresh(): void {
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6" aria-busy={isPending}>
      <ExpenseForm today={today} onSaved={refresh} />

      {isPending ? (
        /*
         * Le **squelette** remplace le registre pendant le rechargement : la
         * forme des lignes attendues est déjà visible, et le registre ne
         * clignote pas.
         */
        <SkeletonRows rows={4} />
      ) : (
        children
      )}
    </div>
  );
}

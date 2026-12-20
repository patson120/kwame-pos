"use client";

import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";

import { AuditFilters } from "@/components/audit/audit-filters";
import { SkeletonRows } from "@/components/analytics/pattern-kit";
import { buildAuditHref, type AuditQueryState } from "@/lib/audit-query";
import type { AuditUserOption } from "@/lib/audit-types";

/**
 * **Section de consultation** du journal d'audit — `FCT-805`, `SEC-01`,
 * `SEC-04`, et `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## Pourquoi un composant **client**
 *
 * Les filtres déclenchent une **navigation** (le filtrage est appliqué
 * **côté serveur** — `D6`). C'est cette navigation qui rend le **squelette**
 * possible : le composant enchaîne le `router.push` dans une **transition**
 * React, et sait donc que le journal est en cours de rechargement.
 *
 * ## Le squelette est **pendant** la navigation, rien de plus
 *
 * La table elle-même est rendue **par le serveur** : elle est passée en
 * `children` par la page. Le composant n'affiche donc **jamais** de donnée
 * calculée par lui — il ne fait que masquer la table le temps du
 * rechargement, puis la laisse apparaître.
 *
 * ## La lecture reste **pure** (`D5`)
 *
 * Le journal est **append-only** (`SEC-01`) : ce composant n'écrit rien, il
 * ne fait que naviguer.
 */

/** Propriétés de la section de consultation. */
export interface AuditLogSectionProps {
  /** État de filtration courant (issu de l'URL). */
  readonly state: AuditQueryState;
  /** Utilisateurs proposés par le filtre « utilisateur ». */
  readonly users: readonly AuditUserOption[];
  /** Actions proposées par le filtre « action ». */
  readonly actions: readonly string[];
  /** Actions d'export, partagées avec l'état des filtres. */
  readonly exports?: ReactNode;
  /** Table du journal, rendue par le serveur. */
  readonly children: ReactNode;
}

/**
 * Section de consultation du journal d'audit.
 *
 * @param props Propriétés de la section.
 * @returns La section.
 */
export function AuditLogSection({
  state,
  users,
  actions,
  exports,
  children,
}: AuditLogSectionProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  /**
   * Navigue vers une nouvelle URL du journal, dans une transition.
   *
   * @param next État de filtration cible.
   */
  function navigate(next: AuditQueryState): void {
    startTransition(() => {
      router.push(buildAuditHref(next));
    });
  }

  return (
    <div className="flex flex-col gap-4" aria-busy={isPending}>
      <AuditFilters
        state={state}
        users={users}
        actions={actions}
        onNavigate={navigate}
        footer={exports}
      />

      {isPending ? (
        /*
         * Le **squelette** remplace la table pendant le rechargement : la
         * forme des lignes attendues est déjà visible, et le journal ne
         * clignote pas.
         */
        <SkeletonRows rows={6} />
      ) : (
        children
      )}
    </div>
  );
}

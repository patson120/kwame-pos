"use client";

import { CloudOff, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { SHELL_ROUTE } from "@/lib/pwa/service-worker";
import { cn } from "@/lib/utils";

/**
 * **État hors-ligne explicite** — brique commune de dégradation des écrans de
 * gestion — `FCT-904`, `NFR-07`, `I18N-03`, `CDC v2.32` § 4.3.
 *
 * ## Le composant est **générique**
 *
 * Il ne connaît **aucun** écran, **aucun** métier, **aucune** route métier :
 * il affiche un **titre**, une **explication** et deux **actions**. Les
 * écrans de gestion l'utilisent donc sans écrire la moindre ligne de
 * logique propre.
 *
 * ## Il ne porte **aucun texte** en dur (`I18N-03`)
 *
 * Tous les libellés sont **reçus** par l'appelant, déjà traduits : le
 * composant est donc **agnostique** de la langue, et l'appelant garde la
 * maîtrise de son message. Le composant n'invente **jamais** un texte.
 *
 * ## Il propose toujours un **chemin de sortie**
 *
 * Un écran de gestion hors ligne doit offrir **deux** sorties : **réessayer**
 * (le réseau est peut-être revenu) et **aller à la caisse** (la caisse, elle,
 * continue de fonctionner hors ligne — `FCT-902`). L'action « aller à la
 * caisse » pointe par défaut vers la route **shell** (`/pos`) ; un appelant
 * peut lui substituer son propre gestionnaire.
 *
 * ## L'information ne repose **jamais** sur la seule couleur (`NFR-07`)
 *
 * L'illustration est **décorative** (`aria-hidden`) : le **titre** et la
 * **description** portent le sens, en texte, et les actions portent leur
 * **libellé**. Un caissier daltonien, ou un écran en noir OLED, lit la même
 * information.
 *
 * ## Le design system — `CDC v2.32` § 4.3
 *
 * L'état est un **bloc** : rayon `rounded-card`, plan `surface-1`, bordure
 * `border-border-subtle`, élévation `shadow-elev-1` (l'élévation est un
 * **accent**, jamais la séparation). Les rôles typographiques sont le
 * design system (`type-heading` pour le titre, `type-body` pour la
 * description). Les **cibles tactiles** sont servies par la primitive
 * `Button`, dont la garantie de **48 × 48 px** est structurelle (`NFR-07`) ;
 * le focus visible est **global** (`globals.css`), donc aucun composant ne
 * porte sa propre classe de focus.
 */

/**
 * Propriétés de l'**état hors-ligne** — `FCT-904`, `I18N-03`.
 */
export interface OfflineScreenStateProps {
  /** Titre de l'état — **déjà traduit** par l'appelant. */
  readonly title: string;
  /** Explication de l'état — **déjà traduite** par l'appelant. */
  readonly description: string;
  /**
   * Libellé de l'action principale (« réessayer ») — **déjà traduit**.
   *
   * L'action n'est rendue que si ce libellé **et** {@link onRetry} sont
   * fournis : un libellé sans action serait un mensonge.
   */
  readonly actionLabel?: string;
  /**
   * Action principale — généralement `router.refresh()`, côté serveur.
   *
   * @example
   * ```tsx
   * <OfflineScreenState
   *   title={t("error.offlineTitle")}
   *   description={t("error.offlineDescription")}
   *   actionLabel={t("error.retry")}
   *   onRetry={() => router.refresh()}
   *   secondaryActionLabel={t("error.goToPos")}
   * />
   * ```
   */
  readonly onRetry?: () => void;
  /**
   * Libellé de l'action secondaire (« aller à la caisse ») — **déjà traduit**.
   */
  readonly secondaryActionLabel?: string;
  /**
   * Action secondaire.
   *
   * Absente, l'action secondaire est un **lien vers la caisse** (`/pos`) :
   * c'est le chemin de sortie standard d'un écran de gestion dégradé.
   */
  readonly onSecondaryAction?: () => void;
  /** Classes supplémentaires de l'état. */
  readonly className?: string;
}

/**
 * Illustration **clay** de l'état hors-ligne — `UI-01`, `UI-03`.
 *
 * Elle est **décorative** (`aria-hidden`) : aucun message n'est porté par
 * l'image. Elle est rendue en **SVG inline** — comme l'état vide illustré du
 * design system — et non en WebP : aucun fichier n'est chargé, aucun moteur
 * 3D n'est lancé (`UI-02`, `CTX-08`).
 *
 * @param props Propriétés de l'illustration.
 * @returns L'illustration décorative.
 */
function OfflineScreenStateIllustration({
  gradientId,
  accentId,
}: {
  /** Identifiant du dégradé principal (unique par instance). */
  readonly gradientId: string;
  /** Identifiant du dégradé d'accent (unique par instance). */
  readonly accentId: string;
}) {
  return (
    <svg
      aria-hidden="true"
      role="presentation"
      viewBox="0 0 160 120"
      className="h-28 w-40"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>

        <linearGradient id={accentId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>

      {/* Ombre portée — l'illustration est posée sur une surface. */}
      <ellipse cx="80" cy="106" rx="46" ry="7" fill="#0F172A" opacity="0.12" />

      {/* Un écran de caisse, **estompé** : il ne peut plus servir l'écran. */}
      <rect
        x="38"
        y="24"
        width="84"
        rx="8"
        ry="8"
        height="64"
        fill={`url(#${gradientId})`}
        opacity="0.28"
      />
      <rect x="50" y="38" width="60" height="8" rx="4" fill="#0F766E" opacity="0.35" />
      <rect x="50" y="54" width="42" height="7" rx="3.5" fill="#0F766E" opacity="0.25" />
      <rect x="50" y="68" width="52" height="7" rx="3.5" fill="#0F766E" opacity="0.25" />

      {/* Le badge « réseau coupé » — le poste travaille sans serveur. */}
      <circle cx="116" cy="40" r="21" fill="#FFFFFF" stroke="#0F766E" strokeWidth="4" />
      <line x1="105" y1="51" x2="127" y2="29" stroke="#C52020" strokeWidth="5" strokeLinecap="round" />

      {/* La caisse, elle, **continue** : la pièce reste à portée de main. */}
      <circle cx="42" cy="78" r="13" fill={`url(#${accentId})`} opacity="0.9" />
    </svg>
  );
}

/**
 * Affiche un **état hors-ligne explicite** — `FCT-904`, `NFR-07`.
 *
 * @param props Propriétés de l'état.
 * @returns L'état hors-ligne.
 */
export function OfflineScreenState({
  title,
  description,
  actionLabel,
  onRetry,
  secondaryActionLabel,
  onSecondaryAction,
  className,
}: OfflineScreenStateProps) {
  /*
   * Les identifiants de dégradé sont **assainis** : un `id` SVG ne doit
   * porter que des caractères sûrs (`[a-zA-Z0-9_-]`), et deux états vides
   * coexistant sur un même écran ne doivent jamais partager le même `id`.
   */
  const rawId = useId();
  const suffix = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const gradientId = `offline-state-surface-${suffix}`;
  const accentId = `offline-state-accent-${suffix}`;

  const hasPrimary = actionLabel !== undefined && onRetry !== undefined;

  return (
    <section
      role="alert"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center gap-3 rounded-card border border-border-subtle",
        "bg-surface-1 px-6 py-8 text-center shadow-elev-1",
        className,
      )}
    >
      <OfflineScreenStateIllustration
        gradientId={gradientId}
        accentId={accentId}
      />

      <p className="type-heading text-foreground">{title}</p>

      <p className="type-body text-muted-foreground">{description}</p>

      {hasPrimary || secondaryActionLabel !== undefined ? (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          {hasPrimary ? (
            <Button variant="accent" onClick={onRetry}>
              <RefreshCw aria-hidden="true" />
              {actionLabel}
            </Button>
          ) : null}

          {secondaryActionLabel === undefined ? null : onSecondaryAction ===
            undefined ? (
            <Button asChild variant="outline">
              <Link href={SHELL_ROUTE}>{secondaryActionLabel}</Link>
            </Button>
          ) : (
            <Button variant="outline" onClick={onSecondaryAction}>
              <CloudOff aria-hidden="true" />
              {secondaryActionLabel}
            </Button>
          )}
        </div>
      ) : null}
    </section>
  );
}

import type { ReactNode } from "react";

import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * **Grappe de contenu** des écrans stock — `CDC v2.32` § 4.3, règle 3 de la
 * passe de restructuration (« grappes de contenu »).
 *
 * ## Jamais de contenu qui coule sur le fond
 *
 * Chaque section de l'écran est une **carte** : `surface-1`, `rounded-card`,
 * `border-border-subtle`, `elev-1`. Le fond de l'écran ne reçoit jamais de
 * texte ni de contrôle — il porte la **hiérarchie** (plan 0), pas le
 * contenu (plan 1).
 *
 * ## Un **en-tête** à trois éléments
 *
 * L'en-tête porte le **titre** de la section (rôle `heading`), son
 * **description** (rôle `body`, atténué) et l'**action** de la section —
 * placée à **droite**, pour que l'œil suive la ligne de titre avant de
 * découvrir le geste. L'action est fournie par l'appelant : c'est lui qui
 * décide si elle est **primaire** (couleur de marque) ou **secondaire**
 * (`ghost` / `outline`) — une seule action primaire par écran.
 *
 * ## Un **pied** optionnel
 *
 * Le pied porte la pagination, la légende ou le rappel de contexte : il
 * reste dans la même grappe, il ne flotte pas sur le fond.
 *
 * @param props Propriétés de la section.
 * @returns La section.
 */
export interface InventorySectionProps {
  /** Titre de la section — **déjà traduit** par l'appelant. */
  readonly title: string;
  /** Description de la section — **déjà traduite** par l'appelant. */
  readonly description?: string;
  /** Icône décorative de la section (`aria-hidden` par convention). */
  readonly icon?: ReactNode;
  /** Action de la section, placée à droite de l'en-tête. */
  readonly action?: ReactNode;
  /** Pied de la section (pagination, légende, rappel). */
  readonly footer?: ReactNode;
  /** Contenu de la section. */
  readonly children: ReactNode;
  /** Classes supplémentaires de la carte. */
  readonly className?: string;
}

/**
 * Grappe de contenu.
 *
 * @param props Propriétés de la section.
 * @returns La section.
 */
export function InventorySection({
  title,
  description,
  icon,
  action,
  footer,
  children,
  className,
}: InventorySectionProps) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="flex-row items-start justify-between gap-3 p-4 sm:p-5">
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle className="type-heading flex items-center gap-2 text-foreground">
            {icon}
            <span className="truncate">{title}</span>
          </CardTitle>

          {description === undefined ? null : (
            <p className="type-body text-muted-foreground">{description}</p>
          )}
        </div>

        {action === undefined ? null : (
          <div className="flex shrink-0 items-center gap-2">{action}</div>
        )}
      </CardHeader>

      <CardContent className="p-4 pt-0 sm:p-5 sm:pt-0">{children}</CardContent>

      {footer === undefined ? null : (
        <CardFooter className="p-4 pt-0 sm:p-5 sm:pt-0">{footer}</CardFooter>
      )}
    </Card>
  );
}

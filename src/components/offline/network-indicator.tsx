"use client";

/*
 * Le runtime JSX est **automatique** : `tsconfig.json` déclare
 * `"jsx": "react-jsx"` et `vitest.config.ts` impose
 * `oxc.jsx.runtime: "automatic"` — le JSX est compilé en `jsx(...)`
 * (et non en `React.createElement`). Aucun import de React n'est donc
 * nécessaire : le rendu par `react-dom/server` s'en passe.
 */
import { useTranslations } from "next-intl";

import {
  resolveNetworkIndicator,
  type NetworkIndicatorModel,
} from "@/lib/offline/network-indicator";
import { cn } from "@/lib/utils";

import { useNetworkStatus } from "./use-network-status";
import { usePendingSalesCount } from "./use-pending-sales-count";
import { useServerReachability } from "./use-server-reachability";

/**
 * **Indicateur réseau permanent** — `FCT-904`, `D1`, `D2`, `D3`, `D10`,
 * `D12`, `NFR-07`.
 *
 * ## Il est **permanent**
 *
 * L'indicateur est ancré dans l'**en-tête** du shell : il est donc présent
 * en permanence, sur **tous** les écrans et sur **tous** les formats
 * (`D1`). « Permanent » ne veut pas dire « alarmant » : l'état nominal est
 * rendu **discret** (`D2`).
 *
 * ## Il annonce le nombre **exact**
 *
 * Hors ligne, l'indicateur porte le nombre **exact** de ventes locales en
 * attente de synchronisation (`D2`). Ce nombre vient de la **base locale** :
 * le composant ne déclenche **aucune requête** et ne produit **aucune**
 * écriture (`D3`, `D13`).
 *
 * ## Il ne **ment** jamais sur l'état du poste (`FCT-904`)
 *
 * Trois états sont distingués, et non deux :
 *
 * | État | Constat | Libellé |
 * | :--- | :--- | :--- |
 * | réseau **coupé** | `navigator.onLine` est `false` | « Hors-ligne — … » |
 * | réseau **présent**, serveur **muet** | la sonde a échoué | « Serveur injoignable — … » |
 * | réseau **présent**, serveur **joignable** | la sonde a répondu | « En ligne — … » |
 *
 * Le nombre de ventes en attente est affiché **dès qu'il est non nul**,
 * y compris **en ligne** : juste après une reconnexion, la file peut
 * contenir des ventes qui n'ont pas encore été poussées, et les masquer
 * ferait croire qu'elles sont perdues (`FCT-904`).
 *
 * ## Il est un **état**, pas une action
 *
 * L'indicateur est annoncé (`role="status"`, `aria-live="polite"`) ; le
 * bouton du Mode ENEO Outage est une **action** (`aria-pressed`). Les deux
 * ne peuvent donc pas être confondus, ni visuellement ni pour un lecteur
 * d'écran (`D10`).
 *
 * ## L'information ne repose **jamais** sur la seule couleur
 *
 * L'icône (🌐 / ⚠️ / 📡) **et** le libellé portent le sens de l'état : un
 * caissier daltonien, ou un écran en noir OLED, lit la même information
 * (`D12`).
 *
 * ## Le design system — `CDC v2.32` § 4.3
 *
 * L'indicateur est un **indicateur** : son rayon est donc la **pastille**
 * (`rounded-pill`), comme les badges et les pastilles d'état. Les couleurs
 * portent les **jetons de rôle** du design system — `warning` pour les états
 * dégradés (réseau coupé **et** serveur injoignable : `border-warning/60` ·
 * `bg-warning-subtle` · `text-warning`), `surface-1` et `muted-foreground`
 * pour l'état nominal. Aucun aplat Tailwind brut n'est employé, et le thème
 * OLED (`.dark`) s'applique donc **sans condition** : les jetons portent
 * déjà leurs deux valeurs.
 */

/**
 * Icône de l'état **en ligne** — `FCT-904`.
 *
 * L'emoji est celui du CDC (« 🌐 En ligne ») : il est **décoratif**
 * (`aria-hidden`), le libellé porteur du sens.
 */
const ONLINE_ICON = "🌐";

/**
 * Icône de l'état **hors ligne** — `FCT-904`.
 *
 * L'emoji est celui du CDC (« ⚠️ Hors-ligne — N ventes en attente ») : il
 * est **décoratif** (`aria-hidden`), le libellé porteur du sens.
 */
const OFFLINE_ICON = "⚠️";

/**
 * Icône de l'état **serveur injoignable** — `FCT-904`.
 *
 * L'antenne distingue visuellement le « réseau présent mais serveur muet »
 * du « réseau coupé » : l'information reste portée par le **libellé**, mais
 * l'icône redouble la distinction (`D12`).
 */
const UNREACHABLE_ICON = "📡";

/**
 * Propriétés de l'indicateur **rendu** — `FCT-904`.
 */
export interface NetworkIndicatorViewProps {
  /** Modèle calculé (ton et compteur connu). */
  readonly model: NetworkIndicatorModel;
  /** Libellé **déjà traduit** de l'état. */
  readonly label: string;
}

/**
 * Rend l'icône de l'état — `FCT-904`, `D12`.
 *
 * @param tone Ton de l'indicateur.
 * @returns L'icône décorative.
 */
function indicatorIcon(tone: NetworkIndicatorModel["tone"]): string {
  if (tone === "offline") {
    return OFFLINE_ICON;
  }

  if (tone === "unreachable") {
    return UNREACHABLE_ICON;
  }

  return ONLINE_ICON;
}

/**
 * Rendu de l'indicateur réseau — `FCT-904`, `D2`, `D10`, `D12`.
 *
 * @param props Propriétés du rendu.
 * @returns L'indicateur.
 */
export function NetworkIndicatorView({
  model,
  label,
}: NetworkIndicatorViewProps) {
  const isDegraded = model.tone !== "online";

  return (
    <span
      role="status"
      aria-live="polite"
      data-network-tone={model.tone}
      className={cn(
        "inline-flex min-h-touch items-center gap-2 rounded-pill border px-3 type-body font-medium",
        isDegraded
          ? "border-warning/60 bg-warning-subtle text-warning"
          : "border-border-subtle bg-surface-1 text-muted-foreground",
      )}
    >
      <span aria-hidden="true">{indicatorIcon(model.tone)}</span>

      <span className="whitespace-nowrap">{label}</span>
    </span>
  );
}

/**
 * Indicateur réseau permanent — `FCT-904`, `D1`, `D2`, `D3`.
 *
 * @returns L'indicateur, avec son libellé.
 */
export function NetworkIndicator() {
  const t = useTranslations("offline");
  const isOnline = useNetworkStatus();
  const { count, isUnavailable } = usePendingSalesCount();
  const { isServerReachable } = useServerReachability();

  const model = resolveNetworkIndicator({
    isOnline,
    pendingCount: count,
    isServerReachable,
  });

  let label = t("indicator.online");

  if (model.tone === "offline") {
    if (model.showsPendingCount && model.pendingCount !== null) {
      label = t("indicator.offline", { count: model.pendingCount });
    } else {
      /*
       * Le compteur est soit en cours de lecture, soit **inaccessible** : dans
       * les deux cas, aucun nombre n'est annoncé — un « 0 » serait un
       * mensonge (`D2`).
       */
      label = isUnavailable
        ? t("indicator.offlineUnavailable")
        : t("indicator.offlineUnknown");
    }
  }

  if (model.tone === "unreachable") {
    if (model.showsPendingCount && model.pendingCount !== null) {
      label = t("indicator.unreachable", { count: model.pendingCount });
    } else {
      label = t("indicator.unreachableUnknown");
    }
  }

  if (model.tone === "online" && model.showsPendingCount && model.pendingCount !== null) {
    /*
     * Le réseau est là et le serveur répond, mais la file n'est **pas vide** :
     * le compteur est donc annoncé — les ventes en attente ne sont pas
     * perdues, elles sont en cours de poussée (`FCT-904`).
     */
    label = t("indicator.onlinePending", { count: model.pendingCount });
  }

  return <NetworkIndicatorView model={model} label={label} />;
}

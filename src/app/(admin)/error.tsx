"use client";

import { useTranslations } from "next-intl";

import { OfflineScreenState } from "@/components/offline/offline-screen-state";

/**
 * **Dégradation explicite des écrans de gestion du segment `(admin)`** —
 * phase 11, étape 3/4 — `FCT-904`, `I18N-03`, `NFR-07`, `UI-07`, `NFR-05`.
 *
 * ## Ce que ce fichier attrape
 *
 * `error.tsx` est la **frontière d'erreur du segment** `(admin)` : elle
 * attrape les erreurs de rendu de `/customers`, `/customers/[id]`, `/debts`,
 * `/admin/audit`, `/admin/expenses` — et de `/admin/settings`, qui partage
 * le même segment. Une frontière **par segment** (et non par page) couvre
 * donc tous les écrans de gestion d'un coup, sans multiplier les fichiers.
 *
 * ## Pourquoi une **dégradation**, et non une erreur brute
 *
 * Le CDC borne le précache au **shell + `/pos`** (garde-fou § 4.1 n° 1) :
 * les écrans de gestion sont **hors-ligne par construction**, c'est voulu.
 * Un écran de gestion coupé du réseau doit donc **dire clairement** qu'il a
 * besoin du réseau, **proposer** de réessayer, et **amener** vers l'écran qui,
 * lui, fonctionne — la caisse (`FCT-902`).
 *
 * Avant ce fichier, ces écrans de gestion affichaient l'**erreur brute** du
 * framework : ni explication, ni issue, ni chemin de sortie.
 *
 * ## Le rendu passe par la brique commune
 *
 * L'état est rendu par `OfflineScreenState` (dépôt `p5-offline`), qui porte
 * le design system livré : `.type-*`, `surface-*`, `elev-1`, `rounded-card`,
 * cible tactile ≥ 48 px (`NFR-07`, `UI-07`), focus visible global. Ce
 * fichier **n'écrit aucun style** : il ne fournit que des **libellés
 * traduits** (`I18N-03`).
 *
 * ## La distinction « réseau coupé » / « autre erreur »
 *
 * Annoncer « hors-ligne » à tort serait **faux** : l'utilisateur chercherait
 * sa connexion alors que le défaut est ailleurs. La cause n'est donc retenue
 * **que** lorsqu'elle est un **échec de transport** — `TypeError: Failed to
 * fetch`, `NetworkError`, `fetch failed` (Node), ou un code système de
 * connexion (`ECONNREFUSED`, `ENOTFOUND`, `ETIMEDOUT`…). Dans tout autre
 * cas, le message reste **neutre et technique** (« une erreur est survenue »).
 *
 * @param props Propriétés de la frontière d'erreur.
 * @returns L'état dégradé de l'écran de gestion.
 */
export default function AdminSegmentError({
  error,
  reset,
}: AdminSegmentErrorProps) {
  const t = useTranslations("management");

  /*
   * La cause n'est lue **qu'une fois** : elle décide entre deux libellés,
   * jamais de la branches de l'écran. Le rendu reste donc identique dans
   * les deux cas — seule l'explication change.
   */
  const networkFailure = isNetworkFailure(error);

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-10">
      <OfflineScreenState
        title={
          networkFailure
            ? t("offline.networkTitle")
            : t("offline.errorTitle")
        }
        description={
          networkFailure
            ? t("offline.networkDescription")
            : t("offline.errorDescription")
        }
        actionLabel={t("offline.retry")}
        onRetry={reset}
        secondaryActionLabel={t("offline.goToPos")}
      />
    </section>
  );
}

/**
 * Propriétés de la **frontière d'erreur** du segment `(admin)`.
 *
 * Le contrat est celui de Next.js (App Router) : l'erreur attrapée et la
 * fonction de réinitialisation du segment.
 */
interface AdminSegmentErrorProps {
  /** Erreur attrapée par la frontière du segment. */
  readonly error: Error & { digest?: string };
  /** Réinitialisation du segment — recharge son rendu. */
  readonly reset: () => void;
}

/**
 * Motifs de message qui marquent un **échec de transport** réseau.
 *
 * Ils couvrent les deux faces du même échec : le `fetch` du navigateur
 * (`Failed to fetch`, `Load failed` — Safari) et celui de Node côté serveur
 * (`fetch failed`).
 */
const NETWORK_MESSAGE_PATTERNS: readonly RegExp[] = [
  /failed to fetch/i,
  /fetch failed/i,
  /load failed/i,
  /network\s*error/i,
  /network request failed/i,
  /\berr_network\b/i,
  /\berr_internet_disconnected\b/i,
];

/**
 * Codes d'erreur système qui marquent un **échec de transport** réseau.
 *
 * Ils sont portés par la **cause** de l'erreur (`error.cause.code`) : le
 * message, lui, ne les contient pas.
 */
const NETWORK_ERROR_CODES: ReadonlySet<string> = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETDOWN",
  "ENETUNREACH",
  "ENOTFOUND",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "ERR_NETWORK",
  "ERR_INTERNET_DISCONNECTED",
  "UND_ERR_SOCKET",
  "UND_ERR_CONNECT_TIMEOUT",
]);

/**
 * Indique si une valeur est un **objet** dont on peut lire des propriétés.
 *
 * @param value Valeur à examiner.
 * @returns `true` si la valeur est un objet non `null`.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Champs utiles d'une erreur, lus **sans jamais la transformer**.
 *
 * @param value Valeur à examiner.
 * @returns Le nom, le message, le code et la cause de l'erreur.
 */
function readErrorFacts(value: unknown): ErrorFacts {
  if (!isRecord(value)) {
    return { name: "", message: "", code: "", cause: undefined };
  }

  return {
    name: typeof value["name"] === "string" ? value["name"] : "",
    message: typeof value["message"] === "string" ? value["message"] : "",
    code: typeof value["code"] === "string" ? value["code"] : "",
    cause: value["cause"],
  };
}

/**
 * Champs utiles d'une erreur.
 */
interface ErrorFacts {
  /** Nom de l'erreur (`TypeError`, `NetworkError`…). */
  readonly name: string;
  /** Message de l'erreur. */
  readonly message: string;
  /** Code d'erreur système, lorsqu'il y en a un. */
  readonly code: string;
  /** Cause de l'erreur, lorsqu'elle en a une. */
  readonly cause: unknown;
}

/**
 * Indique si l'erreur est un **échec de transport réseau**.
 *
 * La recherche est **bornée** en profondeur : une chaîne de causes est
 * parcourue au plus trois niveaux, pour qu'une erreur profonde ne soit
 * jamais lue indéfiniment.
 *
 * @param error Erreur à qualifier.
 * @param depth Profondeur de parcours atteinte.
 * @returns `true` si l'erreur est imputable au réseau.
 */
function isNetworkFailure(error: unknown, depth = 0): boolean {
  if (depth > 3) {
    return false;
  }

  const facts = readErrorFacts(error);

  if (facts.code !== "" && NETWORK_ERROR_CODES.has(facts.code.toUpperCase())) {
    return true;
  }

  if (facts.name === "NetworkError") {
    return true;
  }

  if (
    NETWORK_MESSAGE_PATTERNS.some((pattern) => pattern.test(facts.message))
  ) {
    return true;
  }

  return isNetworkFailure(facts.cause, depth + 1);
}

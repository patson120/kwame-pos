"use client";

import { useTranslations } from "next-intl";

import { OfflineScreenState } from "@/components/offline/offline-screen-state";

/**
 * **Borne d'erreur du segment `admin`** — phase 11, étape 3/4 — `FCT-904`,
 * `I18N-03`, `NFR-07`, `UI-07`, `NFR-05`.
 *
 * ## Ce que la borne couvre
 *
 * Le segment `admin` regroupe les écrans d'**administration des comptes** :
 * `/admin/users` (comptes et employés) et `/admin/roles` (matrice des rôles et
 * des permissions). Les deux sont des **Server Components** à
 * `dynamic = "force-dynamic"` : ils lisent la base au rendu. Une borne
 * d'erreur **au niveau du segment** les couvre donc tous — un seul fichier,
 * une seule dégradation, pas de divergence entre écrans.
 *
 * La charpente du segment (`src/app/admin/layout.tsx` : titre, navigation
 * entre les deux écrans, sélecteur de langue) **reste intacte** : une borne
 * d'erreur remplace les `children` du layout, **pas** le layout lui-même.
 *
 * ## Pourquoi une **dégradation**, et non une erreur brute
 *
 * Le CDC borne le précache au **shell + `/pos`** (garde-fou § 4.1 n° 1) : les
 * écrans de gestion sont **hors-ligne par construction**, c'est voulu. Un
 * écran de gestion coupé du réseau doit donc **dire clairement** qu'il a
 * besoin du réseau, **proposer** de réessayer, et **amener** vers l'écran
 * qui, lui, fonctionne — la caisse (`FCT-902`).
 *
 * Avant ce fichier, ces écrans affichaient l'**erreur brute** du framework :
 * ni explication, ni issue, ni chemin de sortie.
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
 * Annoncer « hors-ligne » à tort serait **faux** : le gérant chercherait sa
 * connexion alors que le défaut est ailleurs. La cause n'est donc retenue
 * **que** lorsqu'elle est un **échec de transport** — `TypeError: Failed to
 * fetch`, `NetworkError`, `fetch failed` (Node), ou un code système de
 * connexion (`ECONNREFUSED`, `ENOTFOUND`, `ETIMEDOUT`…). Dans tout autre
 * cas, le message reste **neutre et technique** (« une erreur est survenue »).
 *
 * ## La détection est **pure et déterministe**
 *
 * Elle ne lit **que** l'erreur reçue (nom, message, code et chaîne de
 * `cause`) : aucune lecture de `navigator.onLine`, aucun état de rendu.
 * Deux conséquences : le rendu est **identique** côté serveur et côté client
 * (pas de divergence d'hydratation), et la décision ne dépend **pas** de
 * l'interface réseau du poste — laquelle décrit le *branchement*, pas la
 * capacité de l'application à répondre (`FCT-904`,
 * `src/components/offline/use-network-status.ts`).
 */

/**
 * Signatures textuelles d'une **défaillance réseau**, telles qu'elles
 * apparaissent dans le nom ou le message d'une erreur — `FCT-904`.
 *
 * Les navigateurs ne formulent pas la même phrase : Chrome et Edge
 * rapportent `Failed to fetch`, Firefox `NetworkError when attempting to
 * fetch resource`, Safari `Load failed`, et Node (actions serveur) `fetch
 * failed` ou `ERR_INTERNET_DISCONNECTED`.
 */
const NETWORK_ERROR_SIGNATURES: readonly string[] = [
  "failed to fetch",
  "fetch failed",
  "networkerror",
  "network request failed",
  "err_internet_disconnected",
  "err_network",
  "load failed",
];

/**
 * Codes d'erreur **système** qui marquent un échec de transport réseau.
 *
 * Ils sont portés par le champ `code` de l'erreur (ou par celui de sa
 * `cause`) : le message, lui, ne les contient pas.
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
 * Profondeur maximale de la chaîne de `cause` parcourue — une erreur réseau
 * peut être enveloppée par une ou deux couches (routeur, action serveur).
 */
const MAX_CAUSE_DEPTH = 4;

/**
 * Propriétés de la **borne d'erreur** du segment `admin` — contrat Next.js
 * App Router : `error` et `reset` sont fournis par le framework.
 */
interface AdminErrorProps {
  /** Erreur capturée — masquée par le framework en production côté serveur. */
  readonly error: Error & { readonly digest?: string };
  /** Rejoue le rendu du segment (`reset`). */
  readonly reset: () => void;
}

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
 * Détermine si une erreur **prouve** une défaillance réseau.
 *
 * La recherche est **bornée** en profondeur : la chaîne de `cause` est
 * parcourue au plus {@link MAX_CAUSE_DEPTH} niveaux, pour qu'une erreur
 * profonde ne soit jamais lue indéfiniment.
 *
 * @param error Erreur à qualifier.
 * @param depth Profondeur de parcours atteinte.
 * @returns `true` si l'erreur est imputable au réseau.
 */
function isNetworkFailure(error: unknown, depth = 0): boolean {
  if (depth > MAX_CAUSE_DEPTH) {
    return false;
  }

  const facts = readErrorFacts(error);

  if (facts.code !== "" && NETWORK_ERROR_CODES.has(facts.code.toUpperCase())) {
    return true;
  }

  const signatures = [facts.name, facts.message].map((signature) =>
    signature.toLowerCase(),
  );

  if (
    signatures.some((signature) =>
      NETWORK_ERROR_SIGNATURES.some((known) => signature.includes(known)),
    )
  ) {
    return true;
  }

  return isNetworkFailure(facts.cause, depth + 1);
}

/**
 * Borne d'erreur du segment `admin` — `/admin/users` et `/admin/roles`.
 *
 * @param props Propriétés de la borne.
 * @returns L'état dégradé, avec les deux sorties (réessayer / caisse).
 */
export default function AdminError({ error, reset }: AdminErrorProps) {
  const t = useTranslations("admin.offline");
  const tCommon = useTranslations("common");

  const offline = isNetworkFailure(error);
  const title = offline ? t("title") : t("errorTitle");
  const description = offline ? t("description") : t("errorDescription");

  return (
    <section className="flex flex-col gap-6">
      {/*
        Le titre est porté deux fois : par le titre de niveau 2 (réservé aux
        lecteurs d'écran, pour la structure du document) et par l'état dégradé
        lui-même, qui l'affiche visiblement — même schéma que l'état vide
        illustré (`not-found.tsx`).
      */}
      <h2 className="sr-only">{title}</h2>

      <OfflineScreenState
        title={title}
        description={description}
        actionLabel={tCommon("retry")}
        onRetry={reset}
        secondaryActionLabel={t("goToPos")}
      />
    </section>
  );
}

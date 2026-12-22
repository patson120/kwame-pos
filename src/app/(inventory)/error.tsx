"use client";

import { useTranslations } from "next-intl";

import { OfflineScreenState } from "@/components/offline/offline-screen-state";

/**
 * **Borne d'erreur du segment `(inventory)`** — `FCT-904`, `NFR-07`,
 * `I18N-03`, `CDC v2.32` § 4.3.
 *
 * ## Ce que la borne couvre
 *
 * Le segment `(inventory)` regroupe les écrans de **gestion du stock** :
 * `/inventory` (catalogue), `/inventory/movements` (journal des mouvements) et
 * `/suppliers` (fournisseurs, bons de commande, dettes). Les trois sont des
 * **Server Components** à `dynamic = "force-dynamic"` : ils lisent la base au
 * rendu. Une borne d'erreur **au niveau du segment** les couvre donc tous —
 * un seul fichier, une seule dégradaison, pas de divergence entre écrans.
 *
 * ## La règle : **dire la vérité sur la cause**
 *
 * Une erreur de rendu n'est **pas** nécessairement une erreur réseau. Le
 * poste peut tomber sur une panne de base, un défaut applicatif ou une
 * violation de contrainte — dans ces cas, annoncer « vous êtes hors-ligne »
 * serait **faux**, et enverrait le gérant chercher un problème réseau qui
 * n'existe pas.
 *
 * La borne distingue donc les deux cas, et **n'annonce « hors-ligne » que
 * lorsque l'erreur le prouve** :
 *
 * | Cas | Ce qui est affiché |
 * | :--- | :--- |
 * | **Réseau coupé** — l'erreur porte une signature réseau (`Failed to fetch`, `NetworkError`, …) | message explicite : l'écran a besoin du réseau, **la caisse continue de fonctionner** |
 * | **Autre erreur** — rien ne prouve une panne réseau | message **neutre et technique** : « une erreur est survenue », sans mention de réseau |
 *
 * ## La détection est **pure et déterministe**
 *
 * Elle ne lit **que** l'erreur reçue (nom, message et chaîne de `cause`) :
 * aucune lecture de `navigator.onLine`, aucun état de rendu, aucune
 * dépendance à l'environnement. Deux conséquences :
 *
 * - le rendu est **identique** côté serveur et côté client (pas de divergence
 *   d'hydratation) ;
 * - la décision ne dépend **pas** de l'interface réseau du poste — laquelle,
 *   d'après la doctrine du dépôt (`FCT-904`, `src/components/offline/
 *   use-network-status.ts`), décrit le *branchement*, pas la capacité de
 *   l'application à répondre. Elle ne peut donc pas, à elle seule, qualifier
 *   une erreur de « réseau coupé ».
 *
 * ## Les **deux sorties** sont toujours proposées
 *
 * Un écran de gestion dégradé doit toujours offrir un chemin de sortie :
 * **réessayer** (`reset()` — rejoue le rendu du segment) et **aller à la
 * caisse** (`/pos`), qui, elle, fonctionne hors ligne (`FCT-902`). La seconde
 * action est un **lien** vers `/pos` : il reste ouvrable au clavier, au
 * clic droit et dans un onglet séparé.
 *
 * ## Le **shell** reste intact
 *
 * Une borne d'erreur de **segment** remplace les `children` du layout
 * supérieur, **pas** le layout lui-même : l'en-tête, l'indicateur réseau et
 * la navigation restent donc visibles — le lien vers la caisse est atteignable
 * même depuis l'écran d'erreur.
 *
 * @see {@link OfflineScreenState} — brique commune de dégradation (`p5-offline`).
 */

/**
 * Signatures d'une **défaillance réseau**, telles qu'elles apparaissent dans
 * le nom ou le message d'une erreur — `FCT-904`.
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
 * Profondeur maximale de la chaîne de `cause` parcourue — une erreur réseau
 * peut être enveloppée par une ou deux couches (routeur, action serveur).
 */
const MAX_CAUSE_DEPTH = 4;

/**
 * Réunit les **signatures textuelles** d'une erreur : son nom, son message et
 * ceux de toutes les `cause` imbriquées.
 *
 * @param error Erreur à inspecter.
 * @param depth Profondeur courante dans la chaîne de `cause`.
 * @returns Signatures en minuscules, de la cause la plus externe à la plus profonde.
 */
function collectErrorSignatures(error: Error, depth = 0): string[] {
  const signatures = [error.name, error.message];

  if (depth < MAX_CAUSE_DEPTH && error.cause instanceof Error) {
    signatures.push(...collectErrorSignatures(error.cause, depth + 1));
  }

  return signatures.map((signature) => signature.toLowerCase());
}

/**
 * Détermine si une erreur **prouve** une défaillance réseau.
 *
 * @param error Erreur capturée par la borne.
 * @returns `true` si l'erreur porte une signature réseau.
 */
function isNetworkFailure(error: Error): boolean {
  return collectErrorSignatures(error).some((signature) =>
    NETWORK_ERROR_SIGNATURES.some((known) => signature.includes(known)),
  );
}

/**
 * Propriétés de la borne d'erreur du segment `(inventory)` — contrat Next.js
 * App Router : `error` et `reset` sont fournis par le framework.
 */
interface InventoryErrorProps {
  /** Erreur capturée — masquée par le framework en production côté serveur. */
  readonly error: Error & { readonly digest?: string };
  /** Rejoue le rendu du segment (`reset`). */
  readonly reset: () => void;
}

/**
 * Borne d'erreur du segment `(inventory)` — `/inventory`,
 * `/inventory/movements` et `/suppliers`.
 *
 * @param props Propriétés de la borne.
 * @returns L'état dégradé, avec les deux sorties (réessayer / caisse).
 */
export default function InventoryError({ error, reset }: InventoryErrorProps) {
  const t = useTranslations("inventory.offline");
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

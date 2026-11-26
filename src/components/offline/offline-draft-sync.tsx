"use client";

import { useEffect, useRef } from "react";

import { usePosCart } from "@/components/pos/pos-cart-provider";
import { readCart, writeCart } from "@/lib/pos-cart-storage";
import { getOfflineStore } from "@/lib/offline/offline-database";
import {
  fromOfflineDraftCart,
  toOfflineDraftCart,
} from "@/lib/offline/offline-draft";
import { OFFLINE_DRAFT_ID } from "@/lib/offline/offline-schema";
import type { OfflineDraftCart } from "@/lib/offline/offline-types";

/**
 * Persistance **immédiate** du panier — `D8`, `NFR-02`, `FCT-902`.
 *
 * ## Le panier est écrit à **chaque** modification
 *
 * Le panier en cours est écrit dans la table `drafts` de la base locale
 * (IndexedDB) **à chaque** modification : une coupure brutale ne peut donc
 * pas le perdre (`NFR-02`).
 *
 * ## Le panier est **restauré**
 *
 * La restauration s'appuie sur le **miroir synchrone** du brouillon (voir
 * ci-dessous) : le panier du poste est donc restauré au rechargement, et le
 * ticket suspendu — déjà persisté par `pos-cart-storage.ts` — **n'est pas
 * dupliqué** (`D8`).
 *
 * ## Pourquoi un **miroir synchrone**
 *
 * La base locale est **IndexedDB** : sa lecture est **asynchrone**. Or le
 * panier est restauré par le fournisseur du panier, **au montage**, à partir
 * du `sessionStorage` — une lecture **synchrone**. Sans miroir, la
 * restauration depuis IndexedDB arriverait **après** cette lecture, et le
 * panier resterait vide.
 *
 * Le miroir est donc une **copie synchrone** du brouillon, écrite dans le
 * `localStorage` **au même instant** que l'écriture IndexedDB. Il ne
 * contient **rien** de plus que le brouillon : la base locale reste la
 * référence, et le miroir ne sert qu'à la restauration immédiate.
 */

/**
 * Clé du **miroir synchrone** du brouillon — `D8`.
 *
 * La clé est versionnée : un changement de format de stockage ignore
 * simplement l'ancien miroir, au lieu de le corrompre.
 */
export const OFFLINE_DRAFT_MIRROR_KEY = "kwame.pos.draft.v1";

/**
 * Écrit le **miroir synchrone** du brouillon — `D8`.
 *
 * L'écriture **n'échoue jamais** : un `localStorage` inaccessible (navigation
 * privée, quota atteint) est ignoré, et le brouillon reste écrit dans la
 * base locale.
 *
 * @param draft Brouillon à refléter.
 */
function writeDraftMirror(draft: OfflineDraftCart): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(
      OFFLINE_DRAFT_MIRROR_KEY,
      JSON.stringify(draft),
    );
  } catch {
    // Le miroir est un confort de restauration : son absence n'empêche pas
    // le panier de fonctionner.
  }
}

/**
 * Lit le **miroir synchrone** du brouillon — `D8`.
 *
 * @returns Le brouillon lu, ou `null` si le miroir est absent ou illisible.
 */
function readDraftMirror(): OfflineDraftCart | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(OFFLINE_DRAFT_MIRROR_KEY);

    if (raw === null || raw.trim().length === 0) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed) ||
      !Array.isArray((parsed as { readonly lines?: unknown }).lines)
    ) {
      return null;
    }

    return parsed as OfflineDraftCart;
  } catch {
    return null;
  }
}

/**
 * Synchronisation du panier avec la base locale — `D8`, `NFR-02`.
 *
 * Le composant ne **rend rien** : il n'existe que pour son effet.
 *
 * @returns `null`.
 */
export function OfflineDraftSync() {
  const { state } = usePosCart();
  const restored = useRef(false);

  /*
   * Restauration : le panier du `sessionStorage` l'emporte (il est plus
   * précis que le brouillon : il porte les autorisations du PIN Manager
   * vivantes). Le brouillon n'est donc proposé que si le panier de session
   * est **vide** — c'est le cas après un redémarrage du navigateur.
   */
  useEffect(() => {
    if (restored.current) {
      return;
    }

    restored.current = true;

    const mirror = readDraftMirror();

    if (mirror === null) {
      return;
    }

    const sessionCart = readCart();

    if (sessionCart.lines.length > 0) {
      return;
    }

    const cart = fromOfflineDraftCart(mirror);

    if (cart.lines.length === 0) {
      return;
    }

    writeCart(cart);
  }, []);

  /*
   * Persistance **immédiate** : le panier est écrit à chaque modification.
   *
   * La première exécution est **ignorée** : le panier du fournisseur n'est
   * pas encore restauré à cet instant, et l'écrire ici effacerait le
   * brouillon que la restauration vient de remettre en place.
   */
  const firstRun = useRef(true);

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;

      return;
    }

    const draft = toOfflineDraftCart(state);

    writeDraftMirror(draft);

    void getOfflineStore()
      .then((store) =>
        store.drafts.put({
          id: OFFLINE_DRAFT_ID,
          updatedAt: new Date().toISOString(),
          cart: draft,
        }),
      )
      .catch(() => undefined);
  }, [state]);

  return null;
}

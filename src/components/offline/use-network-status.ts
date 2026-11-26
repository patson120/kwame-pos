"use client";

import { useEffect, useState } from "react";

/**
 * État du **réseau** du poste — `D15`, `CTX-03`.
 *
 * ## Le client est **seul juge**
 *
 * L'état du réseau est lu par le client : `navigator.onLine`, complété par
 * les événements `online` et `offline` du navigateur. Aucun serveur ne peut
 * dire à un poste qu'il est hors ligne — et un poste hors ligne doit le
 * savoir **tout de suite**.
 *
 * ## Le premier rendu est **optimiste**
 *
 * L'état initial est « en ligne » : le HTML servi par le serveur — et donc
 * le catalogue rendu par le serveur — est donc **strictement identique** à
 * ce qui est rendu aujourd'hui (`D16`). L'état réel est appliqué **après**
 * le montage, quand le navigateur est disponible.
 */

/**
 * Indique si le poste est **en ligne** — `D15`.
 *
 * @returns `true` si le poste est en ligne, `false` s'il est hors ligne.
 */
export function useNetworkStatus(): boolean {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    const update = (): void => {
      setIsOnline(navigator.onLine);
    };

    update();

    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return isOnline;
}

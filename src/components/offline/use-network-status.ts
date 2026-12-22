"use client";

import { useEffect, useState } from "react";

/**
 * Présence du **réseau** du poste — `D15`, `CTX-03`, `FCT-904`.
 *
 * ## Le client est **seul juge**
 *
 * L'état du réseau est lu par le client : `navigator.onLine`, complété par
 * les événements `online` et `offline` du navigateur. Aucun serveur ne peut
 * dire à un poste qu'il est hors ligne — et un poste hors ligne doit le
 * savoir **tout de suite**.
 *
 * ## Ce que ce hook dit — et ce qu'il ne dit **pas** (`FCT-904`)
 *
 * `navigator.onLine` décrit l'**interface réseau** du poste : il dit que le
 * poste est branché, **pas** que l'application répond. Un serveur arrêté
 * laisse donc ce hook à `true`, et un indicateur qui ne lirait que lui
 * annoncerait « En ligne » pendant que rien ne répond.
 *
 * La **joignabilité du serveur** est donc mesurée **séparément**, par la
 * sonde de `src/components/offline/use-server-reachability.ts`. Les deux
 * informations sont combinées par l'indicateur permanent
 * (`src/components/offline/network-indicator.tsx`), qui distingue ainsi le
 * **réseau coupé** du **serveur injoignable**.
 *
 * ## Le premier rendu est **optimiste**
 *
 * L'état initial est « en ligne » : le HTML servi par le serveur — et donc
 * le catalogue rendu par le serveur — est donc **strictement identique** à
 * ce qui est rendu aujourd'hui (`D16`). L'état réel est appliqué **après**
 * le montage, quand le navigateur est disponible.
 */

/**
 * Indique si l'interface **réseau** du poste est présente — `D15`.
 *
 * @returns `true` si le réseau est présent, `false` s'il est coupé.
 *
 * @remarks
 * Ce hook ne dit **rien** de la joignabilité du serveur : lire
 * `useServerReachability()` pour distinguer le « réseau coupé » du
 * « serveur muet » (`FCT-904`).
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

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";

import type { ManagerAuthorizationScope } from "@/lib/manager-authorization";
import { useTranslations } from "next-intl";
import { useNetworkStatus } from "@/components/offline/use-network-status";
import { requestPosManagerAuthorizationAction } from "@/server/sales/manager-actions";

import { PinManagerDialog } from "./pin-manager-dialog";

/**
 * Fournisseur du **PIN Manager** — `RG-009`, `RG-010`, `SEC-02`, `NFR-06`,
 * et les arbitrages `A1`, `A3` de l'architecte.
 *
 * ## La modale est **superposée** (`SEC-02`)
 *
 * Le fournisseur rend la modale **par-dessus** l'écran de caisse : aucune
 * navigation n'a lieu, le panier et le ticket courant ne sont pas perdus. Le
 * geste demandeur — « j'ai validé, continue » — est repris **exactement**
 * là où il s'était arrêté.
 *
 * ## L'autorisation est un **jeton**, jamais un drapeau (`A1`)
 *
 * Le fournisseur ne renvoie **jamais** un objet « autorisé : true » : il
 * renvoie le **jeton signé** produit par le serveur. Le client ne peut donc
 * pas fabriquer une autorisation : c'est le serveur qui la vérifie, à chaque
 * action sensible.
 *
 * ## L'échec est **générique** (`A2`, `A3`)
 *
 * L'interface affiche un message **unique** pour tout échec de validation :
 * elle ne distingue jamais « PIN inconnu » de « compte sans permission ».
 *
 * ## Le motif **remonte scellé** (`E1`)
 *
 * Le motif est collecté dans la modale **avant** la validation du PIN, puis
 * **signé** par le serveur dans le jeton. Le fournisseur ne renvoie que la
 * forme **signée** de ce motif : l'action sensible peut ainsi vérifier
 * qu'elle reçoit **exactement** le motif que le responsable a validé.
 */

/** Autorisation obtenue du PIN Manager — **jeton signé**. */
export interface PinManagerGrant {
  /** Jeton signé, à présenter à l'action sensible. */
  readonly token: string;
  /**
   * Motif **signé** (`E1`) — celui qui est scellé dans le jeton.
   *
   * C'est la forme canonique renvoyée par le serveur, et non la saisie
   * brute : l'action sensible la compare **exactement** au motif signé, et
   * la trace porte ce même motif.
   */
  readonly reason: string;
  /** Nom du responsable qui a validé le geste. */
  readonly managerName: string;
  /** Expiration du jeton (ISO 8601). */
  readonly expiresAt: string;
}

/**
 * Ligne visée par une autorisation de portée `DETAIL_PRICE` — `RG-008`.
 *
 * La ligne est **scellée** dans le jeton : l'autorisation ne peut donc pas
 * être rejouée ni sur une autre ligne, ni sur une autre quantité.
 */
export interface PinManagerLineBinding {
  /** Produit de la ligne visée. */
  readonly productId: string;
  /** Quantité de la ligne au moment de la validation, en milli-unités. */
  readonly quantityMilli: number;
}

/**
 * Vente visée par une autorisation de portée `REFUND` — `FCT-408`.
 *
 * La vente est **scellée** dans le jeton : l'autorisation ne peut donc pas
 * rembourser une autre vente.
 */
export interface PinManagerSaleBinding {
  /** Identifiant de la vente visée. */
  readonly saleId: string;
}

/** Valeur exposée par le contexte du PIN Manager. */
export interface PinManagerContextValue {
  /**
   * Demande une autorisation au **PIN Manager**.
   *
   * La promesse est résolue par le jeton signé lorsque le responsable
   * valide, et par `null` lorsque la modale est fermée sans validation.
   *
   * @param scope Périmètre demandé (`DISCOUNT`, `CANCEL_ITEM`,
   *              `DETAIL_PRICE` ou `REFUND`).
   * @param context Contexte du geste, affiché au responsable.
   * @param line Ligne visée — **obligatoire** pour la portée
   *             `DETAIL_PRICE` (`RG-008`).
   * @param sale Vente visée — **obligatoire** pour la portée `REFUND`
   *             (`FCT-408`).
   * @param initialReason Motif **pré-saisi** — repris dans la modale, que
   *                      le responsable peut modifier (`E1`).
   * @returns L'autorisation obtenue, ou `null`.
   */
  readonly requestAuthorization: (
    scope: ManagerAuthorizationScope,
    context: string,
    line?: PinManagerLineBinding | null,
    sale?: PinManagerSaleBinding | null,
    initialReason?: string | null,
  ) => Promise<PinManagerGrant | null>;
}

/** Propriétés du {@link PinManagerProvider}. */
export interface PinManagerProviderProps {
  /** Enfants de l'écran de caisse. */
  readonly children: ReactNode;
}

const PinManagerContext = createContext<PinManagerContextValue | null>(null);

/**
 * Demande de validation **en cours**.
 */
interface PendingRequest {
  /** Périmètre demandé. */
  readonly scope: ManagerAuthorizationScope;
  /** Contexte du geste. */
  readonly context: string;
  /** Ligne visée (`RG-008`) — `null` si le geste ne vise aucune ligne. */
  readonly line: PinManagerLineBinding | null;
  /** Vente visée (`FCT-408`) — `null` si le geste ne vise aucune vente. */
  readonly sale: PinManagerSaleBinding | null;
  /** Motif **pré-saisi** (`null` si le geste n'en propose aucun). */
  readonly initialReason: string | null;
  /** Résolution de la promesse d'autorisation. */
  readonly resolve: (grant: PinManagerGrant | null) => void;
}

/**
 * Fournisseur du PIN Manager.
 *
 * @param props Propriétés du fournisseur.
 * @returns L'arbre des enfants, doté du contexte du PIN Manager.
 */
export function PinManagerProvider({ children }: PinManagerProviderProps) {
  const t = useTranslations("pos");
  const isOnline = useNetworkStatus();
  const [pending, setPending] = useState<PendingRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  /**
   * Demande une autorisation au PIN Manager.
   *
   * @param scope Périmètre demandé.
   * @param context Contexte du geste.
   * @param line Ligne visée (`RG-008`).
   * @returns L'autorisation obtenue, ou `null`.
   */
  const requestAuthorization = useCallback(
    (
      scope: ManagerAuthorizationScope,
      context: string,
      line: PinManagerLineBinding | null = null,
      sale: PinManagerSaleBinding | null = null,
      initialReason: string | null = null,
    ): Promise<PinManagerGrant | null> =>
      new Promise<PinManagerGrant | null>((resolve) => {
        setPending({ scope, context, line, sale, initialReason, resolve });
      }),
    [],
  );

  /**
   * Ferme la modale **sans** validation : la promesse est résolue par `null`.
   */
  const dismiss = useCallback((): void => {
    setPending((current) => {
      current?.resolve(null);

      return null;
    });
    setError(null);
  }, []);

  /**
   * Soumet la validation du PIN et du motif au serveur.
   *
   * @param value Code PIN saisi.
   * @param reason Motif de l'action sensible.
   */
  const handleSubmit = useCallback(
    (value: string, reason: string): void => {
      if (pending === null || isBusy) {
        return;
      }

      setIsBusy(true);
      setError(null);

      void requestPosManagerAuthorizationAction({
        pin: value,
        scope: pending.scope,
        reason,
        line: pending.line,
        sale: pending.sale,
      })
        .then((result) => {
          setIsBusy(false);

          if (!result.ok || result.token === null) {
            /*
             * Le message est **générique** : l'interface ne divulgue rien sur
             * les comptes existants (`A2`, `A3`). Seul le blocage temporaire
             * est signalé — il ne révèle rien sur le compte.
             */
            setError(
              result.code === "manager-rate-limited"
                ? t("pinManager.rateLimited")
                : t("pinManager.invalid"),
            );

            return;
          }

          const grant: PinManagerGrant = {
            token: result.token,
            /*
             * Le motif transmis à l'action sensible est le motif **signé**,
             * tel que le serveur l'a scellé dans le jeton (`E1`) : le
             * serveur compare ensuite les deux, **exactement**.
             */
            reason: result.reason ?? reason,
            managerName: result.managerName ?? "",
            expiresAt: result.expiresAt ?? "",
          };

          setPending((current) => {
            current?.resolve(grant);

            return null;
          });
        })
        .catch(() => {
          setIsBusy(false);
          /*
           * L'appel a **échoué**, il n'a pas été **refusé** : c'est un
           * échec technique (réseau coupé, serveur injoignable). Le message
           * « PIN invalide » serait alors **faux** — le responsable n'a pas
           * mal saisi son code (`E3`).
           *
           * Hors ligne, la validation du responsable est **impossible** :
           * elle est un acte serveur, et le seuil de remise de `RG-009`
           * reste donc infranchissable tant que le réseau est coupé. La
           * règle **en ligne** est, elle, inchangée (`RG-009`, `SEC-02`).
           */
          setError(
            isOnline ? t("pinManager.unreachable") : t("pinManager.offline"),
          );
        });
    },
    [isBusy, isOnline, pending, t],
  );

  const value = useMemo(
    (): PinManagerContextValue => ({ requestAuthorization }),
    [requestAuthorization],
  );

  return (
    <PinManagerContext.Provider value={value}>
      {children}

      <PinManagerDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) {
            dismiss();
          }
        }}
        scope={pending?.scope ?? "DISCOUNT"}
        context={pending?.context ?? ""}
        initialReason={pending?.initialReason ?? ""}
        isBusy={isBusy}
        error={error}
        onSubmit={handleSubmit}
      />
    </PinManagerContext.Provider>
  );
}

/**
 * Accède au contexte du PIN Manager.
 *
 * @returns Le contexte du PIN Manager.
 */
export function usePinManager(): PinManagerContextValue {
  const context = useContext(PinManagerContext);

  if (context === null) {
    throw new Error(
      "usePinManager doit être utilisé à l'intérieur d'un PinManagerProvider.",
    );
  }

  return context;
}

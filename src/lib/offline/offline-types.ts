import type { PosPlanMethod } from "@/lib/pos-payment";
import type { SaleLineInput } from "@/lib/pos-sale";
import type { PosCategoryOption, PosProductTile } from "@/lib/pos-types";
import type { StockLevel } from "@/lib/stock-level";

/**
 * Types de la **base locale** — `FCT-902`, `NFR-02`, `CTX-03`, `RG-014`, et
 * les décisions de l'architecte `D3` à `D13` (sous-lot `P5.1`).
 *
 * ## Les montants sont des **chaînes décimales** (`RG-014`, `D3`)
 *
 * Aucun montant n'est stocké en `Float` : les prix, les remises et les
 * totaux sont des **chaînes décimales exactes** (`"3800.00"`), comme dans le
 * schéma `Decimal(12, 2)` du serveur. Les **quantités**, elles, sont des
 * nombres : elles sont des `Float` au §12, et les multiplications sont faites
 * en **milli-unités entières** (`AD-19`) — jamais en flottant.
 *
 * ## Les dates sont des **chaînes ISO**
 *
 * Les horodatages sont des chaînes ISO 8601 : ils se comparent donc
 * lexicographiquement, sans dépendre du fuseau du poste.
 *
 * ## Les identifiants sont **stables**
 *
 * - les produits, les catégories et les clients portent l'identifiant du
 *   serveur (`cuid`) : le cache local et la base serveur parlent donc du
 *   même objet ;
 * - une vente locale porte un `localId` (UUID) : c'est sa **clé
 *   d'idempotence** (`D10`).
 */

/**
 * Produit mis en cache — `D3`, `D4`.
 *
 * La tuile du catalogue (`PosProductTile`) porte déjà les bonnes conventions :
 * les **prix** sont des chaînes décimales, les **quantités** et les seuils
 * sont des nombres, le **visuel 3D** est un chemin `WebP`.
 *
 * Le champ `stockLevel` est **recalculé** à la lecture : hors ligne, il
 * tient compte des ventes en attente (`D11`).
 */
export type OfflineProductRow = PosProductTile;

/**
 * Catégorie mise en cache — `D3`, `D4`.
 */
export type OfflineCategoryRow = PosCategoryOption;

/**
 * Client mis en cache — `D3`, `D4`, `D14`.
 *
 * L'**encours** et le **plafond** sont des chaînes décimales : ils ont été
 * recalculés par le serveur au moment du téléchargement (`A8`). Ce sont donc
 * des **instantanés** : hors ligne, ils ne sont plus recalculés — une vente à
 * crédit est refusée hors ligne (`D12`), ils ne servent donc qu'à identifier
 * le client.
 */
export interface OfflineCustomerRow {
  /** Identifiant du client (`Customer.id`). */
  readonly id: string;
  /** Nom du client. */
  readonly name: string;
  /** Téléphone du client. */
  readonly phone: string;
  /** Plafond de crédit, en chaîne décimale exacte. */
  readonly creditLimit: string;
  /** Encours du client, en chaîne décimale exacte. */
  readonly outstanding: string;
  /** Points de fidélité du client. */
  readonly loyaltyPoints: number;
}

/**
 * Requête de vente transmise à la **file de synchronisation** — `D9`, `D10`.
 *
 * Elle est **identique** à la requête que le terminal enverrait au serveur
 * (`SaleRequestView`) : la synchronisation (`P5.2`) n'aura donc **rien** à
 * traduire.
 *
 * Les montants y sont exprimés en **centimes entiers** — la convention du
 * domaine POS (`AD-05`), qui ne traverse jamais de flottant. Aucun
 * `Float` n'est donc stocké (`RG-014`).
 */
export interface OfflineSalePayload {
  /** Shift courant (`RG-020`). */
  readonly shiftId: string;
  /** Ticket repris dont le panier est issu (`null` si aucun). */
  readonly sourceTicketId: string | null;
  /** Client associé à la vente (`null` si aucun) — `FCT-310`. */
  readonly customerId: string | null;
  /** Lignes du panier (données seules : le serveur retarife). */
  readonly lines: readonly SaleLineInput[];
  /** Remise globale du ticket, en centimes entiers. */
  readonly ticketDiscountCents: number;
  /** Lignes de paiement, telles que composées par le caissier. */
  readonly entries: readonly {
    readonly method: PosPlanMethod;
    readonly amountCents: number;
    readonly reference: string | null;
  }[];
  /** Bloc de **crédit** du plan (`null` si la vente n'est pas créditée). */
  readonly credit: {
    readonly customerId: string;
    readonly dueDate: string;
  } | null;
  /** Autorisations du PIN Manager jointes à la vente. */
  readonly managerAuthorizations: readonly {
    readonly token: string;
    readonly reason: string;
  }[];
  /** Points de fidélité à convertir en remise — `FCT-702`. */
  readonly loyaltyPointsToRedeem: number;
}

/**
 * Statut d'une vente **en attente** de synchronisation — `D3`, `D9`, `D15`.
 *
 * ## Un **seul** état d'avancement par vente (`D15`)
 *
 * | Statut | Signification |
 * | :--- | :--- |
 * | `pending` | à pousser — c'est le **seul** statut compté par l'indicateur « N ventes en attente » |
 * | `sending` | en cours de poussée |
 * | `sent` | poussée et enregistrée (y compris « déjà synchronisée ») |
 * | `partial` | poussée, **lignes refusées** — la vente est enregistrée sans elles |
 * | `conflict` | refusée par le serveur |
 *
 * Les états `sent`, `partial` et `conflict` sont **terminaux** : la vente
 * n'est **plus rejouée** (`D6`).
 */
export type OfflinePendingSaleStatus =
  | "pending"
  | "sending"
  | "sent"
  | "partial"
  | "conflict";

/**
 * Vocabulaire **figé** des statuts d'une vente locale — `D15`.
 */
export const OFFLINE_PENDING_SALE_STATUSES: readonly OfflinePendingSaleStatus[] =
  ["pending", "sending", "sent", "partial", "conflict"];

/**
 * Vente **en attente** de synchronisation — `D3`, `D9`, `D10`.
 *
 * ## La clé d'idempotence est `id` (`D10`)
 *
 * `id` est le `localId` (UUID) de la vente : une vente en attente ne peut
 * donc être **émise** qu'une seule fois. La synchronisation (`P5.2`) s'en
 * sertera comme clé d'idempotence côté serveur.
 */
export interface OfflinePendingSaleRow {
  /** `localId` de la vente — clé d'idempotence (`D10`). */
  readonly id: string;
  /** Requête de vente, **telle qu'elle** aurait été envoyée (`D9`). */
  readonly payload: OfflineSalePayload;
  /** Instant de l'enregistrement (ISO 8601) — `D9`. */
  readonly createdAt: string;
  /** Statut de la vente en attente (`D15`). */
  readonly status: OfflinePendingSaleStatus;
  /** Nom du caissier (`User.name`). */
  readonly cashierName: string;
  /** Total de la vente, en chaîne décimale exacte (`D9`). */
  readonly total: string;
  /**
   * Instant de la dernière mise à jour de l'état (ISO 8601) — `D15`.
   *
   * Le champ est **absent** d'une vente jamais synchronisée : il est écrit à
   * la première poussée.
   */
  readonly updatedAt?: string;
  /**
   * Numéro de reçu **définitif**, attribué par le serveur (`D3`).
   *
   * Il est `null` tant que la vente n'a pas été poussée.
   */
  readonly invoiceNo?: string | null;
  /**
   * Identifiant de la **vente serveur** (`D2`).
   *
   * Il est `null` tant que la vente n'a pas été poussée.
   */
  readonly saleId?: string | null;
  /**
   * Cause du **refus** éventuel (`D15`).
   *
   * Elle est **explicite** : le poste sait donc pourquoi la vente n'a pas
   * été enregistrée, et peut la rejouer ou l'arrêter définitivement.
   */
  readonly failureReason?: string | null;
}

/**
 * Remise d'une ligne de panier — `D3`.
 *
 * Les remises **en pourcentage** sont conservées en **points de base**
 * (entiers) : la remise **effective** dépend en effet du total de la ligne,
 * et un pourcentage figé ne serait pas rejouable.
 */
export type OfflineDraftDiscount =
  | { readonly kind: "amount"; readonly amount: string }
  | { readonly kind: "percent"; readonly basisPoints: number };

/**
 * Dérogation « prix détail autorisé » d'une ligne de panier — `RG-008`.
 *
 * Elle est **figée** dans le brouillon : le jeton signé n'est jamais
 * persisté par le panier (`P3.2`), la dérogation elle-même l'est.
 */
export interface OfflineDraftDerogation {
  /** Jeton signé (`null` si la dérogation n'a plus de jeton vivant). */
  readonly token: string | null;
  /** Motif de la dérogation. */
  readonly reason: string;
  /** Nom du responsable qui a dérogé. */
  readonly managerName: string;
  /** Produit dérogé. */
  readonly productId: string;
  /** Quantité pour laquelle la dérogation a été accordée. */
  readonly quantityMilli: number;
  /** Prix de détail appliqué, en chaîne décimale exacte. */
  readonly detailUnitPrice: string;
}

/**
 * Ligne de panier mise en cache — `D3`, `D8`.
 */
export interface OfflineDraftLine {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly name: string;
  /** Unité de vente. */
  readonly unit: string;
  /** Code-barres (`null` si absent). */
  readonly barcode: string | null;
  /** Prix unitaire **appliqué**, en chaîne décimale exacte. */
  readonly unitPrice: string;
  /** Prix unitaire de **détail**, en chaîne décimale exacte. */
  readonly detailUnitPrice: string;
  /** Données de prix de gros (`null` si le produit n'en a pas). */
  readonly wholesale: {
    readonly unitPrice: string;
    readonly minQtyMilli: number;
  } | null;
  /** `true` si le prix de gros est appliqué (`RG-008`). */
  readonly isWholesale: boolean;
  /** Dérogation « prix détail autorisé » (`null` si la ligne n'est pas dérogée). */
  readonly detailPriceAuthorization: OfflineDraftDerogation | null;
  /** Quantité, en milli-unités entières. */
  readonly quantityMilli: number;
  /** Remise appliquée à la ligne (`null` si aucune). */
  readonly discount: OfflineDraftDiscount | null;
  /** Note libre de la ligne (`FCT-305`). */
  readonly note: string;
  /** État de stock observé au moment de l'ajout (`RG-003`). */
  readonly stockLevel: StockLevel | null;
}

/**
 * Panier en cours, mis en cache — `D3`, `D8`.
 */
export interface OfflineDraftCart {
  /** Lignes du panier, dans l'ordre d'ajout. */
  readonly lines: readonly OfflineDraftLine[];
  /** Client associé au panier (`null` si aucun) — `FCT-310`. */
  readonly customerId: string | null;
  /** Ticket repris dont le panier est issu (`null` si aucun) — `FCT-307`. */
  readonly sourceTicketId: string | null;
  /** Remise **globale** du ticket (`null` si aucune) — `FCT-308`. */
  readonly ticketDiscount: OfflineDraftDiscount | null;
}

/**
 * Brouillon du panier en cours — `D3`, `D8`.
 *
 * Il est **écrit à chaque modification** du panier : une coupure brutale ne
 * peut donc pas le perdre (`NFR-02`).
 */
export interface OfflineDraftRow {
  /** Identifiant du brouillon — un seul brouillon est conservé (`"current"`). */
  readonly id: string;
  /** Instant de la dernière écriture (ISO 8601). */
  readonly updatedAt: string;
  /** Panier en cours. */
  readonly cart: OfflineDraftCart;
}

/**
 * Entrée d'état de la base locale — `D3`.
 *
 * La table `meta` porte l'état de synchronisation : date du dernier
 * téléchargement du catalogue (`D5`), paramètres de la boutique, etc.
 */
export interface OfflineMetaRow {
  /** Clé de l'entrée. */
  readonly key: string;
  /** Valeur, sérialisée en JSON. */
  readonly value: string;
}

/**
 * Paramètres de la boutique mis en cache — `D8`, `D13`.
 *
 * Le reçu hors ligne a besoin du nom de la boutique, de son quartier et de
 * son téléphone : ils sont téléchargés avec le catalogue.
 */
export interface OfflineShopInfo {
  /** Nom de la boutique (`null` si la boutique n'en a pas). */
  readonly shopName: string | null;
  /** Quartier de la boutique (`null` si absent). */
  readonly shopArea: string | null;
  /** Téléphone de la boutique (`null` si absent). */
  readonly shopPhone: string | null;
}

/**
 * Ligne d'une vente **locale** — `D9`, `D13`.
 *
 * Les montants sont des **chaînes décimales** (`RG-014`) ; la quantité est
 * une quantité en **milli-unités entières**.
 */
export interface OfflineLocalSaleLine {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly name: string;
  /** Quantité, en milli-unités entières. */
  readonly quantityMilli: number;
  /** Prix unitaire appliqué, en chaîne décimale exacte. */
  readonly unitPrice: string;
  /** Total **brut** de la ligne, en chaîne décimale exacte. */
  readonly grossTotal: string;
  /** Part de la ligne dans le total de la vente, en chaîne décimale exacte. */
  readonly netTotal: string;
  /** `true` si la ligne est au prix de gros (`RG-008`). */
  readonly isWholesale: boolean;
  /** `true` si la ligne est dérogée au prix de détail (`RG-008`). */
  readonly detailPriceAuthorized: boolean;
}

/**
 * Vente **locale** — enregistrée hors ligne, en attente de synchronisation —
 * `D9`, `D13`.
 */
export interface OfflineLocalSale {
  /** `localId` de la vente — clé d'idempotence (`D10`). */
  readonly localId: string;
  /**
   * Numéro de reçu **provisoire** — `REC-YYYYMMDD-OFFLINE-XXXX`.
   *
   * Le numéro **définitif** est attribué par le serveur à la
   * synchronisation (`P5.2`) : le reçu définitif est donc régénéré par le
   * serveur (`D13`).
   */
  readonly invoiceNo: string;
  /** Instant de la vente (ISO 8601). */
  readonly soldAt: string;
  /** Nom du caissier. */
  readonly cashierName: string;
  /** Client associé à la vente (`null` si aucun) — `FCT-310`. */
  readonly customerId: string | null;
  /** Lignes de la vente. */
  readonly lines: readonly OfflineLocalSaleLine[];
  /** Sous-total brut du ticket, en chaîne décimale exacte. */
  readonly subTotal: string;
  /** Remise totale du ticket, en chaîne décimale exacte. */
  readonly discountAmount: string;
  /** Total de la vente, en chaîne décimale exacte. */
  readonly totalAmount: string;
  /** Espèces reçues, en chaîne décimale exacte. */
  readonly amountTendered: string;
  /** Monnaie rendue, en chaîne décimale exacte. */
  readonly changeGiven: string;
}

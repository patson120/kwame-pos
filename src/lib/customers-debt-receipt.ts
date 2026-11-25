import {
  composeReceiptDateCashierLine,
  fitReceiptLine,
  formatReceiptAmount,
  formatReceiptDateTime,
  RECEIPT_WIDTH_58MM,
  RECEIPT_WIDTH_80MM,
  type ReceiptWidth,
} from "@/lib/pos-receipt";

import type { DebtRefundMethod } from "@/lib/customers-debt-refund";

/**
 * Domaine **pur** du **reçu de remboursement** — `FCT-704`, `§13.4`,
 * `I18N-03`, `I18N-04`, `RG-029`, et les décisions `D13` et `D14` de
 * l'architecte (sous-lot `P4.2a`, CDC v2.22).
 *
 * ## Ce que ce module contient
 *
 * - la **géométrie** du reçu de remboursement : 42 colonnes (58 mm) ou 48
 *   colonnes (80 mm), bord droit unique, séparation par points de conduite ;
 * - le **texte** du reçu, produit à partir d'une entrée **pure**.
 *
 * Il ne contient **aucune** dépendance à Prisma, à `next/*` ou à `next-intl` :
 * les **libellés** lui sont **passés en paramètre** (le serveur résout la
 * locale et passe les textes), et il ne produit **aucune** écriture. La
 * lecture du remboursement en base appartient à `src/server/customers/
 * debt-refund-receipt.ts`.
 *
 * ## Les primitives de bornage sont **celles du reçu de vente**
 *
 * Le reçu de remboursement est un **document distinct** du reçu de vente
 * (`§13.4`), mais il obéit à la **même** discipline de papier : la primitive
 * de bornage `fitReceiptLine` et le formatage des montants
 * `formatReceiptAmount` sont **réutilisés** tels quels (`D13`). Aucune
 * troncature n'est réimplémentée ici : le **bord droit unique** est donc
 * garanti par la même primitive que pour le reçu de vente.
 *
 * ## Le **solde restant dû** est **figé** (`CDC v2.22`)
 *
 * Le solde imprimé est celui **figé à l'écriture** du remboursement
 * (`DebtPayment.remainingAfter`) : il est fourni par le serveur, jamais
 * recalculé à l'affichage. Une **réimpression** est donc **rigoureusement
 * identique**, même si le client a remboursé depuis (`D13`).
 */

/**
 * Largeur du reçu de remboursement **58 mm** — 42 colonnes (`§13.4`).
 */
export { RECEIPT_WIDTH_58MM, RECEIPT_WIDTH_80MM };

/**
 * Largeur d'un reçu de remboursement imprimable — `§13.4`.
 */
export type { ReceiptWidth };

/**
 * Libellés du reçu de remboursement — **résolus par le serveur** (`D14`).
 *
 * Le domaine ne connaît **ni** `next-intl`, **ni** la locale : il reçoit
 * les textes déjà traduits, dans la langue de la **session**.
 */
export interface DebtRefundReceiptLabels {
  /** Nom de repli de l'application, quand la boutique n'a pas de nom. */
  readonly appName: string;
  /**
   * Ligne de boutique (« quartier — Tél : téléphone »), ou `null` si la
   * boutique n'a **ni** quartier **ni** téléphone : la ligne est alors
   * omise.
   */
  readonly shopLine: string | null;
  /** Mention « Reçu de remboursement » / « Refund receipt ». */
  readonly title: string;
  /** Libellé de la date. */
  readonly date: string;
  /** Libellé du caissier. */
  readonly cashier: string;
  /** Libellé du client. */
  readonly client: string;
  /** Libellé du montant remboursé. */
  readonly amount: string;
  /** Libellé du mode de paiement. */
  readonly method: string;
  /** Libellé de la référence de transaction. */
  readonly reference: string;
  /** Libellé du solde restant dû. */
  readonly remaining: string;
  /** Pied de page **bilingue** (« Merci de votre visite ! / Thank you! »). */
  readonly footer: string;
  /** Libellé du mode « espèces ». */
  readonly cashMode: string;
  /** Libellé du mode « MTN MoMo ». */
  readonly momoMode: string;
  /** Libellé du mode « Orange Money ». */
  readonly orangeMode: string;
}

/**
 * Réception du reçu de remboursement servi au terminal — `D13`.
 *
 * Le type est **pur** et **sérialisable** : il est partagé par le service
 * serveur (qui produit le reçu), la Server Action (qui le renvoie) et le
 * composant client (qui l'affiche et l'imprime).
 */
export interface DebtRefundReceiptBundle {
  /** Remboursement concerné (`DebtPayment.id`). */
  readonly paymentId: string;
  /** Dette remboursée (`Debt.id`). */
  readonly debtId: string;
  /** Nom du client, **tel que stocké** (`I18N-04`). */
  readonly customerName: string;
  /** Montant remboursé (chaîne décimale exacte). */
  readonly amount: string;
  /** Mode de remboursement. */
  readonly method: DebtRefundMethod;
  /** Référence de transaction (`null` pour les espèces). */
  readonly reference: string | null;
  /** Solde restant dû **figé** (chaîne décimale exacte). */
  readonly remaining: string;
  /** Largeur du reçu (42 colonnes par défaut). */
  readonly width: ReceiptWidth;
  /** Texte du reçu, dans la langue de la session. */
  readonly text: string;
}

/**
 * Entrée du rendu du reçu de remboursement — `D13`.
 *
 * Elle est produite par le serveur à partir du remboursement **écrit en
 * base** : aucun montant n'est transmis par le client.
 */
export interface DebtRefundReceiptInput {
  /** Largeur du reçu (42 ou 48 colonnes). */
  readonly width: ReceiptWidth;
  /** Nom de la boutique (`ShopSettings.shopName`), ou `null`. */
  readonly shopName: string | null;
  /** Libellés du reçu, dans la langue de la session. */
  readonly labels: DebtRefundReceiptLabels;
  /** Date du remboursement (`DebtPayment.createdAt`). */
  readonly paidAt: Date;
  /** Nom du caissier qui a encaissé le remboursement. */
  readonly cashierName: string;
  /** Nom du client, **tel que stocké** (`I18N-04`). */
  readonly customerName: string;
  /** Montant remboursé, en centimes entiers. */
  readonly amountCents: bigint;
  /** Mode de remboursement. */
  readonly method: DebtRefundMethod;
  /**
   * Référence de transaction (`null` pour les espèces : la référence y est
   * facultative, `D6`).
   */
  readonly reference: string | null;
  /**
   * Solde restant dû **figé** (`DebtPayment.remainingAfter`, CDC v2.22).
   */
  readonly remainingCents: bigint;
}

/**
 * Nombre **minimal** de caractères de points de conduite entre un libellé et
 * sa valeur — `§13.4` (même règle que `§13.1`).
 */
export const DEBT_REFUND_MIN_LEADER_DOTS = 3;

/**
 * Compose une ligne « libellé … points … valeur » du reçu de remboursement.
 *
 * ## Le bord droit est **unique**
 *
 * La valeur est alignée à droite sur la **colonne active** (42 ou 48) : les
 * lignes du bloc de valeurs partagent donc **un seul bord droit**, comme
 * celles du reçu de vente (`§13.1`, règle 2, et `§13.4`, règle 1).
 *
 * ## L'ordre de sacrifice
 *
 * 1. les **points de conduite** se réduisent (3 → 0) quand la place manque ;
 * 2. la **séparation** passe alors de deux espaces à un seul ;
 * 3. le **libellé** cède en dernier : la ligne est bornée par la primitive
 *    unique (`fitReceiptLine`), qui sacrifie le libellé — segment
 *    `label` — **avant** la valeur, segment `value` : un **montant** n'est
 *    jamais amputé (`RG-029`, `RG-014`).
 *
 * @param label Libellé traduit.
 * @param value Valeur alignée à droite.
 * @param width Largeur active du reçu.
 * @returns La ligne rendue.
 */
export function composeDebtRefundDottedLine(
  label: string,
  value: string,
  width: number,
): string {
  const room = width - value.length;

  /* La valeur seule dépasse le papier : elle est rendue seule. */
  if (room < 1) {
    return fitReceiptLine(value, width);
  }

  const dots = room - label.length - 2;

  /*
   * Les points de conduite se réduisent (3 → 0) avant que le libellé ne
   * cède : la séparation reste de deux espaces tant qu'il reste de la place.
   */
  const separator = dots >= 0 ? ` ${".".repeat(dots)} ` : " ";

  return fitReceiptLine(
    [
      { text: label, priority: "label" },
      { text: separator, priority: "value" },
      { text: value, priority: "value" },
    ],
    width,
  );
}

/**
 * Centre une ligne dans la largeur du reçu — `§13.4`.
 *
 * Le remplissage est calculé à gauche (`⌊(largeur − longueur) / 2⌋`) et
 * **aucun** espace n'est ajouté à droite. Le texte est d'abord borné par la
 * primitive unique : aucune ligne ne peut donc déborder du papier.
 *
 * @param text Texte à centrer.
 * @param width Largeur active du reçu.
 * @returns La ligne centrée.
 */
function centered(text: string, width: number): string {
  const fitted = fitReceiptLine(text, width);

  if (fitted.length >= width) {
    return fitted;
  }

  return " ".repeat(Math.floor((width - fitted.length) / 2)) + fitted;
}

/**
 * Rend le libellé du mode de paiement — `D13`.
 *
 * @param method Mode de remboursement.
 * @param labels Libellés du reçu.
 * @returns Le libellé du mode.
 */
function modeLabel(
  method: DebtRefundMethod,
  labels: DebtRefundReceiptLabels,
): string {
  switch (method) {
    case "CASH":
      return labels.cashMode;
    case "MOMO":
      return labels.momoMode;
    case "ORANGE_MONEY":
      return labels.orangeMode;
  }
}

/**
 * Construit les **lignes** du reçu de remboursement — `§13.4`, `D13`.
 *
 * ## Ce que le reçu porte **obligatoirement** (`§13.4`, règle 3)
 *
 * l'identité de la boutique · la mention « Reçu de remboursement » · la
 * date · le caissier · le client · le montant remboursé · le mode de
 * paiement · la **référence** (mode mobile) · le **solde restant dû**.
 *
 * ## L'ordre des blocs
 *
 * ```
 * ==========================================
 *            KWAMÉ POS SUPER-APP
 *      [Quartier] — Tél : [6XX XXX XXX]
 * ==========================================
 * Reçu de remboursement
 * Date : 25/11/2026 10:12 | Caissier : Jean
 * Client : Awa Fotso
 * ------------------------------------------
 * Montant remboursé ................... 3 000 FCFA
 * Mode de paiement ...................... Espèces
 * Solde restant dû ................... 5 500 FCFA
 * ------------------------------------------
 *    Merci de votre visite ! / Thank you!
 * ==========================================
 * ```
 *
 * @param input Entrée du reçu.
 * @returns Les lignes du reçu, dans l'ordre d'impression.
 */
export function buildDebtRefundReceiptLines(
  input: DebtRefundReceiptInput,
): string[] {
  const { width, labels } = input;
  const rule = (character: string): string => character.repeat(width);
  const lines: string[] = [];

  lines.push(rule("="));

  const shopName = (input.shopName ?? "").trim();

  lines.push(centered(shopName.length > 0 ? shopName : labels.appName, width));

  if (labels.shopLine !== null && labels.shopLine.length > 0) {
    lines.push(centered(labels.shopLine, width));
  }

  lines.push(rule("="));
  /* La mention du document est alignée à gauche, comme dans le modèle. */
  lines.push(fitReceiptLine(labels.title, width));
  /*
   * La ligne « Date … | Caissier … » ne **déborde jamais** du papier : le
   * nom du caissier — partie droite, la moins structurante — cède en
   * premier (même primitive que le reçu de vente).
   */
  lines.push(
    composeReceiptDateCashierLine(
      labels.date,
      formatReceiptDateTime(input.paidAt),
      labels.cashier,
      input.cashierName,
      width,
    ),
  );
  /*
   * Le nom du client est rendu **tel que stocké** (`I18N-04`) : il n'est
   * **jamais** traduit. C'est le segment le plus variable de la ligne : il
   * cède donc en premier si le papier est trop étroit.
   */
  lines.push(
    fitReceiptLine(
      [
        { text: `${labels.client} : `, priority: "label" },
        { text: input.customerName.trim(), priority: "variable" },
      ],
      width,
    ),
  );

  lines.push(rule("-"));

  lines.push(
    composeDebtRefundDottedLine(
      labels.amount,
      formatReceiptAmount(input.amountCents),
      width,
    ),
  );

  lines.push(
    composeDebtRefundDottedLine(
      labels.method,
      modeLabel(input.method, labels),
      width,
    ),
  );

  /*
   * La **référence** n'est imprimée que pour les modes mobiles : elle y est
   * obligatoire (`D6`), et elle ne figure donc jamais sur un reçu d'espèces.
   */
  if (input.reference !== null && input.reference.length > 0) {
    lines.push(
      composeDebtRefundDottedLine(
        labels.reference,
        input.reference,
        width,
      ),
    );
  }

  /*
   * Le **solde restant dû** est celui **figé** à l'écriture du remboursement
   * (`CDC v2.22`) : une réimpression est rigoureusement identique.
   */
  lines.push(
    composeDebtRefundDottedLine(
      labels.remaining,
      formatReceiptAmount(input.remainingCents),
      width,
    ),
  );

  lines.push(rule("-"));
  lines.push(centered(labels.footer, width));
  lines.push(rule("="));

  return lines;
}

/**
 * Rend le **texte** du reçu de remboursement — `§13.4`, `D13`.
 *
 * @param input Entrée du reçu.
 * @returns Le texte du reçu, lignes séparées par un retour à la ligne.
 */
export function renderDebtRefundReceiptText(
  input: DebtRefundReceiptInput,
): string {
  return buildDebtRefundReceiptLines(input).join("\n");
}

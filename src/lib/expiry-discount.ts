/**
 * Échelle de remise sur péremption — `RG-007`, `FCT-505`.
 *
 * ## Le CDC fixe l'alerte, pas le taux
 *
 * `RG-007` impose une **alerte automatique 30 jours avant péremption** et une
 * **suggestion de remise** pour écouler le lot. Le **taux** de cette remise
 * n'est fixé nulle part dans le CDC : l'application doit donc **documenter**
 * l'échelle qu'elle applique, plutôt que disperser des littéraux dans le
 * code.
 *
 * C'est l'objet de ce module : une **échelle unique**, ordonnée, et une
 * fonction de correspondance entre un délai restant et un taux.
 *
 * ## L'échelle retenue — prudente et décroissante
 *
 * | Délai restant | Remise conseillée |
 * | :--- | ---: |
 * | `≤ 7 j` | **30 %** |
 * | `≤ 15 j` | **20 %** |
 * | `≤ 30 j` | **10 %** |
 * | `> 30 j` | aucune suggestion (hors fenêtre d'alerte) |
 *
 * Le taux **augmente** quand le délai **diminue** : c'est le sens économique
 * attendu (plus le lot est proche de la péremption, plus la remise doit être
 * incisive pour l'écouler).
 *
 * ## La suggestion n'est **jamais** appliquée automatiquement
 *
 * La suggestion est un **prix de vente conseillé**. Son application en caisse
 * relève du sous-lot `P3.4` et de la **validation PIN Manager** (`RG-008`,
 * `RG-009`) : ce module ne fournit donc qu'un **taux**, jamais une écriture.
 *
 * ## Le plancher : jamais sous le prix d'achat
 *
 * Une remise qui ferait passer le prix de vente **sous le prix d'achat**
 * (`costPrice`) est **non rentable** : elle est refusée par le service de
 * suggestion (`src/server/stock/expiry.ts`), qui signale alors « remise non
 * rentable » au lieu d'un pourcentage. Le plancher est donc une **règle de
 * serveur**, jamais une simple convention d'affichage.
 *
 * Module **pur** : aucune dépendance à Prisma, à `next-intl` ni à `next/*`.
 * Les montants n'y sont jamais manipulés — le calcul exact (`Decimal`) est
 * effectué **côté serveur**, et l'interface ne redérive jamais un taux
 * (`I18N-03`, `RG-007`).
 */

/** Seuil d'alerte de péremption, en jours — `RG-007`. */
export const EXPIRY_ALERT_THRESHOLD_DAYS = 30;

/**
 * Un palier de l'échelle de remise — `RG-007`.
 */
export interface ExpiryDiscountStep {
  /**
   * Délai restant **maximal** (en jours) auquel ce palier s'applique.
   *
   * La comparaison est **inclusive** : un délai de 7 jours tombe dans le
   * palier « `≤ 7 j` ».
   */
  readonly maxDays: number;
  /** Taux de remise conseillé, en pourcentage. */
  readonly rate: number;
}

/**
 * Échelle de remise sur péremption — `RG-007`.
 *
 * Elle est **ordonnée du délai le plus court au plus long** : la
 * correspondance s'arrête au **premier** palier dont le seuil est atteint.
 */
export const EXPIRY_DISCOUNT_SCALE: readonly ExpiryDiscountStep[] = [
  { maxDays: 7, rate: 30 },
  { maxDays: 15, rate: 20 },
  { maxDays: 30, rate: 10 },
];

/**
 * Détermine le taux de remise conseillé pour un délai restant — `RG-007`.
 *
 * @param daysRemaining Délai avant péremption, en jours (négatif si le lot est
 *                     déjà périmé).
 * @returns Le taux en pourcentage, ou `null` si le délai est hors de la
 *          fenêtre d'alerte (au-delà de 30 jours).
 */
export function discountRateForDays(daysRemaining: number): number | null {
  if (!Number.isFinite(daysRemaining)) {
    return null;
  }

  for (const step of EXPIRY_DISCOUNT_SCALE) {
    if (daysRemaining <= step.maxDays) {
      return step.rate;
    }
  }

  return null;
}

/**
 * Vérifie qu'un délai restant tombe dans la fenêtre d'alerte — `RG-007`.
 *
 * La fenêtre couvre les lots **non périmés** dont la péremption tombe dans
 * les 30 jours (**inclus**). Les lots **déjà périmés** sont traités à part
 * (statut « périmé ») : ils ne relèvent pas de la remise.
 *
 * @param daysRemaining Délai avant péremption, en jours.
 * @returns `true` si le lot est dans la fenêtre d'alerte J-30.
 */
export function isWithinExpiryAlertWindow(daysRemaining: number): boolean {
  return (
    Number.isFinite(daysRemaining) &&
    daysRemaining >= 0 &&
    daysRemaining <= EXPIRY_ALERT_THRESHOLD_DAYS
  );
}

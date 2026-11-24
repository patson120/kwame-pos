/**
 * Domaine **pur** de l'autorisation **PIN Manager** — `RG-009`, `RG-010`,
 * `FCT-308`, `SEC-01`, `SEC-02`, `NFR-06`, et les arbitrages `A1`, `A2`, `A7`
 * de l'architecte.
 *
 * ## Ce que ce module contient
 *
 * - le **vocabulaire** de l'autorisation : périmètres (*scopes*), charge
 *   utile signée, codes de refus ;
 * - les **règles** qui encadrent le geste : seuil de `RG-009`, motif
 *   obligatoire, durée de vie.
 *
 * Il ne contient **aucune** dépendance à Prisma, à `node:crypto` ni à
 * `next/*` : il est importable par un composant client, par un Server
 * Component et par un test unitaire, sans effet de bord.
 *
 * ## L'autorisation est un **jeton signé par le serveur** (`A1`)
 *
 * Le PIN Manager ne renvoie **jamais** un drapeau « autorisé : true » : il
 * renvoie un **jeton** produit par le serveur, signé en HMAC-SHA256 avec le
 * secret `AUTH_SECRET`. Le jeton est **opaque** pour le client : sa charge
 * utile est signée, et toute modification de celle-ci invalide la signature.
 *
 * | Claim | Rôle |
 * | :--- | :--- |
 * | `sub` | identifiant du responsable qui a validé le geste |
 * | `scope` | périmètre autorisé (`DISCOUNT`, `CANCEL_ITEM`, `DETAIL_PRICE` ou `REFUND`) |
 * | `jti` | identifiant unique du jeton (usage unique) |
 * | `exp` | expiration (secondes depuis l'époque Unix) |
 * | `reason` | **motif** de l'action sensible, **signé** (`E1`) |
 *
 * Un jeton absent, forgé, expiré, déjà utilisé ou de **mauvais périmètre**
 * est **refusé** avec un code applicatif explicite : l'acceptation n'est
 * jamais implicite.
 *
 * ## Le **motif** est **signé** (`E1`)
 *
 * Le motif est collecté **avant** la validation du PIN, puis **scellé** dans
 * la charge utile signée : il est donc **impossible** de le remplacer après
 * la validation du responsable. L'action sensible **revérifie** que le motif
 * qu'elle reçoit est **identique** au motif signé (comparaison exacte,
 * chaîne entière) ; s'il diffère, l'action est **refusée** et **aucune
 * écriture** n'est faite.
 *
 * Le journal d'audit (`SEC-01`) porte donc le **motif signé** : la trace
 * prouve **ce qui a été demandé**, et non seulement **qui a validé**.
 *
 * ## Les périmètres sont **distincts** (`A1`, `A7`)
 *
 * - `DISCOUNT` : autorise une remise de ligne ou de ticket **au-delà du
 *   seuil** de `RG-009` ;
 * - `CANCEL_ITEM` : autorise l'annulation d'un article **déjà saisi**
 *   (`RG-010`) ;
 * - `DETAIL_PRICE` : autorise le **retour au prix de détail** d'une ligne
 *   (`RG-008`, dernière clause) — livrée par `P3.4 bis` ;
 * - `REFUND` : autorise le **remboursement total** d'une vente
 *   (`FCT-408`, `P3.8c`).
 *
 * Un jeton `DISCOUNT` n'autorise donc **jamais** une annulation, et
 * réciproquement : le périmètre est vérifié **côté serveur**, à chaque usage.
 *
 * ## La portée `DETAIL_PRICE` est **liée à une ligne** (`RG-008`)
 *
 * Le retour au prix de détail ne porte pas sur un **montant** mais sur une
 * **ligne** : l'autorisation porte donc l'identification de la ligne visée
 * (`productId` + `quantityMilli` de la ligne **à l'instant de la
 * validation**). Un jeton ne peut ainsi être rejoué ni sur une autre ligne,
 * ni sur une autre quantité : il est **épinglé** à ce qu'il a autorisé.
 *
 * La quantité étant **liée**, le changement de quantité **annule** de fait
 * la dérogation (`RG-008`) : la ligne retombe sur le prix de gros
 * automatique.
 *
 * ## La portée `REFUND` est **liée à une vente** (`FCT-408`)
 *
 * Le remboursement porte sur une **vente entière** : l'autorisation scelle
 * donc l'identifiant de la vente visée dans sa charge utile **signée**. Un
 * jeton émis pour une vente ne peut donc **pas** rembourser une autre
 * vente : le remboursement est un geste **ciblé**, jamais un geste global.
 *
 * ## Le catalogue est **la seule source de vérité**
 *
 * {@link MANAGER_AUTHORIZATION_SCOPES} déclare **les quatre** périmètres du
 * PIN Manager : `DISCOUNT`, `CANCEL_ITEM`, `DETAIL_PRICE` et `REFUND`. Il
 * n'existe **aucune** déclaration parallèle : le vocabulaire effectif, les
 * types et les propriétés « cette portée exige-t-elle une liaison de ligne »
 * ou « une liaison de vente » en sont tous **dérivés** de ce tableau et de
 * la table de propriétés qui l'accompagne
 * ({@link MANAGER_AUTHORIZATION_SCOPE_BINDINGS}).
 *
 * La table de propriétés est typée `satisfies Record<ManagerAuthorizationScope, …>` :
 * le compilateur **refuse** donc toute divergence entre le catalogue et les
 * propriétés — un périmètre ajouté au catalogue sans propriété, ou une
 * propriété pour un périmètre inconnu, ne compile pas.
 */

/**
 * Périmètres d'autorisation du **PIN Manager** — `A1`.
 *
 * Le vocabulaire est **figé** : ces chaînes sont signées dans le jeton et ne
 * sont jamais construites dynamiquement. C'est le **catalogue unique** des
 * périmètres : tout le reste — types, propriétés, contrôles — en est dérivé.
 */
export const MANAGER_AUTHORIZATION_SCOPES = [
  /** Remise de ligne ou de ticket au-delà du seuil de `RG-009`. */
  "DISCOUNT",
  /** Annulation d'un article déjà saisi (`RG-010`). */
  "CANCEL_ITEM",
  /**
   * Retour au prix de détail d'une ligne (`RG-008`, dernière clause).
   *
   * C'est la seule portée **liée à une ligne** : l'autorisation porte alors
   * le produit et la quantité visés.
   */
  "DETAIL_PRICE",
  /**
   * Remboursement **total** d'une vente (`FCT-408`, `P3.8c`).
   *
   * C'est la seule portée **liée à une vente** : l'autorisation porte alors
   * l'identifiant de la vente visée.
   */
  "REFUND",
] as const;

/**
 * Périmètre d'autorisation — union de types littéraux, jamais `string`.
 */
export type ManagerAuthorizationScope =
  (typeof MANAGER_AUTHORIZATION_SCOPES)[number];

/**
 * Propriétés d'un périmètre d'autorisation.
 */
export interface ManagerAuthorizationScopeBinding {
  /**
   * `true` si le périmètre **exige une liaison de ligne** (`RG-008`).
   *
   * Une portée liée à une ligne vise une ligne **précise** du panier : son
   * autorisation porte alors le produit et la quantité visés, et ne peut être
   * rejouée ni sur une autre ligne, ni sur une autre quantité.
   */
  readonly requiresLineBinding: boolean;
  /**
   * `true` si le périmètre **exige une liaison de vente** (`FCT-408`).
   *
   * Une portée liée à une vente vise une vente **précise** : son autorisation
   * porte alors l'identifiant de la vente visée, et ne peut être rejouée
   * sur aucune autre vente.
   */
  readonly requiresSaleBinding: boolean;
}

/**
 * Propriétés de chaque périmètre — **dérivées du catalogue**.
 *
 * Le typage `satisfies Record<ManagerAuthorizationScope, …>` impose la
 * **parité** entre le catalogue {@link MANAGER_AUTHORIZATION_SCOPES} et cette
 * table : aucune portée ne peut être déclarée dans l'un sans l'autre.
 */
export const MANAGER_AUTHORIZATION_SCOPE_BINDINGS = {
  DISCOUNT: { requiresLineBinding: false, requiresSaleBinding: false },
  CANCEL_ITEM: { requiresLineBinding: false, requiresSaleBinding: false },
  DETAIL_PRICE: { requiresLineBinding: true, requiresSaleBinding: false },
  REFUND: { requiresLineBinding: false, requiresSaleBinding: true },
} as const satisfies Record<
  ManagerAuthorizationScope,
  ManagerAuthorizationScopeBinding
>;

/**
 * Périmètres **liés à une ligne** — dérivés de la table de propriétés.
 *
 * Ils sont calculés **à partir du catalogue** : aucune portée n'est
 * déclarée une seconde fois.
 */
export type ManagerAuthorizationLineBoundScope = {
  [K in ManagerAuthorizationScope]: (typeof MANAGER_AUTHORIZATION_SCOPE_BINDINGS)[K]["requiresLineBinding"] extends true
    ? K
    : never;
}[ManagerAuthorizationScope];

/**
 * Périmètres **liés à une vente** — dérivés de la table de propriétés.
 */
export type ManagerAuthorizationSaleBoundScope = {
  [K in ManagerAuthorizationScope]: (typeof MANAGER_AUTHORIZATION_SCOPE_BINDINGS)[K]["requiresSaleBinding"] extends true
    ? K
    : never;
}[ManagerAuthorizationScope];

/**
 * Périmètres **non liés** — ni à une ligne, ni à une vente.
 *
 * Ils sont dérivés de la table de propriétés : une portée liée à une vente
 * (`REFUND`) n'en fait donc **pas** partie, même si elle n'est pas liée à
 * une ligne.
 */
export type ManagerAuthorizationUnboundScope = {
  [K in ManagerAuthorizationScope]: (typeof MANAGER_AUTHORIZATION_SCOPE_BINDINGS)[K]["requiresLineBinding"] extends false
    ? (typeof MANAGER_AUTHORIZATION_SCOPE_BINDINGS)[K]["requiresSaleBinding"] extends false
      ? K
      : never
    : never;
}[ManagerAuthorizationScope];

/**
 * Indique si un périmètre **exige une liaison de ligne** (`RG-008`).
 *
 * La réponse est lue dans la table de propriétés, elle n'est **jamais**
 * décidée par un cas particulier : le comportement est donc **identique**
 * partout.
 *
 * @param scope Périmètre concerné.
 * @returns `true` si le périmètre vise une ligne du panier.
 */
export function managerAuthorizationScopeRequiresLineBinding(
  scope: ManagerAuthorizationScope,
): boolean {
  return MANAGER_AUTHORIZATION_SCOPE_BINDINGS[scope].requiresLineBinding;
}

/**
 * Indique si un périmètre **vise une ligne** — garde de type (`RG-008`).
 *
 * @param scope Périmètre concerné.
 * @returns `true` si le périmètre exige une liaison de ligne.
 */
export function isLineBoundManagerAuthorizationScope(
  scope: ManagerAuthorizationScope,
): scope is ManagerAuthorizationLineBoundScope {
  return managerAuthorizationScopeRequiresLineBinding(scope);
}

/**
 * Indique si un périmètre **exige une liaison de vente** (`FCT-408`).
 *
 * @param scope Périmètre concerné.
 * @returns `true` si le périmètre exige une liaison de vente.
 */
export function managerAuthorizationScopeRequiresSaleBinding(
  scope: ManagerAuthorizationScope,
): boolean {
  return MANAGER_AUTHORIZATION_SCOPE_BINDINGS[scope].requiresSaleBinding;
}

/**
 * Indique si un périmètre **vise une vente** — garde de type (`FCT-408`).
 *
 * @param scope Périmètre concerné.
 * @returns `true` si le périmètre exige une liaison de vente.
 */
export function isSaleBoundManagerAuthorizationScope(
  scope: ManagerAuthorizationScope,
): scope is ManagerAuthorizationSaleBoundScope {
  return managerAuthorizationScopeRequiresSaleBinding(scope);
}

/**
 * Durée de vie d'une autorisation — **5 minutes** (`A1`).
 *
 * La durée est courte : une autorisation est un geste **immédiat**, pas une
 * permission durable. Passé ce délai, le jeton est expiré et doit être
 * renouvelé par une nouvelle validation du PIN Manager.
 */
export const MANAGER_AUTHORIZATION_TTL_SECONDS = 300;

/**
 * Seuil de `RG-009`, en **points de base** (`1 000` = 10 %).
 *
 * Le seuil est **inclusif** : une remise **exactement** égale à 10 % reste
 * autorisée sans PIN Manager (`RG-009` vise « > 10 % »).
 */
export const MANAGER_AUTHORIZATION_DISCOUNT_LIMIT_BASIS_POINTS = 1000;

/**
 * Longueur minimale du **motif** d'une action sensible (`NFR-06`).
 *
 * Le motif est **obligatoire** : il est écrit dans le journal d'audit avec
 * l'action, et il est ce qui rend la trace exploitable.
 */
export const MANAGER_AUTHORIZATION_REASON_MIN_LENGTH = 3;

/**
 * Longueur maximale du **motif** d'une action sensible.
 */
export const MANAGER_AUTHORIZATION_REASON_MAX_LENGTH = 240;

/**
 * Ligne visée par une autorisation de portée `DETAIL_PRICE` — `RG-008`.
 *
 * L'autorisation est **épinglée** à la ligne qu'elle a autorisée : le
 * produit et la quantité **à l'instant de la validation**. Un jeton ne peut
 * donc pas être rejoué sur une autre ligne, ni sur une autre quantité.
 */
export interface ManagerAuthorizationLineBinding {
  /** Identifiant du produit de la ligne visée (`Product.id`). */
  readonly productId: string;
  /** Quantité de la ligne au moment de la validation, en milli-unités. */
  readonly quantityMilli: number;
}

/**
 * Vente visée par une autorisation de portée `REFUND` — `FCT-408`.
 *
 * L'autorisation est **épinglée** à la vente qu'elle a autorisée : un jeton
 * émis pour une vente ne peut donc pas rembourser une autre vente.
 */
export interface ManagerAuthorizationSaleBinding {
  /** Identifiant de la vente visée (`Sale.id`). */
  readonly saleId: string;
}

/**
 * Charge utile d'une autorisation — signée par le serveur (`A1`, `E1`).
 */
export interface ManagerAuthorizationPayload {
  /** Identifiant du responsable qui a validé le geste (`sub`). */
  readonly sub: string;
  /** Périmètre autorisé. */
  readonly scope: ManagerAuthorizationScope;
  /** Identifiant unique du jeton — usage unique. */
  readonly jti: string;
  /** Expiration, en secondes depuis l'époque Unix. */
  readonly exp: number;
  /**
   * Motif de l'action sensible — **signé** (`E1`).
   *
   * Le motif est collecté dans la modale du PIN Manager **avant** la
   * validation du PIN : il est scellé dans la charge utile, et l'action
   * sensible revérifie qu'elle reçoit **exactement** ce motif.
   */
  readonly reason: string;
  /**
   * Ligne visée — **présente uniquement** pour la portée `DETAIL_PRICE`
   * (`RG-008`).
   *
   * Les deux autres portées ne portent **aucune** ligne : la charge utile
   * reste donc identique à celle livrée par `P3.4`.
   */
  readonly line?: ManagerAuthorizationLineBinding;
  /**
   * Vente visée — **présente uniquement** pour la portée `REFUND`
   * (`FCT-408`).
   *
   * Elle est scellée dans la signature : un jeton émis pour une vente ne
   * peut donc pas rembourser une autre vente.
   */
  readonly sale?: ManagerAuthorizationSaleBinding;
}

/**
 * Codes de refus de l'autorisation — `A1`.
 *
 * Aucun de ces codes ne divulgue d'information sur le compte du
 * responsable : l'interface affiche un message **générique**.
 */
export type ManagerAuthorizationRejectionCode =
  /** Aucune autorisation n'a été présentée. */
  | "missing"
  /** L'autorisation est illisible (format ou signature absente). */
  | "malformed"
  /** La signature ne correspond pas au contenu : jeton forgé. */
  | "bad-signature"
  /** L'autorisation a expiré (5 minutes). */
  | "expired"
  /** L'autorisation a déjà été utilisée : usage unique. */
  | "already-used"
  /** L'autorisation porte un autre périmètre que celui demandé. */
  | "wrong-scope"
  /**
   * L'autorisation est liée à une **autre ligne** (produit ou quantité)
   * que celle visée par l'action sensible (`RG-008`).
   */
  | "line-mismatch"
  /**
   * L'autorisation est **forgée**, **expirée**, **déjà utilisée**, de
   * **mauvais périmètre**, ou liée à une **autre vente** que celle visée par
   * l'action sensible (`FCT-408`).
   */
  | "sale-mismatch"
  /**
   * Le motif reçu par l'action sensible **diffère** du motif **signé** dans
   * le jeton (`E1`) : l'action est refusée, sans aucune écriture.
   */
  | "reason-mismatch"
  /** L'autorisation n'a pas été émise par ce serveur. */
  | "unknown-token"
  /** Le responsable n'existe plus ou n'a plus la permission requise. */
  | "unknown-subject";

/**
 * Vérifie qu'une valeur est un périmètre d'autorisation connu.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur est un périmètre du catalogue.
 */
export function isManagerAuthorizationScope(
  value: unknown,
): value is ManagerAuthorizationScope {
  return (
    typeof value === "string" &&
    (MANAGER_AUTHORIZATION_SCOPES as readonly string[]).includes(value)
  );
}

/**
 * Vérifie qu'une valeur est une **ligne visée** exploitable (`RG-008`).
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur décrit une ligne visée exploitable.
 */
export function isManagerAuthorizationLineBinding(
  value: unknown,
): value is ManagerAuthorizationLineBinding {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;

  return (
    typeof record["productId"] === "string" &&
    record["productId"].length > 0 &&
    typeof record["quantityMilli"] === "number" &&
    Number.isSafeInteger(record["quantityMilli"]) &&
    record["quantityMilli"] > 0
  );
}

/**
 * Compare la ligne **signée** à la ligne visée par l'action sensible
 * (`RG-008`).
 *
 * La comparaison est **exacte**, sur les deux composants : le produit **et**
 * la quantité. Un jeton authorized pour une autre ligne, ou pour une autre
 * quantité, est donc **refusé**.
 *
 * @param signed Ligne scellée dans la charge utile du jeton.
 * @param productId Produit visé par l'action sensible.
 * @param quantityMilli Quantité visée par l'action sensible.
 * @returns `true` si les deux lignes sont identiques.
 */
export function isManagerAuthorizationLineIdentical(
  signed: ManagerAuthorizationLineBinding,
  productId: string,
  quantityMilli: number,
): boolean {
  return (
    signed.productId === productId && signed.quantityMilli === quantityMilli
  );
}

/**
 * Vérifie qu'une valeur est une **vente visée** exploitable (`FCT-408`).
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur décrit une vente visée exploitable.
 */
export function isManagerAuthorizationSaleBinding(
  value: unknown,
): value is ManagerAuthorizationSaleBinding {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;

  return (
    typeof record["saleId"] === "string" && record["saleId"].length > 0
  );
}

/**
 * Compare la vente **signée** à la vente visée par l'action sensible
 * (`FCT-408`).
 *
 * La comparaison est **exacte** : un jeton émis pour une autre vente est
 * **refusé**, et l'action sensible n'écrit **rien**.
 *
 * @param signed Vente scellée dans la charge utile du jeton.
 * @param saleId Vente visée par l'action sensible.
 * @returns `true` si les deux ventes sont identiques.
 */
export function isManagerAuthorizationSaleIdentical(
  signed: ManagerAuthorizationSaleBinding,
  saleId: string,
): boolean {
  return signed.saleId === saleId;
}

/**
 * Entrée de construction d'une charge utile d'autorisation.
 *
 * L'union est **discriminée** par le périmètre : une portée liée à une ligne
 * **exige** la ligne visée, une portée non liée **interdit** de la porter.
 */
export type ManagerAuthorizationPayloadInput =
  | {
      /** Identifiant du responsable (`sub`). */
      readonly sub: string;
      /** Périmètre autorisé — **non lié**. */
      readonly scope: ManagerAuthorizationUnboundScope;
      /** Identifiant unique du jeton (`jti`). */
      readonly jti: string;
      /** Expiration, en secondes depuis l'époque Unix. */
      readonly exp: number;
      /** Motif de l'action sensible — **signé** (`E1`). */
      readonly reason: string;
    }
  | {
      /** Identifiant du responsable (`sub`). */
      readonly sub: string;
      /** Périmètre autorisé — lié à une ligne (`RG-008`). */
      readonly scope: ManagerAuthorizationLineBoundScope;
      /** Identifiant unique du jeton (`jti`). */
      readonly jti: string;
      /** Expiration, en secondes depuis l'époque Unix. */
      readonly exp: number;
      /** Motif de l'action sensible — **signé** (`E1`). */
      readonly reason: string;
      /** Ligne visée par l'autorisation (`RG-008`). */
      readonly line: ManagerAuthorizationLineBinding;
    }
  | {
      /** Identifiant du responsable (`sub`). */
      readonly sub: string;
      /** Périmètre autorisé — lié à une vente (`FCT-408`). */
      readonly scope: ManagerAuthorizationSaleBoundScope;
      /** Identifiant unique du jeton (`jti`). */
      readonly jti: string;
      /** Expiration, en secondes depuis l'époque Unix. */
      readonly exp: number;
      /** Motif de l'action sensible — **signé** (`E1`). */
      readonly reason: string;
      /** Vente visée par l'autorisation (`FCT-408`). */
      readonly sale: ManagerAuthorizationSaleBinding;
    };

/**
 * Indique qu'une entrée de charge utile **vise une ligne** (`RG-008`).
 *
 * @param input Entrée de construction.
 * @returns `true` si l'entrée porte une ligne visée.
 */
function isLineBoundPayloadInput(
  input: ManagerAuthorizationPayloadInput,
): input is Extract<
  ManagerAuthorizationPayloadInput,
  { readonly line: ManagerAuthorizationLineBinding }
> {
  return isLineBoundManagerAuthorizationScope(input.scope);
}

/**
 * Indique qu'une entrée de charge utile **vise une vente** (`FCT-408`).
 *
 * @param input Entrée de construction.
 * @returns `true` si l'entrée porte une vente visée.
 */
function isSaleBoundPayloadInput(
  input: ManagerAuthorizationPayloadInput,
): input is Extract<
  ManagerAuthorizationPayloadInput,
  { readonly sale: ManagerAuthorizationSaleBinding }
> {
  return isSaleBoundManagerAuthorizationScope(input.scope);
}

/**
 * Construit la charge utile d'une autorisation.
 *
 * ## Le motif est **scellé** dans la charge utile (`E1`)
 *
 * Le motif est **canonicalisé** avant d'être signé : la charge utile porte
 * donc toujours la forme canonique du motif, celle que l'action sensible
 * revérifiera.
 *
 * ## La portée `DETAIL_PRICE` **exige** une ligne (`RG-008`)
 *
 * Le typage impose de fournir la ligne visée pour cette portée : une
 * autorisation de retour au prix de detail **sans** ligne n'est donc pas
 * constructible.
 *
 * ## La portée `REFUND` **exige** une vente (`FCT-408`)
 *
 * Le typage impose de fournir la vente visée pour cette portée : une
 * autorisation de remboursement **sans** vente n'est donc pas constructible.
 * Les portées non liées ne portent **ni** ligne **ni** vente.
 *
 * @param input Identifiant du responsable, périmètre, expiration et motif.
 * @returns La charge utile signée.
 */
export function buildManagerAuthorizationPayload(
  input: ManagerAuthorizationPayloadInput,
): ManagerAuthorizationPayload {
  const base = {
    sub: input.sub,
    scope: input.scope,
    jti: input.jti,
    exp: input.exp,
    reason: normalizeManagerAuthorizationReason(input.reason),
  };

  if (isLineBoundPayloadInput(input)) {
    return {
      ...base,
      line: {
        productId: input.line.productId,
        quantityMilli: input.line.quantityMilli,
      },
    };
  }

  if (isSaleBoundPayloadInput(input)) {
    return {
      ...base,
      sale: {
        saleId: input.sale.saleId,
      },
    };
  }

  return base;
}

/**
 * Vérifie qu'une valeur est une charge utile d'autorisation exploitable.
 *
 * La vérification est **stricte** : une charge utile dont le périmètre est
 * inconnu, dont l'identifiant est vide, dont l'expiration n'est pas un
 * entier ou dont le **motif signé** est absent est **rejetée**. Un jeton
 * émis avant la signature du motif (`E1`) est donc **invalide** : le système
 * échoue **du côté sûr**.
 *
 * ## La portée `DETAIL_PRICE` **exige** une ligne exploitable (`RG-008`)
 *
 * Une charge utile de portée `DETAIL_PRICE` sans ligne visée — ou avec une
 * ligne inexploitable — est **rejetée** : la dérogation ne peut donc pas
 * être appliquée à une ligne non identifiée.
 *
 * ## La portée `REFUND` **exige** une vente exploitable (`FCT-408`)
 *
 * Une charge utile de portée `REFUND` sans vente visée — ou avec une vente
 * inexploitable — est **rejetée** : un remboursement ne peut donc pas
 * viser une vente non identifiée. Les portées non liées ne doivent porter
 * **ni** ligne **ni** vente.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur est une charge utile exploitable.
 */
export function isManagerAuthorizationPayload(
  value: unknown,
): value is ManagerAuthorizationPayload {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;

  const scope = record["scope"];

  if (
    typeof record["sub"] !== "string" ||
    record["sub"].length === 0 ||
    !isManagerAuthorizationScope(scope) ||
    typeof record["jti"] !== "string" ||
    record["jti"].length === 0 ||
    typeof record["exp"] !== "number" ||
    !Number.isSafeInteger(record["exp"]) ||
    record["exp"] <= 0 ||
    typeof record["reason"] !== "string" ||
    record["reason"].length < MANAGER_AUTHORIZATION_REASON_MIN_LENGTH ||
    record["reason"].length > MANAGER_AUTHORIZATION_REASON_MAX_LENGTH
  ) {
    return false;
  }

  if (managerAuthorizationScopeRequiresLineBinding(scope)) {
    return (
      isManagerAuthorizationLineBinding(record["line"]) &&
      record["sale"] === undefined
    );
  }

  if (managerAuthorizationScopeRequiresSaleBinding(scope)) {
    return (
      isManagerAuthorizationSaleBinding(record["sale"]) &&
      record["line"] === undefined
    );
  }

  return record["line"] === undefined && record["sale"] === undefined;
}

/**
 * Normalise le **motif** d'une action sensible.
 *
 * Les espaces superflus sont réduits à un seul, le motif est **borné** à la
 * longueur maximale : il est écrit dans le journal d'audit, il ne doit donc
 * jamais être illisible ni tranché au milieu d'un mot.
 *
 * @param raw Motif saisi.
 * @returns Le motif normalisé.
 */
export function normalizeManagerAuthorizationReason(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, MANAGER_AUTHORIZATION_REASON_MAX_LENGTH);
}

/**
 * Indique qu'un motif est **exploitable** — motif obligatoire (`NFR-06`).
 *
 * @param raw Motif saisi.
 * @returns `true` si le motif peut être journalisé.
 */
export function isManagerAuthorizationReasonAcceptable(raw: string): boolean {
  const normalized = normalizeManagerAuthorizationReason(raw);

  return normalized.length >= MANAGER_AUTHORIZATION_REASON_MIN_LENGTH;
}

/**
 * Indique si le motif **reçu** par l'action sensible est **identique** au
 * motif **signé** dans le jeton — `E1`.
 *
 * ## La comparaison est **exacte** et **portée à la chaîne entière**
 *
 * Les deux motifs sont mis en forme canonique (espaces superflus réduits à
 * un seul, longueur bornée) puis comparés **entièrement** : il n'existe
 * **aucune** comparaison partielle, **aucun** préfixe accepté et **aucune**
 * tolérance. Un motif différent — même d'une seule lettre — est donc
 * **refusé**.
 *
 * @param signedReason Motif **signé**, lu dans la charge utile du jeton.
 * @param receivedReason Motif **reçu** par l'action sensible.
 * @returns `true` si les deux motifs sont identiques.
 */
export function isManagerAuthorizationReasonIdentical(
  signedReason: string,
  receivedReason: string,
): boolean {
  return (
    normalizeManagerAuthorizationReason(signedReason) ===
    normalizeManagerAuthorizationReason(receivedReason)
  );
}

/**
 * Indique si une remise **dépasse** le seuil de `RG-009`.
 *
 * ## Le seuil est **inclusif**
 *
 * Une remise **exactement** égale à 10 % du total ne dépasse pas le seuil :
 * elle reste autorisée sans PIN Manager (`RG-009` vise « > 10 % »). La
 * comparaison se fait en **centimes entiers** (`remise × 10 > total`), donc
 * sans jamais dépendre d'un flottant.
 *
 * @param discountCents Remise demandée, en centimes entiers.
 * @param baseCents Total de référence, en centimes entiers.
 * @returns `true` si la validation du PIN Manager est requise.
 */
export function isManagerAuthorizationThresholdExceeded(
  discountCents: number,
  baseCents: number,
): boolean {
  if (baseCents <= 0) {
    return discountCents > 0;
  }

  return discountCents * 10 > baseCents;
}

/**
 * Calcule l'expiration d'une autorisation — `A1`.
 *
 * @param now Instant d'émission.
 * @returns L'expiration, en secondes depuis l'époque Unix.
 */
export function computeManagerAuthorizationExpiry(now: Date): number {
  return Math.floor(now.getTime() / 1000) + MANAGER_AUTHORIZATION_TTL_SECONDS;
}

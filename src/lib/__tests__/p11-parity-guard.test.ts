import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import enCatalog from "../../../locales/en.json";
import frCatalog from "../../../locales/fr.json";

/**
 * Garde-fou de **code livré** de la parité hors-ligne / en ligne — phase 11,
 * sous-lot `P11.4` (`FCT-902`, `FCT-903`, `FCT-904`, `FCT-302`, `I18N-02`,
 * `I18N-03`, `NFR-05`, `NFR-07`, `D2`, `D5`, `D12`, `D15`, `E1`, `E2`, `E3`,
 * `E5`, `E6`, `E7`).
 *
 * ## Pourquoi un garde-fou de **code**, et non de rendu
 *
 * Les corrections de la phase 11 portent sur des **comportements de
 * composants React** : le repli de l'encaissement, la désactivation des
 * onglets de paiement, le message du PIN Manager, le squelette et l'état
 * vide du catalogue local, la tuile KPI, l'indicateur, l'annonce de fin de
 * synchronisation et la dégradation des écrans de gestion.
 *
 * Le projet ne contient **aucun navigateur piloté** (`package.json` ne
 * déclare ni Playwright ni Puppeteer ; `vitest.config.ts` fixe
 * `environment: "node"` : le rendu ne se rejoue donc pas en automatisation).
 * Ces comportements sont donc vérifiés **dans le code livré** : une
 * correction qui disparaît fait échouer la preuve.
 *
 * Les règles **pures** qui portent ces comportements (indicateur, sonde,
 * annonce de synchronisation, historique local des refus, motifs) sont
 * vérifiées **par exécution** dans `p11-parity-domain.test.ts`.
 *
 * ## Les réserves assumées
 *
 * - le **rendu** et les **durées** restent une **réserve humaine** : la
 *   méthode de relevé est décrite dans `docs/PARITE_HORS_LIGNE.md` § 7.2 ;
 * - `/analytics` est **le seul** écran de gestion sans frontière
 *   d'erreur : l'écart est **nommé** ci-dessous et consigné dans le
 *   rapport de recette. La preuve vérifie que l'écart **ne s'élargit pas**.
 */

/** Racine du dépôt. */
const ROOT = resolve(import.meta.dirname, "../../../");

/**
 * Lit un fichier du code livré.
 *
 * @param relativePath Chemin relatif à la racine du dépôt.
 * @returns Le contenu du fichier.
 */
function readSource(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), "utf8");
}

/**
 * Aplatit un catalogue de traduction en **clés pointées**.
 *
 * @param catalog Catalogue de traduction.
 * @param path Chemin de la clé courante.
 * @returns Les clés pointées.
 */
function flattenCatalog(
  catalog: Record<string, unknown>,
  path = "",
): readonly string[] {
  const keys: string[] = [];

  for (const [key, value] of Object.entries(catalog)) {
    const current = path === "" ? key : `${path}.${key}`;

    if (typeof value === "object" && value !== null) {
      keys.push(...flattenCatalog(value as Record<string, unknown>, current));

      continue;
    }

    keys.push(current);
  }

  return keys;
}

/**
 * Écrans de **gestion** et fichier de page qui les sert.
 *
 * La liste est **explicite** : elle est la table de référence de la
 * dégradation hors-ligne (`docs/PARITE_HORS_LIGNE.md` § 5.1).
 */
const MANAGEMENT_SCREENS: readonly (readonly [string, string])[] = [
  ["/customers", "src/app/(admin)/customers/page.tsx"],
  ["/debts", "src/app/(admin)/debts/page.tsx"],
  ["/inventory", "src/app/(inventory)/inventory/page.tsx"],
  ["/inventory/movements", "src/app/(inventory)/inventory/movements/page.tsx"],
  ["/suppliers", "src/app/(inventory)/suppliers/page.tsx"],
  ["/admin/users", "src/app/admin/users/page.tsx"],
  ["/admin/roles", "src/app/admin/roles/page.tsx"],
  ["/admin/settings", "src/app/(admin)/admin/settings/page.tsx"],
  ["/admin/audit", "src/app/(admin)/admin/audit/page.tsx"],
  ["/admin/expenses", "src/app/(admin)/admin/expenses/page.tsx"],
  ["/analytics", "src/app/analytics/page.tsx"],
];

/**
 * Frontières d'erreur **livrées** — un `error.tsx` couvre tout le segment.
 */
const SEGMENT_BOUNDARIES: readonly (readonly [string, string])[] = [
  ["src/app/(admin)/error.tsx", "segment (admin)"],
  ["src/app/admin/error.tsx", "segment admin"],
  ["src/app/(inventory)/error.tsx", "segment (inventory)"],
  ["src/app/analytics/error.tsx", "segment analytics"],
];

/**
 * Écrans de gestion **sans** frontière d'erreur — **réserve vide**.
 *
 * L'audit du **21/12/2026** (22:30) avait relevé **un** reliquat :
 * `/analytics` est un segment **racine** (`src/app/analytics/`), distinct des
 * trois segments couverts à cette heure, et il n'avait reçu **aucune** borne.
 * La **quatrième** borne a été livrée dans la soirée
 * (`src/app/analytics/error.tsx`, 22:47) : la dégradation explicite porte
 * donc désormais sur les **11 / 11** écrans de gestion.
 *
 * La liste est **conservée vide** : elle porte la trace de l'écart et
 * la méthode de contrôle. Si une borne disparaît, la liste doit être
 * **re-remplie** — la preuve échoue alors, ce qui est le comportement
 * **voulu** : la couverture ne peut pas se dégrader en silence.
 */
const RESERVED_UNCOVERED_SCREENS = new Set<string>();

describe("repli de l'encaissement — une coupure ne perd plus la vente (FCT-902, E1)", () => {
  const source = readSource("src/components/pos/pos-payment-provider.tsx");

  it("bascule sur l'écriture locale quand l'appel serveur échoue", () => {
    expect(source).toMatch(
      /void recordOfflineSale\(\)\.finally\(\(\) => \{\s*setIsValidating\(false\);/,
    );
  });

  it("ne pose plus l'erreur « opération échouée » qui perdait la vente", () => {
    /*
     * Avant la correction, le `.catch()` posait `saleError = "unknown"` :
     * la vente n'était écrite **ni** côté serveur, **ni** dans la file
     * locale — elle était **perdue**.
     */
    expect(source).not.toContain('setSaleError("unknown")');
  });

  it("ne vide le panier que sur le chemin qui a réussi", () => {
    /*
     * Le repli ne vide **jamais** le panier par lui-même : c'est
     * l'écriture **locale** qui le vide, et seulement si elle a réussi.
     */
    const failureHandler = source.match(
      /\(\) => \{\s*void recordOfflineSale\(\)\.finally\(\(\) => \{\s*setIsValidating\(false\);/,
    );

    expect(failureHandler).not.toBeNull();
    expect(failureHandler?.[0] ?? "").not.toContain("clearCart");

    /*
     * Dans `recordOfflineSale`, le panier n'est vidé **qu'après** le test du
     * refus local : un refus hors-ligne (mode mobile, crédit, stock local
     * insuffisant) laisse donc le ticket intact — la vente reste à faire.
     */
    const recorder = source.slice(
      source.indexOf("const recordOfflineSale = useCallback"),
    );

    expect(recorder.indexOf("if (!outcome.ok)")).toBeGreaterThan(-1);
    expect(recorder.indexOf("clearCart();")).toBeGreaterThan(
      recorder.indexOf("if (!outcome.ok)"),
    );
  });

  it("n'écrit rien sur le serveur dans le repli — le service local est utilisé", () => {
    expect(source).toContain(
      'import { recordOfflineSale as recordOfflineSaleLocally } from "@/lib/offline/offline-sale-service"',
    );
  });
});

describe("panneau d'encaissement — les modes indisponibles sont annoncés (FCT-902, E2)", () => {
  const source = readSource("src/components/pos/payment-panel.tsx");

  it("désactive les onglets qui exigent le réseau, hors-ligne", () => {
    expect(source).toContain("const isOffline = !payment.isOnline;");
    expect(source).toContain('const unavailable = isOffline && mode !== "CASH";');
    expect(source).toContain("disabled={unavailable}");
  });

  it("affiche la raison du refus, avant la saisie", () => {
    expect(source).toContain('t("modes.offlineHint")');
    expect(source).toContain('t("modes.offlineUnavailable")');
    expect(source).toContain('t("modes.offlinePlanUnsupported")');
  });

  it("désactive la vérification du plan — c'est une lecture serveur", () => {
    expect(source).toContain("disabled={isPending || isOffline}");
    expect(source).toContain('t("validate.offlineHint")');
  });

  it("distingue l'échec technique du refus de plan", () => {
    expect(source).toContain('t("validate.unreachable")');
  });
});

describe("PIN Manager — le réseau coupé n'est pas un PIN invalide (FCT-902, E3)", () => {
  const source = readSource("src/components/pos/pin-manager-provider.tsx");

  it("annonce une panne technique, distincte du refus métier", () => {
    expect(source).toContain(
      'isOnline ? t("pinManager.unreachable") : t("pinManager.offline")',
    );
  });

  it("ne dit « PIN invalide » que sur un refus du serveur", () => {
    /*
     * Le message « PIN invalide » ne doit plus être atteint par l'échec
     * technique : il reste **une seule** occurrence, celle du refus métier.
     */
    expect(source.match(/t\("pinManager\.invalid"\)/g) ?? []).toHaveLength(1);
  });

  it("connaît l'état du réseau", () => {
    expect(source).toContain(
      'import { useNetworkStatus } from "@/components/offline/use-network-status"',
    );
  });
});

describe("catalogue local — trois signaux exacts, jamais confondus (FCT-902, E5, E6)", () => {
  const provider = readSource("src/components/offline/offline-catalog-provider.tsx");

  it("distingue la lecture en cours, la base inaccessible et le catalogue vide", () => {
    expect(provider).toContain("readonly isLocalLoading: boolean;");
    expect(provider).toContain("readonly isLocalUnavailable: boolean;");
    expect(provider).toContain("readonly isLocalCatalogEmpty: boolean;");
  });

  it("états distincts dans l'implémentation", () => {
    expect(provider).toContain('status === "idle" || localCatalog.status === "loading"');
    expect(provider).toContain('localCatalog.status === "unavailable"');
    expect(provider).toContain('localCatalog.status === "ready"');
  });

  const terminal = readSource("src/components/pos/pos-terminal.tsx");

  it("couvre la lecture locale par un squelette, pas par le catalogue serveur", () => {
    expect(terminal).toContain(
      "loading={\n              isNavigating ||\n              (!isOnline && !isLocal && !isLocalCatalogUnavailable)\n            }",
    );
  });

  it("affiche un état vide explicite quand le catalogue local est vide", () => {
    expect(terminal).toContain('variant: "offline"');
    expect(terminal).toContain('t("grid.offlineEmpty")');
    expect(terminal).toContain('t("grid.offlineEmptyHint")');
    expect(terminal).toContain('t("grid.retryCatalog")');
  });

  it("propose l'action de rechargement du catalogue local", () => {
    expect(terminal).toContain("handleReloadLocalCatalog");
    expect(terminal).toContain("reloadLocal");
  });

  const grid = readSource("src/components/pos/product-grid.tsx");
  const emptyState = readSource("src/components/pos/pos-empty-state.tsx");

  it("porte une variante « hors-ligne » dans l'état vide illustré", () => {
    expect(emptyState).toContain('| "offline"');
    expect(emptyState).toContain('variant === "offline"');
  });

  it("laisse l'appelant décider du message et de l'action", () => {
    expect(grid).toContain("readonly emptyState?: ProductGridEmptyState;");
    expect(grid).toContain("emptyState");
  });
});

describe("tuile KPI — l'indice décrit le catalogue affiché (FCT-302, E7)", () => {
  const kpi = readSource("src/components/pos/pos-kpi-row.tsx");

  it("partage la table des modes avec la grille", () => {
    expect(kpi).toContain(
      'import { POS_MATCH_MODE_LABEL_KEYS } from "./pos-match-mode"',
    );
    expect(kpi).toContain("hint={t(POS_MATCH_MODE_LABEL_KEYS[matchMode])}");
    expect(kpi).not.toContain('hint={t("matchModes.all")}');
  });
});

describe("fin de synchronisation — le retour est annoncé (FCT-903, D5)", () => {
  const provider = readSource("src/components/offline/offline-sync-provider.tsx");

  it("annonce chaque synchronisation par un toast", () => {
    expect(provider).toContain("resolveOfflineSyncNotice");
    expect(provider).toContain("announce(pushed);");
  });

  it("déduit la joignabilité du serveur de la poussée elle-même", () => {
    expect(provider).toContain('publishServerReachability("unreachable")');
    expect(provider).toContain('publishServerReachability("reachable")');
  });

  const overlay = readSource("src/components/offline/offline-sync-overlay.tsx");

  it("porte l'historique local des refus — un refus ne disparaît pas en silence", () => {
    expect(overlay).toContain("useOfflineSyncHistory");
    expect(overlay).toContain("<OfflineSyncHistory");
  });

  it("rouvre l'écran sur un refus non acquitté", () => {
    expect(overlay).toContain("history.unacknowledgedCount > 0");
  });
});

describe("indicateur permanent — il ne ment jamais sur l'état du poste (FCT-904, D2)", () => {
  const source = readSource("src/components/offline/network-indicator.tsx");

  it("distingue le réseau coupé du serveur muet", () => {
    expect(source).toMatch(/=\s*useServerReachability\(\)/);
    expect(source).toContain("isServerReachable");
    expect(source).toContain('t("indicator.unreachable"');
    expect(source).toContain('t("indicator.unreachableUnknown")');
  });

  it("annonce la file non vide même en ligne", () => {
    expect(source).toContain('t("indicator.onlinePending"');
  });
});

describe("dégradation explicite des écrans de gestion (FCT-904, NFR-07, I18N-03)", () => {
  it("les quatre frontières livrées passent par la brique commune", () => {
    for (const [file, label] of SEGMENT_BOUNDARIES) {
      expect(existsSync(resolve(ROOT, file))).toBe(true);

      const source = readSource(file);

      expect(source, label).toContain(
        'import { OfflineScreenState } from "@/components/offline/offline-screen-state"',
      );
      expect(source, label).toContain("<OfflineScreenState");
      expect(source, label).toContain("actionLabel={");
      expect(source, label).toContain("secondaryActionLabel={");
      expect(source, label).toContain("onRetry={reset}");
    }
  });

  it("la brique commune propose toujours un chemin de sortie vers la caisse", () => {
    const source = readSource("src/components/offline/offline-screen-state.tsx");

    expect(source).toContain('import { SHELL_ROUTE } from "@/lib/pwa/service-worker"');
    expect(source).toContain("<Link href={SHELL_ROUTE}>");
    expect(source).toContain("onRetry");
  });

  it("n'annonce « hors-ligne » que lorsqu'une signature réseau le prouve", () => {
    for (const [file] of SEGMENT_BOUNDARIES) {
      const source = readSource(file);

      expect(source, file).toMatch(/isNetworkFailure\(error\)/);
    }
  });

  it("les onze écrans de gestion portent une frontière d'erreur", () => {
    const uncovered: string[] = [];

    for (const [route, pageFile] of MANAGEMENT_SCREENS) {
      let directory = dirname(resolve(ROOT, pageFile));
      let covered = false;

      while (directory.startsWith(resolve(ROOT, "src/app"))) {
        if (existsSync(resolve(directory, "error.tsx"))) {
          covered = true;

          break;
        }

        const parent = dirname(directory);

        if (parent === directory) {
          break;
        }

        directory = parent;
      }

      if (!covered) {
        uncovered.push(route);
      }
    }

    /*
     * La dégradation explicite porte sur les **11 / 11** écrans de gestion.
     * Toute borne perdue fait **échouer** la preuve : la couverture ne peut
     * pas se dégrader en silence.
     */
    expect(
      uncovered.filter((route) => !RESERVED_UNCOVERED_SCREENS.has(route)),
    ).toEqual([]);
  });
});

describe("parité des traductions FR / EN (I18N-02, I18N-03)", () => {
  it("les deux catalogues portent exactement les mêmes clés", () => {
    const fr = [...flattenCatalog(frCatalog)].sort();
    const en = [...flattenCatalog(enCatalog)].sort();

    expect(fr).toEqual(en);
  });

  it("les annonces de synchronisation sont traduites dans les deux langues", () => {
    for (const kind of ["synced", "partial", "conflicts", "retryable"]) {
      expect(frCatalog.offline.sync.toast).toHaveProperty(kind);
      expect(enCatalog.offline.sync.toast).toHaveProperty(kind);
    }
  });

  it("les motifs de refus sont traduits dans les deux langues", () => {
    const frReasons = Object.keys(frCatalog.offline.sync.reasons).sort();
    const enReasons = Object.keys(enCatalog.offline.sync.reasons).sort();

    expect(frReasons).toEqual(enReasons);
    expect(frReasons.length).toBeGreaterThan(0);
  });
});

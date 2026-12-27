import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { OfflineCatalogProvider } from "@/components/offline/offline-catalog-provider";
import { OfflineDraftSync } from "@/components/offline/offline-draft-sync";
import { OfflineNetworkBanner } from "@/components/offline/offline-network-banner";
import { OfflineSaleOverlay } from "@/components/offline/offline-sale-overlay";
import { OfflineSyncOverlay } from "@/components/offline/offline-sync-overlay";
import { OfflineSyncProvider } from "@/components/offline/offline-sync-provider";
import { CartBottomSheet } from "@/components/pos/cart-bottom-sheet";
import { CartPanel } from "@/components/pos/cart-panel";
import { PaymentModal } from "@/components/pos/payment-modal";
import { PinManagerProvider } from "@/components/pos/pin-manager-provider";
import { PosCartProvider } from "@/components/pos/pos-cart-provider";
import { PosKpiRow } from "@/components/pos/pos-kpi-row";
import { POS_SCREEN_RESERVE_CLASS } from "@/components/pos/pos-mobile-layout";
import { PosPaymentProvider } from "@/components/pos/pos-payment-provider";
import { PosSelectionProvider } from "@/components/pos/pos-selection-provider";
import { PosTicketsProvider } from "@/components/pos/pos-tickets-provider";
import { PosTerminal } from "@/components/pos/pos-terminal";
import { PosToastProvider } from "@/components/pos/pos-toast";
import { ShiftStateBanner } from "@/components/pos/shift-state-banner";
import { defaultLocale, isLocale } from "@/i18n/config";
import { POS_PAGE_SIZE, parsePosQuery } from "@/lib/pos-query";
import type { StockLevel } from "@/lib/stock-level";
import { cn } from "@/lib/utils";
import { auth } from "@/server/auth/config";
import { getOpenShiftForCashier } from "@/server/cash/shifts";
import { listPosCategories, listPosProducts } from "@/server/sales/catalog";

/**
 * Écran du terminal POS — `FCT-301`, `FCT-302`, `FCT-303`, `FCT-304`,
 * `FCT-305`, `FCT-306`, `CTX-08`, `UI-05`, `UI-06`, `UI-07`, `UI-08`.
 *
 * ## La route `/pos` est protégée par la permission `checkout`
 *
 * La règle est déclarée dans `src/server/auth/permissions.ts` (§16.11) et
 * appliquée par le **middleware** : un profil sans cette permission reçoit
 * une page 403 (`/unauthorized`). Le contrôle ci-dessous est une **défense
 * en profondeur** : il ne remplace pas le middleware et ne le contourne pas.
 *
 * ## Le filtrage est fait par le serveur
 *
 * L'état de recherche vit dans l'**URL** (`?q=…&category=…&page=…`) : il
 * est interprété ici, puis appliqué **en base**. Le client ne reçoit jamais
 * le catalogue complet, mais **une page** de produits — le nombre de tuiles
 * rendues est donc borné, ce qui est le principal levier de la fluidité
 * imposée par `CTX-08` (60 FPS sur smartphone d'entrée de gamme).
 *
 * ## Le layout est **adaptatif** (`FCT-301`)
 *
 * | Format | Rendu |
 * | :--- | :--- |
 * | Tablette / desktop (≥ 1024 px) | grille produits **65 %** + panier fixe **35 %** |
 * | Mobile (< 1024 px) | grille **plein écran** + panier en **feuille basse** avec badge du total |
 *
 * ## Le panier est un **état client** (`AD-01`)
 *
 * Aucune écriture en base n'est produite par cet écran : ni `Sale`, ni
 * `SaleItem`, ni `StockMovement`, ni `AuditLog`. La vente sera créée en
 * `P3.8`, dans **une** transaction unique vente + stock + paiement (`RG-001`).
 *
 * Le serveur ne fournit au panier que l'**état de stock** de la page
 * affichée (`RG-003`) : le stock des autres produits est renseigné au fil de
 * l'eau (produit scanné, produit ajouté depuis une autre page).
 *
 * ## Le terminal porte **le shift du caissier connecté** (`AD-16`)
 *
 * Le poste de travail est **mobile** : un caissier encaisse sur une caisse
 * et peut en changer. L'écran lit donc le shift ouvert **du caissier
 * connecté** (`getOpenShiftForCashier`) — et non « le premier shift ouvert
 * de la boutique ». Avec deux caisses et deux caissiers, l'autre lecture
 * afficherait à l'un le poste, le fond de caisse et le volume de ventes de
 * l'autre : les ventes seraient rattachées au mauvais poste.
 */

/**
 * Paramètres de requête de la page.
 *
 * `searchParams` est une **Promesse** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : la compatibilité synchrone de `next@15` est retirée.
 */
interface PosPageProps {
  /** Paramètres d'URL de la requête courante. */
  readonly searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}

/**
 * Rendu dynamique : l'écran dépend de la session (qui accède ?) et de l'état
 * du catalogue (quels produits existent ?).
 */
export const dynamic = "force-dynamic";

/**
 * Écran du terminal POS.
 *
 * @param props Propriétés de la page.
 * @returns L'écran.
 */
export default async function PosPage({ searchParams }: PosPageProps) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/pos");
  }

  // Défense en profondeur : le middleware exige déjà la permission `checkout`
  // sur `/pos` (`FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("checkout")) {
    redirect("/unauthorized");
  }

  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const resolvedSearchParams = await searchParams;
  const state = parsePosQuery(resolvedSearchParams);

  const [catalog, categories, openShift] = await Promise.all([
    listPosProducts({
      search: state.search,
      categoryId: state.categoryId,
      page: state.page,
      pageSize: POS_PAGE_SIZE,
      locale,
    }),
    listPosCategories(locale),
    getOpenShiftForCashier(user.id),
  ]);

  const t = await getTranslations("pos");

  /*
   * Ouverture directe de la **modale d'encaissement** (`FCT-401`) : le lien
   * `?pay=1` ouvre l'écran d'encaissement sans navigation. L'état de la
   * modale reste **côté client** : la fermer ne réécrit pas l'URL.
   */
  const rawPay = resolvedSearchParams["pay"];
  const payValue = Array.isArray(rawPay) ? (rawPay[0] ?? "") : (rawPay ?? "");
  const paymentOpen = payValue === "1";

  /*
   * État de stock de la page affichée — `RG-003`. Il est transmis au panier
   * pour signaler les lignes en rupture : le stock n'est décrémenté qu'au
   * moment de la vente (`P3.8`).
   */
  const stockLevels: Record<string, StockLevel> = Object.fromEntries(
    catalog.items.map((item) => [item.id, item.stockLevel]),
  );

  return (
    <PosToastProvider>
    <OfflineCatalogProvider
      items={catalog.items}
      total={catalog.total}
      page={catalog.page}
      pageCount={catalog.pageCount}
      matchMode={catalog.matchMode}
      categories={categories}
      state={state}
    >
    {/*
      La **synchronisation** des ventes hors-ligne (`FCT-903`, `D8`) : elle est
      déclenchée au retour du réseau, au démarrage et périodiquement. Le
      provider est monté à la racine de l'écran : il est donc actif même
      quand l'écran d'encaissement n'est pas ouvert.
    */}
    <OfflineSyncProvider>
    <PosSelectionProvider>
      {/*
        Le **PIN Manager** est un fournisseur **en amont** du panier : c'est
        lui qui porte la modale superposée de validation (`SEC-02`). Le
        panier et le panneau des tickets l'interrogent pour les gestes
        sensibles — remise au-delà de 10 % (`RG-009`) et annulation d'un
        article déjà saisi (`RG-010`).
      */}
      <PinManagerProvider>
        <PosCartProvider initialStockLevels={stockLevels}>
          {/*
            La **persistance immédiate** du panier (`D8`, `NFR-02`) : le
            panier en cours est écrit dans la base locale à chaque
            modification, et restauré au rechargement.
          */}
          <OfflineDraftSync />
          {/*
            Le **plan de paiement** est porté par un fournisseur dédié : il
            dépend du panier (total du ticket) et vit donc à l'intérieur de
            `PosCartProvider`. Il ne produit **aucune** écriture : la vente est
            écrite par `P3.8a`, dans une seule transaction (`RG-001`, `A1`).
          */}
          <PosPaymentProvider
            shiftId={openShift?.id ?? null}
            cashierName={user.name}
          >
          {/*
            Les **tickets suspendus** (`FCT-307`) sont portés par un
            fournisseur dédié : il dépend du panier (suspension, reprise) et
            vit donc à l'intérieur de `PosCartProvider`. Le shift courant lui
            est transmis : la suspension **exige** un shift ouvert (`RG-020`).
          */}
          <PosTicketsProvider shiftId={openShift?.id ?? null}>
            {/*
              La **réserve de défilement** de l'écran est **propre à `/pos`** :
              le chrome fixe mobile (barre basse 68 px + bouton « PAYER »
              64 px + feuille basse repliée 80 px = 220 px) est plus haut que
              la réserve du shell (112 px). Le bas de l'écran — pagination et
              dernière rangée de produits — passait donc sous la feuille
              basse. L'écran complète la réserve **dans son propre gabarit**,
              sans toucher au shell (`UI-07`, `NFR-07`).
            */}
            <section
              /*
               * La **densité mobile** de l'écran est **scopée** : l'attribut
               * `data-pos-density="compact"` est lu par la feuille de style
               * du design system (`src/app/globals.css`), qui resserre les
               * six rôles typographiques **sous 768 px** (18 px pour `title`,
               * 14 px pour `body`, 11 px pour `caption`…). Au-delà, l'écran
               * retrouve l'**échelle normative** du § 4.3 (n° 4) : la
               * surcharge est héritée par toute la descendance de cet
               * élément, jamais appliquée à l'application entière.
               */
              data-pos-density="compact"
              className={cn(
                "flex flex-col gap-3 sm:gap-4",
                POS_SCREEN_RESERVE_CLASS,
              )}
            >
            {/*
              Le **titre** de l'écran ouvre la lecture : il porte le rôle
              `title` (20/28), le sous-titre le rôle `body` (CDC v2.32 § 4.3,
              n° 4).
            */}
            <header className="flex flex-col gap-1">
              <h2 className="type-title text-foreground">
                {t("title")}
              </h2>
              <p className="type-body text-muted-foreground">{t("subtitle")}</p>
            </header>

            {/*
              L'état **hors ligne** est annoncé explicitement (`D15`) : le
              poste sait qu'il travaille sur son catalogue local.
            */}
            <OfflineNetworkBanner />
            {/*
              L'état du shift en **lecture seule** (`AD-16`, `RG-020`) : le
              caissier sait si sa caisse est ouverte, mais l'ouverture et la
              clôture exigent la permission `cashClose` et vivent sur
              `/pos/shift`. Aucun montant n'y est affiché.
            */}
            <ShiftStateBanner
              shift={openShift}
              canManage={user.capabilities.includes("cashClose")}
            />

            {/*
              Les **indicateurs** du poste (`CDC v2.32` § 4.3, pattern « tuile
              KPI ») : le total du ticket et l'état du catalogue, sur **une**
              ligne compacte, au-dessus de la grille. Ils ne volent pas de
              place à la vente : ils sont lus, pas cliqués.
            */}
            <PosKpiRow />

            <div className="grid gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] lg:gap-6">
              <PosTerminal />

              {/*
                Panier fixe de tablette et desktop (`FCT-301` : grille 65 % /
                panier 35 %). La région est annoncée aux technologies
                d'assistance ; elle suit le défilement de la grille et la liste
                des lignes défile à l'intérieur.
              */}
              <aside
                aria-label={t("cart.label")}
                className="hidden flex-col gap-3 rounded-card border border-border-subtle bg-surface-1 p-4 shadow-elev-1 lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100dvh-7rem)]"
              >
                <CartPanel />
              </aside>
            </div>

            {/*
              Feuille basse du panier sur mobile (`FCT-301`, `UI-07`) : elle
              porte le badge du total et se déploie par glissement ou par clic.
            */}
            <CartBottomSheet />

            {/*
              **Bouton géant « PAYER »** et **modale d'encaissement** —
              `FCT-401`, `FCT-402`, `FCT-403`, `RG-011`, `RG-012`, `RG-025`.
              Le bouton porte le total du ticket et ouvre la modale, qui
              contient le panneau d'encaissement (coupures, saisie, monnaie,
              onglets MoMo / Orange Money, références, flottants). La modale est
              **superposée** : le panier et le ticket ne sont pas perdus.
              La vente, elle, est écrite par `P3.8`.
            */}
            <PaymentModal defaultOpen={paymentOpen} />

            {/*
              La confirmation d'une vente **hors ligne** (`D9`) et son reçu
              local (`D13`) : l'écran est superposé à la modale d'encaissement,
              pour que le caissier le voie sans avoir à refermer celle-ci.
            */}
            <OfflineSaleOverlay />
            {/*
              Le rapport de **synchronisation** (`FCT-903`, `D5`) : l'écart
              entre le montant encaissé hors-ligne et le montant réellement
              enregistré est **explicitement** rapporté au caissier.
            */}
            <OfflineSyncOverlay />
            </section>
          </PosTicketsProvider>
          </PosPaymentProvider>
        </PosCartProvider>
      </PinManagerProvider>
    </PosSelectionProvider>
    </OfflineSyncProvider>
    </OfflineCatalogProvider>
    </PosToastProvider>
  );
}

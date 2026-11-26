"use client";

import { CloudOff } from "lucide-react";
import { useTranslations } from "next-intl";

import { usePosCatalog } from "./offline-catalog-provider";

/**
 * Bandeau d'état **hors ligne** — `D15`, `D9`, `D12`, `CTX-03`.
 *
 * ## Le mode est **explicite**
 *
 * Le poste doit savoir, sans ambiguïté, qu'il travaille sur son **catalogue
 * local** et que ses ventes sont **en attente** de synchronisation. Le
 * bandeau l'annonce donc en toutes lettres — l'information est portée par le
 * **texte**, pas par la seule couleur (`NFR-07`).
 *
 * ## Les **modes de paiement** hors ligne sont annoncés (`D12`)
 *
 * Hors ligne, le paiement est **en espèces seul** : MTN MoMo et Orange Money
 * sont des **terminaux réseau**, et le crédit exige le contrôle du plafond de
 * crédit (`RG-015`), qui est une lecture **serveur**. Ces restrictions sont
 * donc **dites** au caissier — elles ne sont jamais « silencieusement
 * absentes » de l'interface.
 *
 * ## Ce que le bandeau **ne** fait pas
 *
 * L'indicateur réseau permanent du CDC (`FCT-904`, 🌐 « En ligne » /
 * ⚠️ « Hors-ligne — N ventes en attente ») est le livrable `P5.3` : le
 * bandeau ci-dessous annonce le **mode** et le **nombre de ventes en
 * attente**, sans empiéter sur cet indicateur.
 */

/**
 * Bandeau d'état hors ligne — `D15`, `D12`.
 *
 * @returns Le bandeau, ou `null` si le poste est en ligne.
 */
export function OfflineNetworkBanner() {
  const t = useTranslations("offline");
  const catalog = usePosCatalog();

  if (catalog.isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-1 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-900 dark:text-amber-100"
    >
      <p className="flex flex-wrap items-center gap-2">
        <CloudOff aria-hidden="true" className="size-4 shrink-0" />

        <span>{t("banner.offline")}</span>

        <span aria-hidden="true">·</span>

        <span>{t("banner.pending", { count: catalog.pendingCount })}</span>
      </p>

      {/*
        Les **modes de paiement** utilisables hors ligne sont annoncés
        explicitement (`D12`) : le caissier ne doit pas découvrir la
        limitation en compositionnant son plan de paiement.
      */}
      <p className="text-xs font-normal">{t("banner.paymentModes")}</p>
    </div>
  );
}

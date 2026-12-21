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
 *
 * ## Le design system — `CDC v2.32` § 4.3
 *
 * Le bandeau est un **bloc** : son rayon est donc la **carte**
 * (`rounded-card`), comme le bandeau d'état du shift. L'état hors-ligne
 * porte les **jetons de rôle** `warning` (`border-warning/40` ·
 * `bg-warning-subtle` · `text-warning`) : les aplats Tailwind bruts
 * (`amber-500/…`, `amber-900`) sont supprimés, et le thème OLED (`.dark`)
 * s'applique donc **sans condition** — les jetons portent leurs deux
 * valeurs.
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
      className="flex flex-col gap-1 rounded-card border border-warning/40 bg-warning-subtle px-4 py-3 type-body font-medium text-warning"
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
      <p className="type-caption font-normal">{t("banner.paymentModes")}</p>
    </div>
  );
}

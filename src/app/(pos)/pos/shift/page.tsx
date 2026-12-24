import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { PosToastProvider } from "@/components/pos/pos-toast";
import { ShiftOpenPanel } from "@/components/pos/shift-open-panel";
import { ShiftOpeningForm } from "@/components/pos/shift-opening-form";
import { auth } from "@/server/auth/config";
import {
  getLastStartingCash,
  getOpenShiftForRegister,
  listActiveRegisters,
} from "@/server/cash/shifts";

/**
 * Écran de **caisse** — ouverture, Pay-In / Pay-Out, clôture à l'aveugle —
 * `FCT-201`, `FCT-202`, `FCT-203`, `RG-020`, `RG-021`, `RG-023`, `RG-024`,
 * `SEC-03`, `AD-09`.
 *
 * ## La route `/pos/shift` exige la permission `cashClose`
 *
 * La règle est déclarée dans `src/server/auth/permissions.ts` (§16.11) et
 * appliquée par le **middleware** : un profil sans cette permission reçoit
 * une page 403 (`/unauthorized`). Le contrôle ci-dessous est une **défense
 * en profondeur** : il ne remplace pas le middleware et ne le contourne pas
 * (`FCT-105`, `FCT-116`).
 *
 * ## Un shift ouvert par caisse (`AD-15`)
 *
 * L'écran affiche l'état de la caisse sélectionnée : soit le formulaire
 * d'ouverture (fond de caisse obligatoire), soit le shift ouvert avec ses
 * mouvements et la clôture à l'aveugle. Une caisse ne portant qu'**un** shift
 * ouvert, l'ouverture d'un second shift est refusée par le serveur.
 *
 * ## Seules les caisses **actives** sont proposées (`FCT-207`)
 *
 * Le sélecteur de caisse est alimenté par les caisses actives : une caisse
 * désactivée n'y est jamais proposée. La garantie, elle, est **serveur** :
 * l'ouverture relit l'état actif de la caisse dans sa transaction et refuse
 * un code `register-disabled`.
 *
 * ## Le Blind Close ne transparaît pas ici (`RG-021`, `AD-10`)
 *
 * La vue transmise au client (`OpenShiftView`) ne contient **ni** le montant
 * attendu **ni** l'écart : le caissier ne peut pas les voir, même par un
 * chemin indirect.
 */

/**
 * Paramètres de requête de la page.
 *
 * `searchParams` est une **Promesse** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : la compatibilité synchrone de `next@15` est retirée.
 */
interface ShiftPageProps {
  /** Paramètres d'URL de la requête courante. */
  readonly searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}

/**
 * Rendu dynamique : l'écran dépend de la session (qui accède ?) et de l'état
 * des caisses (un shift est-il ouvert ?).
 */
export const dynamic = "force-dynamic";

/**
 * Lit un paramètre d'URL textuel.
 *
 * @param value Valeur brute du paramètre.
 * @returns La valeur, ou `null`.
 */
function readParam(
  value: string | string[] | undefined,
): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  return trimmed.length === 0 ? null : trimmed;
}

/**
 * Écran de caisse.
 *
 * @param props Propriétés de la page.
 * @returns L'écran.
 */
export default async function ShiftPage({ searchParams }: ShiftPageProps) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/pos/shift");
  }

  // Défense en profondeur : le middleware exige déjà la permission
  // `cashClose` sur `/pos/shift` (`FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("cashClose")) {
    redirect("/unauthorized");
  }

  const t = await getTranslations("pos.shift");
  /*
   * Le sélecteur de caisse n'alimente que des caisses **actives** : une
   * caisse désactivée n'est **jamais** proposée à l'ouverture (`FCT-207`,
   * `R8`). Le refus reste **serveur** : `openShift` relit l'état actif de la
   * caisse dans sa transaction et refuse un code `register-disabled`.
   */
  const registers = await listActiveRegisters();
  const resolvedSearchParams = await searchParams;
  const requested = readParam(resolvedSearchParams["register"]);
  const selected =
    registers.find((register) => register.id === requested) ??
    registers[0] ??
    null;
  const openShift =
    selected === null ? null : await getOpenShiftForRegister(selected.id);
  const defaultStartingCash =
    selected === null || openShift !== null
      ? null
      : await getLastStartingCash(selected.id);

  return (
    <PosToastProvider>
      <section className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <h2 className="type-title text-foreground">{t("title")}</h2>
          <p className="type-body text-muted-foreground">{t("subtitle")}</p>
        </header>

        {selected === null ? (
          <p className="rounded-card border border-border-subtle bg-surface-1 p-4 type-body text-muted-foreground">
            {t("errors.register-not-found")}
          </p>
        ) : openShift === null ? (
          /*
           * **État 1 — aucune caisse ouverte** : l'action primaire de l'écran
           * est le formulaire d'ouverture (fond de caisse obligatoire,
           * `RG-020`). Il n'y a rien d'autre à faire tant que la caisse n'est
           * pas ouverte.
           */
          <ShiftOpeningForm
            registers={registers}
            selectedRegisterId={selected.id}
            defaultStartingCash={defaultStartingCash}
          />
        ) : (
          /*
           * **État 2 — caisse ouverte** : les trois mouvements de caisse
           * (ouverture, Pay-In, Pay-Out) sont hiérarchisés en grappes — la
           * carte d'identité et les totaux du tiroir d'abord, puis les deux
           * actions de caisse, chacune avec **une** action primaire. La
           * clôture à l'aveugle reste dans sa **propre** grappe : elle n'est
           * jamais mise en avant aux côtés des mouvements de fonds.
           */
          <ShiftOpenPanel shift={openShift} />
        )}
      </section>
    </PosToastProvider>
  );
}

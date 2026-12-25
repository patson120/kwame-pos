import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { PosToastProvider } from "@/components/pos/pos-toast";
import { ShiftOpenPanel } from "@/components/pos/shift-open-panel";
import { ShiftOpeningForm } from "@/components/pos/shift-opening-form";
import { auth } from "@/server/auth/config";
import { readLastRegisterCookie } from "@/server/cash/register-preference";
import {
  getLastStartingCash,
  getOpenShiftForCashier,
  getOpenShiftForRegister,
  listActiveRegisters,
  listRegisters,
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
 * ## L'écran pilote **le tiroir de la caisse sélectionnée** (`AD-15`, `AD-16`)
 *
 * L'écran affiche l'état du **tiroir** de la caisse sélectionnée : soit le
 * formulaire d'ouverture (fond de caisse obligatoire), soit le shift ouvert
 * **de cette caisse** — avec ses mouvements et la clôture à l'aveugle.
 *
 * ### La règle « un caissier = un shift ouvert » vaut pour l'**ouverture**
 *
 * Un caissier n'encaisse que sur **un** poste à la fois : le serveur refuse
 * d'ouvrir un second shift pour un caissier qui en porte déjà un
 * (`cashier-shift-already-open`). Cette règle **gouverne l'ouverture**, pas
 * la clôture.
 *
 * ### La clôture à l'aveugle est une opération **sur le tiroir**
 *
 * La clôture à l'aveugle réconcilie le **tiroir** (`RG-021`, `RG-023`) : un
 * caissier qui arrive sur un poste laissé ouvert par un collègue — ou un
 * gérant qui doit réconcilier le tiroir — **doit pouvoir le clôturer**.
 * L'écran affiche donc le shift ouvert de la caisse sélectionnée, **quel
 * qu'en soit le caissier**, et le propose à la clôture.
 *
 * ### Les deux notions restent **distinctes**
 *
 * - l'écran `/pos/shift` pilote le shift ouvert de la **caisse
 *   sélectionnée** (le tiroir à réconcilier) ;
 * - le **badge** de l'en-tête affiche le shift du **caissier connecté** (le
 *   poste de travail où il encaisse).
 *
 * Un caissier peut donc avoir son shift ouvert sur une caisse, tout en
 * réconciliant le tiroir d'une autre : c'est le rôle d'un **gérant** qui
 * reprend le poste d'un collègue.
 *
 * ## Le choix de caisse est **explicite** (`R2`, `P13.1`)
 *
 * Quand plusieurs caisses sont **actives**, le système **ne choisit jamais**
 * à la place du caissier. L'ordre de présélection est donc :
 *
 * 1. la caisse **demandée** par l'URL (`?register=`) ;
 * 2. sinon, le **dernier choix** mémorisé sur le poste (cookie
 *    `KWAME_LAST_REGISTER`) s'il figure parmi les caisses **actives** ;
 * 3. sinon, l'unique caisse active, s'il n'y en a qu'**une** — il n'y a
 *    alors aucune ambiguïté ;
 * 4. sinon **aucune** présélection : le caissier **doit choisir**.
 *
 * Le dernier choix est une **commodité** : il ne contraint jamais
 * l'ouverture (`R3`), et le refus serveur ne dépend d'aucun état
 * d'interface (`NFR-03`).
 *
 * ## Une caisse demandée mais **désactivée** est annoncée (`FCT-208`)
 *
 * Le message est **explicite** : le caissier sait pourquoi l'écran ne lui
 * propose pas la caisse qu'il a visée, et il peut en choisir une autre.
 *
 * ## Seules les caisses **actives** sont proposées (`FCT-207`)
 *
 * Le sélecteur de caisse est alimenté par les caisses actives : une caisse
 * désactivée n'y est jamais proposée. La garantie, elle, est **serveur** :
 * l'ouverture relit l'état actif de la caisse dans sa transaction et refuse
 * un code `register-disabled`.
 *
 * ## Un caissier n'encaisse que sur **un** poste à la fois
 *
 * Le caissier qui porte **déjà** un shift ouvert reçoit un message
 * explicite : « basculer de caisse » consiste à **clôturer** le shift
 * courant, puis à en ouvrir un autre. Le refus est de toute façon **serveur**
 * (`cashier-shift-already-open`).
 *
 * ## Le tiroir en attente de clôture est **annoncé** (`RG-021`, `RG-023`)
 *
 * Lorsque le shift affiché a été ouvert par **un autre** caissier, l'écran
 * le dit **explicitement** : le tiroir est en attente de clôture, et **qui**
 * l'a ouvert. La traçabilité du poste reste ainsi lisible — ni ambiguë, ni
 * silencieuse.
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
 * Choisit la caisse **présélectionnée** — `R2`, `R3` de l'audit `P13.1`.
 *
 * ## Le système ne choisit **jamais** à la place du caissier
 *
 * La présélection suit un ordre **strict** : la caisse demandée par l'URL,
 * puis le dernier choix mémorisé (parmi les caisses actives seulement), puis
 * l'unique caisse active. Au-delà, **aucune** présélection : le caissier
 * choisit.
 *
 * @param requested Caisse demandée par l'URL, ou `null`.
 * @param lastRegister Dernier choix mémorisé, ou `null`.
 * @param activeRegisters Caisses actives de la boutique.
 * @returns L'identifiant de la caisse présélectionnée, ou `null`.
 */
function chooseRegister(
  requested: string | null,
  lastRegister: string | null,
  activeRegisters: readonly { readonly id: string }[],
): string | null {
  if (
    requested !== null &&
    activeRegisters.some((register) => register.id === requested)
  ) {
    return requested;
  }

  if (
    lastRegister !== null &&
    activeRegisters.some((register) => register.id === lastRegister)
  ) {
    return lastRegister;
  }

  if (activeRegisters.length === 1) {
    return activeRegisters[0]?.id ?? null;
  }

  return null;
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
   *
   * Le référentiel **complet** est lu en parallèle : il permet de dire
   * *explicitement* à un caissier que la caisse qu'il a visée est
   * **désactivée** (`FCT-208`) — ou qu'elle n'existe pas — au lieu de lui
   * présenter un formulaire vide.
   */
  const [registers, allRegisters, lastRegister] = await Promise.all([
    listActiveRegisters(),
    listRegisters(),
    readLastRegisterCookie(),
  ]);
  const resolvedSearchParams = await searchParams;
  const requested = readParam(resolvedSearchParams["register"]);
  const selectedId = chooseRegister(requested, lastRegister, registers);
  const selected =
    registers.find((register) => register.id === selectedId) ?? null;

  /*
   * La caisse **demandée** par l'URL est soit active (elle est alors
   * présélectionnée), soit **désactivée** (message explicite — `FCT-208`),
   * soit **inexistante** (message explicite). Aucun de ces deux derniers
   * cas ne laisse un formulaire vide sans explication.
   */
  const requestedRegister =
    requested === null
      ? undefined
      : allRegisters.find((register) => register.id === requested);

  const requestedNotice =
    requested === null || requestedRegister !== undefined
      ? null
      : t("errors.register-not-found");

  const disabledNotice =
    requestedRegister !== undefined && !requestedRegister.isActive
      ? t("errors.register-disabled")
      : null;

  /*
   * Le shift **du tiroir de la caisse sélectionnée** est le shift à
   * réconcilier : c'est **lui** que l'écran pilote, quel qu'en soit le
   * caissier qui l'a ouvert (clôture à l'aveugle = opération **sur le
   * tiroir**, `RG-021` · `RG-023`).
   *
   * Le shift **du caissier connecté** est, lui, son **poste de travail** :
   * il sert à dire « tu as déjà un shift ouvert, clôture-le avant d'en
   * ouvrir un autre » (règle d'**ouverture**, `cashier-shift-already-open`)
   * et à alimenter le badge de l'en-tête.
   */
  const [cashierShift, registerShift] = await Promise.all([
    getOpenShiftForCashier(user.id),
    selected === null ? null : getOpenShiftForRegister(selected.id),
  ]);

  /*
   * Le tiroir affiché est celui de la caisse sélectionnée **s'il** elle
   * porte un shift ouvert ; à défaut, c'est le shift du caissier — son
   * poste de travail, qu'il doit clôturer avant d'en ouvrir un autre.
   */
  const displayedShift = registerShift ?? cashierShift;

  /*
   * Le tiroir affiché a-t-il été ouvert par **un autre** caissier ? La
   * réponse commande la mention explicite « en attente de clôture, ouvert
   * par… » : sans elle, le caisson croirait piloter son propre poste.
   */
  const isForeignShift =
    displayedShift !== null && displayedShift.cashierId !== user.id;

  /*
   * Le caissier porte-t-il un shift ouvert **sur un autre** poste que celui
   * affiché ? Alors « basculer de caisse » consiste à **clôturer** son
   * shift courant, puis à en ouvrir un autre — le refus est de toute façon
   * **serveur** (`cashier-shift-already-open`).
   *
   * - le tiroir affiché est celui d'**un autre** caissier : le caissier
   *   porte son propre shift **ailleurs** ⇒ le message est dû ;
   * - le tiroir affiché est le **sien** : le message n'est dû que si une
   *   **autre** caisse est visée (il veut y ouvrir un nouveau shift).
   */
  const cashierOwnShiftPending =
    cashierShift !== null &&
    (registerShift !== null
      ? registerShift.id !== cashierShift.id
      : selected !== null);

  const defaultStartingCash =
    selected === null || cashierShift !== null || registerShift !== null
      ? null
      : await getLastStartingCash(selected.id);

  return (
    <PosToastProvider>
      <section className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <h2 className="type-title text-foreground">{t("title")}</h2>
          <p className="type-body text-muted-foreground">{t("subtitle")}</p>
        </header>

        {requestedNotice !== null ? (
          <p
            role="alert"
            className="rounded-card border border-destructive/50 bg-surface-1 p-4 type-body font-medium text-foreground"
          >
            {requestedNotice}
          </p>
        ) : null}

        {disabledNotice !== null ? (
          <p
            role="alert"
            className="rounded-card border border-destructive/50 bg-surface-1 p-4 type-body font-medium text-foreground"
          >
            {disabledNotice}
          </p>
        ) : null}

        {displayedShift === null ? (
          /*
           * **État 3 — aucun shift ouvert** : ni la caisse sélectionnée ni le
           * caissier n'en portent. L'action primaire de l'écran est le
           * formulaire d'ouverture (fond de caisse obligatoire, `RG-020`).
           */
          <ShiftOpeningForm
            registers={registers}
            selectedRegisterId={selected?.id ?? null}
            defaultStartingCash={defaultStartingCash}
          />
        ) : (
          /*
           * **États 1 et 2 — un shift est ouvert** : les trois mouvements de
           * caisse (ouverture, Pay-In, Pay-Out) sont hiérarchisés en grappes
           * — la carte d'identité et les totaux du tiroir d'abord, puis les
           * deux actions de caisse, chacune avec **une** action primaire. La
           * clôture à l'aveugle reste dans sa **propre** grappe : elle n'est
           * jamais mise en avant aux côtés des mouvements de fonds.
           */
          <>
            {isForeignShift ? (
              /*
               * **État 1 — le tiroir de la caisse sélectionnée a été ouvert
               * par un autre caissier** : la clôture à l'aveugle est une
               * opération **sur le tiroir** (`RG-021`, `RG-023`) — le
               * panneau de clôture est donc **proposé**, et non refusé. La
               * mention est explicite : le tiroir attend une clôture, et
               * **qui** l'a ouvert.
               */
              <p
                role="alert"
                className="rounded-card border border-warning/40 bg-warning-subtle p-4 type-body font-medium text-foreground"
              >
                {t("state.pendingClose", {
                  name: displayedShift.cashierName,
                })}
              </p>
            ) : null}

            {cashierOwnShiftPending ? (
              /*
               * Le caissier porte **déjà** un shift ouvert sur un autre poste :
               * « basculer de caisse » consiste à **clôturer** son shift
               * courant, puis à en ouvrir un autre. Le refus
               * `cashier-shift-already-open` est, lui, **serveur**.
               */
              <p
                role="alert"
                className="rounded-card border border-warning/40 bg-warning-subtle p-4 type-body font-medium text-foreground"
              >
                {t("errors.cashier-shift-already-open")}
              </p>
            ) : null}

            <ShiftOpenPanel shift={displayedShift} />
          </>
        )}
      </section>
    </PosToastProvider>
  );
}

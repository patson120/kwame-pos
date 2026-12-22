"use client";

import { AlertTriangle, CheckCircle, Info } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * **Toast** — notification éphémère du design system — `CDC v2.32` § 4.3,
 * « Patterns d'interface » (pattern **toast**).
 *
 * ## Ce que le toast apporte à un écran
 *
 * Une confirmation qui occupe le centre de l'écran (dialogue) ou qui
 * défile l'écran (bandeau) coûte du temps à chaque action. Le toast est
 * donc :
 *
 * - **non bloquant** : il n'intercepte jamais le geste (`pointer-events-none`) ;
 * - **en bas à droite**, hors de la zone de lecture principale ;
 * - **auto-fermant** (4 s) : l'utilisateur n'a rien à valider ;
 * - **annoncé** (`role="status"` + `aria-live="polite"`) : le retour est lu
 *   par un lecteur d'écran, sans être un dialogue.
 *
 * ## Trois tonalités, jamais la couleur seule
 *
 * `success` · `error` · `info` : chaque toast porte **une icône** (dont la
 * forme distingue le ton) **et** un texte. La couleur ne fait donc jamais
 * seule le sens (`NFR-07`, § 6.8 de l'audit de design).
 *
 * ## Le texte vient de l'appelant
 *
 * Le toast ne produit **aucun** texte : il ne fait que transporter une chaîne
 * déjà traduite par l'appelant (`I18N-03`). Aucun libellé n'est écrit en dur
 * ici — le composant est donc **agnostique** de la langue.
 *
 * ## Une seule instance par application
 *
 * Le fournisseur est monté **une fois**, dans le shell (`AppShell`) : la pile
 * de toasts est donc unique, quel que soit l'écran. Il ne rend aucun bouton :
 * la fermeture est automatique, donc **aucune cible tactile** n'est créée et
 * la garantie des 48 px reste intacte (`NFR-07`).
 *
 * ## Générique, sans métier
 *
 * Le composant ne connaît ni la caisse, ni les clients, ni les stocks : il
 * est **agnostique** du domaine. Les écrans qui l'utilisent importent
 * `ToastProvider` (une fois) et `useToast()` (partout) — l'API est celle du
 * pattern « toast » du design system.
 */

/** Durée d'affichage d'un toast (millisecondes). */
const TOAST_DURATION_MS = 4000;

/** Nombre maximal de toasts empilés simultanément. */
const TOAST_LIMIT = 3;

/** Tonalité d'un toast. */
export type ToastTone = "success" | "error" | "info";

/** Toast affiché. */
interface ToastEntry {
  /** Identifiant interne (unique et croissant). */
  readonly id: number;
  /** Tonalité du toast. */
  readonly tone: ToastTone;
  /** Message affiché — **déjà traduit** par l'appelant. */
  readonly message: string;
}

/** Valeur exposée par le contexte des toasts. */
export interface ToastContextValue {
  /**
   * Affiche un toast.
   *
   * @param tone Tonalité du toast.
   * @param message Message — **déjà traduit** par l'appelant.
   */
  readonly notify: (tone: ToastTone, message: string) => void;
  /**
   * Affiche un toast de **succès**.
   *
   * @param message Message — **déjà traduit** par l'appelant.
   */
  readonly success: (message: string) => void;
  /**
   * Affiche un toast d'**erreur**.
   *
   * @param message Message — **déjà traduit** par l'appelant.
   */
  readonly error: (message: string) => void;
  /**
   * Affiche un toast d'**information**.
   *
   * @param message Message — **déjà traduit** par l'appelant.
   */
  readonly info: (message: string) => void;
}

/** Contexte des toasts — `null` hors fournisseur. */
const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * Accès au service de notifications éphémères.
 *
 * @returns Le service de notifications.
 */
export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);

  if (context === null) {
    throw new Error("useToast doit être utilisé dans un ToastProvider.");
  }

  return context;
}

/** Propriétés du {@link ToastProvider}. */
export interface ToastProviderProps {
  /** Contenu de l'écran. */
  readonly children: ReactNode;
}

/**
 * Fournisseur des toasts de l'application.
 *
 * @param props Propriétés du fournisseur.
 * @returns Le fournisseur et la pile de toasts.
 */
export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<readonly ToastEntry[]>([]);
  const nextIdRef = useRef(0);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  /**
   * Retire un toast de la pile et annule sa fermeture programmée.
   *
   * @param id Identifiant du toast à retirer.
   */
  const dismiss = useCallback((id: number): void => {
    setToasts((current) => current.filter((toast) => toast.id !== id));

    const timer = timersRef.current.get(id);

    if (timer !== undefined) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  /**
   * Empile un toast et programme sa fermeture.
   *
   * @param tone Tonalité du toast.
   * @param message Message — **déjà traduit** par l'appelant.
   */
  const notify = useCallback(
    (tone: ToastTone, message: string): void => {
      nextIdRef.current += 1;

      const id = nextIdRef.current;

      setToasts((current) =>
        [...current, { id, tone, message }].slice(-TOAST_LIMIT),
      );

      const timer = setTimeout(() => {
        dismiss(id);
      }, TOAST_DURATION_MS);

      timersRef.current.set(id, timer);
    },
    [dismiss],
  );

  // Les fermetures programmées sont annulées au démontage : aucun toast ne
  // survit à son écran.
  useEffect(() => {
    const timers = timersRef.current;

    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }

      timers.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      notify,
      success: (message: string) => {
        notify("success", message);
      },
      error: (message: string) => {
        notify("error", message);
      },
      info: (message: string) => {
        notify("info", message);
      },
    }),
    [notify],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/*
        La pile vit dans un `role="status"` : le contenu est **annoncé** par
        un lecteur d'écran, et le toast reste **inerte** pour le pointeur
        (`pointer-events-none`) : le geste de l'utilisateur n'est jamais
        intercepté.
      */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2 print:hidden"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn(
              "flex items-start gap-3 rounded-dialog border border-border-subtle",
              "bg-surface-raised px-4 py-3 shadow-elev-3",
            )}
          >
            <ToastIcon tone={toast.tone} />

            <p className="type-body text-foreground">{toast.message}</p>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Propriétés du {@link ToastIcon}. */
interface ToastIconProps {
  /** Tonalité du toast. */
  readonly tone: ToastTone;
}

/**
 * Icône du toast — **décorative** (`aria-hidden`) : le sens est porté par le
 * texte du toast, la couleur ne fait jamais seule l'information.
 *
 * @param props Propriétés de l'icône.
 * @returns L'icône.
 */
function ToastIcon({ tone }: ToastIconProps) {
  if (tone === "success") {
    return (
      <CheckCircle
        aria-hidden="true"
        className="mt-0.5 size-5 shrink-0 text-success"
      />
    );
  }

  if (tone === "error") {
    return (
      <AlertTriangle
        aria-hidden="true"
        className="mt-0.5 size-5 shrink-0 text-destructive-text"
      />
    );
  }

  return (
    <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
  );
}

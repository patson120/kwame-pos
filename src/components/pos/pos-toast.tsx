"use client";

/**
 * **Toast de l'écran de caisse** — **ré-export** de la primitive unique du
 * design system (`CDC v2.32` § 4.3, pattern « toast »).
 *
 * ## Pourquoi ce module existe encore
 *
 * L'implémentation du toast vit **au seul endroit** : `src/components/ui/toast.tsx`
 * (module `p1-socle`). L'écran de caisse consomme cette primitive depuis sa
 * création ; ce module en conserve **les deux noms historiques**
 * (`PosToastProvider` et `usePosToast`) afin que les écrans et composants de
 * la caisse — qui ne sont pas modifiés ici — continuent de fonctionner
 * **sans duplication** de code.
 *
 * ## Ce que le ré-export ne change pas
 *
 * - le **fournisseur** est le même composant : une seule implémentation, donc
 *   un seul comportement (auto-fermeture 4 s, `role="status"`,
 *   `aria-live="polite"`, aucune cible tactile) ;
 * - le **service** exposé par `usePosToast()` est celui de la primitive
 *   unique : il porte `notify`, `success`, `error` et `info` — les écrans de
 *   caisse utilisent `notify`, qui garde sa signature
 *   `(tonalité, message déjà traduit)`.
 *
 * ## Pas de texte produit ici
 *
 * Le toast ne produit **aucun** texte : il ne fait que transporter une chaîne
 * déjà traduite par l'appelant (`I18N-03`). Aucun libellé n'est écrit en dur
 * ici — le module reste donc **agnostique** de la langue.
 */

export {
  ToastProvider as PosToastProvider,
  useToast as usePosToast,
} from "@/components/ui/toast";

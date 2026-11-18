import Image from "next/image";
import {
  Boxes,
  Coins,
  Fingerprint,
  ImageIcon,
  Palette,
  Plus,
  Ruler,
  Type,
  Wallet,
} from "lucide-react";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Reveal } from "@/components/ui/reveal";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Vitrine du socle technique — sous-lot P1.1.
 *
 * Cette page ne décrit **aucune fonctionnalité métier** : elle présente les
 * fondations réellement livrées par la phase 1 (palette, typographie, primitives
 * tactiles, formatage FCFA, visuels 3D). Les modules de caisse, de stock et de
 * dettes sont livrés par les phases ultérieures du plan.
 *
 * Les libellés sont en français : le basculement FR/EN (`next-intl`) arrive en
 * P1.3 et reprendra ces libellés dans les fichiers de locale.
 */

interface PaletteSwatch {
  readonly token: string;
  readonly label: string;
  readonly hex: string;
  readonly usage: string;
  readonly className: string;
}

/** Jetons de marque UI-03 (hexadécimaux exacts) et jetons sémantiques clés. */
const PALETTE: readonly PaletteSwatch[] = [
  {
    token: "--brand-emerald",
    label: "Vert émeraude",
    hex: "#059669",
    usage: "Couleur de marque, croissance, action principale",
    className: "h-16 bg-brand-emerald",
  },
  {
    token: "--brand-amber",
    label: "Ambre",
    hex: "#F59E0B",
    usage: "Accent, alertes positives, mise en avant",
    className: "h-16 bg-brand-amber",
  },
  {
    token: "--brand-oled",
    label: "Noir OLED",
    hex: "#09090B",
    usage: "Fond du mode coupure ENEO, économie d'écran",
    className: "h-16 bg-brand-oled",
  },
  {
    token: "--primary",
    label: "Vert principal",
    hex: "#047756",
    usage: "Boutons principaux, texte blanc conforme AA",
    className: "h-16 bg-primary",
  },
  {
    token: "--accent",
    label: "Ambre d'accent",
    hex: "#F59E0B",
    usage: "Boutons d'accent, badges de statut",
    className: "h-16 bg-accent",
  },
  {
    token: "--card",
    label: "Surface claire",
    hex: "#FFFFFF",
    usage: "Cartes, panneaux, champs de saisie",
    className: "h-16 border border-border bg-card",
  },
  {
    token: "--muted-foreground",
    label: "Texte atténué",
    hex: "#61616B",
    usage: "Textes secondaires, légendes",
    className: "h-16 bg-muted-foreground",
  },
  {
    token: "--destructive",
    label: "Destructif",
    hex: "#C52020",
    usage: "Annulation, rupture de stock, refus de paiement",
    className: "h-16 bg-destructive",
  },
];

interface AmountExample {
  readonly label: string;
  readonly value: number | string | null;
}

/** Illustrations de formatage — `formatFCFA()` (RG-029). */
const AMOUNT_EXAMPLES: readonly AmountExample[] = [
  { label: "Montant entier", value: 15000 },
  { label: "Montant décimal (deux centimes)", value: "15000.50" },
  { label: "Cents abandonnés (arrondi commercial)", value: 15000.49 },
  { label: "Remboursement (montant négatif)", value: -15000 },
  { label: "Valeur absente", value: null },
];

export default function DesignSystemPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-14 px-4 py-10 sm:px-6 lg:px-8">
      <Reveal>
        <header className="flex flex-col gap-4">
          <Badge variant="accent" className="w-fit">
            Phase 1 — Socle technique
          </Badge>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Fondations du design system KWAMÉ POS
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Palette de marque, typographie Inter à chiffres tabulaires, primitives
            tactiles de 48 px, ombres claymorphic et formatage FCFA. Cette page
            présente uniquement les fondations techniques livrées : elle ne
            décrit aucune fonctionnalité métier.
          </p>
        </header>
      </Reveal>

      <Reveal delay={0.05}>
        <section aria-labelledby="palette" className="flex flex-col gap-4">
          <h2
            id="palette"
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground"
          >
            <Palette className="size-4" aria-hidden="true" />
            Palette
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {PALETTE.map((swatch) => (
              <Card key={swatch.token} className="overflow-hidden">
                <div className={swatch.className} aria-hidden="true" />
                <CardContent className="flex flex-col gap-1 p-4">
                  <span className="text-sm font-semibold">{swatch.label}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {swatch.hex}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {swatch.token}
                  </span>
                  <span className="mt-1 text-xs text-muted-foreground">
                    {swatch.usage}
                  </span>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal delay={0.1}>
        <section aria-labelledby="typographie" className="flex flex-col gap-4">
          <h2
            id="typographie"
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground"
          >
            <Type className="size-4" aria-hidden="true" />
            Typographie
          </h2>
          <Card>
            <CardContent className="flex flex-col gap-5 p-6">
              <p className="font-display text-5xl font-semibold tracking-tight">
                Aa Bb Cc
              </p>
              <p className="text-sm text-muted-foreground">
                Inter (400 / 600) auto-hébergée — chiffres tabulaires pour les
                montants
              </p>
              <Separator />
              <Amount value={15000} className="text-3xl font-semibold" />
              <p className="text-sm text-muted-foreground">
                <Amount value={15000} withCurrency={false} className="font-semibold" />{" "}
                et{" "}
                <Amount
                  value={1234567}
                  withCurrency={false}
                  className="font-semibold"
                />{" "}
                occupent la même largeur de chiffre : les colonnes de montants ne
                sautent pas.
              </p>
            </CardContent>
          </Card>
        </section>
      </Reveal>

      <Reveal delay={0.15}>
        <section aria-labelledby="montants" className="flex flex-col gap-4">
          <h2
            id="montants"
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground"
          >
            <Coins className="size-4" aria-hidden="true" />
            Montants en FCFA
          </h2>
          <Card>
            <CardContent className="flex flex-col divide-y divide-border">
              {AMOUNT_EXAMPLES.map((example) => (
                <div
                  key={example.label}
                  className="flex flex-wrap items-baseline justify-between gap-4 py-4"
                >
                  <span className="text-sm text-muted-foreground">
                    {example.label}
                  </span>
                  <Amount value={example.value} className="text-xl font-semibold" />
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      </Reveal>

      <Reveal delay={0.2}>
        <section aria-labelledby="composants" className="flex flex-col gap-4">
          <h2
            id="composants"
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground"
          >
            <Boxes className="size-4" aria-hidden="true" />
            Primitives tactiles
          </h2>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Boutons</CardTitle>
                <CardDescription>
                  Cible tactile de 48 px minimum, exploitable à une main
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-3">
                <Button>Encaisser</Button>
                <Button variant="accent">Ajouter</Button>
                <Button variant="outline">Imprimer</Button>
                <Button variant="ghost">Annuler</Button>
                <Button variant="destructive">Rupture</Button>
                <Button size="icon" aria-label="Ajouter une ligne">
                  <Plus aria-hidden="true" />
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Badges</CardTitle>
                <CardDescription>
                  États non interactifs : encaissement, stock, promotion
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-3">
                <Badge>Encaissé</Badge>
                <Badge variant="accent">Promo</Badge>
                <Badge variant="success">Disponible</Badge>
                <Badge variant="warning">Péremption proche</Badge>
                <Badge variant="destructive">Rupture</Badge>
                <Badge variant="outline">Crédit</Badge>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Saisie</CardTitle>
                <CardDescription>
                  Champ de 48 px, ombre interne, police 16 px
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="montant-saisie">Montant encaissé</Label>
                  <Input
                    id="montant-saisie"
                    inputMode="numeric"
                    defaultValue="15000"
                    className="text-amount"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="mode-paiement">Mode de paiement</Label>
                  <Select defaultValue="especes">
                    <SelectTrigger id="mode-paiement">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="especes">Espèces</SelectItem>
                      <SelectItem value="momo">MTN MoMo</SelectItem>
                      <SelectItem value="orange">Orange Money</SelectItem>
                      <SelectItem value="credit">Crédit</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Chargement</CardTitle>
                <CardDescription>
                  Squelettes en creux, respiration douce
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
                <Separator />
                <div className="flex items-center gap-3">
                  <Fingerprint className="size-6 text-brand-emerald" aria-hidden="true" />
                  <span className="text-sm text-muted-foreground">
                    Pavé tactile de connexion caissier
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Boîte de dialogue</CardTitle>
              <CardDescription>
                Superposition floutée, ombre clay, fermeture à 48 px
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <Wallet aria-hidden="true" />
                    Confirmer le paiement
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Confirmer le paiement</DialogTitle>
                    <DialogDescription>
                      Le montant sera enregistré dans le shift courant.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="flex items-baseline justify-between rounded-2xl bg-secondary px-4 py-3">
                    <span className="text-sm text-muted-foreground">Total</span>
                    <Amount value={15000} className="text-2xl font-semibold" />
                  </div>
                  <DialogFooter>
                    <Button variant="ghost">Annuler</Button>
                    <Button>Valider</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </CardContent>
          </Card>
        </section>
      </Reveal>

      <Reveal delay={0.25}>
        <section aria-labelledby="visuels" className="flex flex-col gap-4">
          <h2
            id="visuels"
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground"
          >
            <ImageIcon className="size-4" aria-hidden="true" />
            Visuels 3D
          </h2>
          <Card>
            <CardContent className="flex flex-col gap-6 p-6">
              <div className="flex flex-wrap items-center gap-6">
                <Image
                  src="/visuals/clay-orb-emerald.webp"
                  alt="Sphère claymorphic vert émeraude"
                  width={512}
                  height={512}
                  className="size-28"
                />
                <Image
                  src="/visuals/clay-coin-amber.webp"
                  alt="Pièce claymorphic ambre"
                  width={512}
                  height={512}
                  className="size-28"
                />
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-semibold">WebP 512 × 512</p>
                  <p className="max-w-xs text-sm text-muted-foreground">
                    Illustrations claymorphic pré-rendues, légères pour les
                    smartphones d’entrée de gamme. Aucun moteur 3D temps réel
                    n’est embarqué.
                  </p>
                </div>
              </div>
              <Separator />
              <div className="flex items-center gap-3">
                <Ruler className="size-5 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">
                  Toutes les surfaces interactives mesurent au moins 48 × 48 px
                  et les textes respectent le contraste AA.
                </p>
              </div>
            </CardContent>
          </Card>
        </section>
      </Reveal>
    </main>
  );
}

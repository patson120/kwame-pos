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
import { getTranslations } from "next-intl/server";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";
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
 * Rendu dynamique — voir la justification dans `src/app/layout.tsx`
 * (point de validation n° 17, ④ — en attente d'arbitrage) : la langue active
 * est lue dans le cookie `KWAME_LOCALE`, le contenu de la page dépend donc de
 * la requête.
 */
export const dynamic = "force-dynamic";

/**
 * Vitrine du socle technique — sous-lots P1.1 (design system) et P1.3 (i18n).
 *
 * Cette page ne décrit **aucune fonctionnalité métier** : elle présente les
 * fondations réellement livrées par la phase 1 (palette, typographie, primitives
 * tactiles, formatage FCFA, visuels 3D). Les modules de caisse, de stock et de
 * dettes sont livrés par les phases ultérieures du plan.
 *
 * Tous les libellés passent par `getTranslations("designSystem")` : la page est
 * intégralement traduite et suit la langue active (`I18N-01`). Les classes
 * Tailwind restent dans le composant (elles ne doivent pas être extraites d'un
 * fichier JSON : le scanner Tailwind ne verrait pas les classes dynamiques).
 */

/** Clé de traduction d'un échantillon de la palette de marque. */
type PaletteKey =
  | "emerald"
  | "amber"
  | "oled"
  | "primary"
  | "accent"
  | "card"
  | "muted"
  | "destructive";

interface PaletteSwatch {
  readonly key: PaletteKey;
  readonly token: string;
  readonly hex: string;
  readonly className: string;
}

/** Jetons de marque UI-03 (hexadécimaux exacts) et jetons sémantiques clés. */
const PALETTE: readonly PaletteSwatch[] = [
  {
    key: "emerald",
    token: "--brand-emerald",
    hex: "#059669",
    className: "h-16 bg-brand-emerald",
  },
  {
    key: "amber",
    token: "--brand-amber",
    hex: "#F59E0B",
    className: "h-16 bg-brand-amber",
  },
  {
    key: "oled",
    token: "--brand-oled",
    hex: "#09090B",
    className: "h-16 bg-brand-oled",
  },
  {
    key: "primary",
    token: "--primary",
    hex: "#047756",
    className: "h-16 bg-primary",
  },
  {
    key: "accent",
    token: "--accent",
    hex: "#F59E0B",
    className: "h-16 bg-accent",
  },
  {
    key: "card",
    token: "--card",
    hex: "#FFFFFF",
    className: "h-16 border border-border bg-card",
  },
  {
    key: "muted",
    token: "--muted-foreground",
    hex: "#61616B",
    className: "h-16 bg-muted-foreground",
  },
  {
    key: "destructive",
    token: "--destructive",
    hex: "#C52020",
    className: "h-16 bg-destructive",
  },
];

/** Clé de traduction d'un exemple de formatage monétaire. */
type AmountExampleKey = "integer" | "decimal" | "rounded" | "refund" | "missing";

interface AmountExample {
  readonly key: AmountExampleKey;
  readonly value: number | string | null;
}

/** Illustrations de formatage — `formatFCFA()` (RG-029). */
const AMOUNT_EXAMPLES: readonly AmountExample[] = [
  { key: "integer", value: 15000 },
  { key: "decimal", value: "15000.50" },
  { key: "rounded", value: 15000.49 },
  { key: "refund", value: -15000 },
  { key: "missing", value: null },
];

export default async function DesignSystemPage() {
  const t = await getTranslations("designSystem");

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-14 px-4 py-10 sm:px-6 lg:px-8">
      <Reveal>
        <header className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-4">
              <Badge variant="accent" className="w-fit">
                {t("badge")}
              </Badge>
              <h1 className="font-display type-display">
                {t("title")}
              </h1>
            </div>
            <LanguageSwitcher />
          </div>
          <p className="max-w-2xl type-body text-muted-foreground">{t("intro")}</p>
        </header>
      </Reveal>

      <Reveal delay={0.05}>
        <section aria-labelledby="palette" className="flex flex-col gap-4">
          <h2
            id="palette"
            className="flex items-center gap-2 type-caption font-semibold uppercase tracking-[0.2em] text-muted-foreground"
          >
            <Palette className="size-4" aria-hidden="true" />
            {t("sections.palette")}
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {PALETTE.map((swatch) => (
              <Card key={swatch.token} className="overflow-hidden">
                <div className={swatch.className} aria-hidden="true" />
                <CardContent className="flex flex-col gap-1 p-4">
                  <span className="type-label font-semibold">
                    {t(`palette.${swatch.key}.label`)}
                  </span>
                  <span className="font-mono type-caption text-muted-foreground">
                    {swatch.hex}
                  </span>
                  <span className="font-mono type-caption text-muted-foreground">
                    {swatch.token}
                  </span>
                  <span className="mt-1 type-caption text-muted-foreground">
                    {t(`palette.${swatch.key}.usage`)}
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
            className="flex items-center gap-2 type-caption font-semibold uppercase tracking-[0.2em] text-muted-foreground"
          >
            <Type className="size-4" aria-hidden="true" />
            {t("sections.typography")}
          </h2>
          <Card>
            <CardContent className="flex flex-col gap-5 p-6">
              <p className="font-display type-display">
                {t("typography.sample")}
              </p>
              <p className="type-body text-muted-foreground">{t("typography.font")}</p>
              <Separator />
              <Amount value={15000} size="title" className="font-semibold" />
              <p className="type-body text-muted-foreground">
                {t.rich("typography.sameWidth", {
                  first: () => (
                    <Amount
                      value={15000}
                      withCurrency={false}
                      className="font-semibold"
                    />
                  ),
                  second: () => (
                    <Amount
                      value={1234567}
                      withCurrency={false}
                      className="font-semibold"
                    />
                  ),
                })}
              </p>
            </CardContent>
          </Card>
        </section>
      </Reveal>

      <Reveal delay={0.15}>
        <section aria-labelledby="montants" className="flex flex-col gap-4">
          <h2
            id="montants"
            className="flex items-center gap-2 type-caption font-semibold uppercase tracking-[0.2em] text-muted-foreground"
          >
            <Coins className="size-4" aria-hidden="true" />
            {t("sections.amounts")}
          </h2>
          <Card>
            <CardContent className="flex flex-col divide-y divide-border-subtle">
              {AMOUNT_EXAMPLES.map((example) => (
                <div
                  key={example.key}
                  className="flex flex-wrap items-baseline justify-between gap-4 py-4"
                >
                  <span className="type-body text-muted-foreground">
                    {t(`amounts.examples.${example.key}`)}
                  </span>
                  <Amount
                    value={example.value}
                    size="title"
                    className="font-semibold"
                  />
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
            className="flex items-center gap-2 type-caption font-semibold uppercase tracking-[0.2em] text-muted-foreground"
          >
            <Boxes className="size-4" aria-hidden="true" />
            {t("sections.components")}
          </h2>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t("components.buttons.title")}</CardTitle>
                <CardDescription>
                  {t("components.buttons.description")}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-3">
                <Button>{t("components.buttons.checkout")}</Button>
                <Button variant="accent">{t("components.buttons.add")}</Button>
                <Button variant="outline">{t("components.buttons.print")}</Button>
                <Button variant="ghost">{t("components.buttons.cancel")}</Button>
                <Button variant="destructive">
                  {t("components.buttons.outOfStock")}
                </Button>
                <Button size="icon" aria-label={t("components.buttons.addLine")}>
                  <Plus aria-hidden="true" />
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("components.badges.title")}</CardTitle>
                <CardDescription>
                  {t("components.badges.description")}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-3">
                <Badge>{t("components.badges.cashIn")}</Badge>
                <Badge variant="accent">{t("components.badges.promo")}</Badge>
                <Badge variant="success">{t("components.badges.available")}</Badge>
                <Badge variant="warning">
                  {t("components.badges.expiringSoon")}
                </Badge>
                <Badge variant="destructive">
                  {t("components.badges.outOfStock")}
                </Badge>
                <Badge variant="outline">{t("components.badges.credit")}</Badge>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("components.input.title")}</CardTitle>
                <CardDescription>
                  {t("components.input.description")}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="montant-saisie">
                    {t("components.input.amountLabel")}
                  </Label>
                  <Input
                    id="montant-saisie"
                    inputMode="numeric"
                    defaultValue="15000"
                    className="text-amount"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="mode-paiement">
                    {t("components.input.paymentLabel")}
                  </Label>
                  <Select defaultValue="especes">
                    <SelectTrigger id="mode-paiement">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="especes">
                        {t("components.input.cash")}
                      </SelectItem>
                      <SelectItem value="momo">{t("components.input.momo")}</SelectItem>
                      <SelectItem value="orange">
                        {t("components.input.orangeMoney")}
                      </SelectItem>
                      <SelectItem value="credit">
                        {t("components.input.credit")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("components.loading.title")}</CardTitle>
                <CardDescription>
                  {t("components.loading.description")}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
                <Separator />
                <div className="flex items-center gap-3">
                  <Fingerprint className="size-6 text-brand-emerald" aria-hidden="true" />
                  <span className="type-body text-muted-foreground">
                    {t("components.loading.pinPad")}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t("components.dialog.title")}</CardTitle>
              <CardDescription>{t("components.dialog.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <Wallet aria-hidden="true" />
                    {t("components.dialog.confirmPayment")}
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>
                      {t("components.dialog.confirmPayment")}
                    </DialogTitle>
                    <DialogDescription>
                      {t("components.dialog.confirmPaymentDescription")}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="flex items-baseline justify-between rounded-field border border-border-subtle bg-surface-2 px-4 py-3">
                    <span className="type-body text-muted-foreground">
                      {t("components.dialog.total")}
                    </span>
                    <Amount value={15000} size="title" className="font-semibold" />
                  </div>
                  <DialogFooter>
                    <Button variant="ghost">{t("components.dialog.cancel")}</Button>
                    <Button>{t("components.dialog.validate")}</Button>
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
            className="flex items-center gap-2 type-caption font-semibold uppercase tracking-[0.2em] text-muted-foreground"
          >
            <ImageIcon className="size-4" aria-hidden="true" />
            {t("sections.visuals")}
          </h2>
          <Card>
            <CardContent className="flex flex-col gap-6 p-6">
              <div className="flex flex-wrap items-center gap-6">
                <Image
                  src="/visuals/clay-orb-emerald.webp"
                  alt={t("visuals.altEmeraldOrb")}
                  width={512}
                  height={512}
                  className="size-28"
                />
                <Image
                  src="/visuals/clay-coin-amber.webp"
                  alt={t("visuals.altAmberCoin")}
                  width={512}
                  height={512}
                  className="size-28"
                />
                <div className="flex flex-col gap-1">
                  <p className="type-label font-semibold">{t("visuals.format")}</p>
                  <p className="max-w-xs type-body text-muted-foreground">
                    {t("visuals.description")}
                  </p>
                </div>
              </div>
              <Separator />
              <div className="flex items-center gap-3">
                <Ruler className="size-5 text-muted-foreground" aria-hidden="true" />
                <p className="type-body text-muted-foreground">
                  {t("visuals.accessibility")}
                </p>
              </div>
            </CardContent>
          </Card>
        </section>
      </Reveal>
    </main>
  );
}

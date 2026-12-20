import { MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  WHATSAPP_REMINDER_KIND_LABEL_KEYS,
  type WhatsAppReminderBundle,
} from "@/lib/customers-whatsapp";

/**
 * Action de **relance WhatsApp** d'une dette — `FCT-705`, `§13.2`, `RG-018`,
 * `I18N-03`, `I18N-04`, `CTX-04`, et les décisions `D1`, `D2`, `D11`, `D13` et
 * `D15` de l'architecte (sous-lot `P4.2b`).
 *
 * ## Le lien **est** l'action (`FCT-705`, `§13.2` règle 2)
 *
 * La relance tient en **un clic** : l'action affichée est le **lien**
 * `https://wa.me/<numéro>?text=<message>` lui-même. Un clic ouvre WhatsApp
 * avec le message **déjà rempli** — il n'y a **ni bouton intermédiaire**, ni
 * texte à saisir, ni second clic.
 *
 * ## Le lien vient du **serveur** (`D2`)
 *
 * Le navigateur ne construit **jamais** l'URL : le message et le lien sont
 * composés **au rendu**, côté serveur, sur des données relues en base. Le
 * composant ne fait que les **afficher** — il ne calcule rien, ne dépend
 * d'aucun état et n'appelle **aucune** action.
 *
 * ## Le message est dans la **langue du client** (`D3`, `I18N-03`)
 *
 * Le message affiché est celui que le client lira : il est rédigé dans la
 * langue **du client**, tandis que les libellés de l'interface restent dans la
 * langue de session. Les deux langues coexistent donc sur le même écran.
 *
 * ## Le lien n'envoie **rien** (`D11`)
 *
 * Le lien ouvre WhatsApp (`target="_blank"`, `rel="noopener noreferrer"`) :
 * c'est le caissier qui l'envoie. L'application n'envoie **jamais** de
 * message par elle-même.
 *
 * ## Le caissier voit ce qui part (`D13`)
 *
 * Le message composé est affiché **en lecture seule** : aucun champ n'est
 * saisissable, aucune modification n'est possible.
 *
 * ## La fraîcheur est celle de **l'écran** (`C1`)
 *
 * Le message reflète l'état **calculé au rendu** : si la dette devient
 * urgente entre l'affichage et le clic, le message part avec l'état connu au
 * moment de l'affichage — le prochain rafraîchissement de la page le corrige.
 */
export interface DebtWhatsAppReminderProps {
  /** Relance composée par le serveur (message et lien). */
  readonly reminder: WhatsAppReminderBundle;
}

/**
 * Action de relance WhatsApp d'une dette.
 *
 * @param props Propriétés du composant.
 * @returns Le composant.
 */
export function DebtWhatsAppReminder({
  reminder,
}: DebtWhatsAppReminderProps) {
  const t = useTranslations("customers");

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border-subtle bg-surface-sunken p-4">
      <div className="flex flex-wrap items-center gap-2">
        {/*
         * Le caractère urgent est porté par le **libellé**, pas seulement
         * par une couleur (`D15`).
         */}
        <Badge variant={reminder.kind === "urgent" ? "destructive" : "warning"}>
          {t(WHATSAPP_REMINDER_KIND_LABEL_KEYS[reminder.kind])}
        </Badge>
        <p className="type-caption text-muted-foreground">
          {t("reminder.clientLanguage", {
            language:
              reminder.lang === "EN"
                ? t("form.languages.EN")
                : t("form.languages.FR"),
          })}
        </p>
      </div>

      {/*
       * L'action est le **lien** : un clic ouvre WhatsApp avec le message
       * pré-rempli (`FCT-705`, `§13.2` règle 2).
       */}
      <div>
        <Button variant="outline" asChild>
          <a href={reminder.link} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden="true" />
            {t("reminder.action")}
          </a>
        </Button>
      </div>

      <p className="type-caption text-muted-foreground">{t("reminder.hint")}</p>

      <p className="type-body font-medium">{t("reminder.title")}</p>

      {/*
       * Le message est affiché **en lecture seule** (`D13`) : le caissier
       * sait ce que le client va lire, sans pouvoir le modifier.
       */}
      <pre className="overflow-x-auto whitespace-pre-wrap rounded-field border border-border-subtle bg-surface-1 p-4 type-body">
        {reminder.message}
      </pre>

      <p className="type-caption text-muted-foreground">{t("reminder.readOnly")}</p>
    </div>
  );
}

"use client";

import { Camera, CameraOff, ScanLine } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BrowserMultiFormatReader, Result } from "@zxing/library";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  detectScannerBurst,
  shouldCaptureScannerBurst,
  type ScannerKeyEvent,
} from "@/lib/pos-scanner";
import { cn } from "@/lib/utils";

/**
 * Scan du code-barres — `FCT-303`, `UI-05`, `UI-06`.
 *
 * ## Trois chemins, un seul résultat
 *
 * | Source | Declencheur | Comportement |
 * | :--- | :--- | :--- |
 * | **Caméra** | clic explicite sur « Scanner » | décodage local (`@zxing/library`) |
 * | **Douchette USB** | rafale de frappes terminée par `Entrée` | détection pure (`src/lib/pos-scanner.ts`) |
 * | **Saisie manuelle** | champ dédié + validation | repli garanti |
 *
 * Les trois convergent vers {@link BarcodeScannerProps.onCode} : le terminal
 * résout ensuite le code et déclenche le retour sensoriel.
 *
 * ## La caméra ne démarre **jamais** seule
 *
 * Le flux n'est demandé qu'au **clic explicite** de l'utilisateur : aucune
 * permission caméra n'est sollicitée au chargement de l'écran. En cas de
 * refus ou d'absence de caméra, l'écran affiche un message **traduit** et la
 * **saisie manuelle** prend le relais — le point de vente n'est jamais bloqué
 * par la caméra.
 *
 * ## Le décodage est **local**
 *
 * `@zxing/library` décode l'image **dans le navigateur** : aucun appel
 * réseau, aucune image envoyée à un service tiers. La résolution du produit,
 * elle, interroge le catalogue en base — le scan reste donc utilisable **sans
 * réseau** (`CTX-03`, phase 5).
 *
 * ## La douchette ne vole jamais la saisie
 *
 * L'écouteur global **ignore** les frappes lorsqu'un champ de saisie est
 * focalisé ou lorsque le scanner caméra est actif : la recherche, et la
 * saisie manuelle du code, restent toujours possibles (`NFR-07`).
 */

/** Nombre maximal de frappes conservées dans le tampon de détection. */
const SCANNER_BUFFER_LIMIT = 64;

/** Délai entre deux analyses d'image du décodeur (ms). */
const SCANNER_FRAME_INTERVAL_MS = 250;

/** État du scanner caméra. */
type CameraStatus = "idle" | "starting" | "running" | "error";

/** Nature de l'incident survenu avec la caméra. */
type CameraIncident = "denied" | "unavailable" | "failed";

/** Clés de traduction des incidents caméra (namespace `pos`). */
const CAMERA_INCIDENT_LABEL_KEYS = {
  denied: "scan.cameraDenied",
  unavailable: "scan.cameraUnavailable",
  failed: "scan.cameraError",
} as const satisfies Record<CameraIncident, string>;

/** Propriétés de {@link BarcodeScanner}. */
export interface BarcodeScannerProps {
  /** Reçoit le code-barres lu (caméra, douchette ou saisie manuelle). */
  readonly onCode: (code: string) => void;
  /** Signale l'ouverture (ou la fermeture) du scanner caméra. */
  readonly onCameraActiveChange?: (active: boolean) => void;
}

/**
 * Classe un incident caméra pour le traduire — `FCT-303`.
 *
 * @param error Erreur capturée.
 * @returns La nature de l'incident.
 */
function classifyCameraIncident(error: unknown): CameraIncident {
  const name =
    typeof error === "object" && error !== null && "name" in error
      ? String((error as { name?: unknown }).name)
      : "";

  if (name === "NotAllowedError" || name === "SecurityError") {
    return "denied";
  }

  if (
    name === "NotFoundError" ||
    name === "NotReadableError" ||
    name === "OverconstrainedError"
  ) {
    return "unavailable";
  }

  return "failed";
}

/**
 * Scanner code-barres du terminal.
 *
 * @param props Propriétés du scanner.
 * @returns Le bloc de scan.
 */
export function BarcodeScanner({
  onCode,
  onCameraActiveChange,
}: BarcodeScannerProps) {
  const t = useTranslations("pos");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle");
  const [cameraIncident, setCameraIncident] = useState<CameraIncident | null>(
    null,
  );
  const [manualCode, setManualCode] = useState("");

  const isCameraActive = cameraStatus === "starting" || cameraStatus === "running";

  /**
   * Arrête le scanner caméra et libère le flux vidéo.
   */
  const stopCamera = useCallback((): void => {
    const reader = readerRef.current;
    readerRef.current = null;

    if (reader !== null) {
      try {
        reader.reset();
      } catch {
        // Le lecteur est déjà arrêté : la libération du flux est faite par
        // `reset()` de toute façon, l'incident est sans conséquence.
      }
    }

    const video = videoRef.current;

    if (video !== null) {
      video.srcObject = null;
    }

    setCameraStatus("idle");
    onCameraActiveChange?.(false);
  }, [onCameraActiveChange]);

  /**
   * Démarre le scanner caméra — à la demande explicite de l'utilisateur.
   */
  const startCamera = useCallback((): void => {
    setCameraStatus("starting");
    setCameraIncident(null);
    onCameraActiveChange?.(true);

    if (
      typeof navigator === "undefined" ||
      typeof navigator.mediaDevices === "undefined"
    ) {
      setCameraStatus("error");
      setCameraIncident("unavailable");
      onCameraActiveChange?.(false);

      return;
    }

    void (async (): Promise<void> => {
      try {
        const { BrowserMultiFormatReader: Reader } = await import(
          "@zxing/library"
        );
        const reader = new Reader(undefined, SCANNER_FRAME_INTERVAL_MS);
        readerRef.current = reader;

        const video = videoRef.current;

        if (video === null) {
          setCameraStatus("error");
          setCameraIncident("failed");
          onCameraActiveChange?.(false);

          return;
        }

        setCameraStatus("running");

        await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } } },
          video,
          /*
           * Contrat du décodeur : le rappel reçoit `(resultat, erreur)`.
           * En cas d'échec de décodage — cas **normal**, la caméra ne voit
           * pas encore de code-barres — le résultat vaut `null`. Le tester
           * est donc indispensable : sans cela, `getText()` serait appelé sur
           * `null` et **interromprait la boucle de décodage** du scanner.
           */
          (result: Result | null | undefined) => {
            if (result === null || result === undefined) {
              return;
            }

            const text = result.getText();
            stopCamera();
            onCode(text);
          },
        );
      } catch (error) {
        setCameraStatus("error");
        setCameraIncident(classifyCameraIncident(error));
        onCameraActiveChange?.(false);
      }
    })();
  }, [onCameraActiveChange, onCode, stopCamera]);

  // Arrêt du scanner à la fermeture du composant : le flux caméra ne doit
  // jamais rester actif après le départ de l'écran.
  useEffect(() => {
    return () => {
      const reader = readerRef.current;
      readerRef.current = null;

      if (reader !== null) {
        try {
          reader.reset();
        } catch {
          // Lecteur déjà arrêté : rien à libérer.
        }
      }
    };
  }, []);

  // Écouteur global de la douchette : une rafale de frappes rapides
  // terminée par `Entrée` est traitée comme un code-barres.
  useEffect(() => {
    const buffer: ScannerKeyEvent[] = [];

    const onKeyDown = (event: KeyboardEvent): void => {
      const active = document.activeElement;
      const captureAllowed = shouldCaptureScannerBurst({
        target:
          active === null
            ? null
            : {
                tagName: active.tagName,
                isContentEditable:
                  active instanceof HTMLElement && active.isContentEditable,
              },
        disabled: isCameraActive,
      });

      if (!captureAllowed) {
        buffer.length = 0;

        return;
      }

      if (event.key === "Enter") {
        const outcome = detectScannerBurst([
          ...buffer,
          { key: "Enter", timeStamp: event.timeStamp },
        ]);

        buffer.length = 0;

        if (outcome.detected && outcome.code !== null) {
          event.preventDefault();
          onCode(outcome.code);
        }

        return;
      }

      if (Array.from(event.key).length === 1) {
        buffer.push({ key: event.key, timeStamp: event.timeStamp });

        if (buffer.length > SCANNER_BUFFER_LIMIT) {
          buffer.shift();
        }

        return;
      }

      // Une touche de contrôle interrompt la rafale en cours.
      buffer.length = 0;
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isCameraActive, onCode]);

  return (
    <section
      aria-label={t("scan.title")}
      className="flex min-w-0 flex-col gap-2 rounded-card border border-border-subtle bg-surface-1 p-3 shadow-elev-1 sm:gap-3 sm:p-4"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {isCameraActive ? (
          <Button
            variant="outline"
            className="px-3 py-2 text-sm sm:px-6 sm:py-3 sm:text-base"
            onClick={() => {
              stopCamera();
            }}
          >
            <CameraOff aria-hidden="true" />
            {t("scan.stop")}
          </Button>
        ) : (
          <Button
            className="px-3 py-2 text-sm sm:px-6 sm:py-3 sm:text-base"
            onClick={() => {
              startCamera();
            }}
          >
            <ScanLine aria-hidden="true" />
            {t("scan.start")}
          </Button>
        )}

        <p className="type-caption text-muted-foreground">{t("scan.cameraHint")}</p>
      </div>

      {/*
        La **douchette USB** (émulation clavier) est captée en arrière-plan :
        le caissier n'a rien à activer. Le rappel est affiché une fois, pour
        que le comportement du poste soit explicite (`FCT-303`).
      */}
      <p className="type-caption text-muted-foreground">{t("scan.dongleHint")}</p>

      <video
        ref={videoRef}
        muted
        playsInline
        aria-hidden="true"
        className={cn(
          "aspect-[4/3] w-full rounded-control border border-border-subtle bg-surface-sunken",
          isCameraActive ? "block" : "hidden",
        )}
      />

      {cameraIncident !== null ? (
        <p
          role="alert"
          className="rounded-control border border-destructive/50 bg-surface-1 px-3 py-2 type-body font-medium text-foreground"
        >
          {t(CAMERA_INCIDENT_LABEL_KEYS[cameraIncident])}
        </p>
      ) : null}

      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();

          const code = manualCode.trim();

          if (code.length === 0) {
            return;
          }

          setManualCode("");
          onCode(code);
        }}
      >
        <Label htmlFor="pos-barcode-manual">{t("scan.manualLabel")}</Label>
        {/*
          La **saisie manuelle** ne déborde jamais : sur mobile, le bouton
          passe **sous** le champ (`flex-col`), qui peut réduire sa largeur
          (`min-w-0`) ; à partir de 640 px, les deux se retrouvent côte à côte
          et le champ occupe la place restante (`sm:flex-1`). Le champ garde
          sa hauteur tactile de 48 px (`min-h-touch`) et son bouton reste
          « PAYER-sized » : 48 px de haut au minimum (`NFR-07`).

          Le corps du champ est **compact** (14 px) mais **remonte à 16 px au
          focus** (`focus:text-base`) : iOS ne zoome donc pas la page à la
          prise de focus (règle du design system,
          `src/components/ui/input.tsx`).
        */}
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="min-w-0 sm:flex-1">
            <Input
              id="pos-barcode-manual"
              value={manualCode}
              inputMode="numeric"
              autoComplete="off"
              onChange={(event) => {
                setManualCode(event.target.value);
              }}
              className="px-3 py-2 text-sm focus:text-base sm:px-4 sm:py-3 sm:text-base"
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            className="w-full px-3 py-2 text-sm sm:w-auto sm:px-6 sm:py-3 sm:text-base"
          >
            <Camera aria-hidden="true" />
            {t("scan.manualSubmit")}
          </Button>
        </div>
        <p className="type-caption text-muted-foreground">{t("scan.manualHint")}</p>
      </form>
    </section>
  );
}

/**
 * Re-mesure de `startTransition(async …)` sous **React 19** — sous-lot `P9.5`.
 *
 * ## Pourquoi une mesure
 *
 * Le CDC (v2.30, § 4.2, Règle 3) signale que la sémantique de
 * `startTransition(async …)` **change** en React 19 : la transition reste en
 * attente **jusqu'à la résolution de la promesse**. L'indicateur « en cours »
 * doit donc être **re-mesuré**, pas supposé.
 *
 * Le projet n'a **ni** `jsdom` **ni** `happy-dom` : il n'y a pas de DOM
 * disponible dans une suite de tests. Le script installe un **DOM minimal**
 * (une coquille d'objet — pas un moteur DOM) et pilote le **vrai** moteur
 * React 19 (`react-dom/client`) : la mesure est donc **exécutée**, pas
 * déduite d'une lecture de source.
 *
 * ## Les deux scénarios mesurés
 *
 * - **S1 — export unique** : `startTransition(async …)` est lancé une fois.
 *   On vérifie que `isPending` reste **vrai** tant que la promesse n'est pas
 *   résolue, puis qu'il retombe à `faux` après la résolution.
 * - **S2 — double lancement** : un second `startTransition` est lancé
 *   **pendant** que le premier tourne (ce que ferait un double-clic si le
 *   garde-fou `disabled` de l'interface n'existait pas). On vérifie si
 *   `isPending` retombe **à tort** quand la première promesse se résout
 *   alors que la seconde est encore en cours.
 *
 * ## Ce qui est en jeu dans le produit
 *
 * `src/components/audit/audit-export-buttons.tsx` (sous-lot `P4.4`) utilise
 * `startTransition(async () => { … })` et **désactive** ses deux boutons
 * quand `isPending` est vrai. Si `isPending` retombait trop tôt, le bouton
 * « export » redeviendrait cliquable **pendant** la requête et l'indicateur
 * « en cours » serait faux.
 *
 * @example
 * npx tsx scripts/measure-start-transition.ts
 */

import { createElement, type ReactElement } from "react";

/** Attente laissée au moteur React pour vider sa file de rendu (ms). */
const FLUSH_WAIT_MS = 25;

/** Durée de la promesse du **premier** lancement (ms). */
const FIRST_PROMISE_MS = 60;

/** Durée de la promesse du **second** lancement (ms). */
const SECOND_PROMISE_MS = 240;

/** Observation d'un rendu du composant de mesure. */
interface Observation {
  /** Rang du rendu dans la chronologie du scénario. */
  readonly index: number;
  /** Scénario mesuré. */
  readonly scenario: string;
  /** Valeur de `isPending` au moment du rendu. */
  readonly isPending: boolean;
  /** Nombre d'exports résolus au moment du rendu. */
  readonly resolved: number;
}

/**
 * Crée un nœud minimal, suffisant pour un rendu qui ne produit **aucun**
 * élément hôte (le composant de mesure renvoie `null`).
 *
 * @param nodeType Type de nœud simulé.
 * @returns Le nœud.
 */
function createFakeNode(nodeType: number): Record<string, unknown> {
  return {
    nodeType,
    ownerDocument: null,
    children: [] as unknown[],
    style: {},
    tagName: nodeType === 1 ? "DIV" : undefined,
    namespaceURI: null,
    addEventListener(): void {},
    removeEventListener(): void {},
    appendChild(child: unknown): unknown {
      return child;
    },
    insertBefore(child: unknown): unknown {
      return child;
    },
    removeChild(child: unknown): unknown {
      return child;
    },
    setAttribute(): void {},
    removeAttribute(): void {},
    contains(): boolean {
      return false;
    },
  };
}

/**
 * Installe le **DOM minimal** nécessaire au moteur `react-dom/client`.
 *
 * Le moteur React n'a besoin que du conteneur racine, du document et de
 * quelques installations d'événements : aucun élément hôte n'est créé, car le
 * composant de mesure renvoie `null`.
 */
function installMinimalDom(): void {
  const document: Record<string, unknown> = {
    ...createFakeNode(9),
    createElement: (): Record<string, unknown> => createFakeNode(1),
    createElementNS: (): Record<string, unknown> => createFakeNode(1),
    createTextNode: (text: string): Record<string, unknown> => ({
      ...createFakeNode(3),
      textContent: text,
    }),
    createComment: (text: string): Record<string, unknown> => ({
      ...createFakeNode(8),
      textContent: text,
    }),
    activeElement: null,
    defaultView: null,
    querySelector: (): null => null,
    getElementById: (): null => null,
  };

  document["documentElement"] = createFakeNode(1);
  document["body"] = createFakeNode(1);

  const window = {
    document,
    addEventListener(): void {},
    removeEventListener(): void {},
    location: { href: "http://localhost/" },
    navigator: { userAgent: "kwame-measure-node" },
    HTMLIFrameElement: class FakeHtmlIframeElement {
      /** Type de nœud simulé (aucune iframe réelle n'est instanciée). */
      readonly nodeType = 1;
    },
  };

  document["defaultView"] = window;

  const globals = globalThis as unknown as Record<string, unknown>;

  globals["window"] = window;
  globals["document"] = document;
  globals["navigator"] = { userAgent: "kwame-measure-node" };
}

/**
 * Attend un tour de boucle événementiel : laisse au moteur React le temps de
 * vider sa file de rendu.
 *
 * @param ms Durée de l'attente.
 * @returns Une promesse résolue après l'attente.
 */
async function wait(ms: number): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Renvoie la **dernière** observation relevée.
 *
 * @param observations Chronologie des rendus.
 * @returns La dernière observation.
 */
function lastObservation(observations: readonly Observation[]): Observation {
  const last = observations[observations.length - 1];

  if (last === undefined) {
    throw new Error("aucun rendu relevé par la mesure");
  }

  return last;
}

/**
 * Point d'entrée de la mesure.
 */
async function main(): Promise<void> {
  installMinimalDom();

  const react = await import("react");
  const reactDomClient = await import("react-dom/client");

  /** Chronologie commune aux deux scénarios. */
  const observations: Observation[] = [];

  /**
   * Construit un composant de mesure pour un scénario donné.
   *
   * @param scenario Nom du scénario.
   * @param durations Durées des promesses, dans l'ordre de lancement.
   * @returns Le composant et la fonction de lancement.
   */
  function createProbe(
    scenario: string,
    durations: readonly number[],
  ): { readonly probe: () => ReactElement | null; readonly launch: () => void } {
    let launch: () => void = () => undefined;
    let launches = 0;

    /**
     * Composant de mesure — reproduit le motif de `AuditExportButtons`.
     */
    function Probe(): ReactElement | null {
      const [isPending, startTransition] = react.useTransition();
      const [resolved, setResolved] = react.useState(0);

      launch = (): void => {
        const duration = durations[launches] ?? durations[durations.length - 1] ?? 0;
        launches += 1;

        startTransition(async () => {
          await wait(duration);
          setResolved((count) => count + 1);
        });
      };

      observations.push({
        index: observations.length,
        scenario,
        isPending,
        resolved,
      });

      return null;
    }

    return {
      probe: Probe,
      launch: (): void => {
        launch();
      },
    };
  }

  /**
   * Monte un composant de mesure sur une racine React isolée.
   *
   * @param scenario Nom du scénario.
   * @param durations Durées des promesses, dans l'ordre de lancement.
   * @returns Le composant monté et sa fonction de lancement.
   */
  function mount(
    scenario: string,
    durations: readonly number[],
  ): { readonly launch: () => void } {
    const { probe, launch } = createProbe(scenario, durations);
    const container = createFakeNode(1);

    container["ownerDocument"] = globalThis["document"];

    const root = reactDomClient.createRoot(container as unknown as Element, {
      onUncaughtError: (error: unknown): void => {
        console.error("  [erreur React non interceptée]", error);
      },
    });

    root.render(createElement(probe));

    return { launch };
  }

  /* ------------------------------------------------------------------ *
   * S1 — export unique
   * ------------------------------------------------------------------ */

  const single = mount("S1 export unique", [FIRST_PROMISE_MS]);

  await wait(FLUSH_WAIT_MS);

  const s1Mount = observations[0] ?? null;
  const s1LaunchIndex = observations.length;

  single.launch();
  await wait(FLUSH_WAIT_MS);

  const s1During = observations.slice(s1LaunchIndex);
  const s1Pending = s1During.find((observation) => observation.isPending);

  await wait(FIRST_PROMISE_MS + FLUSH_WAIT_MS * 3);

  const s1After = lastObservation(observations);
  /* ------------------------------------------------------------------ *
   * S2 — second lancement pendant que le premier tourne
   * ------------------------------------------------------------------ */

  const double = mount("S2 double lancement", [FIRST_PROMISE_MS, SECOND_PROMISE_MS]);

  await wait(FLUSH_WAIT_MS);

  const s2LaunchIndex = observations.length;

  double.launch();
  await wait(FLUSH_WAIT_MS);

  double.launch();
  await wait(FLUSH_WAIT_MS);

  const s2During = observations.slice(s2LaunchIndex);

  await wait(FIRST_PROMISE_MS + FLUSH_WAIT_MS * 2);

  const s2AfterFirstResolved = lastObservation(observations);

  await wait(SECOND_PROMISE_MS + FLUSH_WAIT_MS * 3);

  const s2Final = lastObservation(observations);

  /* ------------------------------------------------------------------ *
   * Verdict
   * ------------------------------------------------------------------ */

  const s2FallsTooEarly = !s2AfterFirstResolved.isPending;

  console.log("measure:start-transition — re-mesure React 19 de `startTransition(async …)`");
  console.log(`  React                 : ${react.version}`);
  console.log(`  Scénario S1 — export unique`);
  console.log(
    `    montage              : isPending=${String(s1Mount?.isPending ?? false)} (attendu false)`,
  );
  console.log(
    `    pendant la promesse  : isPending=${String(s1Pending?.isPending ?? false)} (attendu true) — ${String(s1During.length)} rendu(s) observé(s)`,
  );
  console.log(
    `    après résolution     : isPending=${String(s1After.isPending)} (attendu false) — exports résolus=${String(s1After.resolved)}`,
  );
  console.log(`  Scénario S2 — second lancement pendant que le premier tourne`);
  console.log(
    `    pendant les deux     : ${String(s2During.length)} rendu(s) observé(s), isPending toujours vrai=${String(s2During.every((observation) => observation.isPending))}`,
  );
  console.log(
    `    1re promesse résolue : isPending=${String(s2AfterFirstResolved.isPending)} — 2e export encore en cours (exports résolus=${String(s2AfterFirstResolved.resolved)})`,
  );
  console.log(
    `    état final           : isPending=${String(s2Final.isPending)} — exports résolus=${String(s2Final.resolved)}`,
  );

  const verdicts: { readonly label: string; readonly ok: boolean }[] = [
    { label: "S1 · isPending false au montage", ok: s1Mount?.isPending === false },
    { label: "S1 · isPending true pendant la promesse", ok: s1Pending?.isPending === true },
    { label: "S1 · isPending false après résolution", ok: !s1After.isPending },
    {
      label: "S1 · aucun rendu à isPending=false tant que la promesse court",
      ok: s1During.every((observation) => observation.isPending),
    },
    {
      label: "S2 · isPending ne retombe pas quand la 1re promesse se résout",
      ok: !s2FallsTooEarly,
    },
    {
      label: "S2 · isPending false après la résolution des deux promesses",
      ok: !s2Final.isPending && s2Final.resolved === 2,
    },
  ];

  console.log("  Verdict");
  for (const verdict of verdicts) {
    console.log(`    ${verdict.ok ? "OK  " : "ÉCHEC"} ${verdict.label}`);
  }

  if (!verdicts.every((verdict) => verdict.ok)) {
    process.exitCode = 1;
  }
}

await main();

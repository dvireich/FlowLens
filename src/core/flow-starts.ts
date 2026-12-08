/**
 * Where journeys found in the code start on one level of the map: the one rule the map's ways in
 * and Ask's answers share, so both say the same thing.
 */

interface StartingJourney {
  id: string;
  triggerKind: string;
  parentFlowId?: string;
  inferred?: boolean;
  entrypointId?: string;
  steps?: ReadonlyArray<{ order: number; nodeId: string }>;
}

interface LevelLayer {
  id: string;
  flowSteps?: Record<string, number[]>;
}

/**
 * A journey that starts from something detected in the code (a route, a command, a timer, a person
 * on screen). Guessed starts are left out, and so is "the app starts" (found from a name pattern)
 * below the top level.
 */
export function startsFromDetectedTrigger<S extends StartingJourney>(s: S | undefined, topLevel: boolean): s is S {
  return Boolean(s && !s.parentFlowId && !s.inferred && (topLevel || s.triggerKind !== "orchestrator"));
}

/** The code a journey starts in: its entry point, else its first step. */
function entryOf(s: StartingJourney): string {
  return s.entrypointId ?? [...(s.steps ?? [])].sort((a, b) => a.order - b.order)[0]?.nodeId ?? s.id;
}

/**
 * Every detected journey that starts in one of the level's layers, with the layer. "The app
 * starts" only counts where no route, command, timer or screen starts the same code.
 */
export function detectedStarts<S extends StartingJourney>(
  siblings: readonly LevelLayer[],
  scenarioById: ReadonlyMap<string, S>,
  topLevel: boolean
): Array<{ layerId: string; journey: S }> {
  const starts: Array<{ layerId: string; journey: S }> = [];
  for (const layer of siblings) {
    for (const [flowId, steps] of Object.entries(layer.flowSteps ?? {})) {
      const s = scenarioById.get(flowId);
      if (steps[0] === 0 && startsFromDetectedTrigger(s, topLevel)) starts.push({ layerId: layer.id, journey: s });
    }
  }
  const startedByTrigger = new Set(
    starts.filter(({ journey }) => journey.triggerKind !== "orchestrator").map(({ journey }) => entryOf(journey))
  );
  return starts.filter(({ journey }) => journey.triggerKind !== "orchestrator" || !startedByTrigger.has(entryOf(journey)));
}

import {
  hasArchitecture,
  incomingCalls,
  indexArchitecture,
  parseArchCallSelection,
  siblingLayers
} from "./architecture";
import {
  humanizeArchTitle,
  resolveSnapshotScenarios,
  sanitizePlainTextLabel,
  TRIGGER_KIND_LABELS
} from "./layout";
import type { ChromeSafeInsets } from "./chromeSafeZone";
import { translate } from "./i18n";
import type {
  ArchitectureLayerNode,
  MoleCodeSnapshot,
  FlowScenario,
  ImprovementRecommendation,
  PinnedChangeItem,
  SelectedElement
} from "./types";

/**
 * What the single contextual card says about the selected place on the map, and the
 * target the composer's Ask / Change actions are scoped to.
 */
export interface ContextCardModel {
  kindLabel: string;
  title: string;
  /** One plain sentence: what this does for someone and why it matters. */
  sentence: string;
  whatChanged?: string;
  why?: string;
  /** For a call between two layers that call each other: both calls, to pick the one meant. */
  directions?: CallDirection[];
  /** For an architecture layer: the sibling layers it calls and is called by. */
  calls?: {
    out: LayerCallSummary[];
    in: LayerCallSummary[];
  };
  /** For an architecture layer: how many modules it holds, with its sub-layers. */
  moduleCount?: number;
  improvements: Array<Pick<ImprovementRecommendation, "id" | "title">>;
  /** For the system's central flow: its steps in order, the shown one with the files that do it. */
  sequence?: {
    active: number;
    steps: Array<{ from: string; to: string; label: string; files: string[] }>;
  };
  /** For a store or outside service on the system picture: the files that use it. */
  usedByFiles?: string[];
  canDive: boolean;
  canViewCode: boolean;
  scope: ComposerScope;
}

export interface CallDirection {
  fromId: string;
  toId: string;
  label: string;
  why: string;
  active: boolean;
}

export interface LayerCallSummary {
  layerId: string;
  name: string;
  why: string;
}

/** The place an Ask or Change from the composer is about. */
export interface ComposerScope {
  targetType: PinnedChangeItem["targetType"];
  targetId: string;
  label: string;
  filePath?: string;
  line?: number;
}

const MAX_IMPROVEMENTS = 3;

/** First complete sentence of a prose block, so the card always reads as one line of meaning. */
export function firstSentence(text: string | undefined): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const match = clean.match(/^.+?[.!?](?=\s|$)/);
  return (match ? match[0] : clean).trim();
}

function nonEmpty(text: string | undefined): string | undefined {
  const clean = (text ?? "").trim();
  return clean.length > 0 ? clean : undefined;
}

function pickImprovements(
  snapshot: MoleCodeSnapshot,
  predicate: (imp: ImprovementRecommendation) => boolean
): ContextCardModel["improvements"] {
  return snapshot.improvements
    .filter(predicate)
    .slice(0, MAX_IMPROVEMENTS)
    .map((imp) => ({ id: imp.id, title: imp.title }));
}

function findStep(scenarios: FlowScenario[], scenarioId: string, stepId: string) {
  const scenario = scenarios.find((s) => s.id === scenarioId);
  const step =
    scenario?.steps.find((st) => st.id === stepId) ??
    scenarios.flatMap((s) => s.steps).find((st) => st.id === stepId);
  return { scenario, step };
}

/** Files of a layer as far as its tree is loaded (deeper levels arrive lazily). */
export function loadedFilesInLayer(layer: ArchitectureLayerNode): string[] {
  if (layer.children.length === 0) return layer.modules;
  return layer.children.flatMap(loadedFilesInLayer);
}

/** The map node that represents a source file, if the file is on the map. */
export function findNodeForFile(snapshot: MoleCodeSnapshot, filePath: string) {
  const want = filePath.replace(/\\/g, "/");
  return snapshot.nodes.find(
    (n) => n.kind !== "external" && n.filePath && n.filePath.replace(/\\/g, "/") === want
  );
}

export function resolveContextCard(
  snapshot: MoleCodeSnapshot,
  selected: SelectedElement,
  scenarios: FlowScenario[] = resolveSnapshotScenarios(snapshot)
): ContextCardModel | null {
  // On the architecture map flows and steps are opened as code, not dived into.
  const flowMap = !hasArchitecture(snapshot.architecture);
  switch (selected.kind) {
    case "layer": {
      const model = snapshot.architecture;
      if (!model) return null;
      const index = indexArchitecture(model.layers);
      const layer = index.byId.get(selected.id);
      if (!layer) return null;
      const siblings = siblingLayers(model, index, layer.id);
      const nameOf = (id: string) => siblings.find((s) => s.id === id)?.name ?? id;
      const files = loadedFilesInLayer(layer);
      const fileSet = new Set(files);
      const changed = layer.overlayCounts?.change ?? 0;
      return {
        kindLabel: translate("contextCard.kinds.layer"),
        title: layer.name,
        sentence: firstSentence(layer.purpose) || layer.purpose,
        whatChanged:
          changed > 0
            ? translate("contextCard.layer.modulesChanged", { count: changed })
            : undefined,
        calls: {
          out: layer.calls
            .filter((c) => c.toLayerId !== layer.id)
            .map((c) => ({ layerId: c.toLayerId, name: nameOf(c.toLayerId), why: c.why })),
          in: incomingCalls(siblings, layer.id).map((c) => ({
            layerId: c.from.id,
            name: c.from.name,
            why: c.why
          }))
        },
        moduleCount: layer.moduleCount,
        improvements: pickImprovements(snapshot, (imp) =>
          imp.affectedFiles.some((f) => fileSet.has(f.replace(/\\/g, "/")))
        ),
        canDive: true,
        canViewCode: files.some((f) => findNodeForFile(snapshot, f)),
        scope: {
          targetType: "stage",
          targetId: layer.id,
          label: layer.name,
          filePath: files[0]
        }
      };
    }

    case "system-flow": {
      const model = snapshot.architecture;
      const flow = model?.system?.centralFlow;
      if (!model || !flow || flow.steps.length === 0) return null;
      const index = indexArchitecture(model.layers);
      const nameOf = (id: string) =>
        index.byId.get(id)?.name ?? model.system?.nodes.find((n) => n.id === id)?.name ?? id;
      const active = Math.max(0, Math.min(flow.steps.length - 1, selected.step));
      const step = flow.steps[active]!;
      const file = step.modules.find((f) => findNodeForFile(snapshot, f));
      return {
        kindLabel: translate("contextCard.kinds.systemFlow"),
        title: flow.title,
        sentence: translate("contextCard.systemFlow.sentence", { count: flow.steps.length }),
        sequence: {
          active,
          steps: flow.steps.map((s) => ({ from: nameOf(s.from), to: nameOf(s.to), label: s.label, files: s.modules }))
        },
        improvements: [],
        canDive: false,
        canViewCode: Boolean(file),
        scope: {
          targetType: "stage",
          targetId: `system-flow:${active}`,
          label: `${flow.title}: ${step.label}`,
          filePath: file ?? step.modules[0]
        }
      };
    }

    case "system-node": {
      const model = snapshot.architecture;
      const node = model?.system?.nodes.find((n) => n.id === selected.id);
      if (!model || !node) return null;
      const files = node.modules ?? [];
      const file = files.find((f) => findNodeForFile(snapshot, f));
      return {
        kindLabel: translate(`architecture.system.kinds.${node.kind}`),
        title: node.name,
        sentence: firstSentence(node.purpose) || translate(`contextCard.systemNode.${node.kind}`),
        ...(files.length > 0 ? { usedByFiles: files } : {}),
        improvements: pickImprovements(snapshot, (imp) => imp.affectedFiles.some((f) => files.includes(f.replace(/\\/g, "/")))),
        canDive: false,
        canViewCode: Boolean(file),
        scope: { targetType: "stage", targetId: `system-node:${node.id}`, label: node.name, filePath: file ?? files[0] }
      };
    }
    case "scenario": {
      const scenario = scenarios.find((s) => s.id === selected.id);
      if (!scenario) return null;
      const firstStep = scenario.steps[0];
      const title = sanitizePlainTextLabel(scenario.title);
      return {
        kindLabel:
          TRIGGER_KIND_LABELS[scenario.triggerKind] ?? translate("contextCard.kinds.flow"),
        title,
        sentence: firstSentence(scenario.story) || firstSentence(scenario.outcome),
        whatChanged: nonEmpty(scenario.behavioralDiffSummary ?? scenario.diffSummary),
        why: nonEmpty(scenario.changeRationale),
        improvements: pickImprovements(snapshot, (imp) =>
          scenario.improvementIds.includes(imp.id)
        ),
        canDive: flowMap,
        canViewCode: Boolean(firstStep),
        scope: {
          targetType: "stage",
          targetId: scenario.id,
          label: title,
          filePath: firstStep?.filePath,
          line: firstStep?.startLine
        }
      };
    }

    case "step": {
      const { step } = findStep(scenarios, selected.scenarioId, selected.stepId);
      if (!step) return null;
      const node = snapshot.nodes.find((n) => n.id === step.nodeId);
      const title = sanitizePlainTextLabel(step.title);
      return {
        kindLabel: translate("contextCard.kinds.step", {
          number: String(step.order).padStart(2, "0")
        }),
        title,
        sentence: firstSentence(step.story),
        whatChanged: nonEmpty(step.behavioralChange ?? step.diffSummary),
        why: nonEmpty(step.changeRationale ?? node?.changeRationale),
        improvements: pickImprovements(
          snapshot,
          (imp) =>
            step.improvementIds.includes(imp.id) ||
            (node ? imp.affectedNodeIds.includes(node.id) : false)
        ),
        canDive: flowMap,
        canViewCode: Boolean(step.filePath),
        scope: {
          targetType: step.methodId ? "method" : "node",
          targetId: step.methodId || step.nodeId || step.id,
          label: title,
          filePath: step.filePath,
          line: step.startLine
        }
      };
    }

    case "rule": {
      const { step } = findStep(scenarios, selected.scenarioId, selected.stepId);
      const rule = step?.decisions.find((d) => d.id === selected.ruleId);
      if (!step || !rule) return null;
      const title = firstSentence(rule.plainLanguage) || rule.predicateSource;
      return {
        kindLabel: translate("contextCard.kinds.rule"),
        title,
        sentence: translate("contextCard.rule.checkedIn", {
          step: sanitizePlainTextLabel(step.title)
        }),
        whatChanged:
          rule.diffStatus === "unchanged"
            ? undefined
            : translate(`contextCard.rule.changed.${rule.diffStatus}`),
        why: nonEmpty(step.changeRationale),
        improvements: pickImprovements(snapshot, (imp) =>
          step.improvementIds.includes(imp.id)
        ),
        canDive: flowMap,
        canViewCode: Boolean(step.filePath),
        scope: {
          targetType: step.methodId ? "method" : "node",
          targetId: step.methodId || step.nodeId || step.id,
          label: title,
          filePath: step.filePath,
          line: rule.line || step.startLine
        }
      };
    }

    case "stage": {
      const stage = snapshot.mainFlow.stages.find((s) => s.id === selected.id);
      if (!stage) return null;
      return {
        kindLabel: translate("contextCard.kinds.area"),
        title: stage.title,
        sentence: firstSentence(stage.description || stage.subtitle),
        improvements: pickImprovements(
          snapshot,
          (imp) =>
            stage.improvementIds.includes(imp.id) ||
            imp.affectedStageIds.includes(stage.id)
        ),
        canDive: false,
        canViewCode: stage.nodeIds.length > 0,
        scope: {
          targetType: "stage",
          targetId: stage.id,
          label: stage.title,
          filePath: stage.primaryFiles[0]
        }
      };
    }

    case "subflow": {
      const sf = (snapshot.mainFlow.subFlows ?? []).find((s) => s.id === selected.id);
      if (!sf) return null;
      return {
        kindLabel: translate("contextCard.kinds.subflow"),
        title: sf.title,
        sentence: firstSentence(sf.description),
        improvements: pickImprovements(snapshot, (imp) =>
          sf.improvementIds.includes(imp.id)
        ),
        canDive: false,
        canViewCode: false,
        scope: { targetType: "stage", targetId: sf.stageId || sf.id, label: sf.title }
      };
    }

    case "node": {
      const node = snapshot.nodes.find((n) => n.id === selected.id);
      if (!node) return null;
      const title = humanizeArchTitle(node);
      return {
        kindLabel: translate("contextCard.kinds.file"),
        title,
        sentence: firstSentence(node.summary),
        whatChanged: nonEmpty(node.diffSummary),
        why: nonEmpty(node.changeRationale),
        improvements: pickImprovements(
          snapshot,
          (imp) =>
            node.improvementIds.includes(imp.id) ||
            imp.affectedNodeIds.includes(node.id)
        ),
        canDive: false,
        canViewCode: Boolean(node.filePath) && node.filePath !== "external",
        scope: {
          targetType: "node",
          targetId: node.id,
          label: title,
          filePath: node.filePath,
          line: node.startLine
        }
      };
    }

    case "method": {
      const node = snapshot.nodes.find((n) => n.id === selected.nodeId);
      const method = node?.methods.find((m) => m.id === selected.methodId);
      if (!node || !method) return null;
      const title = `${node.name}.${method.name}()`;
      return {
        kindLabel: translate("contextCard.kinds.method"),
        title,
        sentence: firstSentence(method.summary || node.summary),
        whatChanged: nonEmpty(node.diffSummary),
        why: nonEmpty(node.changeRationale),
        improvements: pickImprovements(
          snapshot,
          (imp) =>
            node.improvementIds.includes(imp.id) ||
            imp.affectedNodeIds.includes(node.id)
        ),
        canDive: false,
        canViewCode: true,
        scope: {
          targetType: "method",
          targetId: method.id,
          label: title,
          filePath: node.filePath,
          line: method.startLine
        }
      };
    }

    case "edge": {
      const title = selected.label || translate("contextCard.handoff.title");
      const archCall = parseArchCallSelection(selected.id);
      if (archCall) {
        // A call between layers is asked about from its caller, whose context lists what it calls and why.
        const index = snapshot.architecture ? indexArchitecture(snapshot.architecture.layers) : null;
        const from = index?.byId.get(archCall.fromId);
        const to = index?.byId.get(archCall.toId);
        if (!from || !to) return null;
        // Two layers that call each other share one arrow: the card names the call meant, and offers the other.
        const there = from.calls.find((c) => c.toLayerId === to.id);
        const back = to.calls.find((c) => c.toLayerId === from.id);
        const direction = (a: typeof from, b: typeof to, why: string, active: boolean): CallDirection => ({
          fromId: a.id,
          toId: b.id,
          label: translate("mapMenu.callTitle", { from: a.name, to: b.name }),
          why,
          active
        });
        return {
          kindLabel: translate("contextCard.kinds.call"),
          title,
          sentence: firstSentence(selected.summary) || translate("contextCard.call.sentence"),
          ...(there && back
            ? { directions: [direction(from, to, there.why, true), direction(to, from, back.why, false)] }
            : {}),
          improvements: [],
          canDive: false,
          canViewCode: false,
          scope: { targetType: "stage", targetId: archCall.fromId, label: title }
        };
      }
      return {
        kindLabel: translate("contextCard.kinds.handoff"),
        title,
        sentence:
          firstSentence(selected.summary) || translate("contextCard.handoff.sentence"),
        improvements: [],
        canDive: false,
        canViewCode: false,
        scope: { targetType: "edge", targetId: selected.id, label: title }
      };
    }

    case "improvement": {
      const imp = snapshot.improvements.find((i) => i.id === selected.id);
      if (!imp) return null;
      return {
        kindLabel: translate("contextCard.kinds.suggestion"),
        title: imp.title,
        sentence: firstSentence(imp.whyItMatters) || firstSentence(imp.whatToChange),
        improvements: [],
        canDive: false,
        canViewCode: false,
        scope: {
          targetType: "improvement",
          targetId: imp.id,
          label: imp.title,
          filePath: imp.affectedFiles[0]
        }
      };
    }
  }
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ContextCardSide = "right" | "left";

export interface ContextCardPlacement {
  left: number;
  top: number;
  maxHeight: number;
  side: ContextCardSide;
}

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * Anchors the card at the preferred side of the safe zone (the right, or the left in a
 * right-to-left interface), and moves it (same side bottom, then the other column) only
 * when it would cover the selected item. With no clear spot it takes the one that hides
 * the least of the item. Screen coordinates are never mirrored, only the side preference.
 */
export function placeContextCard(params: {
  viewport: { width: number; height: number };
  insets: ChromeSafeInsets;
  card: { width: number; height: number };
  /** Lowest y the card may reach (top of the bottom chrome); defaults to the safe bottom. */
  bottomLimit?: number;
  avoid?: Rect | null;
  clearance?: number;
  /** Column tried first; defaults to the right. */
  preferredSide?: ContextCardSide;
}): ContextCardPlacement {
  const { viewport, insets, card } = params;
  const clearance = params.clearance ?? 8;
  const top = insets.top;
  const bottom = Math.min(
    viewport.height - insets.bottom,
    params.bottomLimit ?? Number.POSITIVE_INFINITY
  );
  const maxHeight = Math.max(0, bottom - top);
  const height = Math.min(card.height, maxHeight);

  const columnX: Record<ContextCardSide, number> = {
    right: viewport.width - insets.right - card.width,
    left: insets.left
  };
  const first = params.preferredSide ?? "right";
  const second: ContextCardSide = first === "right" ? "left" : "right";
  const candidates: Array<{ side: ContextCardSide; left: number; top: number }> = [
    { side: first, left: columnX[first], top },
    { side: first, left: columnX[first], top: bottom - height },
    { side: second, left: columnX[second], top },
    { side: second, left: columnX[second], top: bottom - height }
  ];

  const avoid = params.avoid;
  if (!avoid) {
    return { ...candidates[0]!, maxHeight };
  }
  const padded: Rect = {
    x: avoid.x - clearance,
    y: avoid.y - clearance,
    width: avoid.width + clearance * 2,
    height: avoid.height + clearance * 2
  };

  let best = candidates[0]!;
  let bestArea = Number.POSITIVE_INFINITY;
  for (const c of candidates) {
    const area = overlapArea(
      { x: c.left, y: c.top, width: card.width, height },
      padded
    );
    if (area === 0) {
      return { ...c, maxHeight };
    }
    if (area < bestArea) {
      bestArea = area;
      best = c;
    }
  }
  return { ...best, maxHeight };
}

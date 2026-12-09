import fs from "node:fs";
import path from "node:path";
import { createTranslator, DEFAULT_LANGUAGE, type LanguageCode, type Translator } from "../i18n/index.js";
import { describeStructuralPurpose, formatArchitecturalTitle } from "./analyzer/polyglot-parser.js";
import { CodeNames, readsWithoutCodeNames } from "./architecture-model.js";
import { methodPairsOf } from "./step-calls.js";
import type {
  ArchitectureLayer,
  ArchEdge,
  ArchNode,
  DataContractShape,
  DecisionFact,
  DiffStatus,
  ExternalDependencyBadgeInfo,
  ExternalServiceKind,
  FlowCoverageSummary,
  FlowScenario,
  MemberField,
  MemberMethod,
  ScenarioStep,
  TriggerKind,
  UnreachedModuleItem
} from "./types.js";

const TRIGGER_PRIORITY: Record<TriggerKind, number> = {
  ui_action: 1,
  http_route: 2,
  cli_command: 3,
  mcp_tool: 4,
  event_consumer: 5,
  scheduled_job: 6,
  orchestrator: 7
};

const LAYER_CHRONOLOGY: Record<ArchitectureLayer, number> = {
  presentation: 0,
  api: 1,
  application: 2,
  domain: 3,
  infrastructure: 4,
  shared: 5,
  external: 6
};

const EDGE_KIND_WEIGHT: Record<ArchEdge["kind"], number> = {
  layer_bypass: 0,
  calls: 1,
  injects: 2,
  imports: 3,
  external_io: 4,
  implements: 5
};

const ACRONYMS = new Set([
  "sql",
  "http",
  "sse",
  "mcp",
  "cli",
  "api",
  "ui",
  "ai",
  "pr",
  "db",
  "io",
  "id",
  "url",
  "sku",
  "adx"
]);

/** Edges from an HTTP client to the server it calls (see the diff engine's HTTP linking). */
const HTTP_REQUEST_EDGE_PREFIX = "http::";

function sanitizeHumanText(raw: string): string {
  return raw
    .replace(/\.[A-Za-z0-9]{1,4}\b/g, "")
    .replace(/[\\/]+/g, " ")
    .replace(/::|#/g, " ")
    .replace(/\(\)/g, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toTitleCaseWords(raw: string): string {
  return sanitizeHumanText(raw)
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (ACRONYMS.has(lower)) {
        return lower.toUpperCase();
      }
      if (lower === "azdo") {
        return "Azure DevOps";
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function getCleanNodeTitle(node: ArchNode): string {
  const raw =
    node.displayName || formatArchitecturalTitle(node.name, node.kind, node.layer);
  if (raw.includes("(") && raw.includes(")")) {
    return raw
      .replace(/\(\)/g, "")
      .replace(/\.[A-Za-z0-9]{1,4}\b/g, "")
      .trim();
  }
  return sanitizeHumanText(raw) || toTitleCaseWords(node.name);
}

/**
 * Splitting identifiers into words ("MoleCodeEngine" -> "Mole Code") breaks the product's own name
 * apart; this joins any product name back into the form the project spells it in.
 */
export function keepProductNames(text: string, names: readonly string[]): string {
  const spellings = new Map<string, string>();
  for (const name of names) {
    const trimmed = name.trim();
    const key = trimmed.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!key) continue;
    // The spelling with capitals inside it ("MoleCode") says how the parts join; prefer it.
    const known = spellings.get(key);
    if (!known || (!/[a-z][A-Z]/.test(known) && /[a-z][A-Z]/.test(trimmed))) spellings.set(key, trimmed);
  }
  let result = text;
  for (const spelling of spellings.values()) {
    const parts = spelling.replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[^A-Za-z0-9]+/).filter(Boolean);
    if (parts.length < 2) continue;
    result = result.replace(new RegExp(`\\b${parts.join("[\\s_-]+")}\\b`, "gi"), spelling);
  }
  return result;
}

/** The product's names as the project writes them: package.json `name` and the README's first heading. */
export function readProductNames(repoPath: string): string[] {
  const names: string[] = [];
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(repoPath, "package.json"), "utf8")) as { name?: unknown };
    if (typeof pkg.name === "string") names.push(pkg.name.replace(/^@[^/]+\//, ""));
  } catch {
    // No readable package.json.
  }
  try {
    const heading = fs.readFileSync(path.join(repoPath, "README.md"), "utf8").match(/^#\s+(.+)$/m)?.[1];
    if (heading) names.push(heading.replace(/[*_`[\]]/g, "").trim());
  } catch {
    // No readable README.
  }
  return names;
}

function joinHumanList(items: string[], t: Translator): string {
  return t.formatList(Array.from(new Set(items.filter(Boolean))));
}

function slugifyId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

const LOW_SIGNAL_METHOD_PATTERN =
  /^(?:super|constructor|__init__|__new__|__repr__|__str__|entrypoint|main|init|dispose|destroy|close|valueOf|toLocaleString|toString|toJSON|fromJSON|toObject|serialize\w*|deserialize\w*|stringify\w*|parseJson\w*|readJson\w*|writeJson\w*|sendJson|stop\w*|setup\w*|clear\w*|getSnapshot|getPending\w*|addPinned\w*|removePinned\w*|render\w*|on[A-Z]\w*|is[A-Z]\w*|has[A-Z]\w*|as[A-Z]\w*)$/;

function isMeaningfulEntryMethod(methodName: string): boolean {
  if (!methodName || methodName.startsWith("_") || methodName.length < 4) {
    return false;
  }
  return !LOW_SIGNAL_METHOD_PATTERN.test(methodName);
}

function humanizeMethodAction(methodName: string, t: Translator): string {
  const words = toTitleCaseWords(methodName).split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return "";
  }
  if (words.length === 1) {
    return t("fallback.journeys.executeMethod", { name: words[0]! });
  }
  return words.slice(0, 4).join(" ");
}

function extractDomainSubjectTitle(node: ArchNode): string {
  const stripped = node.name
    .replace(/^I([A-Z])/, "$1")
    .replace(
      /(?:Controller|Service|Repository|Orchestrator|Engine|Synthesizer|Resolver|Handler|Consumer|Worker|Processor|Component|Page|View|Server|Module|Helper|Util)$/i,
      ""
    )
    .trim();
  return toTitleCaseWords(stripped || node.name);
}

/**
 * Pre-AI journey title: what someone does with the product, said from their side ("Use MoleCode
 * from the terminal"), not the name of the function that happens to start it.
 */
function buildScenarioTitle(params: {
  repoName: string;
  triggerLabel: string;
  triggerNode: ArchNode;
  triggerKind: TriggerKind;
  focusMethod?: MemberMethod;
  activeSteps: ArchNode[];
  externalDeps: ExternalDependencyBadgeInfo[];
  t: Translator;
}): string {
  const { repoName, triggerLabel, triggerNode, triggerKind, focusMethod, activeSteps, externalDeps, t } =
    params;
  const product = repoName.trim() || t("fallback.journeys.theApp");
  const channel = triggerLabel.split("·")[0]?.trim() ?? "";
  const domainSubject = extractDomainSubjectTitle(triggerNode);

  let leadPhrase = "";
  if (focusMethod && isMeaningfulEntryMethod(focusMethod.name)) {
    leadPhrase = humanizeMethodAction(focusMethod.name, t);
  } else if (triggerKind === "http_route") {
    leadPhrase = t("fallback.journeys.titles.http", { product });
  } else if (triggerKind === "cli_command") {
    leadPhrase = t("fallback.journeys.titles.cli", { product });
  } else if (triggerKind === "mcp_tool") {
    leadPhrase = channel
      ? t("fallback.journeys.titles.mcpVia", { product, channel })
      : t("fallback.journeys.titles.mcp", { product });
  } else if (triggerKind === "event_consumer") {
    leadPhrase = t("fallback.journeys.titles.event", { subject: domainSubject });
  } else if (triggerKind === "scheduled_job") {
    leadPhrase = t("fallback.journeys.titles.scheduled", { subject: domainSubject });
  } else if (triggerKind === "ui_action") {
    leadPhrase = t("fallback.journeys.titles.ui", { product });
  } else {
    leadPhrase = t("fallback.journeys.titles.core", { subject: domainSubject });
  }

  const lastStep = activeSteps[activeSteps.length - 1];
  const lastSubject = lastStep ? extractDomainSubjectTitle(lastStep) : "";
  const hasSql = externalDeps.some(
    (d) => d.kind === "sql-database" || d.kind === "cosmos-nosql"
  );

  // Only append a concise persistence outcome when an HTTP/API flow directly commits SQL state;
  // never glue mechanical `& Persist Settings Store` or `& Complete X` tails onto unrelated flows!
  let tailPhrase = "";
  if (triggerKind === "http_route" && hasSql && !focusMethod) {
    const noun =
      lastSubject &&
      !leadPhrase.toLowerCase().includes(lastSubject.toLowerCase())
        ? t("fallback.journeys.titles.stateNoun", { subject: lastSubject })
        : t("fallback.journeys.titles.orderLedgerState");
    tailPhrase = t("fallback.journeys.titles.persistTail", { noun });
  }

  const rawTitle = tailPhrase ? `${leadPhrase} & ${tailPhrase}` : leadPhrase;
  return rawTitle.replace(/\b([A-Za-z0-9]+)\s+\1\b/gi, "$1");
}

function buildContractsForStep(
  node: ArchNode,
  collaborators: ArchNode[]
): DataContractShape[] {
  const shapes: DataContractShape[] = [];

  const toContractShape = (
    owner: ArchNode,
    fields: MemberField[],
    suffix: string
  ): DataContractShape => {
    let status: DiffStatus = "unchanged";
    if (owner.diffStatus === "added") {
      status = "added";
    } else if (owner.diffStatus === "removed") {
      status = "removed";
    } else if (fields.some((f) => f.diffStatus !== "unchanged")) {
      status = "modified";
    }

    return {
      id: `${owner.id}:contract`,
      name: owner.name,
      displayName: `${getCleanNodeTitle(owner)} ${suffix}`,
      fields: fields.slice(0, 10).map((f) => ({
        name: f.name.replace(/^_+/, ""),
        typeName: f.typeName,
        diffStatus: f.diffStatus
      })),
      diffStatus: status
    };
  };

  if (node.fields.length > 0) {
    const isExportedTypes = node.fields.every((f) => f.visibility === "export");
    const suffix =
      node.kind === "record"
        ? "Payload"
        : isExportedTypes
          ? "Contracts"
          : "Dependencies & State";
    shapes.push(toContractShape(node, node.fields, suffix));
  }

  for (const collab of collaborators) {
    if (shapes.length >= 3) {
      break;
    }
    if (collab.fields.length > 0) {
      const suffix = collab.kind === "record" ? "Payload" : "Contract";
      shapes.push(toContractShape(collab, collab.fields, suffix));
    }
  }

  return shapes;
}

function extractFirstCleanSentence(rawSummary: string | undefined): string {
  if (!rawSummary) return "";
  const trimmed = rawSummary.trim();
  if (!trimmed) return "";
  const match = trimmed.match(/^(.+?[.!?])(?:\s|$)/);
  const first = (match ? match[1] : trimmed).trim();
  return first.endsWith(".") ? first : `${first}.`;
}

function describeDecisionHabit(
  decisions: DecisionFact[],
  hasBypassOut: boolean,
  t: Translator
): string {
  if (hasBypassOut) {
    return t("fallback.journeys.habits.bypass");
  }
  if (decisions.some((d) => d.kind === "retry")) {
    return t("fallback.journeys.habits.retry");
  }
  if (decisions.some((d) => d.kind === "guard")) {
    return t("fallback.journeys.habits.guard");
  }
  if (decisions.some((d) => d.kind === "try_catch")) {
    return t("fallback.journeys.habits.tryCatch");
  }
  return "";
}

/**
 * Pre-AI step story: the part's purpose (from the author's doc comment when available), then where
 * it sits in this journey, then at most one observed behaviour. It never names other parts, files or
 * functions: the steps around it are already on screen, and a list of their names explains nothing.
 */
function buildStepStory(params: {
  node: ArchNode;
  stepIndex: number;
  totalSteps: number;
  decisions: DecisionFact[];
  externalDeps: ExternalDependencyBadgeInfo[];
  hasBypassOut: boolean;
  codeNames: CodeNames;
  t: Translator;
}): string {
  const { node, stepIndex, totalSteps, decisions, externalDeps, hasBypassOut, codeNames, t } = params;

  if (node.diffStatus === "removed") {
    return t("fallback.journeys.steps.removed");
  }

  const parts: string[] = [];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;
  const extNames = joinHumanList(externalDeps.slice(0, 3).map((e) => e.label), t);
  const summary = extractFirstCleanSentence(node.summary);
  // An author's note that names other code ("keeps the layout worker bundle small") is for
  // developers; the story then says only what the part's role proves.
  const authorExplains = node.summarySource === "doc" && summary !== "" && readsWithoutCodeNames(summary, codeNames);
  const purpose =
    node.summarySource !== "doc" || authorExplains
      ? summary
      : describeStructuralPurpose(
          {
            kind: node.kind,
            layer: node.layer,
            triggerKind: node.triggerKind,
            touchesExternalSystems: node.methods.some((m) => m.callsExternal.length > 0)
          },
          t
        );

  if (authorExplains) {
    // The author explained this part; lead with their words, then place it in the journey.
    parts.push(purpose);
    if (isFirst) {
      parts.push(t("fallback.journeys.steps.startsHere"));
    } else if (isLast && extNames) {
      parts.push(t("fallback.journeys.steps.endsReaching", { systems: extNames }));
    }
  } else {
    // No author explanation: say only what the evidence proves - the part's role and which outside
    // systems it touches. Never invent a purpose.
    if (isFirst) {
      parts.push(purpose || t("fallback.journeys.steps.startsHere"));
    } else if (purpose) {
      parts.push(purpose);
    }
    if (extNames) {
      parts.push(t("fallback.journeys.steps.worksWith", { systems: extNames }));
    }
  }
  const habit = describeDecisionHabit(decisions, hasBypassOut, t);
  if (habit && parts.length < 3) {
    parts.push(habit);
  }

  return parts.join(" ");
}
function humanizeCamelWords(name: string): string {
  return name
    .replace(/^_+/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .trim();
}

function buildStepBehavioralChange(params: {
  node: ArchNode;
  bypassTargetTitles: string[];
  addedCalleeTitles: string[];
  changedDecisionsCount: number;
  t: Translator;
}): string | undefined {
  const { node, bypassTargetTitles, addedCalleeTitles, t } = params;
  if (node.diffStatus === "unchanged" && bypassTargetTitles.length === 0) {
    return undefined;
  }
  if (node.diffStatus === "removed") {
    return t("fallback.changes.retiredStep");
  }
  if (node.diffStatus === "added") {
    const purpose = (node.diffSummary || node.summary || "")
      .replace(/\.$/, "")
      .trim();
    if (purpose) {
      return t("fallback.changes.newStep", {
        title: getCleanNodeTitle(node),
        purpose: `${purpose.charAt(0).toLowerCase()}${purpose.slice(1)}`
      });
    }
    return t("fallback.changes.addsToHandle", { title: getCleanNodeTitle(node), what: humanizeCamelWords(node.name) });
  }

  const details: string[] = [];
  if (bypassTargetTitles.length > 0) {
    details.push(t("fallback.changes.clauses.bypassCall", { targets: joinHumanList(bypassTargetTitles, t) }));
  }
  if (addedCalleeTitles.length > 0) {
    details.push(t("fallback.changes.clauses.connectsTo", { targets: joinHumanList(addedCalleeTitles, t) }));
  }

  const addedMethods = node.methods
    .filter((m) => m.diffStatus === "added" && isMeaningfulEntryMethod(m.name))
    .slice(0, 2)
    .map((m) => humanizeCamelWords(m.name));
  if (addedMethods.length > 0) {
    details.push(t("fallback.changes.clauses.adds", { items: joinHumanList(addedMethods, t) }));
  }

  const removedMethods = node.methods
    .filter((m) => m.diffStatus === "removed" && isMeaningfulEntryMethod(m.name))
    .slice(0, 2)
    .map((m) => humanizeCamelWords(m.name));
  if (removedMethods.length > 0) {
    details.push(t("fallback.changes.clauses.removes", { items: joinHumanList(removedMethods, t) }));
  }

  const addedOrChangedRule = (node.decisions ?? []).find(
    (d) => d.diffStatus === "added" || d.diffStatus === "modified"
  );
  if (addedOrChangedRule) {
    const plainRule = addedOrChangedRule.plainLanguage
      .replace(/\.$/, "")
      .trim();
    if (plainRule) {
      details.push(
        t("fallback.changes.clauses.safetyCheck", {
          rule: `${plainRule.charAt(0).toLowerCase()}${plainRule.slice(1)}`
        })
      );
    }
  }

  if (details.length > 0) {
    const joined = t.formatList(details.slice(0, 3));
    return joined.charAt(0).toUpperCase() + joined.slice(1);
  }

  if (node.diffSummary) {
    return node.diffSummary.replace(/\.$/, "");
  }

  const modifiedMethods = node.methods
    .filter((m) => m.diffStatus === "modified" && isMeaningfulEntryMethod(m.name))
    .slice(0, 2)
    .map((m) => humanizeCamelWords(m.name));
  if (modifiedMethods.length > 0) {
    return t("fallback.changes.updatesHow", {
      title: getCleanNodeTitle(node),
      methods: joinHumanList(modifiedMethods, t)
    });
  }

  return t("fallback.changes.refines", { title: getCleanNodeTitle(node) });
}

/**
 * Pre-AI journey story, told from the person's side: what starts it, the author's own words for
 * the entry point when the code has them, what it touches in the outside world, and what they get.
 * Internal component names are left to the step cards.
 */
function buildScenarioStoryAndOutcome(params: {
  triggerKind: TriggerKind;
  triggerLabel: string;
  steps: ScenarioStep[];
  orderedNodes: ArchNode[];
  externalDeps: ExternalDependencyBadgeInfo[];
  decisionsCount: number;
  t: Translator;
}): { story: string; outcome: string } {
  const { triggerKind, triggerLabel, orderedNodes, externalDeps, t } = params;
  const routeDetail = triggerLabel.includes("·")
    ? triggerLabel.split("·").slice(1).join("·").trim()
    : "";
  const routeLooksLikePath = /^(?:GET|POST|PUT|PATCH|DELETE)?\s*\//i.test(routeDetail);
  const outcome = t(`fallback.journeys.outcomes.${triggerKind}`);

  const sentences: string[] = [
    triggerKind === "http_route" && routeLooksLikePath
      ? t("fallback.journeys.startsAtRoute", { route: routeDetail })
      : t(`fallback.journeys.triggers.${triggerKind}`)
  ];

  const entryNode = orderedNodes[0];
  if (entryNode?.summarySource === "doc") {
    sentences.push(extractFirstCleanSentence(entryNode.summary));
  }

  const effects = Array.from(
    new Set(externalDeps.map((d) => t(`fallback.journeys.effects.${d.kind}`)))
  ).slice(0, 3);
  if (effects.length > 0) {
    sentences.push(t("fallback.journeys.alongTheWay", { effects: joinHumanList(effects, t) }));
  }

  if (sentences.length === 1) {
    sentences.push(outcome);
  }
  return {
    story: sentences.join(" "),
    outcome
  };
}
function buildScenarioBehavioralDiffSummary(
  steps: ScenarioStep[],
  scenarioEdges: ArchEdge[],
  nodeById: Map<string, ArchNode>,
  t: Translator
): string | undefined {
  const addedSteps = steps.filter((s) => s.diffStatus === "added");
  const modifiedSteps = steps.filter((s) => s.diffStatus === "modified");
  const removedSteps = steps.filter((s) => s.diffStatus === "removed");
  const bypassEdges = scenarioEdges.filter(
    (e) => e.kind === "layer_bypass" && e.diffStatus !== "removed"
  );

  if (
    addedSteps.length === 0 &&
    modifiedSteps.length === 0 &&
    removedSteps.length === 0 &&
    bypassEdges.length === 0
  ) {
    return undefined;
  }

  const activeClauses: string[] = [];
  if (addedSteps.length > 0) {
    const firstAdded = addedSteps[0];
    const addedNode = nodeById.get(firstAdded.nodeId);
    const firstAddedMethods = (addedNode?.methods ?? [])
      .filter((m) => isMeaningfulEntryMethod(m.name))
      .slice(0, 2)
      .map((m) => humanizeCamelWords(m.name))
      .filter(Boolean);
    const purposeMethods = firstAddedMethods.length > 0 ? t.formatList(firstAddedMethods) : "";
    const addedTitles = joinHumanList(addedSteps.map((s) => s.title), t);
    activeClauses.push(
      addedSteps.length === 1 && purposeMethods
        ? t("fallback.changes.introducesTo", { steps: addedTitles, methods: purposeMethods })
        : t("fallback.changes.introduces", { steps: addedTitles })
    );
  }

  const bypassCoveredNodeIds = new Set<string>();
  if (bypassEdges.length > 0) {
    const firstBypass = bypassEdges[0];
    const srcNode = nodeById.get(firstBypass.source);
    const dstNode = nodeById.get(firstBypass.target);
    if (srcNode && dstNode) {
      bypassCoveredNodeIds.add(srcNode.id);
      const clause = t("fallback.changes.bypassFromTo", {
        source: getCleanNodeTitle(srcNode),
        target: getCleanNodeTitle(dstNode)
      });
      activeClauses.push(
        activeClauses.length === 0 ? `${clause.charAt(0).toUpperCase()}${clause.slice(1)}` : clause
      );
    }
  }

  const remainingModified = modifiedSteps.filter(
    (s) => !bypassCoveredNodeIds.has(s.nodeId)
  );
  if (remainingModified.length > 0) {
    const concreteChange = remainingModified
      .map((s) => s.behavioralChange)
      .find((b): b is string => Boolean(b && b.trim().length > 0));
    if (concreteChange && activeClauses.length === 0) {
      activeClauses.push(concreteChange);
    } else if (concreteChange) {
      activeClauses.push(
        `${concreteChange.charAt(0).toLowerCase()}${concreteChange.slice(1)}`
      );
    }
  }

  let summary = t.formatList(activeClauses);
  if (removedSteps.length > 0) {
    const retiredText = joinHumanList(removedSteps.map((s) => s.title), t);
    summary = summary
      ? t("fallback.changes.retiresAfter", { summary, steps: retiredText })
      : t("fallback.changes.retires", { steps: retiredText });
  }

  return summary || undefined;
}

interface CandidateSeed {
  triggerNode: ArchNode;
  triggerKind: TriggerKind;
  triggerLabel: string;
  priority: number;
  focusMethod?: MemberMethod;
  inferred: boolean;
  entrypointId: string;
}

export function synthesizeScenarios(
  repoName: string,
  nodes: ArchNode[],
  edges: ArchEdge[],
  options?: { language?: LanguageCode }
): FlowScenario[] {
  return synthesizeScenariosWithCoverage(repoName, nodes, edges, options).scenarios;
}

export function synthesizeScenariosWithCoverage(
  repoName: string,
  nodes: ArchNode[],
  edges: ArchEdge[],
  options?: { productNames?: readonly string[]; language?: LanguageCode }
): {
  scenarios: FlowScenario[];
  flowCoverage: FlowCoverageSummary;
} {
  const t = createTranslator(options?.language ?? DEFAULT_LANGUAGE);
  const codeNodes = nodes.filter((n) => n.kind !== "external");
  if (codeNodes.length === 0) {
    return {
      scenarios: [],
      flowCoverage: {
        totalNonTrivialModules: 0,
        coveredModuleIds: [],
        coveredCount: 0,
        unreachedModules: [],
        detectedEntrypointCount: 0,
        synthesizedFlowCount: 0
      }
    };
  }

  const nodeById = new Map<string, ArchNode>();
  for (const node of nodes) {
    nodeById.set(node.id, node);
  }
  const codeNames = new CodeNames(
    codeNodes.flatMap((n) => [
      n.name,
      path.basename(n.filePath ?? "").replace(/\.[^.]+$/, ""),
      ...n.methods.map((m) => m.name)
    ])
  );

  const implsByInterface = new Map<string, ArchNode[]>();
  const interfacesByImpl = new Map<string, ArchNode[]>();
  for (const edge of edges) {
    if (edge.kind === "implements") {
      const impl = nodeById.get(edge.source);
      const iface = nodeById.get(edge.target);
      if (impl && iface) {
        const implList = implsByInterface.get(iface.id) ?? [];
        if (!implList.some((n) => n.id === impl.id)) {
          implList.push(impl);
        }
        implsByInterface.set(iface.id, implList);

        const ifaceList = interfacesByImpl.get(impl.id) ?? [];
        if (!ifaceList.some((n) => n.id === iface.id)) {
          ifaceList.push(iface);
        }
        interfacesByImpl.set(impl.id, ifaceList);
      }
    }
  }

  const externalBadgesByNode = new Map<string, ExternalDependencyBadgeInfo[]>();
  for (const edge of edges) {
    if (edge.kind === "external_io" && edge.diffStatus !== "removed") {
      const extNode = nodeById.get(edge.target);
      if (extNode && extNode.externalServiceKind) {
        const list = externalBadgesByNode.get(edge.source) ?? [];
        if (!list.some((b) => b.kind === extNode.externalServiceKind)) {
          list.push({
            kind: extNode.externalServiceKind,
            label: extNode.name
          });
        }
        externalBadgesByNode.set(edge.source, list);
      }
    }
  }

  const activeOutEdges = new Map<string, ArchEdge[]>();
  const activeInCount = new Map<string, number>();
  const removedCalleesByCaller = new Map<string, ArchNode[]>();
  const allReferencedRemovedIds = new Set<string>();

  for (const edge of edges) {
    if (edge.kind === "implements" || edge.kind === "external_io") {
      continue;
    }
    const src = nodeById.get(edge.source);
    const dst = nodeById.get(edge.target);
    if (!src || !dst || dst.kind === "external") {
      continue;
    }

    if (edge.diffStatus === "removed" || dst.diffStatus === "removed") {
      const resolvedRemovedTargets =
        dst.kind === "interface"
          ? (implsByInterface.get(dst.id) ?? []).filter((n) => n.diffStatus === "removed")
          : dst.diffStatus === "removed"
            ? [dst]
            : [];

      for (const remTarget of resolvedRemovedTargets) {
        const list = removedCalleesByCaller.get(src.id) ?? [];
        if (!list.some((n) => n.id === remTarget.id)) {
          list.push(remTarget);
        }
        removedCalleesByCaller.set(src.id, list);
        allReferencedRemovedIds.add(remTarget.id);
      }
      continue;
    }

    if (src.diffStatus === "removed") {
      continue;
    }

    const outList = activeOutEdges.get(src.id) ?? [];
    outList.push(edge);
    activeOutEdges.set(src.id, outList);

    if (edge.kind !== "imports") {
      activeInCount.set(dst.id, (activeInCount.get(dst.id) ?? 0) + 1);
    }
  }

  for (const [nid, list] of activeOutEdges.entries()) {
    list.sort((a, b) => EDGE_KIND_WEIGHT[a.kind] - EDGE_KIND_WEIGHT[b.kind]);
    activeOutEdges.set(nid, list);
  }

  const isPureContractOrFixtureModule = (node: ArchNode): boolean => {
    const lowerName = node.name.toLowerCase();
    if (lowerName === "types" || lowerName === "demodata") {
      return true;
    }
    if (
      node.methods.length === 0 &&
      node.fields.length > 0 &&
      node.fields.every((f) => f.visibility === "export")
    ) {
      return true;
    }
    return false;
  };

  const isTrivialUtilityLeaf = (node: ArchNode): boolean => {
    if (isPureContractOrFixtureModule(node)) {
      return true;
    }
    if (
      node.diffStatus !== "unchanged" ||
      node.improvementIds.length > 0 ||
      Boolean(node.triggerKind) ||
      (externalBadgesByNode.get(node.id)?.length ?? 0) > 0
    ) {
      return false;
    }
    const isSharedOrUtil =
      node.layer === "shared" ||
      /^(?:types|constants|i18n|utils|helpers|demodata)$/i.test(node.name);
    if (!isSharedOrUtil) {
      return false;
    }
    const nonSharedOut = (activeOutEdges.get(node.id) ?? []).filter((e) => {
      const target = nodeById.get(e.target);
      return target !== undefined && target.layer !== "shared";
    });
    return nonSharedOut.length === 0;
  };

  // 1. Collect EVERY real entrypoint seed — zero cap, zero internal helper promotion!
  const nonTrivialCodeNodes = codeNodes.filter(
    (n) =>
      n.diffStatus !== "removed" &&
      n.kind !== "interface" &&
      !n.isBarrel &&
      !isPureContractOrFixtureModule(n)
  );

  const activeConcreteNodes = nonTrivialCodeNodes.filter(
    (n) => !isTrivialUtilityLeaf(n)
  );

  // If a bootstrap root (e.g. Program.cs / main.py / standalone main.tsx) mounts components that have no trigger yet,
  // promote the bootstrap root itself as an entrypoint; if it mounts an existing trigger (e.g. main.tsx -> App.tsx),
  // fold the bootstrap root into that target flow below!
  const triggerNodeIdSet = new Set(
    nonTrivialCodeNodes.filter((n) => Boolean(n.triggerKind)).map((n) => n.id)
  );
  for (const node of nonTrivialCodeNodes) {
    if (!node.isBootstrapRoot || node.triggerKind) continue;
    const outTargets = (activeOutEdges.get(node.id) ?? []).map((e) => e.target);
    const mountsExistingTrigger = outTargets.some((tid) =>
      triggerNodeIdSet.has(tid)
    );
    if (!mountsExistingTrigger) {
      node.triggerKind =
        node.layer === "presentation" ? "ui_action" : "orchestrator";
      node.triggerLabel =
        node.layer === "presentation"
          ? t("fallback.triggerLabels.bootstrapUi")
          : t("fallback.triggerLabels.bootstrap");
      triggerNodeIdSet.add(node.id);
    }
  }

  const seeds: CandidateSeed[] = [];
  for (const node of nonTrivialCodeNodes) {
    if (node.triggerKind) {
      seeds.push({
        triggerNode: node,
        triggerKind: node.triggerKind,
        triggerLabel: node.triggerLabel ?? t("fallback.triggerLabels.coreWorkflow"),
        priority: TRIGGER_PRIORITY[node.triggerKind],
        inferred: false,
        entrypointId: node.id
      });
    }
  }

  // Promote public operations on class/controller/service entrypoints ONLY when externally invoked
  // across module boundaries (or decorated as routes) — never promote internal module helper functions!
  const externallyInvokedMethods = new Set<string>();
  for (const e of edges) {
    if (
      e.diffStatus !== "removed" &&
      e.source !== e.target &&
      e.targetMethod
    ) {
      externallyInvokedMethods.add(`${e.target}::${e.targetMethod}`);
    }
  }

  for (const node of nonTrivialCodeNodes) {
    const isClassOrControllerEntry =
      Boolean(node.triggerKind) &&
      (node.kind === "class" ||
        node.kind === "controller" ||
        node.kind === "service");
    if (!isClassOrControllerEntry || node.methods.length < 2) {
      continue;
    }
    const publicOperations = node.methods.filter((method) => {
      if (
        method.diffStatus === "removed" ||
        method.visibility === "private" ||
        method.visibility === "protected" ||
        method.visibility === "internal" ||
        !isMeaningfulEntryMethod(method.name)
      ) {
        return false;
      }
      // Exclude thin lifecycle wrappers (`initialize`) that only delegate to `this.<otherPublicMethod>()`
      const onlyDelegatesToSelf =
        method.callsInternal.length > 0 &&
        method.callsExternal.length === 0 &&
        method.callsInternal.every((c) =>
          node.methods.some(
            (other) =>
              other.name !== method.name &&
              (c === other.name || c.endsWith(`.${other.name}`))
          )
        );
      if (onlyDelegatesToSelf) {
        return false;
      }
      return externallyInvokedMethods.has(`${node.id}::${method.name}`);
    });
    if (publicOperations.length < 2) {
      continue;
    }
    for (const method of publicOperations) {
      seeds.push({
        triggerNode: node,
        triggerKind: node.triggerKind!,
        triggerLabel: node.triggerLabel ?? t("fallback.triggerLabels.coreWorkflow"),
        priority: TRIGGER_PRIORITY[node.triggerKind!] + 0.4,
        focusMethod: method,
        inferred: false,
        entrypointId: method.id || `${node.id}::${method.name}`
      });
    }
  }

  const detectedEntrypointCount = seeds.length;

  // Only when ZERO explicit entrypoints exist (e.g. a pure class library), infer root entrypoints
  // and label them explicitly with `inferred: true` (never mixed silently with real triggers!)
  if (seeds.length === 0) {
    const fallbacks = [...activeConcreteNodes].sort((a, b) => {
      const inDiff =
        (activeInCount.get(a.id) ?? 0) - (activeInCount.get(b.id) ?? 0);
      if (inDiff !== 0) return inDiff;
      const layerDiff = LAYER_CHRONOLOGY[a.layer] - LAYER_CHRONOLOGY[b.layer];
      if (layerDiff !== 0) return layerDiff;
      return (
        (activeOutEdges.get(b.id)?.length ?? 0) -
        (activeOutEdges.get(a.id)?.length ?? 0)
      );
    });

    const roots = fallbacks.filter((n) => (activeInCount.get(n.id) ?? 0) === 0);
    const chosenRoots = roots.length > 0 ? roots : fallbacks.slice(0, 4);

    for (const fb of chosenRoots) {
      const inferredKind: TriggerKind =
        fb.layer === "presentation"
          ? "ui_action"
          : fb.layer === "api"
            ? "http_route"
            : "orchestrator";
      const subject = extractDomainSubjectTitle(fb);
      seeds.push({
        triggerNode: fb,
        triggerKind: inferredKind,
        triggerLabel: subject
          ? t("fallback.triggerLabels.inferredSubject", { subject })
          : t("fallback.triggerLabels.inferred"),
        priority: 9,
        inferred: true,
        entrypointId: fb.id
      });
    }
  }

  seeds.sort((a, b) => a.priority - b.priority);

  // Orphan removed nodes (deleted classes with no reconstructed caller edges) grouped by directory
  const orphanRemovedNodes = codeNodes.filter(
    (n) =>
      n.diffStatus === "removed" &&
      n.kind !== "interface" &&
      !allReferencedRemovedIds.has(n.id)
  );
  const claimedOrphanRemovedIds = new Set<string>();

  const CROSS_BOUNDARY_TRIGGERS = new Set<TriggerKind>([
    "http_route",
    "mcp_tool",
    "cli_command",
    "event_consumer",
    "scheduled_job",
    "ui_action"
  ]);

  // 2. Trace forward causal steps for EVERY seed (no cap, no silent drop!)
  interface BuiltCandidate {
    scenario: FlowScenario;
    seed: CandidateSeed;
    activeNodeIds: Set<string>;
    allCoveredNodeIds: Set<string>;
    priority: number;
  }

  const accepted: BuiltCandidate[] = [];
  const usedScenarioIds = new Set<string>();

  for (const seed of seeds) {
    const { triggerNode, triggerKind, triggerLabel, focusMethod, inferred } =
      seed;
    const visited = new Set<string>([triggerNode.id]);
    const discoveredOrder: ArchNode[] = [triggerNode];
    const collaboratorsByStepNode = new Map<string, Set<string>>();

    const addCollaborator = (ownerId: string, collabId: string): void => {
      if (ownerId === collabId) return;
      const set = collaboratorsByStepNode.get(ownerId) ?? new Set<string>();
      set.add(collabId);
      collaboratorsByStepNode.set(ownerId, set);
    };

    const queue: Array<{ node: ArchNode; depth: number }> = [
      { node: triggerNode, depth: 0 }
    ];

    while (queue.length > 0 && discoveredOrder.length < 18) {
      const { node: current, depth } = queue.shift()!;
      if (depth >= 6) {
        continue;
      }

      let rawEdges = activeOutEdges.get(current.id) ?? [];
      if (depth === 0 && focusMethod) {
        const calledNames = new Set(
          focusMethod.callsInternal.flatMap((c) => {
            const parts = c.split(".");
            return [parts[0]!, parts[parts.length - 1]!];
          })
        );
        const methodSpecific = rawEdges.filter(
          (e) =>
            e.sourceMethod === focusMethod.name ||
            (e.targetMethod !== undefined && calledNames.has(e.targetMethod)) ||
            calledNames.has(nodeById.get(e.target)?.name ?? "")
        );
        if (methodSpecific.length > 0) {
          rawEdges = methodSpecific;
        }
      }

      const hasNonImportEdge = rawEdges.some((e) => e.kind !== "imports");
      const filteredEdges = hasNonImportEdge
        ? rawEdges.filter((e) => e.kind !== "imports")
        : rawEdges;

      // Fold imported child modules/UI subcomponents & 1-hop utilities into collaborators for accurate coverage
      if (hasNonImportEdge) {
        for (const impEdge of rawEdges) {
          if (impEdge.kind !== "imports") continue;
          const impTarget = nodeById.get(impEdge.target);
          if (
            !impTarget ||
            impTarget.diffStatus === "removed" ||
            impTarget.kind === "external" ||
            isPureContractOrFixtureModule(impTarget)
          ) {
            continue;
          }
          if (!impTarget.triggerKind) {
            addCollaborator(current.id, impTarget.id);
            for (const subEdge of activeOutEdges.get(impTarget.id) ?? []) {
              const subTarget = nodeById.get(subEdge.target);
              if (
                subTarget &&
                subTarget.diffStatus !== "removed" &&
                subTarget.kind !== "external" &&
                !subTarget.triggerKind &&
                !isPureContractOrFixtureModule(subTarget)
              ) {
                addCollaborator(current.id, subTarget.id);
              }
            }
          }
        }
      }

      for (const edge of filteredEdges) {
        const rawTarget = nodeById.get(edge.target);
        if (!rawTarget || rawTarget.diffStatus === "removed") {
          continue;
        }

        // Cross-process / network boundary handoff: stop duplicating another surface's flow spine;
        // `continuesInto` links this step directly to that downstream flow!
        if (
          rawTarget.id !== triggerNode.id &&
          rawTarget.triggerKind &&
          CROSS_BOUNDARY_TRIGGERS.has(rawTarget.triggerKind)
        ) {
          continue;
        }

        if (rawTarget.kind === "interface") {
          addCollaborator(current.id, rawTarget.id);
          const concreteTargets = (implsByInterface.get(rawTarget.id) ?? []).filter(
            (impl) => impl.diffStatus !== "removed"
          );
          for (const impl of concreteTargets) {
            addCollaborator(impl.id, rawTarget.id);
            if (!visited.has(impl.id) && !isTrivialUtilityLeaf(impl)) {
              visited.add(impl.id);
              discoveredOrder.push(impl);
              queue.push({ node: impl, depth: depth + 1 });
            }
          }
          continue;
        }

        if (edge.viaInterface) {
          const matchingIface = codeNodes.find(
            (n) => n.kind === "interface" && n.name === edge.viaInterface
          );
          if (matchingIface) {
            addCollaborator(rawTarget.id, matchingIface.id);
          }
        }

        if (isTrivialUtilityLeaf(rawTarget)) {
          addCollaborator(current.id, rawTarget.id);
          continue;
        }

        if (!visited.has(rawTarget.id)) {
          visited.add(rawTarget.id);
          discoveredOrder.push(rawTarget);
          queue.push({ node: rawTarget, depth: depth + 1 });
        }
      }
    }

    // Select up to 7 active steps (leaving room for retired steps within 3..8 cap)
    let selectedActive = discoveredOrder;
    if (discoveredOrder.length > 7) {
      const directCalleeIds = new Set(
        (activeOutEdges.get(triggerNode.id) ?? []).map((e) => e.target)
      );
      const bypassNodeIds = new Set<string>();
      for (const e of edges) {
        if (e.kind === "layer_bypass" && visited.has(e.source) && visited.has(e.target)) {
          bypassNodeIds.add(e.source);
          bypassNodeIds.add(e.target);
        }
      }

      const scoredRest = discoveredOrder.slice(1).map((n, idx) => {
        let score = Math.max(0, 20 - idx);
        if (n.diffStatus !== "unchanged") score += 120;
        if (bypassNodeIds.has(n.id)) score += 80;
        if (n.improvementIds.length > 0) score += 60;
        if ((externalBadgesByNode.get(n.id)?.length ?? 0) > 0) score += 50;
        if (directCalleeIds.has(n.id)) score += 30;
        if ((n.decisions?.length ?? 0) > 0) score += 20;
        if (n.kind === "controller" || n.kind === "service" || n.kind === "repository") {
          score += 15;
        }
        return { node: n, score, idx };
      });

      scoredRest.sort((a, b) => b.score - a.score || a.idx - b.idx);
      const keptSet = new Set<string>([
        triggerNode.id,
        ...scoredRest.slice(0, 6).map((s) => s.node.id)
      ]);

      // Fold skipped nodes into nearest kept predecessor's collaborators
      let lastKeptId = triggerNode.id;
      for (const n of discoveredOrder) {
        if (keptSet.has(n.id)) {
          lastKeptId = n.id;
        } else {
          addCollaborator(lastKeptId, n.id);
        }
      }

      selectedActive = discoveredOrder.filter((n) => keptSet.has(n.id));
    }

    // Order selected active steps chronologically: Trigger first, then causal topological + layer order
    const discoveryIndex = new Map(selectedActive.map((n, idx) => [n.id, idx]));
    const activeRest = selectedActive.slice(1);
    const activeSet = new Set(selectedActive.map((n) => n.id));

    // Kahn-style topological ordering among activeRest weighted by architectural layer & discovery index
    const inDeg = new Map<string, number>();
    const localAdj = new Map<string, string[]>();
    for (const n of activeRest) {
      inDeg.set(n.id, 0);
      localAdj.set(n.id, []);
    }
    for (const edge of edges) {
      if (
        edge.diffStatus === "removed" ||
        edge.kind === "implements" ||
        edge.kind === "external_io"
      ) {
        continue;
      }
      if (
        edge.source !== triggerNode.id &&
        activeSet.has(edge.source) &&
        activeSet.has(edge.target) &&
        inDeg.has(edge.source) &&
        inDeg.has(edge.target)
      ) {
        localAdj.get(edge.source)!.push(edge.target);
        inDeg.set(edge.target, (inDeg.get(edge.target) ?? 0) + 1);
      }
    }

    const orderedRest: ArchNode[] = [];
    const placedIds = new Set<string>();
    while (orderedRest.length < activeRest.length) {
      const ready = activeRest.filter(
        (n) => !placedIds.has(n.id) && (inDeg.get(n.id) ?? 0) === 0
      );
      const pool =
        ready.length > 0
          ? ready
          : activeRest.filter((n) => !placedIds.has(n.id));

      pool.sort((a, b) => {
        const layerDiff = LAYER_CHRONOLOGY[a.layer] - LAYER_CHRONOLOGY[b.layer];
        if (layerDiff !== 0) return layerDiff;
        return (discoveryIndex.get(a.id) ?? 0) - (discoveryIndex.get(b.id) ?? 0);
      });

      const chosen = pool[0];
      orderedRest.push(chosen);
      placedIds.add(chosen.id);
      for (const nextId of localAdj.get(chosen.id) ?? []) {
        inDeg.set(nextId, Math.max(0, (inDeg.get(nextId) ?? 1) - 1));
      }
    }

    const orderedActiveNodes = [triggerNode, ...orderedRest];
    const candActiveIds = new Set(orderedActiveNodes.map((n) => n.id));

    // Interleave retired (`removed`) steps right after their former callers (or matching-dir orphan fallback)
    const finalStepNodes: ArchNode[] = [];
    const includedNodeIds = new Set<string>();
    const hasChangedActive = orderedActiveNodes.some(
      (n) => n.diffStatus !== "unchanged"
    );

    for (const activeNode of orderedActiveNodes) {
      if (finalStepNodes.length >= 8) {
        break;
      }
      finalStepNodes.push(activeNode);
      includedNodeIds.add(activeNode.id);

      const retiredList = removedCalleesByCaller.get(activeNode.id) ?? [];
      for (const retiredNode of retiredList) {
        if (finalStepNodes.length < 8 && !includedNodeIds.has(retiredNode.id)) {
          finalStepNodes.push(retiredNode);
          includedNodeIds.add(retiredNode.id);
        }
      }

      if (hasChangedActive && orphanRemovedNodes.length > 0 && finalStepNodes.length < 8) {
        const activeDir = activeNode.filePath.includes("/")
          ? activeNode.filePath.slice(0, activeNode.filePath.lastIndexOf("/"))
          : "";
        for (const orphanRem of orphanRemovedNodes) {
          if (claimedOrphanRemovedIds.has(orphanRem.id) || includedNodeIds.has(orphanRem.id)) {
            continue;
          }
          const orphanDir = orphanRem.filePath.includes("/")
            ? orphanRem.filePath.slice(0, orphanRem.filePath.lastIndexOf("/"))
            : "";
          if (activeDir && activeDir === orphanDir) {
            finalStepNodes.push(orphanRem);
            includedNodeIds.add(orphanRem.id);
            claimedOrphanRemovedIds.add(orphanRem.id);
          }
        }
      }
    }

    // Attach interfaces implemented by each step node into its collaboratorNodeIds
    for (const stepNode of finalStepNodes) {
      for (const iface of interfacesByImpl.get(stepNode.id) ?? []) {
        addCollaborator(stepNode.id, iface.id);
      }
    }

    const scenarioSlug = focusMethod
      ? `${slugifyId(triggerNode.name)}-${slugifyId(focusMethod.name)}`
      : slugifyId(triggerNode.name);
    let scenarioId = `scenario-${scenarioSlug || accepted.length + 1}`;
    let suffixNum = 2;
    while (usedScenarioIds.has(scenarioId)) {
      scenarioId = `scenario-${scenarioSlug || accepted.length + 1}-${suffixNum}`;
      suffixNum += 1;
    }
    usedScenarioIds.add(scenarioId);

    const scenarioEdges = edges.filter(
      (e) => includedNodeIds.has(e.source) && includedNodeIds.has(e.target)
    );

    // Build ScenarioStep[]
    // The steps taken so far, with the methods they run, so each next step runs the method one of them calls.
    const stepsSoFar: JourneyStepSoFar[] = [];
    const steps: ScenarioStep[] = finalStepNodes.map((stepNode, idx) => {
      const collabSet = collaboratorsByStepNode.get(stepNode.id) ?? new Set<string>();
      const collaboratorIds = Array.from(collabSet).filter(
        (cid) => cid !== stepNode.id && !includedNodeIds.has(cid)
      );
      const collaboratorNodes = collaboratorIds
        .map((cid) => nodeById.get(cid))
        .filter((n): n is ArchNode => n !== undefined);

      // Select anchor method when available
      let anchorMethod: MemberMethod | undefined;
      if (idx === 0 && focusMethod) {
        anchorMethod = focusMethod;
      } else {
        // Every call into the step, from the journey or from outside it: the journey is told by `stepsSoFar`.
        anchorMethod = stepMethodFromCalls(stepNode, stepsSoFar, callsInto(edges, stepNode.id));
      }
      stepsSoFar.push({ node: stepNode, method: anchorMethod?.name });

      const nodeSpan = stepNode.endLine - stepNode.startLine;
      const useMethodSlice =
        Boolean(anchorMethod?.codeSnippet) && nodeSpan > 140;
      const startLine = useMethodSlice
        ? anchorMethod!.startLine
        : stepNode.startLine;
      const endLine = useMethodSlice ? anchorMethod!.endLine : stepNode.endLine;
      const codeSnippet = useMethodSlice
        ? anchorMethod!.codeSnippet
        : stepNode.codeSnippet;

      const allNodeDecisions = stepNode.decisions ?? [];
      const stepDecisions = useMethodSlice
        ? allNodeDecisions.filter((d) => d.line >= startLine && d.line <= endLine)
        : allNodeDecisions;

      const stepExtMap = new Map<string, ExternalDependencyBadgeInfo>();
      for (const b of externalBadgesByNode.get(stepNode.id) ?? []) {
        stepExtMap.set(b.kind, b);
      }
      for (const collab of collaboratorNodes) {
        for (const b of externalBadgesByNode.get(collab.id) ?? []) {
          stepExtMap.set(b.kind, b);
        }
      }
      const stepExternals = Array.from(stepExtMap.values());

      const stepImprovements = Array.from(
        new Set([
          ...stepNode.improvementIds,
          ...collaboratorNodes.flatMap((c) => c.improvementIds)
        ])
      );

      const bypassTargetTitles = scenarioEdges
        .filter((e) => e.source === stepNode.id && e.kind === "layer_bypass")
        .map((e) => nodeById.get(e.target))
        .filter((n): n is ArchNode => n !== undefined)
        .map((n) => getCleanNodeTitle(n));

      const addedCalleeTitles = scenarioEdges
        .filter(
          (e) =>
            e.source === stepNode.id &&
            e.kind !== "layer_bypass" &&
            e.diffStatus === "added"
        )
        .map((e) => nodeById.get(e.target))
        .filter((n): n is ArchNode => n !== undefined)
        .map((n) => getCleanNodeTitle(n));

      const changedDecisionsCount = stepDecisions.filter(
        (d) => d.diffStatus !== "unchanged"
      ).length;

      const stepDiffChange = buildStepBehavioralChange({
        node: stepNode,
        bypassTargetTitles,
        addedCalleeTitles,
        changedDecisionsCount,
        t
      });

      return {
        id: `${scenarioId}:step:${idx + 1}`,
        order: idx + 1,
        title: getCleanNodeTitle(stepNode),
        role: stepNode.role ?? t("fallback.workflowStep"),
        story: buildStepStory({
          node: stepNode,
          stepIndex: idx,
          totalSteps: finalStepNodes.length,
          decisions: stepDecisions,
          externalDeps: externalBadgesByNode.get(stepNode.id) ?? [],
          hasBypassOut: bypassTargetTitles.length > 0,
          codeNames,
          t
        }),
        diffStatus: stepNode.diffStatus,
        behavioralChange: stepDiffChange,
        diffSummary: stepDiffChange,
        changeRationale: stepNode.changeRationale,
        changeRationaleSource: stepNode.changeRationaleSource,
        nodeId: stepNode.id,
        collaboratorNodeIds: collaboratorIds,
        methodId: anchorMethod?.id,
        filePath: stepNode.filePath,
        startLine,
        endLine,
        decisions: stepDecisions,
        contracts: buildContractsForStep(stepNode, collaboratorNodes),
        externalDependencies: stepExternals,
        improvementIds: stepImprovements,
        codeSnippet,
        diffHunk: anchorMethod?.diffHunk ?? stepNode.diffHunk
      };
    });

    const scenarioExtMap = new Map<string, ExternalDependencyBadgeInfo>();
    for (const st of steps) {
      for (const b of st.externalDependencies) {
        scenarioExtMap.set(b.kind, b);
      }
    }
    const scenarioExternals = Array.from(scenarioExtMap.values());

    const scenarioImprovementIds = Array.from(
      new Set(steps.flatMap((s) => s.improvementIds))
    );
    const decisionsCount = steps.reduce((sum, s) => sum + s.decisions.length, 0);
    const changedStepsCount = steps.filter(
      (s) => s.diffStatus !== "unchanged"
    ).length;

    const scenarioDiffStatus: DiffStatus =
      steps[0]?.diffStatus === "added" || steps.every((s) => s.diffStatus === "added")
        ? "added"
        : changedStepsCount > 0 || scenarioEdges.some((e) => e.diffStatus !== "unchanged")
          ? "modified"
          : "unchanged";

    const title = keepProductNames(buildScenarioTitle({
      repoName,
      triggerLabel,
      triggerNode,
      triggerKind,
      focusMethod,
      activeSteps: orderedActiveNodes,
      externalDeps: scenarioExternals,
      t
    }), [repoName, ...(options?.productNames ?? [])]);

    const { story, outcome } = buildScenarioStoryAndOutcome({
      triggerKind,
      triggerLabel,
      steps,
      orderedNodes: orderedActiveNodes,
      externalDeps: scenarioExternals,
      decisionsCount,
      t
    });

    const behavioralDiffSummary = buildScenarioBehavioralDiffSummary(
      steps,
      scenarioEdges,
      nodeById,
      t
    );

    const rationaleSourcePriority = {
      pr: 0,
      commit: 1,
      agent: 2,
      inferred: 3
    } as const;
    const bestRationaleStep = [...steps]
      .filter((s) => Boolean(s.changeRationale))
      .sort(
        (a, b) =>
          (rationaleSourcePriority[a.changeRationaleSource ?? "inferred"] ?? 3) -
          (rationaleSourcePriority[b.changeRationaleSource ?? "inferred"] ?? 3)
      )[0];

    const allCoveredNodeIds = new Set<string>();
    for (const st of steps) {
      allCoveredNodeIds.add(st.nodeId);
      for (const cid of st.collaboratorNodeIds) {
        allCoveredNodeIds.add(cid);
      }
    }

    accepted.push({
      seed,
      activeNodeIds: candActiveIds,
      allCoveredNodeIds,
      priority: seed.priority,
      scenario: {
        id: scenarioId,
        rank: 0,
        title,
        triggerKind,
        triggerLabel,
        entrypointId: seed.entrypointId,
        ...(inferred ? { inferred: true } : {}),
        story,
        outcome,
        diffStatus: scenarioDiffStatus,
        behavioralDiffSummary,
        diffSummary: behavioralDiffSummary,
        changeRationale: bestRationaleStep?.changeRationale,
        changeRationaleSource: bestRationaleStep?.changeRationaleSource,
        steps,
        externalDependencies: scenarioExternals,
        improvementIds: scenarioImprovementIds,
        decisionsCount,
        changedStepsCount
      }
    });
  }

  // 3. Group method-scoped & near-duplicate flows as explicit Variants (NEVER delete!)
  const nodePrimaryByTriggerId = new Map<string, BuiltCandidate>();
  for (const cand of accepted) {
    if (!cand.seed.focusMethod && !nodePrimaryByTriggerId.has(cand.seed.triggerNode.id)) {
      nodePrimaryByTriggerId.set(cand.seed.triggerNode.id, cand);
    }
  }

  for (const cand of accepted) {
    if (cand.seed.focusMethod) {
      const parent = nodePrimaryByTriggerId.get(cand.seed.triggerNode.id);
      if (parent && parent.scenario.id !== cand.scenario.id) {
        cand.scenario.parentFlowId = parent.scenario.id;
        cand.scenario.variantLabel = humanizeMethodAction(cand.seed.focusMethod.name, t);
        parent.scenario.variantIds = parent.scenario.variantIds ?? [];
        if (!parent.scenario.variantIds.includes(cand.scenario.id)) {
          parent.scenario.variantIds.push(cand.scenario.id);
        }
      }
    }
  }

  // Group near-identical sibling node-level flows (>= 0.85 Jaccard overlap, same triggerKind) as variants too
  const primaryCands = accepted.filter((c) => !c.scenario.parentFlowId);
  for (let i = 0; i < primaryCands.length; i += 1) {
    const cand = primaryCands[i];
    if (
      cand.scenario.parentFlowId ||
      (cand.scenario.variantIds?.length ?? 0) > 0
    ) {
      continue;
    }
    for (let j = 0; j < i; j += 1) {
      const earlier = primaryCands[j];
      if (
        earlier.scenario.parentFlowId ||
        earlier.scenario.triggerKind !== cand.scenario.triggerKind
      ) {
        continue;
      }
      let overlap = 0;
      for (const nid of cand.activeNodeIds) {
        if (earlier.activeNodeIds.has(nid)) overlap += 1;
      }
      const unionSize =
        cand.activeNodeIds.size + earlier.activeNodeIds.size - overlap;
      const jaccard = unionSize > 0 ? overlap / unionSize : 0;
      if (jaccard >= 0.85 && cand.activeNodeIds.size > 1) {
        cand.scenario.parentFlowId = earlier.scenario.id;
        cand.scenario.variantLabel = getCleanNodeTitle(cand.seed.triggerNode);
        earlier.scenario.variantIds = earlier.scenario.variantIds ?? [];
        if (!earlier.scenario.variantIds.includes(cand.scenario.id)) {
          earlier.scenario.variantIds.push(cand.scenario.id);
        }
        break;
      }
    }
  }

  // 4. Link connected flows into End-to-End Journeys (`step.continuesInto`, `flow.continuesInto`, `flow.calledFrom`)
  const candById = new Map(accepted.map((c) => [c.scenario.id, c]));
  const primaryByTriggerNode = new Map<string, BuiltCandidate>();
  for (const cand of accepted) {
    if (!cand.scenario.parentFlowId) {
      primaryByTriggerNode.set(cand.seed.triggerNode.id, cand);
    }
  }

  for (const cand of accepted) {
    const srcFlow = cand.scenario;
    const srcEffectivePrimaryId = srcFlow.parentFlowId ?? srcFlow.id;
    const srcTriggerLayerRank = LAYER_CHRONOLOGY[cand.seed.triggerNode.layer];
    const flowContinues = new Set<string>();

    for (let stepIdx = 0; stepIdx < srcFlow.steps.length; stepIdx += 1) {
      const step = srcFlow.steps[stepIdx];
      const stepContinues = new Set<string>();
      const stepOwnedNodeIds = [step.nodeId, ...step.collaboratorNodeIds];

      // Case A: an intermediate step inside this flow IS itself another primary flow's trigger (e.g. Controller -> Orchestrator)
      if (stepIdx > 0) {
        const directTargetFlow = primaryByTriggerNode.get(step.nodeId);
        if (
          directTargetFlow &&
          directTargetFlow.scenario.id !== srcEffectivePrimaryId
        ) {
          const dstLayerRank =
            LAYER_CHRONOLOGY[directTargetFlow.seed.triggerNode.layer];
          if (srcTriggerLayerRank <= dstLayerRank) {
            stepContinues.add(directTargetFlow.scenario.id);
          }
        }
      }

      // Case B: outbound call/route/inject edge from this step (or its folded collaborators, e.g. api.ts -> http-server.ts)
      // targets another primary flow's entrypoint
      for (const ownerNid of stepOwnedNodeIds) {
        for (const outEdge of activeOutEdges.get(ownerNid) ?? []) {
          if (outEdge.kind === "imports") {
            continue;
          }
          const targetNode = nodeById.get(outEdge.target);
          if (!targetNode) continue;

          const candidateTargets =
            targetNode.kind === "interface"
              ? implsByInterface.get(targetNode.id) ?? []
              : [targetNode];

          for (const concreteDst of candidateTargets) {
            const dstPrimary = primaryByTriggerNode.get(concreteDst.id);
            if (
              !dstPrimary ||
              dstPrimary.scenario.id === srcEffectivePrimaryId
            ) {
              continue;
            }
            // If concreteDst is already a later step inside this same flow, let that step or direct caller record it once
            const dstLayerRank =
              LAYER_CHRONOLOGY[dstPrimary.seed.triggerNode.layer];
            if (
              srcTriggerLayerRank <= dstLayerRank ||
              outEdge.id.startsWith(HTTP_REQUEST_EDGE_PREFIX)
            ) {
              stepContinues.add(dstPrimary.scenario.id);
            }
          }
        }
      }

      if (stepContinues.size > 0) {
        step.continuesInto = Array.from(stepContinues);
        for (const dstId of stepContinues) {
          flowContinues.add(dstId);
          const dstCand = candById.get(dstId);
          if (dstCand && !srcFlow.parentFlowId) {
            dstCand.scenario.calledFrom = dstCand.scenario.calledFrom ?? [];
            if (!dstCand.scenario.calledFrom.includes(srcFlow.id)) {
              dstCand.scenario.calledFrom.push(srcFlow.id);
            }
          }
        }
      }
    }

    if (flowContinues.size > 0) {
      srcFlow.continuesInto = Array.from(flowContinues);
    }

    const contained = Array.from(
      new Set([...(srcFlow.variantIds ?? []), ...flowContinues])
    ).filter((id) => id !== srcFlow.id && id !== srcFlow.parentFlowId);
    if (contained.length > 0) {
      srcFlow.subFlowIds = contained;
    }
  }

  // Compute transitive reachedModuleCount, topological journey depth, and journeyRootId
  const computeTransitiveReach = (
    flowId: string,
    seen = new Set<string>()
  ): Set<string> => {
    const out = new Set<string>();
    if (seen.has(flowId)) return out;
    seen.add(flowId);
    const cand = candById.get(flowId);
    if (!cand) return out;
    for (const nid of cand.allCoveredNodeIds) {
      const n = nodeById.get(nid);
      if (
        n &&
        n.kind !== "external" &&
        n.kind !== "interface" &&
        n.diffStatus !== "removed" &&
        !isPureContractOrFixtureModule(n)
      ) {
        out.add(nid);
      }
    }
    for (const vid of cand.scenario.variantIds ?? []) {
      for (const nid of computeTransitiveReach(vid, seen)) {
        out.add(nid);
      }
    }
    for (const nextId of cand.scenario.continuesInto ?? []) {
      for (const nid of computeTransitiveReach(nextId, seen)) {
        out.add(nid);
      }
    }
    return out;
  };

  for (const cand of accepted) {
    cand.scenario.reachedModuleCount = computeTransitiveReach(
      cand.scenario.id
    ).size;
  }

  const journeyDepthById = new Map<string, number>();
  const resolveDepth = (flowId: string, stack = new Set<string>()): number => {
    if (journeyDepthById.has(flowId)) {
      return journeyDepthById.get(flowId)!;
    }
    if (stack.has(flowId)) return 0;
    stack.add(flowId);
    const cand = candById.get(flowId);
    if (!cand) return 0;
    const effectiveId = cand.scenario.parentFlowId ?? flowId;
    if (effectiveId !== flowId) {
      const d = resolveDepth(effectiveId, stack);
      journeyDepthById.set(flowId, d);
      return d;
    }
    const callers = cand.scenario.calledFrom ?? [];
    if (callers.length === 0) {
      journeyDepthById.set(flowId, 0);
      return 0;
    }
    let minCallerDepth = Infinity;
    for (const callerId of callers) {
      minCallerDepth = Math.min(minCallerDepth, resolveDepth(callerId, stack));
    }
    const depth = Number.isFinite(minCallerDepth) ? minCallerDepth + 1 : 0;
    journeyDepthById.set(flowId, depth);
    return depth;
  };

  const resolveJourneyRoot = (
    flowId: string,
    stack = new Set<string>()
  ): string => {
    if (stack.has(flowId)) return flowId;
    stack.add(flowId);
    const cand = candById.get(flowId);
    if (!cand) return flowId;
    if (cand.scenario.parentFlowId) {
      return resolveJourneyRoot(cand.scenario.parentFlowId, stack);
    }
    const callers = cand.scenario.calledFrom ?? [];
    if (callers.length === 0) {
      return flowId;
    }
    const bestCaller = [...callers].sort(
      (a, b) =>
        (candById.get(b)?.scenario.reachedModuleCount ?? 0) -
        (candById.get(a)?.scenario.reachedModuleCount ?? 0)
    )[0];
    return bestCaller ? resolveJourneyRoot(bestCaller, stack) : flowId;
  };

  for (const cand of accepted) {
    resolveDepth(cand.scenario.id);
    cand.scenario.journeyRootId = resolveJourneyRoot(cand.scenario.id);
  }

  // Fold UI / App Bootstrap Roots (e.g. `src/ui/main.tsx` mounting `<App />`) into the entry step of the flow they boot!
  for (const bootNode of nonTrivialCodeNodes) {
    if (!bootNode.isBootstrapRoot) continue;
    for (const outEdge of activeOutEdges.get(bootNode.id) ?? []) {
      const mountedFlow = primaryByTriggerNode.get(outEdge.target);
      if (mountedFlow && mountedFlow.scenario.steps[0]) {
        const entryStep = mountedFlow.scenario.steps[0];
        if (
          entryStep.nodeId !== bootNode.id &&
          !entryStep.collaboratorNodeIds.includes(bootNode.id)
        ) {
          entryStep.collaboratorNodeIds.unshift(bootNode.id);
        }
        mountedFlow.allCoveredNodeIds.add(bootNode.id);
      }
    }
  }

  // Expand coverage transitively across `imports`/`calls` from each step's collaborators, recording on the owning step!
  for (const cand of accepted) {
    for (const step of cand.scenario.steps) {
      let stepExpanded = true;
      const stepNodes = new Set<string>([
        step.nodeId,
        ...step.collaboratorNodeIds
      ]);
      while (stepExpanded) {
        stepExpanded = false;
        for (const ownerId of Array.from(stepNodes)) {
          for (const outEdge of activeOutEdges.get(ownerId) ?? []) {
            const dst = nodeById.get(outEdge.target);
            if (
              dst &&
              dst.diffStatus !== "removed" &&
              dst.kind !== "external" &&
              dst.kind !== "interface" &&
              !dst.isBarrel &&
              !dst.triggerKind &&
              !isPureContractOrFixtureModule(dst) &&
              !stepNodes.has(dst.id) &&
              !cand.activeNodeIds.has(dst.id)
            ) {
              stepNodes.add(dst.id);
              step.collaboratorNodeIds.push(dst.id);
              cand.allCoveredNodeIds.add(dst.id);
              stepExpanded = true;
            }
          }
        }
      }
    }
  }

  // 5. Compute Provable Module Coverage (`FlowCoverageSummary`) with structural dead-code evidence
  const globallyCoveredSet = new Set<string>();
  for (const cand of accepted) {
    for (const nid of cand.allCoveredNodeIds) {
      globallyCoveredSet.add(nid);
    }
  }

  const activeInboundFromMap = new Map<string, string[]>();
  for (const e of edges) {
    if (
      e.diffStatus === "removed" ||
      e.kind === "implements" ||
      e.kind === "external_io" ||
      e.source === e.target
    ) {
      continue;
    }
    const src = nodeById.get(e.source);
    if (!src || src.diffStatus === "removed" || src.isBarrel) continue;
    const list = activeInboundFromMap.get(e.target) ?? [];
    if (!list.includes(src.name)) {
      list.push(src.name);
    }
    activeInboundFromMap.set(e.target, list);
  }

  const coveredModuleIds: string[] = [];
  const unreachedModules: UnreachedModuleItem[] = [];

  for (const mod of nonTrivialCodeNodes) {
    if (globallyCoveredSet.has(mod.id)) {
      coveredModuleIds.push(mod.id);
    } else {
      const inboundCallers = activeInboundFromMap.get(mod.id) ?? [];
      const hasAnyEdge =
        inboundCallers.length > 0 ||
        (activeOutEdges.get(mod.id)?.length ?? 0) > 0;
      const reason: UnreachedModuleItem["reason"] =
        mod.layer === "shared"
          ? "utility_or_config"
          : hasAnyEdge
            ? "unwired_component"
            : "isolated_module";
      const evidence =
        inboundCallers.length === 0
          ? t("fallback.journeys.unreached.noCallers")
          : t("fallback.journeys.unreached.referencedOnly", { callers: inboundCallers.slice(0, 2).join(", ") });

      unreachedModules.push({
        nodeId: mod.id,
        name: mod.name,
        displayName: getCleanNodeTitle(mod),
        filePath: mod.filePath,
        layer: mod.layer,
        kind: mod.kind,
        diffStatus: mod.diffStatus,
        reason,
        evidence
      });
    }
  }

  // 6. Default Ordering = How the System Works (Journey Roots first by reach & trigger priority,
  //    variants grouped right beneath their parent, downstream flows in topological journey depth; NEVER re-sorted by diff!)
  const orderedPrimaries = accepted
    .filter((c) => !c.scenario.parentFlowId)
    .sort((a, b) => {
      const infA = a.scenario.inferred ? 1 : 0;
      const infB = b.scenario.inferred ? 1 : 0;
      if (infA !== infB) return infA - infB;

      const depthA = journeyDepthById.get(a.scenario.id) ?? 0;
      const depthB = journeyDepthById.get(b.scenario.id) ?? 0;
      if (depthA !== depthB) return depthA - depthB;

      const reachA = a.scenario.reachedModuleCount ?? 0;
      const reachB = b.scenario.reachedModuleCount ?? 0;
      if (reachA !== reachB) return reachB - reachA;

      if (a.priority !== b.priority) return a.priority - b.priority;
      return b.scenario.steps.length - a.scenario.steps.length;
    });

  const finalScenarios: FlowScenario[] = [];
  const emittedIds = new Set<string>();

  for (const primary of orderedPrimaries) {
    if (emittedIds.has(primary.scenario.id)) continue;
    emittedIds.add(primary.scenario.id);
    finalScenarios.push(primary.scenario);

    for (const varId of primary.scenario.variantIds ?? []) {
      const varCand = candById.get(varId);
      if (varCand && !emittedIds.has(varCand.scenario.id)) {
        emittedIds.add(varCand.scenario.id);
        finalScenarios.push(varCand.scenario);
      }
    }
  }

  // Safety net: ensure zero accepted flows can ever be omitted even if parentFlowId had a cycle
  for (const cand of accepted) {
    if (!emittedIds.has(cand.scenario.id)) {
      emittedIds.add(cand.scenario.id);
      finalScenarios.push(cand.scenario);
    }
  }

  const rankedScenarios = finalScenarios.map((sc, idx) => ({
    ...sc,
    rank: idx + 1
  }));

  return {
    scenarios: rankedScenarios,
    flowCoverage: {
      totalNonTrivialModules: nonTrivialCodeNodes.length,
      coveredModuleIds,
      coveredCount: coveredModuleIds.length,
      unreachedModules,
      detectedEntrypointCount,
      synthesizedFlowCount: rankedScenarios.length
    }
  };
}

/** The calls into each part, indexed once per list of edges. */
const incomingByEdges = new WeakMap<readonly ArchEdge[], Map<string, ArchEdge[]>>();

function callsInto(edges: readonly ArchEdge[], nodeId: string): readonly ArchEdge[] {
  let index = incomingByEdges.get(edges);
  if (!index) {
    index = new Map();
    for (const e of edges) {
      const list = index.get(e.target) ?? [];
      list.push(e);
      index.set(e.target, list);
    }
    incomingByEdges.set(edges, index);
  }
  return index.get(nodeId) ?? [];
}

/** A step already taken in a journey: its code, and the method it runs when known. */
export interface JourneyStepSoFar {
  node: ArchNode;
  method?: string;
}

/**
 * The method a journey step runs, from the real calls into it, on current calls only (a call the
 * change removes is never one). In order: the call from the method the step just before runs (where
 * the journey really is a path); the call from the method of the nearest step before that; any call
 * from a step of this journey; any call into the step from outside it (`edges` holds every call into
 * the step, not only the journey's). Only when none of them names one of
 * its methods is the step's method guessed from the names alone. The journey's numbered path checks
 * each pair of steps on its own, so a call found here never makes two steps a sequence.
 */
export function stepMethodFromCalls(
  stepNode: ArchNode,
  earlier: readonly JourneyStepSoFar[],
  edges: readonly ArchEdge[]
): MemberMethod | undefined {
  const own = (name: string | undefined) => (name ? stepNode.methods.find((m) => m.name === name) : undefined);
  const into = edges.filter((e) => e.target === stepNode.id && e.diffStatus !== "removed");
  const calls = into.flatMap((e) => methodPairsOf(e).map((p) => ({ source: e.source, from: p.from, method: own(p.to) })));
  const real = calls.filter((c) => c.method);
  // From the step just before, then from each step before that, nearest first, by the method it runs.
  for (let k = earlier.length - 1; k >= 0; k -= 1) {
    const step = earlier[k]!;
    if (!step.method) continue;
    const called = real.find((c) => c.source === step.node.id && c.from === step.method);
    if (called) return called.method;
  }
  const journey = new Set(earlier.map((s) => s.node.id));
  return (
    real.find((c) => journey.has(c.source))?.method ??
    real[0]?.method ??
    own(into.find((e) => own(e.targetMethod))?.targetMethod) ??
    stepNode.methods.find((m) => m.diffStatus !== "removed" && isMeaningfulEntryMethod(m.name)) ??
    stepNode.methods[0]
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Code2,
  FileCode2,
  GitFork,
  MessageSquare,
  Network,
  Pin,
  Rocket,
  Send,
  Sparkles,
  Wrench,
  X
} from "lucide-react";
import {
  CATEGORY_LABELS,
  DIFF_BADGES,
  KIND_LABELS,
  LAYER_LABELS,
  resolveTextDir
} from "../i18n";
import { BilingualText } from "./BilingualText";
import {
  getNodeConnections,
  humanizeArchTitle,
  parseTrueDiffLines,
  resolveSnapshotScenarios,
  sanitizePlainTextLabel,
  TRIGGER_KIND_LABELS
} from "../layout";
import type {
  ApplyChangesRequest,
  DeepQuestionRequest,
  FlowLensSnapshot,
  PinnedChangeItem,
  QuestionThreadItem,
  SelectedElement,
  UiLanguage
} from "../types";

interface InspectorDrawerProps {
  snapshot: FlowLensSnapshot;
  selected: SelectedElement;
  language: UiLanguage;
  questions: QuestionThreadItem[];
  submittingPin: boolean;
  applyingAgent: boolean;
  requestedAction?: {
    seq: number;
    tab?: "overview" | "connections" | "ask";
    focusChangeBox?: boolean;
  } | null;
  onClose: () => void;
  onSelectElement: (el: SelectedElement) => void;
  onDrillDownStage: (stageId: string) => void;
  onOpenImprovement: (improvementId: string) => void;
  onAskQuestion: (req: DeepQuestionRequest) => Promise<void>;
  onPinChange: (
    item: Omit<PinnedChangeItem, "id" | "createdAt">
  ) => Promise<void>;
  onApplyNow: (req: ApplyChangesRequest) => Promise<void>;
}

type InspectorTab = "overview" | "connections" | "ask";

const SUGGESTED_QUESTIONS = [
  "What breaks if this changes?",
  "How are errors and edge cases handled here?",
  "מה הזרימה המדויקת שעוברת דרך הרכיב הזה?",
  "איך כדאי לשפר את ההפרדה בין שכבות כאן?"
];

const QUICK_CHANGE_CHIPS = [
  "Add focused scenario tests",
  "Decouple behind domain interface",
  "Add timeout & error handling",
  "הוסף טיפול בשגיאות ובדיקות יחידה"
];

function renderUnifiedDiff(diffHunk: string, fallbackStartLine = 1) {
  const parsed = parseTrueDiffLines(diffHunk, fallbackStartLine);
  return (
    <div className="fl-diff-viewer" dir="ltr">
      {parsed.map((row, index) => {
        const lineClass =
          row.kind === "hunk" || row.kind === "meta"
            ? "is-hunk"
            : row.kind === "add"
              ? "is-add"
              : row.kind === "del"
                ? "is-del"
                : "is-ctx";
        const lineNo = row.newLine ?? row.oldLine ?? "";
        return (
          <div key={index} className={`fl-diff-line ${lineClass}`}>
            <span className="fl-diff-gutter">{lineNo}</span>
            <code>{row.rawLine || " "}</code>
          </div>
        );
      })}
    </div>
  );
}

export function InspectorDrawer({
  snapshot,
  selected,
  language,
  questions,
  submittingPin,
  applyingAgent,
  requestedAction,
  onClose,
  onSelectElement,
  onDrillDownStage,
  onOpenImprovement,
  onAskQuestion,
  onPinChange,
  onApplyNow
}: InspectorDrawerProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>("overview");
  const [showCode, setShowCode] = useState(false);
  const [questionText, setQuestionText] = useState("");
  const [changeInstruction, setChangeInstruction] = useState("");
  const [pinFeedback, setPinFeedback] = useState<string | null>(null);
  const changeTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!requestedAction) return;
    if (requestedAction.tab) {
      setActiveTab(requestedAction.tab);
    }
    if (requestedAction.focusChangeBox) {
      window.setTimeout(() => changeTextareaRef.current?.focus(), 20);
    }
  }, [requestedAction]);

  const resolvedContext = useMemo(() => {
    if (selected.kind === "scenario") {
      const scenarios = resolveSnapshotScenarios(snapshot);
      const scenario = scenarios.find((s) => s.id === selected.id);
      if (!scenario) {
        return null;
      }
      const nodeIds = new Set(
        scenario.steps.flatMap((st) => [st.nodeId, ...st.collaboratorNodeIds])
      );
      const stageNodes = snapshot.nodes.filter((n) => nodeIds.has(n.id));
      const improvements = snapshot.improvements.filter((imp) =>
        scenario.improvementIds.includes(imp.id)
      );
      return {
        elementType: "stage" as const,
        elementId: scenario.id,
        title: sanitizePlainTextLabel(scenario.title),
        subtitle: `${TRIGGER_KIND_LABELS[scenario.triggerKind]} · ${scenario.steps.length} steps`,
        diffStatus: scenario.diffStatus,
        filePath: scenario.steps[0]?.filePath,
        line: scenario.steps[0]?.startLine,
        summary: `${scenario.story} ${scenario.outcome}`.trim(),
        diffSummary: scenario.behavioralDiffSummary,
        diffHunk: scenario.steps.find((s) => Boolean(s.diffHunk))?.diffHunk,
        codeSnippet: scenario.steps[0]?.codeSnippet,
        stage: undefined,
        stageNodes,
        node: undefined,
        method: undefined,
        edge: undefined,
        improvement: undefined,
        improvements
      };
    }

    if (selected.kind === "step") {
      const scenarios = resolveSnapshotScenarios(snapshot);
      const scenario = scenarios.find((s) => s.id === selected.scenarioId);
      const step =
        scenario?.steps.find((st) => st.id === selected.stepId) ??
        scenarios
          .flatMap((s) => s.steps)
          .find((st) => st.id === selected.stepId);
      if (!step) {
        return null;
      }
      const primaryNode = snapshot.nodes.find((n) => n.id === step.nodeId);
      const primaryMethod = primaryNode?.methods.find(
        (m) => m.id === step.methodId
      );
      const improvements = snapshot.improvements.filter(
        (imp) =>
          step.improvementIds.includes(imp.id) ||
          (primaryNode ? imp.affectedNodeIds.includes(primaryNode.id) : false)
      );
      const stepCollabNodes = snapshot.nodes.filter((n) =>
        step.collaboratorNodeIds.includes(n.id)
      );
      return {
        elementType: step.methodId ? ("method" as const) : ("node" as const),
        elementId: step.methodId || step.nodeId || step.id,
        title: `Step ${String(step.order).padStart(2, "0")} · ${sanitizePlainTextLabel(step.title)}`,
        subtitle: `${step.role} · ${step.filePath}`,
        diffStatus: step.diffStatus,
        filePath: step.filePath,
        line: step.startLine,
        summary: step.story,
        diffSummary: step.behavioralChange,
        diffHunk: step.diffHunk ?? primaryNode?.diffHunk,
        codeSnippet: step.codeSnippet ?? primaryNode?.codeSnippet,
        stage: undefined,
        stageNodes: stepCollabNodes,
        node: primaryNode,
        method: primaryMethod,
        edge: undefined,
        improvement: undefined,
        improvements
      };
    }
    if (selected.kind === "stage") {
      const stage = snapshot.mainFlow.stages.find((s) => s.id === selected.id);
      if (!stage) {
        return null;
      }
      const stageNodes = snapshot.nodes.filter(
        (n) => stage.nodeIds.includes(n.id) || n.stageId === stage.id
      );
      const improvements = snapshot.improvements.filter(
        (imp) =>
          stage.improvementIds.includes(imp.id) ||
          imp.affectedStageIds.includes(stage.id)
      );
      return {
        elementType: "stage" as const,
        elementId: stage.id,
        title: stage.title,
        subtitle: `Stage ${String(stage.order).padStart(2, "0")} · ${
          LAYER_LABELS[stage.layer]?.en ?? stage.layer
        }`,
        diffStatus:
          stage.diffCounts.added > 0
            ? ("added" as const)
            : stage.diffCounts.modified > 0
              ? ("modified" as const)
              : stage.diffCounts.removed > 0
                ? ("removed" as const)
                : ("unchanged" as const),
        filePath: stage.primaryFiles[0],
        line: undefined,
        summary: stage.description || stage.subtitle,
        diffSummary: undefined,
        diffHunk: undefined,
        codeSnippet: undefined,
        stage,
        stageNodes,
        node: undefined,
        method: undefined,
        edge: undefined,
        improvement: undefined,
        improvements
      };
    }

    if (selected.kind === "subflow") {
      const sf = (snapshot.mainFlow.subFlows ?? []).find(
        (s) => s.id === selected.id
      );
      if (!sf) {
        return null;
      }
      const parentStage = snapshot.mainFlow.stages.find(
        (st) => st.id === sf.stageId
      );
      const sfNodes = snapshot.nodes.filter((n) => sf.nodeIds.includes(n.id));
      const improvements = snapshot.improvements.filter((imp) =>
        sf.improvementIds.includes(imp.id)
      );
      return {
        elementType: "stage" as const,
        elementId: sf.stageId || sf.id,
        title: sf.title,
        subtitle: `Sub-Flow · ${sf.role}`,
        diffStatus:
          sf.diffCounts.added > 0
            ? ("added" as const)
            : sf.diffCounts.modified > 0
              ? ("modified" as const)
              : sf.diffCounts.removed > 0
                ? ("removed" as const)
                : ("unchanged" as const),
        filePath: sfNodes[0]?.filePath,
        line: undefined,
        summary: sf.description,
        diffSummary: undefined,
        diffHunk: undefined,
        codeSnippet: undefined,
        stage: parentStage,
        stageNodes: sfNodes,
        node: undefined,
        method: undefined,
        edge: undefined,
        improvement: undefined,
        improvements
      };
    }

    if (selected.kind === "node") {
      const node = snapshot.nodes.find((n) => n.id === selected.id);
      if (!node) {
        return null;
      }
      const improvements = snapshot.improvements.filter(
        (imp) =>
          node.improvementIds.includes(imp.id) ||
          imp.affectedNodeIds.includes(node.id)
      );
      return {
        elementType: "node" as const,
        elementId: node.id,
        title: humanizeArchTitle(node),
        subtitle:
          node.role ||
          `${KIND_LABELS[node.kind] ?? node.kind} · ${
            LAYER_LABELS[node.layer]?.en ?? node.layer
          }`,
        diffStatus: node.diffStatus,
        filePath: node.filePath,
        line: node.startLine,
        summary: node.summary,
        diffSummary: node.diffSummary,
        diffHunk: node.diffHunk,
        codeSnippet: node.codeSnippet,
        stage: undefined,
        stageNodes: [],
        node,
        method: undefined,
        edge: undefined,
        improvement: undefined,
        improvements
      };
    }

    if (selected.kind === "method") {
      const node = snapshot.nodes.find((n) => n.id === selected.nodeId);
      const method = node?.methods.find((m) => m.id === selected.methodId);
      if (!node || !method) {
        return null;
      }
      const improvements = snapshot.improvements.filter(
        (imp) =>
          node.improvementIds.includes(imp.id) ||
          imp.affectedNodeIds.includes(node.id)
      );
      return {
        elementType: "method" as const,
        elementId: method.id,
        title: `${node.name}.${method.name}()`,
        subtitle: method.signature,
        diffStatus: method.diffStatus,
        filePath: node.filePath,
        line: method.startLine,
        summary:
          method.summary ||
          `Method inside ${node.name} (lines ${method.startLine}–${method.endLine}).`,
        diffSummary: node.diffSummary,
        diffHunk: method.diffHunk || node.diffHunk,
        codeSnippet: method.codeSnippet || node.codeSnippet,
        stage: undefined,
        stageNodes: [],
        node,
        method,
        edge: undefined,
        improvement: undefined,
        improvements
      };
    }

    if (selected.kind === "edge") {
      const mfEdge = snapshot.mainFlow.edges.find((e) => e.id === selected.id);
      if (mfEdge) {
        return {
          elementType: "edge" as const,
          elementId: mfEdge.id,
          title: mfEdge.label || selected.label || "Stage Transition",
          subtitle: `${mfEdge.sourceStageId} → ${mfEdge.targetStageId}`,
          diffStatus: mfEdge.diffStatus,
          filePath: undefined,
          line: undefined,
          summary:
            selected.summary ||
            `Main flow transition connecting ${mfEdge.sourceStageId} to ${mfEdge.targetStageId}.`,
          diffSummary: undefined,
          diffHunk: undefined,
          codeSnippet: undefined,
          stage: undefined,
          stageNodes: [],
          node: undefined,
          method: undefined,
          edge: undefined,
          improvement: undefined,
          improvements: []
        };
      }

      const sfEdge = (snapshot.mainFlow.subFlowEdges ?? []).find(
        (e) => e.id === selected.id
      );
      if (sfEdge) {
        return {
          elementType: "edge" as const,
          elementId: sfEdge.id,
          title: sfEdge.label || selected.label || "Sub-Flow Transition",
          subtitle: `${sfEdge.sourceSubFlowId} → ${sfEdge.targetSubFlowId}`,
          diffStatus: sfEdge.diffStatus,
          filePath: undefined,
          line: undefined,
          summary:
            selected.summary ||
            `Sub-flow handoff connecting ${sfEdge.sourceSubFlowId} to ${sfEdge.targetSubFlowId}.`,
          diffSummary: undefined,
          diffHunk: undefined,
          codeSnippet: undefined,
          stage: undefined,
          stageNodes: [],
          node: undefined,
          method: undefined,
          edge: undefined,
          improvement: undefined,
          improvements: []
        };
      }

      const edge = snapshot.edges.find((e) => e.id === selected.id);
      if (edge) {
        const sourceNode = snapshot.nodes.find((n) => n.id === edge.source);
        const targetNode = snapshot.nodes.find((n) => n.id === edge.target);
        return {
          elementType: "edge" as const,
          elementId: edge.id,
          title: `${
            sourceNode ? humanizeArchTitle(sourceNode) : edge.source
          } → ${targetNode ? humanizeArchTitle(targetNode) : edge.target}`,
          subtitle: `${edge.kind.toUpperCase()}${
            edge.viaInterface ? ` · via ${edge.viaInterface}` : ""
          }`,
          diffStatus: edge.diffStatus,
          filePath: sourceNode?.filePath,
          line: sourceNode?.startLine,
          summary: edge.viaInterface
            ? `Dependency-injected call resolved across ${edge.viaInterface} to ${
                targetNode?.name ?? edge.target
              }.`
            : `Direct ${edge.kind} dependency from ${
                sourceNode?.name ?? edge.source
              } to ${targetNode?.name ?? edge.target}.`,
          diffSummary: undefined,
          diffHunk: sourceNode?.diffHunk,
          codeSnippet: undefined,
          stage: undefined,
          stageNodes: [],
          node: sourceNode,
          method: undefined,
          edge,
          improvement: undefined,
          improvements: []
        };
      }

      // Graceful fallback for synthesized spine/step/subflow edges at any rung
      return {
        elementType: "edge" as const,
        elementId: selected.id,
        title: selected.label || "Causal Flow Transition",
        subtitle: selected.isMainFlow ? "Macro Spine Link" : "Execution Handoff",
        diffStatus: selected.diffStatus ?? ("unchanged" as const),
        filePath: undefined,
        line: undefined,
        summary:
          selected.summary ||
          selected.label ||
          "Causal execution handoff between connected flow elements.",
        diffSummary: undefined,
        diffHunk: undefined,
        codeSnippet: undefined,
        stage: undefined,
        stageNodes: [],
        node: undefined,
        method: undefined,
        edge: undefined,
        improvement: undefined,
        improvements: []
      };
    }

    const improvement = snapshot.improvements.find((i) => i.id === selected.id);
    if (!improvement) {
      return null;
    }
    return {
      elementType: "improvement" as const,
      elementId: improvement.id,
      title: improvement.title,
      subtitle: `${CATEGORY_LABELS[improvement.category]?.en ?? improvement.category} · ${improvement.severity.toUpperCase()}`,
      diffStatus: "modified" as const,
      filePath: improvement.affectedFiles[0],
      line: undefined,
      summary: improvement.whatToChange,
      diffSummary: improvement.whyItMatters,
      diffHunk: undefined,
      codeSnippet: undefined,
      stage: undefined,
      stageNodes: [],
      node: undefined,
      method: undefined,
      edge: undefined,
      improvement,
      improvements: [improvement]
    };
  }, [selected, snapshot]);

  if (!resolvedContext) {
    return null;
  }

  const nodeConnections = resolvedContext.node
    ? getNodeConnections(
        resolvedContext.node.id,
        snapshot.nodes,
        snapshot.edges
      )
    : null;

  const scopedQuestions = questions.filter(
    (q) =>
      q.elementType === resolvedContext.elementType &&
      q.elementId === resolvedContext.elementId
  );

  const submitAsk = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      return;
    }
    setActiveTab("ask");
    setQuestionText("");
    await onAskQuestion({
      question: trimmed,
      elementType: resolvedContext.elementType,
      elementId: resolvedContext.elementId
    });
  };

  const handlePinSubmit = async () => {
    const trimmed = changeInstruction.trim();
    if (!trimmed) {
      return;
    }
    await onPinChange({
      targetType: resolvedContext.elementType,
      targetId: resolvedContext.elementId,
      targetLabel: resolvedContext.title,
      filePath: resolvedContext.filePath,
      line: resolvedContext.line,
      instruction: trimmed
    });
    setChangeInstruction("");
    setPinFeedback("Pinned to queue ✓");
    window.setTimeout(() => setPinFeedback(null), 2200);
  };

  const handleRunNow = async (mode: "pr" | "local") => {
    const trimmed = changeInstruction.trim();
    if (!trimmed) {
      return;
    }
    await onApplyNow({
      mode,
      title: `${mode === "pr" ? "FlowLens" : "Local"}: ${resolvedContext.title}`,
      directInstruction: {
        targetType: resolvedContext.elementType,
        targetId: resolvedContext.elementId,
        targetLabel: resolvedContext.title,
        filePath: resolvedContext.filePath,
        line: resolvedContext.line,
        instruction: trimmed
      }
    });
    setChangeInstruction("");
  };

  const diffBadge = DIFF_BADGES[resolvedContext.diffStatus];

  return (
    <aside className="fl-inspector-drawer" aria-label="Component Inspector">
      <div className="fl-drawer-header">
        <div className="fl-drawer-title-wrap">
          <div className="fl-drawer-eyebrow-row">
            <span className="fl-element-kind-pill">
              {resolvedContext.elementType.toUpperCase()}
            </span>
            {resolvedContext.diffStatus !== "unchanged" && (
              <span
                className={`fl-diff-badge is-${resolvedContext.diffStatus}`}
              >
                {diffBadge.label}
              </span>
            )}
          </div>
          <h2
            className="fl-drawer-title"
            dir={resolveTextDir(resolvedContext.title, language)}
          >
            {resolvedContext.title}
          </h2>
          <p className="fl-drawer-subtitle">{resolvedContext.subtitle}</p>
        </div>

        <button
          type="button"
          className="fl-icon-btn"
          onClick={onClose}
          aria-label="Close inspector"
        >
          <X size={15} />
        </button>
      </div>

      {resolvedContext.improvements.length > 0 && (
        <div className="fl-inspector-violet-callout">
          <div className="fl-violet-callout-left">
            <Sparkles size={14} />
            <div>
              <strong>
                {resolvedContext.improvements.length === 1
                  ? "Proactive Architectural Opportunity"
                  : `${resolvedContext.improvements.length} Architectural Opportunities`}
              </strong>
              <p dir={resolveTextDir(resolvedContext.improvements[0].title)}>
                {resolvedContext.improvements[0].title}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="fl-violet-pill"
            onClick={() =>
              onOpenImprovement(resolvedContext.improvements[0].id)
            }
          >
            <span>Open Card</span>
            <ArrowRight size={11} />
          </button>
        </div>
      )}

      <div className="fl-drawer-tabs">
        <button
          type="button"
          className={`fl-drawer-tab ${
            activeTab === "overview" ? "is-active" : ""
          }`}
          onClick={() => setActiveTab("overview")}
        >
          <Network size={13} />
          <span>Design &amp; Impact</span>
        </button>
        <button
          type="button"
          className={`fl-drawer-tab ${activeTab === "ask" ? "is-active" : ""}`}
          onClick={() => setActiveTab("ask")}
        >
          <MessageSquare size={13} />
          <span>Ask AI</span>
          {scopedQuestions.length > 0 && (
            <span className="fl-tab-badge">{scopedQuestions.length}</span>
          )}
        </button>
        <button
          type="button"
          className={`fl-drawer-tab ${
            activeTab === "connections" ? "is-active" : ""
          }`}
          onClick={() => setActiveTab("connections")}
        >
          <Code2 size={13} />
          <span>Source Details</span>
        </button>
      </div>

      <div className="fl-drawer-content">
        {activeTab === "overview" && (
          <div className="fl-inspector-section-stack">
            <section className="fl-inspector-block">
              <h4>Architectural Responsibility</h4>
              <p
                className="fl-prose"
                dir={resolveTextDir(resolvedContext.summary, language)}
              >
                {resolvedContext.summary || "No summary available."}
              </p>
              {resolvedContext.diffSummary && (
                <div className="fl-diff-summary-box">
                  <span className="fl-mini-label">Behavioral Change Impact</span>
                  <p
                    dir={resolveTextDir(resolvedContext.diffSummary, language)}
                  >
                    {resolvedContext.diffSummary}
                  </p>
                </div>
              )}
            </section>

            {resolvedContext.stageNodes.length > 0 && (
              <section className="fl-inspector-block">
                <div className="fl-section-row-between">
                  <h4>
                    Capabilities in Stage ({resolvedContext.stageNodes.length})
                  </h4>
                  {resolvedContext.stage && (
                    <button
                      type="button"
                      className="fl-link-btn"
                      onClick={() => onDrillDownStage(resolvedContext.stage!.id)}
                    >
                      <span>Zoom into Sub-Flows</span>
                      <ArrowRight size={12} />
                    </button>
                  )}
                </div>
                <div className="fl-chip-grid">
                  {resolvedContext.stageNodes.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className={`fl-jump-chip diff-${n.diffStatus}`}
                      onClick={() => onSelectElement({ kind: "node", id: n.id })}
                    >
                      <span>{humanizeArchTitle(n)}</span>
                      {n.diffStatus !== "unchanged" && (
                        <span className={`fl-dot is-${n.diffStatus}`} />
                      )}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {nodeConnections && (
              <>
                <section className="fl-inspector-block">
                  <h4>
                    Upstream Triggers ({nodeConnections.inboundCallers.length})
                  </h4>
                  {nodeConnections.inboundCallers.length === 0 ? (
                    <p className="fl-muted-note">
                      Entrypoint boundary — receives external or user triggers directly.
                    </p>
                  ) : (
                    <div className="fl-conn-list">
                      {nodeConnections.inboundCallers.map(
                        ({ edge, peerNode, peerName }) => (
                          <button
                            key={edge.id}
                            type="button"
                            className="fl-conn-row"
                            onClick={() =>
                              onSelectElement({ kind: "node", id: edge.source })
                            }
                          >
                            <span className="fl-conn-name">
                              {peerNode ? humanizeArchTitle(peerNode) : peerName}
                            </span>
                            <span className="fl-conn-detail">
                              {edge.label || "Flows into"}
                            </span>
                            <ArrowRight size={12} />
                          </button>
                        )
                      )}
                    </div>
                  )}
                </section>

                <section className="fl-inspector-block">
                  <h4>
                    Downstream Dependencies ({nodeConnections.outboundCalls.length})
                  </h4>
                  {nodeConnections.outboundCalls.length === 0 ? (
                    <p className="fl-muted-note">
                      Terminal boundary — does not delegate further downstream.
                    </p>
                  ) : (
                    <div className="fl-conn-list">
                      {nodeConnections.outboundCalls.map(
                        ({ edge, peerNode, peerName }) => (
                          <button
                            key={edge.id}
                            type="button"
                            className="fl-conn-row"
                            onClick={() =>
                              onSelectElement({ kind: "node", id: edge.target })
                            }
                          >
                            <div className="fl-conn-main">
                              <span className="fl-conn-name">
                                {peerNode ? humanizeArchTitle(peerNode) : peerName}
                              </span>
                            </div>
                            <span className="fl-conn-detail">
                              {edge.label || "Delegates to"}
                            </span>
                          </button>
                        )
                      )}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        )}

        {activeTab === "connections" && (
          <div className="fl-inspector-section-stack">
            {resolvedContext.filePath && (
              <section className="fl-inspector-block">
                <h4>Underlying Source Location</h4>
                <div className="fl-file-path-bar" dir="ltr">
                  <FileCode2 size={12} />
                  <code>
                    {resolvedContext.filePath}
                    {resolvedContext.line ? `:${resolvedContext.line}` : ""}
                  </code>
                </div>
              </section>
            )}

            {resolvedContext.diffHunk && (
              <section className="fl-inspector-block">
                <h4>Unified Git Diff</h4>
                {renderUnifiedDiff(
                  resolvedContext.diffHunk,
                  resolvedContext.line ?? 1
                )}
              </section>
            )}

            {resolvedContext.codeSnippet && (
              <section className="fl-inspector-block">
                <div className="fl-section-row-between">
                  <h4>Source Excerpt</h4>
                  <button
                    type="button"
                    className="fl-link-btn"
                    onClick={() => setShowCode((v) => !v)}
                  >
                    {showCode ? "Collapse" : "Expand Code"}
                  </button>
                </div>
                {showCode && (
                  <pre className="fl-code-viewer" dir="ltr">
                    <code>{resolvedContext.codeSnippet}</code>
                  </pre>
                )}
              </section>
            )}
            {resolvedContext.stage && (
              <section className="fl-inspector-block">
                <h4>Entry Symbols &amp; Files</h4>
                <div className="fl-chip-grid">
                  {resolvedContext.stage.entrySymbols.map((sym) => (
                    <code key={sym} className="fl-mono-pill">
                      {sym}()
                    </code>
                  ))}
                </div>
                <div className="fl-file-list">
                  {resolvedContext.stage.primaryFiles.map((file) => (
                    <div key={file} className="fl-file-item" dir="ltr">
                      <FileCode2 size={12} />
                      <code>{file}</code>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {nodeConnections && (
              <>
                <section className="fl-inspector-block">
                  <h4>
                    Inbound Callers ({nodeConnections.inboundCallers.length})
                  </h4>
                  {nodeConnections.inboundCallers.length === 0 ? (
                    <p className="fl-muted-note">
                      No inbound callers in current snapshot (entry boundary).
                    </p>
                  ) : (
                    <div className="fl-conn-list">
                      {nodeConnections.inboundCallers.map(({ edge, peerName }) => (
                        <button
                          key={edge.id}
                          type="button"
                          className="fl-conn-row"
                          onClick={() =>
                            onSelectElement({ kind: "node", id: edge.source })
                          }
                        >
                          <span className="fl-conn-name">{peerName}</span>
                          <span className="fl-conn-detail">
                            {edge.sourceMethod
                              ? `.${edge.sourceMethod}()`
                              : edge.label || edge.kind}
                          </span>
                          <ArrowRight size={12} />
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                <section className="fl-inspector-block">
                  <h4>
                    Outbound Dependencies ({nodeConnections.outboundCalls.length})
                  </h4>
                  {nodeConnections.outboundCalls.length === 0 ? (
                    <p className="fl-muted-note">
                      No outbound component edges.
                    </p>
                  ) : (
                    <div className="fl-conn-list">
                      {nodeConnections.outboundCalls.map(({ edge, peerName }) => (
                        <button
                          key={edge.id}
                          type="button"
                          className="fl-conn-row"
                          onClick={() =>
                            onSelectElement({ kind: "node", id: edge.target })
                          }
                        >
                          <div className="fl-conn-main">
                            <span className="fl-conn-name">{peerName}</span>
                            {edge.viaInterface && (
                              <span className="fl-di-inline-badge">
                                <GitFork size={10} />
                                via {edge.viaInterface}
                              </span>
                            )}
                          </div>
                          <span className="fl-conn-detail">
                            {edge.label || edge.kind}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {resolvedContext.method && (
              <section className="fl-inspector-block">
                <h4>Method Call Chain</h4>
                {resolvedContext.method.callsInternal.length > 0 && (
                  <div className="fl-sub-group">
                    <span className="fl-mini-label">Internal Calls</span>
                    <div className="fl-chip-grid">
                      {resolvedContext.method.callsInternal.map((c) => (
                        <code key={c} className="fl-mono-pill">
                          this.{c}()
                        </code>
                      ))}
                    </div>
                  </div>
                )}
                {resolvedContext.method.callsExternal.length > 0 && (
                  <div className="fl-sub-group">
                    <span className="fl-mini-label">External Calls</span>
                    <div className="fl-chip-grid">
                      {resolvedContext.method.callsExternal.map((c) => (
                        <code key={c} className="fl-mono-pill">
                          {c}
                        </code>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {resolvedContext.node && (
              <>
                {resolvedContext.node.fields.length > 0 && (
                  <section className="fl-inspector-block">
                    <h4>Fields ({resolvedContext.node.fields.length})</h4>
                    <div className="fl-struct-list" dir="ltr">
                      {resolvedContext.node.fields.map((field) => (
                        <div
                          key={field.name}
                          className={`fl-struct-row diff-${field.diffStatus}`}
                        >
                          <code>{field.name}</code>
                          <span className="fl-struct-type">
                            {field.typeName} · L{field.line}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {resolvedContext.node.methods.length > 0 && (
                  <section className="fl-inspector-block">
                    <h4>Methods ({resolvedContext.node.methods.length})</h4>
                    <div className="fl-struct-list" dir="ltr">
                      {resolvedContext.node.methods.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className={`fl-struct-row is-clickable diff-${m.diffStatus}`}
                          onClick={() =>
                            onSelectElement({
                              kind: "method",
                              nodeId: resolvedContext.node!.id,
                              methodId: m.id
                            })
                          }
                        >
                          <div className="fl-method-sig-col">
                            <code>{m.signature}</code>
                            {m.callsExternal.length > 0 && (
                              <span className="fl-method-calls-hint">
                                Calls: {m.callsExternal.slice(0, 2).join(", ")}
                              </span>
                            )}
                          </div>
                          <span className="fl-struct-type">
                            L{m.startLine}–{m.endLine}
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === "ask" && (
          <div className="fl-inspector-section-stack">
            <section className="fl-inspector-block">
              <h4>Suggested Deep Questions</h4>
              <div className="fl-suggestion-chips">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="fl-suggest-chip"
                    dir={resolveTextDir(q)}
                    onClick={() => void submitAsk(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>

              <form
                className="fl-ask-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitAsk(questionText);
                }}
              >
                <input
                  type="text"
                  dir="auto"
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="Ask anything about this component or flow... / שאל שאלה..."
                  className="fl-ask-input"
                />
                <button
                  type="submit"
                  className="fl-btn fl-btn-primary fl-btn-sm"
                  disabled={!questionText.trim()}
                >
                  <Send size={13} />
                  <span>Ask</span>
                </button>
              </form>
            </section>

            <div className="fl-qa-thread">
              {scopedQuestions.length === 0 ? (
                <p className="fl-muted-note">
                  Select a prompt above or type a question in English or Hebrew
                  to get an architecture-grounded answer with file references.
                </p>
              ) : (
                scopedQuestions.map((item) => (
                  <div key={item.id} className="fl-qa-card">
                    <div
                      className="fl-qa-question"
                      dir={resolveTextDir(item.question)}
                    >
                      {item.question}
                    </div>
                    {item.loading ? (
                      <div className="fl-qa-loading">
                        Analyzing call graph and source context...
                      </div>
                    ) : item.error ? (
                      <div className="fl-qa-error">{item.error}</div>
                    ) : (
                      <>
                        <div
                          className="fl-qa-answer"
                          dir={resolveTextDir(item.answer)}
                        >
                          <BilingualText
                            text={item.answer}
                            language={language}
                          />
                        </div>
                        <div className="fl-qa-footer">
                          {item.provider && (
                            <span className="fl-qa-provider">
                              via {item.provider}
                            </span>
                          )}
                          {item.referencedFiles.map((file) => (
                            <code key={file} className="fl-qa-file" dir="ltr">
                              {file}
                            </code>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Persistent Change Request / Pin Note Box */}
      <div className="fl-drawer-action-box">
        <div className="fl-action-box-header">
          <span className="fl-action-box-title">
            <Wrench size={12} />
            <span>Request Change or Pin Review Note</span>
          </span>
          {pinFeedback && (
            <span className="fl-pin-toast">{pinFeedback}</span>
          )}
        </div>

        <div className="fl-quick-chips-scroll">
          {QUICK_CHANGE_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              className="fl-micro-chip"
              dir={resolveTextDir(chip)}
              onClick={() =>
                setChangeInstruction((prev) =>
                  prev ? `${prev.trim()} — ${chip}` : chip
                )
              }
            >
              + {chip}
            </button>
          ))}
        </div>

        <textarea
          ref={changeTextareaRef}
          dir="auto"
          rows={2}
          value={changeInstruction}
          onChange={(e) => setChangeInstruction(e.target.value)}
          placeholder="Describe what to refactor, test, or fix here... / כתוב הנחיית שינוי בעברית או באנגלית"
          className="fl-change-textarea"
        />

        <div className="fl-action-box-buttons">
          <button
            type="button"
            className="fl-btn fl-btn-secondary"
            disabled={!changeInstruction.trim() || submittingPin}
            onClick={() => void handlePinSubmit()}
          >
            <Pin size={13} />
            <span>Pin to Queue</span>
          </button>

          <button
            type="button"
            className="fl-btn fl-btn-ghost"
            disabled={!changeInstruction.trim() || applyingAgent}
            onClick={() => void handleRunNow("local")}
            title="Apply directly to local working tree"
          >
            <span>Local</span>
          </button>

          <button
            type="button"
            className="fl-btn fl-btn-primary"
            disabled={!changeInstruction.trim() || applyingAgent}
            onClick={() => void handleRunNow("pr")}
          >
            <Rocket size={13} />
            <span>Create PR Now</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Boxes,
  Code2,
  FileCode2,
  GitCompare,
  GitFork,
  MessageSquare,
  Package,
  Sparkles,
  Wrench,
  Zap
} from "lucide-react";
import {
  DECISION_KIND_META,
  humanizeArchTitle,
  parseTrueDiffLines,
  resolveStepCollaborators,
  sanitizePlainTextLabel,
  type ParsedDiffLine,
  type StepCollaboratorItem
} from "../layout";
import type {
  ArchNode,
  DataContractShape,
  DecisionFact,
  DiffStatus,
  ExternalDependencyBadgeInfo,
  MoleCodeSnapshot,
  FlowScenario,
  MemberMethod,
  ScenarioStep,
  SelectedElement,
  WorkspaceLens
} from "../types";
import { ExternalServiceBadge } from "./ExternalServiceIcon";
import {
  HighlightedInlineCode,
  SyntaxTokenSpanList
} from "./HighlightedCode";
import {
  tokenizeCodeLines,
  tokenizeUnifiedDiffRows
} from "../syntaxHighlight";
import { Trans, useT, type TranslationKey, type Translator } from "../i18n";

export { parseTrueDiffLines, type ParsedDiffLine };

export interface PrecisionMicroscopeViewProps {
  snapshot: MoleCodeSnapshot;
  lens: WorkspaceLens;
  activeScenario: FlowScenario | null;
  activeStep: ScenarioStep | null;
  selectedNode: ArchNode | null;
  selectedMethod: MemberMethod | null;
  activeLine: number | null;
  onSelectStep: (stepId: string) => void;
  onSelectNodeMethod: (nodeId: string, methodId?: string) => void;
  onChangeActiveLine: (line: number | null) => void;
  onOpenInspectorAsk: (el: SelectedElement) => void;
  onOpenInspectorSteer: (el: SelectedElement) => void;
  onSelectCollaborator: (nodeId: string) => void;
  onOpenImprovement: (improvementId: string) => void;
}

function getDiffBadgeText(status: DiffStatus, t: Translator): string | null {
  if (status === "unchanged") return null;
  return t(`microscope.diffBadges.${status}`);
}

export function PrecisionMicroscopeView({
  snapshot,
  lens,
  activeScenario,
  activeStep,
  selectedNode,
  selectedMethod,
  activeLine,
  onSelectStep,
  onSelectNodeMethod,
  onChangeActiveLine,
  onOpenInspectorAsk,
  onOpenInspectorSteer,
  onSelectCollaborator,
  onOpenImprovement
}: PrecisionMicroscopeViewProps) {
  const t = useT();
  // The line a part was opened at (an answer's citation), kept while the same part is open.
  const [openedAt, setOpenedAt] = useState<{ node: unknown; line: number | null }>({ node: selectedNode, line: activeLine });
  if (openedAt.node !== selectedNode) setOpenedAt({ node: selectedNode, line: activeLine });
  const targetData = useMemo(() => {
    if (lens === "scenarios" && activeScenario && activeStep) {
      const collaborators = resolveStepCollaborators(activeStep, snapshot);
      const selectedTarget: SelectedElement = {
        kind: "step",
        scenarioId: activeScenario.id,
        stepId: activeStep.id
      };
      return {
        title: sanitizePlainTextLabel(activeStep.title),
        role: activeStep.role,
        story: activeStep.story,
        behavioralChange: activeStep.behavioralChange,
        diffStatus: activeStep.diffStatus,
        filePath: activeStep.filePath,
        startLine: activeStep.startLine,
        endLine: activeStep.endLine,
        decisions: activeStep.decisions,
        contracts: activeStep.contracts,
        externalDependencies: activeStep.externalDependencies,
        improvementIds: activeStep.improvementIds,
        codeSnippet: activeStep.codeSnippet,
        diffHunk: activeStep.diffHunk,
        collaborators,
        selectedTarget
      };
    }

    const fallbackNode =
      selectedNode ??
      snapshot.nodes.find((n) => n.diffStatus !== "unchanged") ??
      snapshot.nodes[0] ??
      null;

    if (!fallbackNode) {
      return null;
    }

    // Opened at a line outside every method (a field, the head of a class): the whole part shows.
    const openedLine = openedAt.node === selectedNode ? openedAt.line : activeLine;
    const lineOutsideMethods =
      !selectedMethod &&
      openedLine !== null &&
      openedLine >= fallbackNode.startLine &&
      openedLine <= fallbackNode.endLine &&
      !fallbackNode.methods.some((m) => m.startLine <= openedLine && openedLine <= m.endLine);
    const method = selectedMethod ?? (lineOutsideMethods ? null : fallbackNode.methods[0] ?? null);
    const decisions: DecisionFact[] =
      method?.decisions && method.decisions.length > 0
        ? method.decisions
        : fallbackNode.decisions ?? [];

    const contracts: DataContractShape[] =
      fallbackNode.fields.length > 0
        ? [
            {
              id: `node-fields-${fallbackNode.id}`,
              name: fallbackNode.name,
              displayName: t("microscope.contractState", {
                name: humanizeArchTitle(fallbackNode)
              }),
              diffStatus: fallbackNode.diffStatus,
              fields: fallbackNode.fields.map((f) => ({
                name: f.name,
                typeName: f.typeName,
                diffStatus: f.diffStatus
              }))
            }
          ]
        : [];

    const extDeps: ExternalDependencyBadgeInfo[] =
      fallbackNode.externalServiceKind
        ? [
            {
              kind: fallbackNode.externalServiceKind,
              label: humanizeArchTitle(fallbackNode)
            }
          ]
        : [];

    const peerIds = snapshot.edges
      .filter((e) => e.source === fallbackNode.id)
      .map((e) => e.target);
    const collaborators: StepCollaboratorItem[] = resolveStepCollaborators(
      {
        id: fallbackNode.id,
        order: 1,
        title: humanizeArchTitle(fallbackNode),
        role: fallbackNode.role || fallbackNode.kind,
        story: fallbackNode.summary,
        diffStatus: fallbackNode.diffStatus,
        nodeId: fallbackNode.id,
        collaboratorNodeIds: peerIds,
        filePath: fallbackNode.filePath,
        startLine: fallbackNode.startLine,
        endLine: fallbackNode.endLine,
        decisions,
        contracts,
        externalDependencies: extDeps,
        improvementIds: fallbackNode.improvementIds
      },
      snapshot
    );

    const selectedTarget: SelectedElement = method
      ? { kind: "method", nodeId: fallbackNode.id, methodId: method.id }
      : { kind: "node", id: fallbackNode.id };

    return {
      title: method
        ? `${humanizeArchTitle(fallbackNode)} · ${sanitizePlainTextLabel(method.name)}`
        : humanizeArchTitle(fallbackNode),
      role:
        fallbackNode.role ||
        t("microscope.roleFallback", {
          layerCode: fallbackNode.layer.toUpperCase(),
          kindCode: fallbackNode.kind,
          layer: t(`labels.layers.${fallbackNode.layer}` as TranslationKey),
          kind: t(`labels.nodeKinds.${fallbackNode.kind}` as TranslationKey)
        }),
      story: method?.summary || fallbackNode.summary,
      behavioralChange: fallbackNode.diffSummary,
      diffStatus: method?.diffStatus ?? fallbackNode.diffStatus,
      filePath: fallbackNode.filePath,
      startLine: method?.startLine ?? fallbackNode.startLine,
      endLine: method?.endLine ?? fallbackNode.endLine,
      decisions,
      contracts,
      externalDependencies: extDeps,
      improvementIds: fallbackNode.improvementIds ?? [],
      codeSnippet: method?.codeSnippet ?? fallbackNode.codeSnippet,
      diffHunk: method?.diffHunk ?? fallbackNode.diffHunk,
      collaborators,
      selectedTarget,
      citedOutsideMethods: lineOutsideMethods
    };
  }, [
    lens,
    activeScenario,
    activeStep,
    selectedNode,
    selectedMethod,
    openedAt,
    snapshot,
    t
  ]);

  const hasDiffHunk = Boolean(targetData?.diffHunk?.trim());
  const hasCodeSnippet = Boolean(targetData?.codeSnippet?.trim());
  const [sourceMode, setSourceMode] = useState<"diff" | "source">(
    hasDiffHunk ? "diff" : "source"
  );

  // A part opened at a cited line outside its methods shows its source, where that line is.
  const citedOutsideMethods = Boolean((targetData as { citedOutsideMethods?: boolean } | null)?.citedOutsideMethods);
  useEffect(() => {
    setSourceMode(hasDiffHunk && !citedOutsideMethods ? "diff" : "source");
  }, [targetData?.filePath, targetData?.startLine, hasDiffHunk, citedOutsideMethods]);

  const parsedDiff = useMemo(
    () =>
      targetData?.diffHunk
        ? parseTrueDiffLines(targetData.diffHunk, targetData.startLine)
        : [],
    [targetData?.diffHunk, targetData?.startLine]
  );

  const tokenizedDiffRows = useMemo(
    () => tokenizeUnifiedDiffRows(parsedDiff, targetData?.filePath),
    [parsedDiff, targetData?.filePath]
  );

  const sourceLines = useMemo(() => {
    if (!targetData?.codeSnippet) {
      return [];
    }
    const start = Math.max(1, targetData.startLine || 1);
    const rawLines = targetData.codeSnippet.split(/\r?\n/);
    const tokenized = tokenizeCodeLines(rawLines, targetData.filePath);
    return rawLines.map((line, idx) => ({
      lineNumber: start + idx,
      content: line,
      tokens: tokenized[idx] ?? [{ kind: "plain" as const, text: line }]
    }));
  }, [targetData?.codeSnippet, targetData?.startLine, targetData?.filePath]);

  const activeRowRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (activeLine !== null && activeRowRef.current) {
      if (typeof activeRowRef.current.scrollIntoView === "function") {
        activeRowRef.current.scrollIntoView({
          block: "center",
          behavior: "smooth"
        });
      }
    }
  }, [activeLine, sourceMode, targetData?.filePath]);

  if (!targetData) {
    return (
      <div className="fl-microscope-empty">
        <Code2 size={24} />
        <h3>{t("microscope.empty.title")}</h3>
        <p>{t("microscope.empty.body")}</p>
      </div>
    );
  }

  const diffBadge = getDiffBadgeText(targetData.diffStatus, t);

  return (
    <div className="fl-microscope-shell">
      {/* Top Step / Method Selector Strip */}
      <div
        className="fl-microscope-step-strip"
        role="tablist"
        aria-label={t("microscope.stepsAria")}
      >
        {lens === "scenarios" && activeScenario ? (
          activeScenario.steps.map((step) => {
            const active = activeStep?.id === step.id;
            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={[
                  "fl-microscope-step-pill",
                  active ? "is-active" : "",
                  `diff-${step.diffStatus}`
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => onSelectStep(step.id)}
              >
                <span className="fl-microscope-step-num">
                  {String(step.order).padStart(2, "0")}
                </span>
                <span className="fl-microscope-step-name">
                  {sanitizePlainTextLabel(step.title)}
                </span>
                {step.diffStatus !== "unchanged" && (
                  <span className={`fl-dot is-${step.diffStatus}`} />
                )}
              </button>
            );
          })
        ) : (
          (selectedNode?.methods && selectedNode.methods.length > 0
            ? selectedNode.methods.map((m, idx) => {
                const active =
                  (selectedMethod?.id ?? selectedNode.methods[0]?.id) === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={[
                      "fl-microscope-step-pill",
                      active ? "is-active" : "",
                      `diff-${m.diffStatus}`
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={() => onSelectNodeMethod(selectedNode.id, m.id)}
                  >
                    <span className="fl-microscope-step-num">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="fl-microscope-step-name">
                      {sanitizePlainTextLabel(m.name)}
                    </span>
                    {m.diffStatus !== "unchanged" && (
                      <span className={`fl-dot is-${m.diffStatus}`} />
                    )}
                  </button>
                );
              })
            : snapshot.nodes.slice(0, 6).map((n, idx) => {
                const active = selectedNode?.id === n.id;
                return (
                  <button
                    key={n.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={[
                      "fl-microscope-step-pill",
                      active ? "is-active" : "",
                      `diff-${n.diffStatus}`
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={() => onSelectNodeMethod(n.id)}
                  >
                    <span className="fl-microscope-step-num">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="fl-microscope-step-name">
                      {humanizeArchTitle(n)}
                    </span>
                  </button>
                );
              }))
        )}
      </div>

      {/* Synchronized Split View (>= 900px side-by-side, < 900px stacked) */}
      <div className="fl-microscope-split">
        {/* LEFT PANE: Execution Logic & Decisions */}
        <section
          className="fl-microscope-left-pane"
          aria-label={t("microscope.logicPaneAria")}
        >
          <div className="fl-microscope-pane-header">
            <div className="fl-microscope-eyebrow-row">
              <span className="fl-step-role-pill">{targetData.role}</span>
              {diffBadge && (
                <span className={`fl-diff-badge is-${targetData.diffStatus}`}>
                  {diffBadge}
                </span>
              )}
              {targetData.improvementIds.length > 0 && (
                <button
                  type="button"
                  className="fl-violet-pill"
                  onClick={() =>
                    onOpenImprovement(targetData.improvementIds[0])
                  }
                >
                  <Sparkles size={11} />
                  <span>
                    {t("microscope.riskHotspots", {
                      count: targetData.improvementIds.length
                    })}
                  </span>
                </button>
              )}
            </div>

            <h2 className="fl-microscope-title" dir="auto">
              {targetData.title}
            </h2>

            <p className="fl-microscope-story" dir="auto">
              {targetData.story}
            </p>

            {targetData.diffStatus !== "unchanged" &&
              Boolean(targetData.behavioralChange) && (
                <div
                  className={`fl-step-diff-callout is-${targetData.diffStatus}`}
                  dir="auto"
                >
                  <strong>{t("microscope.behavioralDelta")}</strong>{" "}
                  {targetData.behavioralChange}
                </div>
              )}
          </div>

          <div className="fl-microscope-left-scroll">
            {/* Collaborators & External I/O */}
            {(targetData.collaborators.length > 0 ||
              targetData.externalDependencies.length > 0) && (
              <div className="fl-microscope-section">
                <div className="fl-step-exp-heading">
                  <Boxes size={12} />
                  <span>{t("microscope.collaboratorsAndIo")}</span>
                </div>

                {targetData.collaborators.length > 0 && (
                  <div className="fl-step-collab-list">
                    {targetData.collaborators.map((collab) => (
                      <button
                        key={collab.nodeId}
                        type="button"
                        className={`fl-step-collab-chip diff-${collab.diffStatus}`}
                        onClick={() => onSelectCollaborator(collab.nodeId)}
                      >
                        <span className="fl-step-collab-title">
                          {collab.title}
                        </span>
                        {collab.diBadge && (
                          <span className="fl-step-di-badge" dir="ltr">
                            <GitFork size={10} />
                            <span>{collab.diBadge}</span>
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {targetData.externalDependencies.length > 0 && (
                  <div className="fl-step-ext-row">
                    {targetData.externalDependencies.map((dep) => (
                      <ExternalServiceBadge
                        key={`${dep.kind}-${dep.label}`}
                        kind={dep.kind}
                        label={dep.label}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Ordered Execution & Decision Blocks */}
            <div className="fl-microscope-section">
              <div className="fl-step-exp-heading">
                <Zap size={12} />
                <span>
                  {t("microscope.decisionBlocks", {
                    count: targetData.decisions.length
                  })}
                </span>
              </div>

              {targetData.decisions.length === 0 ? (
                <p className="fl-step-empty-note">
                  {t("microscope.linearExecution")}
                </p>
              ) : (
                <div className="fl-microscope-decisions-list">
                  {targetData.decisions.map((dec) => {
                    const meta =
                      DECISION_KIND_META[dec.kind] ?? DECISION_KIND_META.guard;
                    const decDiff = getDiffBadgeText(dec.diffStatus, t);
                    const isSynced = activeLine === dec.line;
                    return (
                      <button
                        key={dec.id}
                        type="button"
                        className={[
                          "fl-microscope-decision-card",
                          `diff-${dec.diffStatus}`,
                          isSynced ? "is-synced" : ""
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        onClick={() =>
                          onChangeActiveLine(
                            activeLine === dec.line ? null : dec.line
                          )
                        }
                      >
                        <div className="fl-step-decision-top">
                          <span className={`fl-decision-kind-pill is-${dec.kind}`}>
                            <span>{meta.icon}</span>
                            <span>{meta.badge}</span>
                          </span>
                          {decDiff && (
                            <span className={`fl-diff-badge is-${dec.diffStatus}`}>
                              {decDiff}
                            </span>
                          )}
                          <span className="fl-decision-line-pill">
                            {t("microscope.linePill", { line: String(dec.line) })}
                          </span>
                        </div>

                        <p className="fl-microscope-decision-plain" dir="auto">
                          {dec.plainLanguage}
                        </p>

                        {dec.predicateSource && (
                          <HighlightedInlineCode
                            code={dec.predicateSource}
                            filePathOrHint={targetData.filePath}
                            className="fl-microscope-predicate"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Data Contracts */}
            {targetData.contracts.length > 0 && (
              <div className="fl-microscope-section">
                <div className="fl-step-exp-heading">
                  <Package size={12} />
                  <span>
                    {t("microscope.dataContracts", {
                      count: targetData.contracts.length
                    })}
                  </span>
                </div>
                <div className="fl-step-contracts-list">
                  {targetData.contracts.map((ct) => (
                    <div
                      key={ct.id}
                      className={`fl-step-contract-card diff-${ct.diffStatus}`}
                    >
                      <div className="fl-step-contract-header">
                        <span className="fl-step-contract-name">
                          {ct.displayName || ct.name}
                        </span>
                      </div>
                      <div className="fl-step-contract-fields" dir="ltr">
                        {ct.fields.map((f) => (
                          <div
                            key={f.name}
                            className={`fl-contract-field-row diff-${f.diffStatus}`}
                          >
                            <code className="fl-contract-field-name">
                              {f.name}
                            </code>
                            <HighlightedInlineCode
                              code={f.typeName}
                              filePathOrHint={targetData.filePath}
                              className="fl-contract-field-type"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="fl-microscope-left-actions">
            <button
              type="button"
              className="fl-btn fl-btn-secondary"
              onClick={() => onOpenInspectorAsk(targetData.selectedTarget)}
            >
              <MessageSquare size={13} />
              <span>{t("microscope.askAi")}</span>
            </button>

            <button
              type="button"
              className="fl-btn fl-btn-violet"
              onClick={() => onOpenInspectorSteer(targetData.selectedTarget)}
            >
              <Wrench size={13} />
              <span>{t("microscope.steer")}</span>
            </button>
          </div>
        </section>

        {/* RIGHT PANE: Exact Source & True-Line Unified Diff */}
        <section
          className="fl-microscope-right-pane"
          aria-label={t("microscope.codePaneAria")}
        >
          <div className="fl-microscope-code-toolbar">
            <div className="fl-microscope-filepath" dir="ltr">
              <FileCode2 size={13} />
              <code>
                {targetData.filePath}:L{targetData.startLine}–{targetData.endLine}
              </code>
            </div>

            <div className="fl-microscope-mode-toggle">
              <button
                type="button"
                className={`fl-scope-pill ${
                  sourceMode === "diff" ? "is-active" : ""
                }`}
                disabled={!hasDiffHunk}
                onClick={() => setSourceMode("diff")}
              >
                <GitCompare size={12} />
                <span>{t("microscope.unifiedDiff")}</span>
              </button>
              <button
                type="button"
                className={`fl-scope-pill ${
                  sourceMode === "source" ? "is-active" : ""
                }`}
                disabled={!hasCodeSnippet}
                onClick={() => setSourceMode("source")}
              >
                <Code2 size={12} />
                <span>{t("microscope.fullSource")}</span>
              </button>
            </div>
          </div>

          <div className="fl-microscope-code-scroll" dir="ltr">
            {sourceMode === "diff" && parsedDiff.length > 0 ? (
              <div className="fl-true-diff-table">
                {parsedDiff.map((row, idx) => {
                  const effectiveLine = row.newLine ?? row.oldLine;
                  const isLineActive =
                    activeLine !== null &&
                    effectiveLine !== null &&
                    (row.newLine === activeLine ||
                      (row.newLine === null && row.oldLine === activeLine));
                  const prefixChar =
                    row.kind === "add"
                      ? "+"
                      : row.kind === "del"
                        ? "-"
                        : row.kind === "hunk" || row.kind === "meta"
                          ? ""
                          : " ";

                  return (
                    <div
                      key={`${idx}-${row.oldLine ?? "n"}-${row.newLine ?? "n"}`}
                      ref={isLineActive ? activeRowRef : undefined}
                      className={[
                        "fl-true-diff-row",
                        `is-${row.kind}`,
                        isLineActive ? "is-active-line" : ""
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() => {
                        if (effectiveLine !== null) {
                          onChangeActiveLine(
                            activeLine === effectiveLine ? null : effectiveLine
                          );
                        }
                      }}
                    >
                      <span className="fl-true-gutter is-old">
                        {row.oldLine ?? ""}
                      </span>
                      <span className="fl-true-gutter is-new">
                        {row.newLine ?? ""}
                      </span>
                      <span className="fl-true-sign">{prefixChar}</span>
                      <code className="fl-true-code">
                        {row.kind === "hunk" || row.kind === "meta" ? (
                          row.content || " "
                        ) : (
                          <SyntaxTokenSpanList
                            tokens={tokenizedDiffRows[idx] ?? []}
                          />
                        )}
                      </code>
                    </div>
                  );
                })}
              </div>
            ) : sourceLines.length > 0 ? (
              <div className="fl-true-diff-table">
                {sourceLines.map((row) => {
                  const isLineActive = activeLine === row.lineNumber;
                  const matchedDec = targetData.decisions.find(
                    (d) => d.line === row.lineNumber
                  );
                  return (
                    <div
                      key={row.lineNumber}
                      ref={isLineActive ? activeRowRef : undefined}
                      className={[
                        "fl-true-diff-row is-source",
                        matchedDec ? "has-decision-marker" : "",
                        isLineActive ? "is-active-line" : ""
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() =>
                        onChangeActiveLine(
                          activeLine === row.lineNumber ? null : row.lineNumber
                        )
                      }
                    >
                      <span className="fl-true-gutter is-single">
                        {row.lineNumber}
                      </span>
                      <span className="fl-true-sign">
                        {matchedDec ? "⚡" : " "}
                      </span>
                      <code className="fl-true-code">
                        <SyntaxTokenSpanList tokens={row.tokens} />
                      </code>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="fl-microscope-no-code" dir={t.dir}>
                <Trans
                  k="microscope.noCode"
                  values={{ file: <code dir="ltr">{targetData.filePath}</code> }}
                />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

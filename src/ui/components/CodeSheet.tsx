import { useMemo } from "react";
import { ArrowLeft, Code2, X } from "lucide-react";
import { humanizeArchTitle, resolveSnapshotScenarios, sanitizePlainTextLabel } from "../layout";
import { useT } from "../i18n";
import type {
  ArchNode,
  CodeSheetState,
  MoleCodeSnapshot,
  SelectedElement
} from "../types";
import { PrecisionMicroscopeView } from "./PrecisionMicroscopeView";

export interface CodeSheetProps {
  snapshot: MoleCodeSnapshot;
  /** Nodes loaded with their code (a lean map leaves it out); preferred over the snapshot's. */
  nodeDetails?: Record<string, ArchNode>;
  state: CodeSheetState;
  onUpdateState: (patch: Partial<CodeSheetState>) => void;
  onClose: () => void;
  onOpenInspectorAsk: (el: SelectedElement) => void;
  onOpenInspectorSteer: (el: SelectedElement) => void;
  onSelectCollaborator: (nodeId: string) => void;
  onOpenImprovement: (improvementId: string) => void;
}

export function CodeSheet({
  snapshot,
  nodeDetails,
  state,
  onUpdateState,
  onClose,
  onOpenInspectorAsk,
  onOpenInspectorSteer,
  onSelectCollaborator,
  onOpenImprovement
}: CodeSheetProps) {
  const scenarios = useMemo(
    () => resolveSnapshotScenarios(snapshot),
    [snapshot]
  );

  const activeScenario = useMemo(() => {
    if (state.lens !== "scenarios") return null;
    return (
      scenarios.find((s) => s.id === state.scenarioId) ?? scenarios[0] ?? null
    );
  }, [scenarios, state.lens, state.scenarioId]);

  const activeStep = useMemo(() => {
    if (!activeScenario) return null;
    return (
      activeScenario.steps.find((st) => st.id === state.stepId) ??
      activeScenario.steps[0] ??
      null
    );
  }, [activeScenario, state.stepId]);

  const selectedNode = useMemo(() => {
    if (state.nodeId) {
      // The map's own node when it carries its code (or is gone); the loaded copy only fills in
      // what a lean map left out.
      const onMap = snapshot.nodes.find((n) => n.id === state.nodeId) ?? null;
      if (!onMap || onMap.codeSnippet) return onMap;
      return nodeDetails?.[state.nodeId] ?? onMap;
    }
    return null;
  }, [nodeDetails, snapshot.nodes, state.nodeId]);

  const selectedMethod = useMemo(() => {
    if (selectedNode && state.methodId) {
      return (
        selectedNode.methods.find((m) => m.id === state.methodId) ?? null
      );
    }
    return null;
  }, [selectedNode, state.methodId]);

  const t = useT();
  const breadcrumbTrail = useMemo(() => {
    if (state.lens === "scenarios" && activeScenario) {
      const stepTitle = activeStep
        ? t("codeSheet.stepCrumb", {
            order: String(activeStep.order).padStart(2, "0"),
            title: sanitizePlainTextLabel(activeStep.title)
          })
        : t("codeSheet.executionCode");
      return {
        parent: sanitizePlainTextLabel(activeScenario.title),
        current: stepTitle,
        file: activeStep?.filePath
      };
    }
    if (selectedNode) {
      return {
        parent: t("codeSheet.allComponents"),
        current: selectedMethod
          ? `${humanizeArchTitle(selectedNode)} · ${selectedMethod.name}`
          : humanizeArchTitle(selectedNode),
        file: selectedNode.filePath
      };
    }
    return {
      parent: snapshot.target.repoName,
      current: t("codeSheet.codeAndDiff"),
      file: undefined
    };
  }, [
    state.lens,
    activeScenario,
    activeStep,
    selectedNode,
    selectedMethod,
    snapshot.target.repoName,
    t
  ]);

  return (
    <div
      className="fl-code-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t("codeSheet.dialogAria")}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="fl-code-sheet-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="fl-code-sheet-topbar">
          <div className="fl-code-sheet-left">
            <button
              type="button"
              className="fl-code-sheet-back-btn"
              onClick={onClose}
            >
              <ArrowLeft size={14} className="fl-flip-rtl" />
              <span>{state.returnLabel}</span>
            </button>

            <div className="fl-code-sheet-crumbs">
              <Code2 size={13} className="fl-code-sheet-icon" />
              <span className="fl-code-sheet-crumb-muted" dir="auto">
                {breadcrumbTrail.parent}
              </span>
              <span className="fl-crumb-sep" aria-hidden="true">
                {t("codeSheet.crumbSeparator")}
              </span>
              <span className="fl-code-sheet-crumb-current" dir="auto">
                {breadcrumbTrail.current}
              </span>
            </div>
          </div>

          <div className="fl-code-sheet-right">
            <button
              type="button"
              className="fl-icon-ghost-btn"
              onClick={onClose}
              aria-label={t("codeSheet.closeAria")}
            >
              <X size={15} />
            </button>
          </div>
        </header>

        <div className="fl-code-sheet-body">
          <PrecisionMicroscopeView
            snapshot={snapshot}
            lens={state.lens}
            activeScenario={activeScenario}
            activeStep={activeStep}
            selectedNode={selectedNode}
            selectedMethod={selectedMethod}
            activeLine={state.line ?? null}
            onSelectStep={(stepId) =>
              onUpdateState({ stepId, line: null })
            }
            onSelectNodeMethod={(nodeId, methodId) =>
              onUpdateState({
                lens: "system-map",
                nodeId,
                methodId: methodId ?? null,
                line: null
              })
            }
            onChangeActiveLine={(line) => onUpdateState({ line })}
            onOpenInspectorAsk={(el) => {
              onClose();
              onOpenInspectorAsk(el);
            }}
            onOpenInspectorSteer={(el) => {
              onClose();
              onOpenInspectorSteer(el);
            }}
            onSelectCollaborator={(nodeId) =>
              onUpdateState({
                lens: "system-map",
                nodeId,
                methodId: null,
                line: null
              })
            }
            onOpenImprovement={(impId) => {
              onClose();
              onOpenImprovement(impId);
            }}
          />
        </div>
      </div>
    </div>
  );
}

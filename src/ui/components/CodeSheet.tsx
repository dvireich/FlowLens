import { useMemo } from "react";
import { ArrowLeft, Code2, X } from "lucide-react";
import { humanizeArchTitle, resolveSnapshotScenarios, sanitizePlainTextLabel } from "../layout";
import type {
  CodeSheetState,
  FlowLensSnapshot,
  SelectedElement
} from "../types";
import { PrecisionMicroscopeView } from "./PrecisionMicroscopeView";

export interface CodeSheetProps {
  snapshot: FlowLensSnapshot;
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
      return snapshot.nodes.find((n) => n.id === state.nodeId) ?? null;
    }
    return null;
  }, [snapshot.nodes, state.nodeId]);

  const selectedMethod = useMemo(() => {
    if (selectedNode && state.methodId) {
      return (
        selectedNode.methods.find((m) => m.id === state.methodId) ?? null
      );
    }
    return null;
  }, [selectedNode, state.methodId]);

  const breadcrumbTrail = useMemo(() => {
    if (state.lens === "scenarios" && activeScenario) {
      const stepTitle = activeStep
        ? `Step ${String(activeStep.order).padStart(2, "0")}: ${sanitizePlainTextLabel(activeStep.title)}`
        : "Execution Code";
      return {
        parent: sanitizePlainTextLabel(activeScenario.title),
        current: stepTitle,
        file: activeStep?.filePath
      };
    }
    if (selectedNode) {
      return {
        parent: "All System Components",
        current: selectedMethod
          ? `${humanizeArchTitle(selectedNode)} · ${selectedMethod.name}`
          : humanizeArchTitle(selectedNode),
        file: selectedNode.filePath
      };
    }
    return {
      parent: snapshot.target.repoName,
      current: "Code & Unified Diff",
      file: undefined
    };
  }, [
    state.lens,
    activeScenario,
    activeStep,
    selectedNode,
    selectedMethod,
    snapshot.target.repoName
  ]);

  return (
    <div
      className="fl-code-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Code and Unified Diff Viewer"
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
              <ArrowLeft size={14} />
              <span>{state.returnLabel}</span>
            </button>

            <div className="fl-code-sheet-crumbs">
              <Code2 size={13} className="fl-code-sheet-icon" />
              <span className="fl-code-sheet-crumb-muted">
                {breadcrumbTrail.parent}
              </span>
              <span className="fl-crumb-sep" aria-hidden="true">
                ›
              </span>
              <span className="fl-code-sheet-crumb-current">
                {breadcrumbTrail.current}
              </span>
            </div>
          </div>

          <div className="fl-code-sheet-right">
            <span className="fl-code-sheet-esc-hint" onClick={onClose}>
              <kbd className="fl-kbd-hint">Esc</kbd>
              <span>to close</span>
            </span>
            <button
              type="button"
              className="fl-icon-ghost-btn"
              onClick={onClose}
              aria-label="Close code view"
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

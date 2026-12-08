import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Trash2, X } from "lucide-react";
import { ARCHITECTURE_ROOT_ID, indexArchitecture } from "../architecture";
import { useChromeSafeZone } from "../chromeSafeZone";
import { loadedFilesInLayer } from "../contextCard";
import { splitMembers, suggestSplit } from "../designProposals";
import { useT } from "../i18n";
import type {
  ArchitectureLayerNode,
  ArchitectureModel,
  DesignDelta,
  DesignError,
  DesignPlan,
  MoleCodeSnapshot
} from "../types";
import "./DesignDialog.css";

/** What the dialog proposes: a new change from the map, or an edit of a saved one. */
export type DesignDialogRequest =
  | { op: "add-layer"; parentId: string }
  | { op: "split-layer"; layerId: string }
  | { op: "merge-layers"; layerId: string }
  | { op: "rename-layer"; layerId: string }
  | { op: "move-module"; layerId?: string; module?: string }
  | { op: "remove-layer"; layerId: string }
  | { op: "add-call"; fromId: string }
  | { op: "remove-call"; fromId: string; toId: string };

/** The dialog request that edits a saved plan. */
export function requestForPlan(plan: DesignPlan): DesignDialogRequest {
  const d = plan.delta;
  switch (d.op) {
    case "add-layer":
      return { op: d.op, parentId: d.parentId };
    case "split-layer":
    case "rename-layer":
    case "remove-layer":
      return { op: d.op, layerId: d.layerId };
    case "merge-layers":
      return { op: d.op, layerId: d.layerIds[0] ?? "" };
    case "move-module":
      return { op: d.op, module: d.module };
    case "add-call":
      return { op: d.op, fromId: d.fromId };
    case "remove-call":
      return { op: d.op, fromId: d.fromId, toId: d.toId };
  }
}

export interface DesignDialogProps {
  request: DesignDialogRequest;
  /** Set when editing a saved proposal: its values fill the form. */
  plan?: DesignPlan;
  model: ArchitectureModel;
  snapshot: MoleCodeSnapshot;
  onSubmit: (delta: DesignDelta, note: string) => Promise<void>;
  onDiscard?: () => void;
  onClose: () => void;
}

const DIALOG_WIDTH = 460;
const baseName = (p: string) => p.split("/").pop() || p;

/**
 * A small glass form for one design change. Submitting saves a proposal (a planned layer on the
 * map); nothing in the code changes until an agent implements it.
 */
export function DesignDialog({ request, plan, model, snapshot, onSubmit, onDiscard, onClose }: DesignDialogProps) {
  const t = useT();
  const { insets, viewportWidth, viewportHeight } = useChromeSafeZone();
  const index = useMemo(() => indexArchitecture(model.layers), [model.layers]);
  const layerOf = (id: string | undefined) => (id ? index.byId.get(id) : undefined);
  const parentOf = (id: string) => index.parentOf.get(id) ?? ARCHITECTURE_ROOT_ID;
  const childrenOf = (id: string): ArchitectureLayerNode[] =>
    id === ARCHITECTURE_ROOT_ID ? model.layers : (index.byId.get(id)?.children ?? []);
  const siblingsOf = (id: string) => childrenOf(parentOf(id)).filter((s) => s.id !== id);
  const delta = plan?.delta;

  const subjectId =
    "layerId" in request ? request.layerId : "fromId" in request ? request.fromId : undefined;
  const subject = layerOf(subjectId);

  // Form state, filled from the saved plan when editing.
  const [name, setName] = useState(() => {
    if (delta && "name" in delta) return delta.name;
    if (request.op === "rename-layer") return subject?.name ?? "";
    return "";
  });
  const [nameTouched, setNameTouched] = useState(Boolean(delta));
  const [purpose, setPurpose] = useState(() => (delta && "purpose" in delta ? (delta.purpose ?? "") : ""));
  const [why, setWhy] = useState(() =>
    delta && "why" in delta ? (delta.why ?? "") : delta && "reason" in delta ? (delta.reason ?? "") : ""
  );
  const [note, setNote] = useState(plan?.note ?? "");
  const [picked, setPicked] = useState<string[]>(() => {
    if (delta?.op === "merge-layers") return delta.layerIds.filter((id) => id !== subjectId);
    return [];
  });
  const [calls, setCalls] = useState<string[]>(() => (delta?.op === "add-layer" ? delta.calls : []));
  const [calledBy, setCalledBy] = useState<string[]>(() => (delta?.op === "add-layer" ? delta.calledBy : []));
  const [target, setTarget] = useState(() => {
    if (delta?.op === "add-call") return delta.toId;
    if (delta?.op === "move-module") return delta.toLayerId;
    if (request.op === "add-call") {
      const from = layerOf(request.fromId);
      return siblingsOf(request.fromId).find((s) => !from?.calls.some((c) => c.toLayerId === s.id))?.id ?? "";
    }
    return "";
  });
  const moduleChoices = useMemo(() => {
    if (request.op !== "move-module") return [];
    if (request.module) return [request.module];
    const layer = layerOf(request.layerId);
    return layer ? loadedFilesInLayer(layer) : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, index]);
  const [module, setModule] = useState(() =>
    delta?.op === "move-module" ? delta.module : (moduleChoices[0] ?? "")
  );
  const [parts, setParts] = useState<Array<{ name: string; members: string[] }>>(() => {
    if (delta?.op === "split-layer") return delta.parts.map((p) => ({ name: p.name, members: [...p.members] }));
    if (request.op !== "split-layer" || !subject) return [];
    return suggestSplit(subject, snapshot, t) ?? [];
  });
  const [errors, setErrors] = useState<DesignError[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // A merged layer is named after what it merges until the user types a name.
  const mergeName = useMemo(() => {
    if (request.op !== "merge-layers") return "";
    const names = [subject?.name, ...picked.map((id) => layerOf(id)?.name)].filter(Boolean) as string[];
    return names.join(" & ").slice(0, 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request.op, picked, subject]);
  const effectiveName = request.op === "merge-layers" && !nameTouched ? mergeName : name;

  useEffect(() => {
    const first = formRef.current?.querySelector<HTMLElement>("input, select, textarea, button[data-member]");
    first?.focus({ preventScroll: true });
    if (first instanceof HTMLInputElement) first.select();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onCloseRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const buildDelta = (): DesignDelta | null => {
    switch (request.op) {
      case "add-layer":
        return { op: "add-layer", parentId: request.parentId, name, purpose, calls, calledBy };
      case "split-layer":
        return { op: "split-layer", layerId: request.layerId, parts: parts.map((p) => ({ name: p.name, members: p.members })) };
      case "merge-layers":
        return {
          op: "merge-layers",
          layerIds: [request.layerId, ...picked],
          name: effectiveName,
          ...(purpose.trim() ? { purpose } : {})
        };
      case "rename-layer":
        return { op: "rename-layer", layerId: request.layerId, name };
      case "move-module":
        return module && target ? { op: "move-module", module, toLayerId: target } : null;
      case "remove-layer":
        return { op: "remove-layer", layerId: request.layerId, ...(why.trim() ? { reason: why } : {}) };
      case "add-call":
        return target ? { op: "add-call", fromId: request.fromId, toId: target, ...(why.trim() ? { why } : {}) } : null;
      case "remove-call":
        return { op: "remove-call", fromId: request.fromId, toId: request.toId, ...(why.trim() ? { why } : {}) };
    }
  };

  const needsName = ["add-layer", "merge-layers", "rename-layer"].includes(request.op);
  const ready =
    !saving &&
    (!needsName || effectiveName.trim().length > 0) &&
    (request.op !== "split-layer" || (parts.length === 2 && parts.every((p) => p.name.trim() && p.members.length > 0))) &&
    (request.op !== "merge-layers" || picked.length > 0) &&
    buildDelta() !== null;

  const submit = async () => {
    const next = buildDelta();
    if (!next || !ready) return;
    setSaving(true);
    setErrors([]);
    setFailure(null);
    try {
      await onSubmit(next, note.trim());
    } catch (err) {
      const list = (err as { errors?: DesignError[] }).errors;
      if (list && list.length > 0) setErrors(list);
      else setFailure(err instanceof Error ? err.message : t("design.errors.saveFailed"));
      setSaving(false);
    }
  };

  const title = (() => {
    const nameOf = (id: string) => layerOf(id)?.name ?? id;
    switch (request.op) {
      case "add-layer":
        return request.parentId === ARCHITECTURE_ROOT_ID
          ? t("design.dialog.titles.addLayer")
          : t("design.dialog.titles.addSubLayer", { name: nameOf(request.parentId) });
      case "split-layer":
        return t("design.dialog.titles.split", { name: nameOf(request.layerId) });
      case "merge-layers":
        return t("design.dialog.titles.merge", { name: nameOf(request.layerId) });
      case "rename-layer":
        return t("design.dialog.titles.rename", { name: nameOf(request.layerId) });
      case "move-module":
        return t("design.dialog.titles.moveModule");
      case "remove-layer":
        return t("design.dialog.titles.remove", { name: nameOf(request.layerId) });
      case "add-call":
        return t("design.dialog.titles.addCall", { name: nameOf(request.fromId) });
      case "remove-call":
        return t("design.dialog.titles.removeCall", { from: nameOf(request.fromId), to: nameOf(request.toId) });
    }
  })();

  const field = (label: string, control: ReactNode, hint?: string) => (
    <label className="fl-design-field">
      <span className="fl-design-label">{label}</span>
      {control}
      {hint && <span className="fl-design-hint">{hint}</span>}
    </label>
  );
  const nameField = (value: string, onChange: (v: string) => void, label = t("design.dialog.name")) =>
    field(
      label,
      <input
        className="fl-design-input"
        data-testid="design-name"
        dir="auto"
        value={value}
        maxLength={60}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  const toggleChips = (ids: ArchitectureLayerNode[], chosen: string[], set: (v: string[]) => void, testid: string) =>
    ids.length === 0 ? (
      <span className="fl-design-hint">{t("design.dialog.noSiblings")}</span>
    ) : (
      <div className="fl-design-chips" data-testid={testid}>
        {ids.map((s) => {
          const on = chosen.includes(s.id);
          return (
            <button
              key={s.id}
              type="button"
              className={`fl-design-chip${on ? " is-on" : ""}`}
              aria-pressed={on}
              data-layer-id={s.id}
              dir="auto"
              onClick={() => set(on ? chosen.filter((x) => x !== s.id) : [...chosen, s.id])}
            >
              {s.name}
            </button>
          );
        })}
      </div>
    );

  const memberLabel = useMemo(() => {
    const map = new Map<string, string>();
    if (subject) for (const m of splitMembers(subject)) map.set(m.id, m.label);
    return map;
  }, [subject]);
  const moveMember = (id: string, to: number) =>
    setParts((prev) => prev.map((p, i) => ({ ...p, members: i === to ? [...p.members.filter((m) => m !== id), id] : p.members.filter((m) => m !== id) })));
  const onDrop = (e: DragEvent<HTMLDivElement>, to: number) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    if (id) moveMember(id, to);
  };

  const body = (() => {
    switch (request.op) {
      case "add-layer": {
        const siblings = childrenOf(request.parentId);
        return (
          <>
            {nameField(name, setName)}
            {field(
              t("design.dialog.purpose"),
              <input className="fl-design-input" dir="auto" value={purpose} maxLength={240} onChange={(e) => setPurpose(e.target.value)} />,
              t("design.dialog.purposeHint")
            )}
            <div className="fl-design-field">
              <span className="fl-design-label">{t("design.dialog.calls")}</span>
              {toggleChips(siblings, calls, setCalls, "design-calls")}
            </div>
            <div className="fl-design-field">
              <span className="fl-design-label">{t("design.dialog.calledBy")}</span>
              {toggleChips(siblings, calledBy, setCalledBy, "design-called-by")}
            </div>
          </>
        );
      }
      case "split-layer":
        return (
          <>
            <p className="fl-design-hint">{t("design.dialog.splitHint")}</p>
            <div className="fl-design-split" data-testid="design-split">
              {parts.map((part, i) => (
                <div
                  key={i}
                  className="fl-design-part"
                  data-testid="design-split-part"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => onDrop(e, i)}
                >
                  {nameField(part.name, (v) => setParts((prev) => prev.map((p, j) => (j === i ? { ...p, name: v } : p))), t("design.dialog.partLabel", { n: i + 1 }))}
                  <span className="fl-design-hint">{t("design.dialog.members", { count: part.members.length })}</span>
                  <ul className="fl-design-members">
                    {part.members.map((id) => {
                      const label = memberLabel.get(id) ?? baseName(id);
                      const other = parts[1 - i];
                      return (
                        <li
                          key={id}
                          className="fl-design-member"
                          draggable
                          data-member-id={id}
                          onDragStart={(e) => {
                            e.dataTransfer.setData("text/plain", id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                        >
                          <span className="fl-design-member-name fl-ltr" title={id}>
                            {label}
                          </span>
                          <button
                            type="button"
                            className="fl-design-member-move"
                            data-member={id}
                            aria-label={t("design.dialog.moveMember", { name: label, part: other?.name || t("design.dialog.partLabel", { n: 2 - i }) })}
                            title={t("design.dialog.moveMember", { name: label, part: other?.name || t("design.dialog.partLabel", { n: 2 - i }) })}
                            onClick={() => moveMember(id, 1 - i)}
                          >
                            {i === 0 ? <ArrowRight size={13} className="fl-flip-rtl" /> : <ArrowLeft size={13} className="fl-flip-rtl" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </>
        );
      case "merge-layers":
        return (
          <>
            <div className="fl-design-field">
              <span className="fl-design-label">{t("design.dialog.mergeWith")}</span>
              {toggleChips(siblingsOf(request.layerId), picked, setPicked, "design-merge-with")}
            </div>
            {nameField(effectiveName, (v) => {
              setNameTouched(true);
              setName(v);
            }, t("design.dialog.mergedName"))}
            {field(
              t("design.dialog.purpose"),
              <input className="fl-design-input" dir="auto" value={purpose} maxLength={240} onChange={(e) => setPurpose(e.target.value)} />
            )}
          </>
        );
      case "rename-layer":
        return nameField(name, setName);
      case "move-module": {
        const owners = new Set<string>();
        for (const [id, layer] of index.byId) if (loadedFilesInLayer(layer).includes(module)) owners.add(id);
        const trail = (id: string): string => {
          const names: string[] = [];
          for (let cur: string | undefined = id; cur && cur !== ARCHITECTURE_ROOT_ID; cur = index.parentOf.get(cur) ?? undefined) {
            names.unshift(index.byId.get(cur)?.name ?? cur);
          }
          return names.join(" / ");
        };
        const targets = [...index.byId.keys()].filter((id) => !owners.has(id));
        return (
          <>
            {field(
              t("design.dialog.module"),
              moduleChoices.length > 1 ? (
                <select className="fl-design-input fl-ltr" data-testid="design-module" value={module} onChange={(e) => setModule(e.target.value)}>
                  {moduleChoices.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="fl-design-readonly fl-ltr">{module}</span>
              )
            )}
            {field(
              t("design.dialog.moveTo"),
              <select className="fl-design-input" data-testid="design-target" dir="auto" value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="" disabled>
                  {"—"}
                </option>
                {targets.map((id) => (
                  <option key={id} value={id}>
                    {trail(id)}
                  </option>
                ))}
              </select>
            )}
          </>
        );
      }
      case "remove-layer":
        return (
          <>
            <p className="fl-design-warning">{t("design.dialog.removeWarning")}</p>
            {field(t("design.dialog.reason"), <input className="fl-design-input" dir="auto" value={why} maxLength={240} onChange={(e) => setWhy(e.target.value)} />)}
          </>
        );
      case "add-call": {
        const from = layerOf(request.fromId);
        const options = siblingsOf(request.fromId).filter(
          (s) => s.id === target || !from?.calls.some((c) => c.toLayerId === s.id)
        );
        return (
          <>
            {field(
              t("design.dialog.callTarget"),
              <select className="fl-design-input" data-testid="design-target" dir="auto" value={target} onChange={(e) => setTarget(e.target.value)}>
                {options.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            {field(t("design.dialog.why"), <input className="fl-design-input" dir="auto" value={why} maxLength={240} onChange={(e) => setWhy(e.target.value)} />)}
          </>
        );
      }
      case "remove-call":
        return field(t("design.dialog.why"), <input className="fl-design-input" dir="auto" value={why} maxLength={240} onChange={(e) => setWhy(e.target.value)} />);
    }
  })();

  const width = Math.min(DIALOG_WIDTH, viewportWidth - insets.left - insets.right - 16);
  const left = Math.round(insets.left + (viewportWidth - insets.left - insets.right - width) / 2);
  const maxHeight = Math.max(240, viewportHeight - insets.top - insets.bottom - 16);

  return (
    <div
      className="fl-design-dialog fl-glass-surface"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="design-dialog"
      data-op={request.op}
      style={{ left: `${left}px`, top: `${insets.top + 8}px`, width: `${width}px`, maxHeight: `${maxHeight}px` }}
    >
      <form
        ref={formRef}
        className="fl-design-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <header className="fl-design-head">
          <div className="fl-design-titles">
            <span className="fl-design-eyebrow">{t("design.menu.group")}</span>
            <h2 className="fl-design-title" dir="auto">
              {title}
            </h2>
          </div>
          <button type="button" className="fl-icon-ghost-btn" aria-label={t("design.dialog.close")} onClick={onClose}>
            <X size={14} />
          </button>
        </header>
        <p className="fl-design-intro">{t("design.dialog.intro")}</p>
        <div className="fl-design-body">{body}</div>
        {field(
          t("design.dialog.note"),
          <textarea className="fl-design-input fl-design-note" dir="auto" rows={2} value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
        )}
        {(errors.length > 0 || failure) && (
          <ul className="fl-design-errors" role="alert" data-testid="design-errors">
            {errors.map((e, i) => (
              <li key={i}>{t(`design.errors.${e.code}`, { subject: e.subject ?? "" })}</li>
            ))}
            {failure && <li>{failure}</li>}
          </ul>
        )}
        <footer className="fl-design-actions">
          {plan && onDiscard && (
            <button type="button" className="fl-design-btn is-danger" data-testid="design-discard" onClick={onDiscard}>
              <Trash2 size={13} />
              <span>{t("design.dialog.discard")}</span>
            </button>
          )}
          <span className="fl-design-spacer" />
          <button type="button" className="fl-design-btn" onClick={onClose}>
            {t("design.dialog.cancel")}
          </button>
          <button type="submit" className="fl-design-btn is-primary" data-testid="design-submit" disabled={!ready}>
            {saving ? t("design.dialog.saving") : plan ? t("design.dialog.save") : t("design.dialog.submit")}
          </button>
        </footer>
      </form>
    </div>
  );
}

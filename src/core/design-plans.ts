import type { Translator } from "../i18n/index.js";
import { ARCHITECTURE_ROOT_ID, filesInLayer, findArchitectureLayer } from "./architecture-model.js";
import type {
  ArchitectureLayerNode,
  ArchitectureModel,
  DesignDelta,
  DesignError,
  DesignOp,
  DesignPlan,
  DesignSplitPart
} from "./types.js";

/**
 * Design proposals: changes an engineer draws on the architecture map (add, split, merge, rename,
 * move, remove a layer; add or remove a call). They are not code edits. Each one is a planned
 * change layer over the map until an agent turns it into a pull request.
 */

export type DesignValidation = { ok: true; delta: DesignDelta } | { ok: false; errors: DesignError[] };

export const MAX_NAME_LENGTH = 60;
export const MAX_PURPOSE_LENGTH = 240;
export const MAX_NOTE_LENGTH = 2000;

const clean = (text: unknown): string => (typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "");
const cleanList = (list: unknown): string[] =>
  Array.isArray(list) ? Array.from(new Set(list.map(clean).filter(Boolean))) : [];

/** Lookups over one architecture model, the full tree (not a trimmed payload). */
export interface DesignModelView {
  layer(id: string): ArchitectureLayerNode | undefined;
  /** The layers beside `id` (including itself); the top level for top-level layers. */
  siblings(id: string): ArchitectureLayerNode[];
  /** Direct sub-layers of `id`, or the top level for `root`. */
  childrenOf(id: string): ArchitectureLayerNode[] | undefined;
  parentOf(id: string): string;
}

export function designModelView(model: ArchitectureModel): DesignModelView {
  const parent = new Map<string, string>();
  const walk = (list: ArchitectureLayerNode[], parentId: string) => {
    for (const l of list) {
      parent.set(l.id, parentId);
      walk(l.children, l.id);
    }
  };
  walk(model.layers, ARCHITECTURE_ROOT_ID);
  const childrenOf = (id: string) =>
    id === ARCHITECTURE_ROOT_ID ? model.layers : findArchitectureLayer(model, id)?.children;
  return {
    layer: (id) => (id === ARCHITECTURE_ROOT_ID ? undefined : findArchitectureLayer(model, id)),
    childrenOf,
    parentOf: (id) => parent.get(id) ?? ARCHITECTURE_ROOT_ID,
    siblings: (id) => childrenOf(parent.get(id) ?? ARCHITECTURE_ROOT_ID) ?? []
  };
}

function checkName(name: string, errors: DesignError[]): void {
  if (!name) errors.push({ code: "nameRequired" });
  else if (name.length > MAX_NAME_LENGTH) errors.push({ code: "nameTooLong", subject: name });
}

function checkPurpose(purpose: string, errors: DesignError[]): void {
  if (purpose.length > MAX_PURPOSE_LENGTH) errors.push({ code: "purposeTooLong" });
}

const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

/**
 * Checks a proposed design change against the real architecture and returns it normalized
 * (trimmed names, de-duplicated lists), or every reason it cannot apply.
 */
export function validateDesignDelta(raw: unknown, model: ArchitectureModel): DesignValidation {
  const view = designModelView(model);
  const input = (raw ?? {}) as Record<string, unknown>;
  const errors: DesignError[] = [];
  const op = input.op as DesignOp;
  const layerOf = (id: string): ArchitectureLayerNode | undefined => {
    if (id === ARCHITECTURE_ROOT_ID) {
      errors.push({ code: "rootNotAllowed" });
      return undefined;
    }
    const layer = view.layer(id);
    if (!layer) errors.push({ code: "unknownLayer", subject: id });
    return layer;
  };
  const done = (delta: DesignDelta): DesignValidation =>
    errors.length > 0 ? { ok: false, errors } : { ok: true, delta };

  switch (op) {
    case "add-layer": {
      const parentId = clean(input.parentId) || ARCHITECTURE_ROOT_ID;
      const siblings = view.childrenOf(parentId);
      if (!siblings) errors.push({ code: "unknownLayer", subject: parentId });
      const name = clean(input.name);
      const purpose = clean(input.purpose);
      checkName(name, errors);
      checkPurpose(purpose, errors);
      if (name && siblings?.some((s) => sameName(s.name, name))) errors.push({ code: "nameTaken", subject: name });
      const calls = cleanList(input.calls);
      const calledBy = cleanList(input.calledBy);
      const siblingIds = new Set((siblings ?? []).map((s) => s.id));
      for (const id of [...calls, ...calledBy]) {
        if (!siblingIds.has(id)) errors.push({ code: "notSiblings", subject: id });
      }
      return done({ op, parentId, name, purpose, calls, calledBy });
    }
    case "split-layer": {
      const layerId = clean(input.layerId);
      const layer = layerOf(layerId);
      const rawParts = Array.isArray(input.parts) ? (input.parts as Array<Record<string, unknown>>) : [];
      const parts: DesignSplitPart[] = rawParts.map((p) => {
        const purpose = clean(p?.purpose);
        return { name: clean(p?.name), ...(purpose ? { purpose } : {}), members: cleanList(p?.members) };
      });
      if (parts.length < 2) errors.push({ code: "splitNeedsTwo" });
      const names = new Set<string>();
      for (const part of parts) {
        checkName(part.name, errors);
        if (part.purpose) checkPurpose(part.purpose, errors);
        if (part.members.length === 0) errors.push({ code: "splitEmptyPart", subject: part.name });
        if (part.name && names.has(part.name.toLocaleLowerCase())) errors.push({ code: "nameTaken", subject: part.name });
        names.add(part.name.toLocaleLowerCase());
      }
      if (layer) {
        const members = layer.children.length > 0 ? layer.children.map((c) => c.id) : layer.modules;
        const known = new Set(members);
        const seen = new Set<string>();
        for (const m of parts.flatMap((p) => p.members)) {
          if (!known.has(m)) errors.push({ code: "splitUnknownMember", subject: m });
          else if (seen.has(m)) errors.push({ code: "splitOverlap", subject: m });
          seen.add(m);
        }
        const missing = members.filter((m) => !seen.has(m));
        if (missing.length > 0) errors.push({ code: "splitIncomplete", subject: missing.join(", ") });
      }
      return done({ op, layerId, parts });
    }
    case "merge-layers": {
      const layerIds = cleanList(input.layerIds);
      if (layerIds.length < 2) errors.push({ code: "mergeNeedsTwo" });
      const layers = layerIds.map(layerOf);
      const parents = new Set(layerIds.map((id) => view.parentOf(id)));
      if (layers.every(Boolean) && parents.size > 1) errors.push({ code: "notSiblings" });
      const name = clean(input.name);
      const purpose = clean(input.purpose);
      checkName(name, errors);
      checkPurpose(purpose, errors);
      return done({ op, layerIds, name, ...(purpose ? { purpose } : {}) });
    }
    case "rename-layer": {
      const layerId = clean(input.layerId);
      const layer = layerOf(layerId);
      const name = clean(input.name);
      checkName(name, errors);
      if (layer && name && layer.name === name) errors.push({ code: "renameUnchanged" });
      if (layer && name && view.siblings(layerId).some((s) => s.id !== layerId && sameName(s.name, name))) {
        errors.push({ code: "nameTaken", subject: name });
      }
      return done({ op, layerId, name });
    }
    case "move-module": {
      const module = clean(input.module).replace(/\\/g, "/");
      const toLayerId = clean(input.toLayerId);
      const target = layerOf(toLayerId);
      const owner = model.layers.length > 0 ? findOwningLeaf(model, module) : undefined;
      if (!owner) errors.push({ code: "moduleUnknown", subject: module });
      if (owner && target && filesInLayer(target).includes(module)) {
        errors.push({ code: "moduleAlreadyThere", subject: module });
      }
      return done({ op, module, toLayerId });
    }
    case "remove-layer": {
      const layerId = clean(input.layerId);
      layerOf(layerId);
      const reason = clean(input.reason);
      checkPurpose(reason, errors);
      return done({ op, layerId, ...(reason ? { reason } : {}) });
    }
    case "add-call":
    case "remove-call": {
      const fromId = clean(input.fromId);
      const toId = clean(input.toId);
      const from = layerOf(fromId);
      const to = layerOf(toId);
      const why = clean(input.why);
      checkPurpose(why, errors);
      if (from && to) {
        if (fromId === toId) errors.push({ code: "sameLayer" });
        else if (view.parentOf(fromId) !== view.parentOf(toId)) errors.push({ code: "notSiblings" });
        else {
          const exists = from.calls.some((c) => c.toLayerId === toId);
          if (op === "add-call" && exists) errors.push({ code: "callExists" });
          if (op === "remove-call" && !exists) errors.push({ code: "callMissing" });
        }
      }
      return done({ op, fromId, toId, ...(why ? { why } : {}) });
    }
    default:
      return { ok: false, errors: [{ code: "unknownOp", subject: String(input.op ?? "") }] };
  }
}

/** The leaf layer that owns a module, if any. */
export function findOwningLeaf(model: ArchitectureModel, module: string): ArchitectureLayerNode | undefined {
  const walk = (list: ArchitectureLayerNode[]): ArchitectureLayerNode | undefined => {
    for (const l of list) {
      if (l.children.length === 0 ? l.modules.includes(module) : false) return l;
      const hit = walk(l.children);
      if (hit) return hit;
    }
    return undefined;
  };
  return walk(model.layers);
}

/** The level a delta is drawn at: the layer whose sub-layers it changes (`root` for the top). */
export function designScopeId(delta: DesignDelta, model: ArchitectureModel): string {
  const view = designModelView(model);
  switch (delta.op) {
    case "add-layer":
      return delta.parentId;
    case "split-layer":
    case "rename-layer":
    case "remove-layer":
      return view.parentOf(delta.layerId);
    case "merge-layers":
      return view.parentOf(delta.layerIds[0] ?? "");
    case "move-module":
      return view.parentOf(delta.toLayerId);
    case "add-call":
    case "remove-call":
      return view.parentOf(delta.fromId);
  }
}

/** The modules a delta touches, sorted. */
export function designAffectedFiles(delta: DesignDelta, model: ArchitectureModel): string[] {
  const files = new Set<string>();
  const addLayer = (id: string) => {
    const layer = findArchitectureLayer(model, id);
    if (layer) filesInLayer(layer).forEach((f) => files.add(f));
  };
  switch (delta.op) {
    case "add-layer":
      [...delta.calls, ...delta.calledBy].forEach(addLayer);
      break;
    case "split-layer":
    case "rename-layer":
    case "remove-layer":
      addLayer(delta.layerId);
      break;
    case "merge-layers":
      delta.layerIds.forEach(addLayer);
      break;
    case "move-module":
      files.add(delta.module);
      break;
    case "add-call":
    case "remove-call":
      addLayer(delta.fromId);
      addLayer(delta.toId);
      break;
  }
  return Array.from(files).sort();
}

function layerName(model: ArchitectureModel, id: string, t: Translator): string {
  if (id === ARCHITECTURE_ROOT_ID) return t("design.summary.topLevel");
  return findArchitectureLayer(model, id)?.name ?? id;
}

function baseName(path: string): string {
  return path.split("/").pop() || path;
}

/** One plain sentence saying what the change does, for the map, the plan list and the PR. */
export function summarizeDesignDelta(delta: DesignDelta, model: ArchitectureModel, t: Translator): string {
  const name = (id: string) => layerName(model, id, t);
  switch (delta.op) {
    case "add-layer":
      return t("design.summary.addLayer", { name: delta.name, parent: name(delta.parentId) });
    case "split-layer":
      return t("design.summary.splitLayer", {
        name: name(delta.layerId),
        parts: t.formatList(delta.parts.map((p) => p.name))
      });
    case "merge-layers":
      return t("design.summary.mergeLayers", {
        layers: t.formatList(delta.layerIds.map(name)),
        name: delta.name
      });
    case "rename-layer":
      return t("design.summary.renameLayer", { from: name(delta.layerId), to: delta.name });
    case "move-module":
      return t("design.summary.moveModule", { module: baseName(delta.module), to: name(delta.toLayerId) });
    case "remove-layer":
      return t("design.summary.removeLayer", { name: name(delta.layerId) });
    case "add-call":
      return t("design.summary.addCall", { from: name(delta.fromId), to: name(delta.toId) });
    case "remove-call":
      return t("design.summary.removeCall", { from: name(delta.fromId), to: name(delta.toId) });
  }
}

/** The error codes as English sentences, for API responses and logs. */
export function describeDesignErrors(errors: DesignError[], t: Translator): string {
  return errors
    .map((e) => t(`design.errors.${e.code}`, { subject: e.subject ?? "" }))
    .join(" ");
}

/** Every layer id a delta names (other than the top level). */
export function referencedLayerIds(delta: DesignDelta): string[] {
  switch (delta.op) {
    case "add-layer":
      return [delta.parentId, ...delta.calls, ...delta.calledBy].filter((id) => id !== ARCHITECTURE_ROOT_ID);
    case "split-layer":
    case "rename-layer":
    case "remove-layer":
      return [delta.layerId];
    case "merge-layers":
      return delta.layerIds;
    case "move-module":
      return [delta.toLayerId];
    case "add-call":
    case "remove-call":
      return [delta.fromId, delta.toId];
  }
}

/** The plan as the map shows it: where it is drawn and whether the map still has what it names. */
export function withDesignPlanPlacement(plan: DesignPlan, model: ArchitectureModel | undefined): DesignPlan {
  if (!model) return { ...plan, stale: true };
  const missing =
    referencedLayerIds(plan.delta).some((id) => !findArchitectureLayer(model, id)) ||
    (plan.delta.op === "move-module" && !findOwningLeaf(model, plan.delta.module));
  return { ...plan, scopeId: missing ? undefined : designScopeId(plan.delta, model), stale: missing };
}
/** Prefix of the ghost card a new layer is drawn as on the map (the UI uses the same ids). */
export const GHOST_LAYER_PREFIX = "plan:";

/** The cards a proposal's note sits on at the level it is drawn. */
export function designAnchorIds(plan: Pick<DesignPlan, "id" | "delta">): string[] {
  const delta = plan.delta;
  switch (delta.op) {
    case "add-layer":
      return [`${GHOST_LAYER_PREFIX}${plan.id}`];
    case "split-layer":
    case "rename-layer":
    case "remove-layer":
      return [delta.layerId];
    case "merge-layers":
      return delta.layerIds;
    case "move-module":
      return [delta.toLayerId];
    case "add-call":
    case "remove-call":
      return [delta.fromId];
  }
}
/** A layer as the agent should find it: its name, id and the modules it owns. */
function describeLayerForAgent(model: ArchitectureModel, id: string): string {
  if (id === ARCHITECTURE_ROOT_ID) return "the top level of the system";
  const layer = findArchitectureLayer(model, id);
  if (!layer) return `layer "${id}"`;
  const files = filesInLayer(layer);
  const shown = files.slice(0, 30).join(", ");
  return `"${layer.name}" (id ${layer.id}; ${files.length} module${files.length === 1 ? "" : "s"}: ${shown}${files.length > 30 ? ", …" : ""})`;
}

/**
 * The precise brief an agent gets for one proposal: what to change in the design, which modules
 * it touches, and the delta itself as JSON, so nothing is lost in a summary.
 */
export function designPlanInstruction(plan: DesignPlan, model: ArchitectureModel): string {
  const d = plan.delta;
  const layer = (id: string) => describeLayerForAgent(model, id);
  const name = (id: string) => findArchitectureLayer(model, id)?.name ?? id;
  const lines: string[] = [];
  switch (d.op) {
    case "add-layer":
      lines.push(
        `Add a new layer "${d.name}" inside ${layer(d.parentId)}. Its single responsibility: ${d.purpose || "(not stated)"}.`,
        d.calls.length > 0 ? `It calls: ${d.calls.map(name).join(", ")}.` : "",
        d.calledBy.length > 0 ? `It is called by: ${d.calledBy.map(name).join(", ")}.` : "",
        "Create the module(s) for it where that kind of code lives in this repository, and wire the calls through real imports."
      );
      break;
    case "split-layer":
      lines.push(`Split ${layer(d.layerId)} into ${d.parts.length} layers:`);
      for (const part of d.parts) {
        lines.push(`- "${part.name}"${part.purpose ? ` (${part.purpose})` : ""}: ${part.members.map((m) => findArchitectureLayer(model, m)?.name ?? m).join(", ")}`);
      }
      lines.push("Move or reorganise the modules (folders, files, imports) so each part stands on its own and the parts depend on each other only where they must.");
      break;
    case "merge-layers":
      lines.push(
        `Merge ${d.layerIds.map(layer).join(" and ")} into one layer "${d.name}"${d.purpose ? ` whose responsibility is: ${d.purpose}` : ""}.`,
        "Bring their modules together (one folder or package), remove the seams between them, and update imports."
      );
      break;
    case "rename-layer":
      lines.push(`Rename ${layer(d.layerId)} to "${d.name}": rename its folder, module or namespace and every reference, so the code reads with the new name.`);
      break;
    case "move-module":
      lines.push(`Move the module ${d.module} into ${layer(d.toLayerId)}, next to the code it belongs with, and update every import.`);
      break;
    case "remove-layer":
      lines.push(
        `Remove ${layer(d.layerId)}.${d.reason ? ` Why: ${d.reason}.` : ""}`,
        "Delete what no longer has a reason to exist, move what is still needed to the layer it belongs with, and update every caller."
      );
      break;
    case "add-call":
      lines.push(`Make ${layer(d.fromId)} call ${layer(d.toId)}${d.why ? ` in order to ${d.why}` : ""}, through a real import of its public entry point.`);
      break;
    case "remove-call":
      lines.push(`Remove every dependency of ${layer(d.fromId)} on ${layer(d.toId)}${d.why ? ` (${d.why})` : ""}: route the work through the right layer or move the code that needs it.`);
      break;
  }
  if (plan.note) lines.push(`Note from the engineer: ${plan.note}`);
  if (plan.affectedFiles.length > 0) lines.push(`Modules involved: ${plan.affectedFiles.slice(0, 40).join(", ")}${plan.affectedFiles.length > 40 ? ", …" : ""}`);
  lines.push("Design delta (JSON):", JSON.stringify(d));
  return lines.filter(Boolean).join("\n");
}

/** The proposals an apply request names, each checked again against the map as it is now. */
export function resolveDesignPlansForAgent(
  plans: readonly DesignPlan[],
  ids: readonly string[],
  model: ArchitectureModel | undefined
): { ok: true; plans: DesignPlan[] } | { ok: false; errors: DesignError[] } {
  const errors: DesignError[] = [];
  const chosen: DesignPlan[] = [];
  for (const id of ids) {
    const plan = plans.find((p) => p.id === id);
    if (!plan || !model) {
      errors.push({ code: "unknownPlan", subject: id });
      continue;
    }
    const check = validateDesignDelta(plan.delta, model);
    if (!check.ok) errors.push(...check.errors);
    else chosen.push(plan);
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, plans: chosen };
}
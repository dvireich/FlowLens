import type { Translator } from "../i18n/index.js";
import { ARCHITECTURE_ROOT_ID, filesInLayer, findArchitectureLayer } from "./architecture-model.js";
import { ghostLayerId } from "./draft-ids.js";
import type {
  ArchitectureLayerNode,
  ArchitectureModel,
  DesignDelta,
  DesignDraft,
  DesignDraftEdit,
  DesignError,
  DesignOp,
  DesignSplitPart,
  DraftScope
} from "./types.js";

/**
 * Design edits: changes to the architecture map (add, split, merge, rename, move, remove a layer;
 * add or remove a call; change what a layer does). They are not code edits. A draft holds the
 * edits for one request until an agent turns them into a pull request.
 */

export type DesignValidation = { ok: true; delta: DesignDelta } | { ok: false; errors: DesignError[] };

export const MAX_NAME_LENGTH = 60;
export const MAX_PURPOSE_LENGTH = 240;
export const MAX_INTENT_LENGTH = 2000;
/** Files of a part elsewhere the agent's brief lists by name. */
const BRIEF_FILES_SHOWN = 12;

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

/** What a split divides: a layer's sub-layers, or a leaf's modules. */
export function splitMemberIds(layer: ArchitectureLayerNode): string[] {
  return layer.children.length > 0 ? layer.children.map((c) => c.id) : layer.modules;
}

/**
 * Checks a design edit against the real architecture and returns it normalized (trimmed names,
 * de-duplicated lists), or every reason it cannot apply.
 */
export function validateDesignDelta(
  raw: unknown,
  model: ArchitectureModel,
  /** Modules other edits of the same draft move away: a split may leave them out of its parts. */
  movedAway: ReadonlySet<string> = new Set()
): DesignValidation {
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
        const members = splitMemberIds(layer);
        const known = new Set(members);
        const seen = new Set<string>();
        for (const m of parts.flatMap((p) => p.members)) {
          if (!known.has(m)) errors.push({ code: "splitUnknownMember", subject: m });
          else if (seen.has(m)) errors.push({ code: "splitOverlap", subject: m });
          seen.add(m);
        }
        const missing = members.filter((m) => !seen.has(m) && !movedAway.has(m));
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
    case "change-behaviour": {
      // The level itself (the whole system at the top) can change what it does too.
      const layerId = clean(input.layerId) || ARCHITECTURE_ROOT_ID;
      if (layerId !== ARCHITECTURE_ROOT_ID) layerOf(layerId);
      const what = clean(input.what);
      if (!what) errors.push({ code: "behaviourEmpty" });
      // The user's own words can be the whole change, so they are kept in full; only the summary is short.
      if (what.length > MAX_INTENT_LENGTH) errors.push({ code: "purposeTooLong" });
      // A module the user pointed at stays with the change, as long as it is in that layer.
      const module = clean(input.module);
      if (module) {
        const owner = findOwningLeaf(model, module);
        const inLayer = (l: ArchitectureLayerNode): boolean => l.id === owner?.id || l.children.some(inLayer);
        const layer = layerId === ARCHITECTURE_ROOT_ID ? undefined : view.layer(layerId);
        if (!owner || (layer && !inLayer(layer))) errors.push({ code: "moduleUnknown", subject: module });
      }
      return done({ op, layerId, what, ...(module ? { module } : {}) });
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

/** The level an edit is drawn at: the layer whose sub-layers it changes (`root` for the top). */
export function designLevelOf(delta: DesignDelta, model: ArchitectureModel): string {
  const view = designModelView(model);
  switch (delta.op) {
    case "add-layer":
      return delta.parentId;
    case "split-layer":
    case "rename-layer":
    case "remove-layer":
    case "change-behaviour":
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

/** The modules an edit touches, sorted. */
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
    case "change-behaviour":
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

/** One plain sentence saying what the edit does, for the map and the pull request. */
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
    case "change-behaviour":
      return t("design.summary.changeBehaviour", { name: name(delta.layerId), what: fitSentence(delta.what, MAX_PURPOSE_LENGTH) });
  }
}

/** The error codes as sentences, for API responses and logs. */
export function describeDesignErrors(errors: DesignError[], t: Translator): string {
  return errors
    .map((e) => t(`design.errors.${e.code}`, { subject: e.subject ?? "" }))
    .join(" ");
}

/** Every layer id an edit names (other than the top level). */
export function referencedLayerIds(delta: DesignDelta): string[] {
  switch (delta.op) {
    case "add-layer":
      return [delta.parentId, ...delta.calls, ...delta.calledBy].filter((id) => id !== ARCHITECTURE_ROOT_ID);
    case "split-layer":
    case "rename-layer":
    case "remove-layer":
      return [delta.layerId];
    case "change-behaviour":
      return delta.layerId === ARCHITECTURE_ROOT_ID ? [] : [delta.layerId];
    case "merge-layers":
      return delta.layerIds;
    case "move-module":
      return [delta.toLayerId];
    case "add-call":
    case "remove-call":
      return [delta.fromId, delta.toId];
  }
}

/**
 * What the user pointed at, read from a request: `undefined` when nothing was sent (the whole
 * level), `null` when it was sent in a shape MoleCode does not know.
 */
export function parseDraftScope(value: unknown): DraftScope | undefined | null {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object") return null;
  const s = value as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
  switch (s.kind) {
    case "level":
      return { kind: "level" };
    case "layer": {
      const layerId = text(s.layerId);
      return layerId ? { kind: "layer", layerId } : null;
    }
    case "module": {
      const layerId = text(s.layerId);
      const p = text(s.path);
      return layerId && p ? { kind: "module", layerId, path: p } : null;
    }
    case "call": {
      const fromId = text(s.fromId);
      const toId = text(s.toId);
      return fromId && toId ? { kind: "call", fromId, toId } : null;
    }
    default:
      return null;
  }
}

/** The modules a set of edits moves to another layer. */
export function movedAwayBy(deltas: readonly DesignDelta[]): Set<string> {
  return new Set(deltas.flatMap((d) => (d.op === "move-module" ? [d.module] : [])));
}

/** The files a split member stands for: a sub-layer's modules, or the module itself. */
export function memberModules(model: ArchitectureModel): (member: string) => string[] {
  return (member) => {
    const layer = findArchitectureLayer(model, member);
    return layer ? filesInLayer(layer) : [member];
  };
}

/** The layers a draft on `levelId` reshapes: the top-level layers, or the sub-layers of that layer. */
export function layersOnLevel(model: ArchitectureModel, levelId: string): ArchitectureLayerNode[] {
  return levelId === ARCHITECTURE_ROOT_ID ? model.layers : (findArchitectureLayer(model, levelId)?.children ?? []);
}

/** Shortens a sentence at a word boundary to at most `max` characters, the ellipsis included. */
export function fitSentence(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trim()}…`;
}

/** The draft as the map shows it: whether every edit still applies to the map as it is. */
export function withDraftPlacement(draft: DesignDraft, model: ArchitectureModel | undefined): DesignDraft {
  if (!model) return { ...draft, stale: true };
  const levelMissing = draft.levelId !== ARCHITECTURE_ROOT_ID && !findArchitectureLayer(model, draft.levelId);
  // Not only that the ids exist: a split whose layer gained a member, or a call that is already
  // there, no longer applies, and Build would refuse it.
  const missing =
    levelMissing ||
    draft.edits.some((e) => !validateDesignDelta(e.delta, model, movedAwayBy(draft.edits.map((x) => x.delta))).ok) ||
    findDraftConflicts(draft.edits.map((e) => e.delta), layersOnLevel(model, draft.levelId), memberModules(model)).length > 0;
  return { ...draft, stale: missing };
}

/**
 * What an edit is about, without its prose: two edits with the same key ask for the same change
 * (a call added twice with two reasons, a merge with its layers listed in another order).
 */
export function designEditKey(delta: DesignDelta): string {
  switch (delta.op) {
    case "add-layer":
      return `add-layer:${delta.parentId}:${delta.name.toLocaleLowerCase()}`;
    case "split-layer":
    case "rename-layer":
    case "remove-layer":
      return `${delta.op}:${delta.layerId}`;
    case "merge-layers":
      return `merge-layers:${[...delta.layerIds].sort().join(",")}`;
    case "move-module":
      return `move-module:${delta.module}`;
    case "add-call":
    case "remove-call":
      return `${delta.op}:${delta.fromId}->${delta.toId}`;
    case "change-behaviour":
      return `change-behaviour:${delta.layerId}:${delta.what.toLocaleLowerCase()}`;
  }
}

/**
 * What an edit does, without why: two edits with the same effect are the same change, whatever
 * reason each gives (a new layer's purpose is part of what it does). A drop holds this, so a reworded reason never brings it back, while
 * a rename to another name is a new change.
 */
export function designEffectKey(delta: DesignDelta): string {
  return JSON.stringify(delta, (key, value) => {
    // Why a change is made is prose; what a new layer is for (its purpose) is part of the change.
    if (key === "why" || key === "reason") return undefined;
    // Lists whose order changes nothing (the layers merged, a new layer's calls, a part's members,
    // the parts of a split) compare in one order.
    if (Array.isArray(value)) {
      return value.every((v) => typeof v === "string")
        ? [...value].sort()
        : [...value].sort((a, b) => designEffectKey(a as DesignDelta).localeCompare(designEffectKey(b as DesignDelta)));
    }
    return value;
  });
}

/** Every layer an edit leans on besides the one it reshapes (calls, moves, behaviour). */
function layersLeanedOn(delta: DesignDelta): string[] {
  switch (delta.op) {
    case "add-layer":
      return [...delta.calls, ...delta.calledBy];
    case "add-call":
    case "remove-call":
      return [delta.fromId, delta.toId];
    case "move-module":
      return [delta.toLayerId];
    case "change-behaviour":
    case "rename-layer":
    case "split-layer":
      return [delta.layerId];
    default:
      return [];
  }
}

/**
 * Whether a set of edits has one consistent end state: a layer reshaped (split, merged, renamed,
 * removed) at most once, a module moved at most once, and nothing leaning on a layer another edit
 * removes or merges away. Each conflict is one plain line naming the ids involved.
 */
export function findDraftConflicts(
  deltas: readonly DesignDelta[],
  /** The layers on the draft's level: a new name may not be one that an unchanged layer keeps. */
  siblings: ReadonlyArray<{ id: string; name: string }> = [],
  /** The modules a split member stands for (a sub-layer's files), when the map is at hand. */
  modulesOf: (member: string) => string[] = (member) => [member]
): string[] {
  const conflicts: string[] = [];
  const reshaped = new Map<string, number>();
  const moved = new Map<string, number>();
  const gone = new Map<string, string>();
  for (const d of deltas) {
    if (d.op === "split-layer" || d.op === "rename-layer" || d.op === "remove-layer") {
      reshaped.set(d.layerId, (reshaped.get(d.layerId) ?? 0) + 1);
    }
    if (d.op === "merge-layers") for (const id of d.layerIds) reshaped.set(id, (reshaped.get(id) ?? 0) + 1);
    if (d.op === "move-module") moved.set(d.module, (moved.get(d.module) ?? 0) + 1);
    if (d.op === "remove-layer") gone.set(d.layerId, "removed");
    if (d.op === "merge-layers") for (const id of d.layerIds) gone.set(id, "merged");
    if (d.op === "split-layer") gone.set(d.layerId, "split");
  }
  // Every layer the draft names anew (added, renamed, merged, the parts of a split) needs its own name.
  const named = new Map<string, number>();
  for (const d of deltas) {
    const names =
      d.op === "add-layer" || d.op === "rename-layer" || d.op === "merge-layers"
        ? [d.name]
        : d.op === "split-layer"
          ? d.parts.map((part) => part.name)
          : [];
    for (const n of names) named.set(n.toLocaleLowerCase(), (named.get(n.toLocaleLowerCase()) ?? 0) + 1);
  }
  for (const [n, count] of named) {
    if (count > 1) conflicts.push(`The name "${n}" is given to more than one layer; give each its own name.`);
  }
  for (const s of siblings) {
    const keeps = !reshaped.has(s.id);
    if (keeps && named.has(s.name.toLocaleLowerCase())) {
      conflicts.push(`The name "${s.name}" is already the name of layer ${s.id}, which stays; choose another name.`);
    }
  }
  for (const [id, count] of reshaped) {
    if (count > 1) conflicts.push(`Layer ${id} is split, merged, renamed or removed by more than one edit; keep one of them.`);
  }
  for (const [module, count] of moved) {
    if (count > 1) conflicts.push(`Module ${module} is moved by more than one edit; keep one of them.`);
  }
  // A module has one place in the end: a split that puts it in a part and a move that sends it
  // elsewhere cannot both happen.
  const placedBySplit = new Set(
    deltas.flatMap((d) => (d.op === "split-layer" ? d.parts.flatMap((part) => part.members.flatMap(modulesOf)) : []))
  );
  for (const module of moved.keys()) {
    if (placedBySplit.has(module)) conflicts.push(`Module ${module} is placed by a split and moved by another edit; keep one of them.`);
  }
  for (const d of deltas) {
    if (d.op === "remove-layer" || d.op === "merge-layers") continue;
    for (const id of layersLeanedOn(d)) {
      // A split names its own layer; that is the edit doing the splitting, not one leaning on it.
      if (d.op === "split-layer" && id === d.layerId) continue;
      const why = gone.get(id);
      if (why && !(d.op === "remove-call" && why === "removed")) {
        conflicts.push(`A ${d.op} edit uses layer ${id}, which another edit ${why}; drop one of them.`);
      }
    }
  }
  return Array.from(new Set(conflicts));
}

/** Prefix of the ghost card a new layer is drawn as on the map (the UI uses the same ids). */
export { GHOST_LAYER_PREFIX } from "./draft-ids.js";

/** The cards an edit is drawn on at its level. */
export function draftAnchorIds(edit: Pick<DesignDraftEdit, "id" | "delta">): string[] {
  const delta = edit.delta;
  switch (delta.op) {
    case "add-layer":
      return [ghostLayerId(edit.id)];
    case "split-layer":
      return [delta.layerId, ...delta.parts.map((_, i) => ghostLayerId(edit.id, i))];
    case "rename-layer":
    case "remove-layer":
    case "change-behaviour":
      return [delta.layerId];
    case "merge-layers":
      return [...delta.layerIds, ghostLayerId(edit.id)];
    case "move-module":
      return [delta.toLayerId];
    case "add-call":
    case "remove-call":
      return [delta.fromId, delta.toId];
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
 * The precise brief an agent gets for one edit: what to change in the design, which modules it
 * touches, why, and the edit itself as JSON, so nothing is lost in a summary.
 */
export function designEditInstruction(edit: DesignDraftEdit, model: ArchitectureModel): string {
  const d = edit.delta;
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
    case "change-behaviour":
      lines.push(
        d.module
          ? `Change what ${layer(d.layerId)} does, in the module ${d.module} the engineer pointed at, keeping its place in the design: ${d.what}`
          : `Change what ${layer(d.layerId)} does, keeping its place in the design: ${d.what}`
      );
      break;
  }
  if (edit.reason) lines.push(`Why: ${edit.reason}`);
  if (edit.affectedFiles.length > 0) lines.push(`Modules involved: ${edit.affectedFiles.slice(0, 40).join(", ")}${edit.affectedFiles.length > 40 ? ", …" : ""}`);
  lines.push("Design edit (JSON):", JSON.stringify(d));
  return lines.filter(Boolean).join("\n");
}

/** The draft's edits for an agent, each checked again against the map as it is now. */
export function resolveDraftForAgent(
  draft: DesignDraft | undefined,
  model: ArchitectureModel | undefined
): { ok: true; edits: DesignDraftEdit[] } | { ok: false; errors: DesignError[] } {
  if (!draft || !model) return { ok: false, errors: [{ code: "noDraft" }] };
  if (draft.edits.length === 0) return { ok: false, errors: [{ code: "draftEmpty" }] };
  const errors: DesignError[] = [];
  const edits: DesignDraftEdit[] = [];
  const movedAway = movedAwayBy(draft.edits.map((e) => e.delta));
  for (const edit of draft.edits) {
    const check = validateDesignDelta(edit.delta, model, movedAway);
    if (!check.ok) errors.push(...check.errors);
    else edits.push({ ...edit, delta: check.delta });
  }
  if (errors.length === 0 && findDraftConflicts(edits.map((e) => e.delta), layersOnLevel(model, draft.levelId), memberModules(model)).length > 0) {
    errors.push({ code: "editsConflict" });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, edits };
}

/**
 * What the agent reads before the edits: the reviewed edits are the change, the engineer's words
 * only constrain how it is made, and what they dropped stays out even if their words asked for it.
 */
export function draftBriefInstruction(
  draft: DesignDraft,
  nameOf: (layerId: string) => string = (id) => id,
  filesOf: (layerId: string) => string[] = () => []
): string {
  const lines = [
    "The engineer reviewed the design edits that follow on their architecture map and approved them. Build exactly those edits: they are the whole change."
  ];
  if (draft.intents.length > 0) {
    lines.push(
      "What the engineer said, in their own words (oldest first). Use it only for the constraints it states, such as what must stay unchanged, never to add a change that is not one of the edits:",
      ...draft.intents.map((intent) => `- ${intent}`)
    );
  }
  if (draft.dropped && draft.dropped.length > 0) {
    lines.push("The engineer looked at these changes and dropped them. Do not make them:", ...draft.dropped.map((d) => `- ${d.summary}`));
  }
  // Parts elsewhere on the map: only the ones the engineer let in may be changed, and only for this.
  const also = draft.alsoAffects ?? [];
  // Which code a part is, so the agent need not guess from its name.
  const codeOf = (layerId: string): string => {
    const files = filesOf(layerId);
    if (files.length === 0) return "";
    const shown = files.slice(0, BRIEF_FILES_SHOWN).join(", ");
    return files.length > BRIEF_FILES_SHOWN ? `. Its code: ${shown} and ${files.length - BRIEF_FILES_SHOWN} more files` : `. Its code: ${shown}`;
  };
  const included = also.filter((a) => a.included);
  const excluded = also.filter((a) => !a.included);
  if (included.length > 0) {
    lines.push(
      "The engineer let the change reach into these parts elsewhere in the code, only as far as it needs:",
      ...included.map((a) => `- ${nameOf(a.layerId)} (layer ${a.layerId}): ${a.why}${codeOf(a.layerId)}`)
    );
  }
  if (excluded.length > 0) {
    lines.push(
      "Do not change the code of these parts; the engineer kept the change out of them. If the edits cannot be made without them, change nothing there and say so in your summary:",
      ...excluded.map((a) => `- ${nameOf(a.layerId)} (layer ${a.layerId})${codeOf(a.layerId)}`)
    );
  }
  return lines.join("\n");
}

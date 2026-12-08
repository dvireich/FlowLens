import type { ArchitectureLayerNode, MoleCodeSnapshot } from "./types";

/** A name in an answer that is also on the map: a layer to show, or a module to open. */
export interface AnswerLink {
  kind: "layer" | "node";
  id: string;
  /** What the answer shows: the map's own name for it, never a longer code name. */
  label: string;
}

/** `src/a.ts:12`, `src/a.ts:12-40` and `src/a.ts#L12` all name the file `src/a.ts`. */
const LINE_SUFFIX = /(?::\d+(?:[-–]\d+)?|#L\d+(?:-L?\d+)?)$/;
const MIN_NAME_LENGTH = 3;

function baseName(filePath: string): string {
  return filePath.slice(filePath.lastIndexOf("/") + 1);
}

/** A name as written in an answer: in bold (a layer, by the skill) or in backticks (code). */
export type AnswerLinkLookup = (name: string, writtenAs: "bold" | "code") => AnswerLink | undefined;

/**
 * Finds the map element an answer names: a layer by its name, or a module by its code name, path
 * or file name. A name two different things share links to neither, so a link never takes the
 * reader to the wrong place.
 */
export function indexAnswerLinks(snapshot: MoleCodeSnapshot): AnswerLinkLookup {
  const layers = new Map<string, AnswerLink | null>();
  const code = new Map<string, AnswerLink | null>();
  const add = (into: Map<string, AnswerLink | null>, key: string, link: AnswerLink): void => {
    if (key.length < MIN_NAME_LENGTH) return;
    const known = into.get(key);
    if (known === undefined) into.set(key, link);
    else if (known && (known.kind !== link.kind || known.id !== link.id)) into.set(key, null);
  };

  const fileLinks = new Map<string, AnswerLink>();
  for (const node of snapshot.nodes ?? []) {
    if (!node.filePath || node.filePath === "external") continue;
    const path = node.filePath.replace(/\\/g, "/");
    if (!fileLinks.has(path)) fileLinks.set(path, { kind: "node", id: node.id, label: baseName(path) });
    add(code, node.name, { kind: "node", id: node.id, label: node.displayName || node.name });
  }
  for (const [path, link] of fileLinks) {
    add(code, path, link);
    add(code, baseName(path), link);
  }
  const walk = (level: ArchitectureLayerNode[]): void => {
    for (const layer of level) {
      add(layers, layer.name.toLowerCase(), { kind: "layer", id: layer.id, label: layer.name });
      walk(layer.children);
    }
  };
  walk(snapshot.architecture?.layers ?? []);

  return (name, writtenAs) => {
    const trimmed = name.trim().replace(/\\/g, "/").replace(/^\.\//, "");
    const asLayer = layers.get(trimmed.toLowerCase()) ?? undefined;
    const asCode = code.get(trimmed.replace(LINE_SUFFIX, "")) ?? undefined;
    return writtenAs === "bold" ? (asLayer ?? asCode) : (asCode ?? asLayer);
  };
}
/** The same lookup, built the first time an answer asks for a name rather than on every new map. */
export function lazyAnswerLinks(snapshot: MoleCodeSnapshot): AnswerLinkLookup {
  let lookup: AnswerLinkLookup | undefined;
  return (name, writtenAs) => (lookup ??= indexAnswerLinks(snapshot))(name, writtenAs);
}

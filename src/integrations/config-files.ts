import fs from "node:fs";
import path from "node:path";

/** What a config writer did, so callers can report "already up to date" instead of rewriting. */
export interface ConfigEdit {
  changed: boolean;
  backupPath?: string;
}

function skipString(text: string, start: number): number {
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === "\\") i += 2;
    else if (text[i] === '"') return i + 1;
    else i += 1;
  }
  return i;
}

/**
 * Removes // and /* *\/ comments and trailing commas, leaving strings untouched. VS Code and
 * Gemini CLI accept JSON with comments, so a strict parser would reject a valid user config.
 */
export function stripJsonComments(text: string): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    const next = text[i + 1];
    if (ch === '"') {
      const end = skipString(text, i);
      out += text.slice(i, end);
      i = end;
    } else if (ch === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i += 1;
    } else if (ch === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
    } else if (ch === "," && /^\s*[}\]]/.test(text.slice(i + 1, i + 200).replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ""))) {
      i += 1;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readTextIfExists(filePath: string): string | undefined {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : undefined;
}

/** Reads a JSON (or JSON-with-comments) config; a broken file is reported, never overwritten. */
export function readJsonConfig(filePath: string): Record<string, unknown> {
  const raw = readTextIfExists(filePath)?.replace(/^\uFEFF/, "");
  if (raw === undefined || raw.trim().length === 0) {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonComments(raw));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Can't update ${filePath}: it isn't valid JSON (${reason}). Fix or remove the file, then try again.`
    );
  }
  if (!isPlainObject(parsed)) {
    throw new Error(`Can't update ${filePath}: its top level isn't a JSON object.`);
  }
  return parsed;
}

/**
 * Writes through a temp file and a rename, so a crash never leaves half a config, and keeps the
 * original permissions (some of these files hold tokens).
 */
export function writeFileAtomically(filePath: string, content: string): void {
  // A config that is a symlink (dotfiles repos) is updated where it points, keeping the link.
  const target = fs.existsSync(filePath) ? fs.realpathSync(filePath) : filePath;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const existingMode = fs.existsSync(target) ? fs.statSync(target).mode & 0o777 : undefined;
  const tempPath = `${target}.molecode-${process.pid}-${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, content, { encoding: "utf8", mode: existingMode ?? 0o644 });
  try {
    fs.renameSync(tempPath, target);
  } catch (error) {
    fs.rmSync(tempPath, { force: true });
    throw error;
  }
}

/**
 * Sets (or removes, when `entry` is undefined) `<containerKey>.<entryName>` in a JSON config and
 * leaves every other key as it was. JSON can't keep comments, so a commented original is saved
 * next to the file before it is rewritten.
 */
export function editJsonConfigEntry(
  filePath: string,
  containerKey: string,
  entryName: string,
  entry: Record<string, unknown> | undefined
): ConfigEdit {
  const original = readTextIfExists(filePath);
  const config = readJsonConfig(filePath);
  const container = isPlainObject(config[containerKey])
    ? (config[containerKey] as Record<string, unknown>)
    : undefined;

  if (entry === undefined) {
    if (!container || !(entryName in container)) {
      return { changed: false };
    }
    delete container[entryName];
  } else {
    if (container && JSON.stringify(container[entryName]) === JSON.stringify(entry)) {
      return { changed: false };
    }
    config[containerKey] = { ...(container ?? {}), [entryName]: entry };
  }

  let backupPath: string | undefined;
  const originalText = original?.replace(/^\uFEFF/, "");
  if (originalText !== undefined && stripJsonComments(originalText) !== originalText) {
    backupPath = `${filePath}.molecode.bak`;
    fs.writeFileSync(backupPath, original!, "utf8");
  }
  writeFileAtomically(filePath, `${JSON.stringify(config, null, 2)}\n`);
  return { changed: true, ...(backupPath ? { backupPath } : {}) };
}

export function hasJsonConfigEntry(
  filePath: string,
  containerKey: string,
  entryName: string
): boolean {
  try {
    const container = readJsonConfig(filePath)[containerKey];
    return isPlainObject(container) && entryName in container;
  } catch {
    return false;
  }
}

function tomlTableName(line: string): string | undefined {
  const match = /^\s*\[\[?\s*([^\]]+?)\s*\]\]?\s*(?:#.*)?$/.exec(line);
  return match?.[1]?.replace(/\s*\.\s*/g, ".").replace(/["']/g, "");
}

/**
 * Removes every definition of one entry of a TOML table: its own `[table.name]` section (with
 * sub-tables such as `[table.name.env]`), a `name = { ... }` line inside `[table]`, and a root
 * `table.name = { ... }` line. Codex refuses a config that defines the same server twice.
 */
export function removeTomlTableEntry(text: string, table: string, name: string): string {
  const own = `${table}.${name}`;
  const inlineInParent = new RegExp(`^\\s*["']?${name}["']?\\s*=`);
  const dottedAtRoot = new RegExp(`^\\s*${table}\\s*\\.\\s*["']?${name}["']?\\s*=`);
  const kept: string[] = [];
  let currentTable = "";
  let skipping = false;

  for (const line of text.split(/\r?\n/)) {
    if (/^\s*\[/.test(line)) {
      currentTable = tomlTableName(line) ?? "";
      skipping = currentTable === own || currentTable.startsWith(`${own}.`);
    }
    const isOwnLine =
      skipping ||
      (currentTable === table && inlineInParent.test(line)) ||
      (currentTable === "" && dottedAtRoot.test(line));
    if (!isOwnLine) {
      kept.push(line);
    }
  }
  return kept.join("\n");
}

export function hasTomlTableEntry(text: string, table: string, name: string): boolean {
  return removeTomlTableEntry(text, table, name) !== text.split(/\r?\n/).join("\n");
}

/** A TOML basic string; JSON string escapes are a subset TOML accepts. */
export function tomlString(value: string): string {
  return JSON.stringify(value);
}

/** Replaces (or removes, when `block` is undefined) one TOML table entry; a new entry goes last. */
export function editTomlConfigEntry(
  filePath: string,
  table: string,
  name: string,
  block: string | undefined
): ConfigEdit {
  const original = readTextIfExists(filePath) ?? "";
  if (block === undefined && !hasTomlTableEntry(original, table, name)) {
    return { changed: false };
  }
  const rest = removeTomlTableEntry(original, table, name).trimEnd();
  const next =
    block === undefined
      ? rest.length > 0
        ? `${rest}\n`
        : ""
      : `${rest.length > 0 ? `${rest}\n\n` : ""}${block.trimEnd()}\n`;

  if (next === original.replace(/\r\n/g, "\n")) {
    return { changed: false };
  }
  writeFileAtomically(filePath, next);
  return { changed: true };
}

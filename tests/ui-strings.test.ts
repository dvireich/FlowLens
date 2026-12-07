import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const UI_DIR = path.join(process.cwd(), "src", "ui");

/** Words that are names, not prose: they read the same in every language. */
const NAMES = new Set([
  "MoleCode",
  "GitHub",
  "Copilot",
  "Azure",
  "DevOps",
  "Claude",
  "Code",
  "OpenAI",
  "Anthropic",
  "Gemini",
  "Ollama",
  "Google",
  "API",
  "MCP",
  "CLI",
  "PR",
  "JSON",
  "HTTP",
  "SSE"
]);

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "i18n" ? [] : sourceFiles(full);
    return /\.tsx$/.test(entry.name) ? [full] : [];
  });
}

function proseWords(text: string): string[] {
  return (text.match(/[A-Za-z]{2,}/g) ?? []).filter((w) => !NAMES.has(w));
}

/**
 * Visible English left in JSX: text between tags and user-facing attributes. Code samples,
 * identifiers and data come from variables, so a literal with two or more prose words is UI text.
 */
function hardcodedUiText(rawSource: string): string[] {
  const source = rawSource
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  const hits: string[] = [];
  const jsxText = /<([A-Za-z][\w.]*)\b[^<>]*?(?<!=)>([^<>{}]*[A-Za-z][^<>{}]*)</g;
  for (const match of source.matchAll(jsxText)) {
    if (["code", "pre", "kbd", "title", "style", "script"].includes(match[1])) continue;
    const text = match[2].replace(/\s+/g, " ").trim();
    if (proseWords(text).length >= 1 && !/[;=]|=>|\(\)/.test(text)) hits.push(text);
  }
  const attribute = /\b(?:title|aria-label|placeholder|alt|label|ariaLabel|tooltip|description)="([^"]*[A-Za-z][^"]*)"/g;
  for (const match of source.matchAll(attribute)) {
    // Prose has two words in a row; URLs, model ids, commands and sample values do not.
    if (/[A-Za-z]{2,} [A-Za-z]{2,}/.test(match[1]) && proseWords(match[1]).length >= 1) {
      hits.push(match[1]);
    }
  }
  return hits;
}

describe("UI strings come from the translation catalog", () => {
  it("leaves no hardcoded English text in any component", () => {
    const report = sourceFiles(UI_DIR).flatMap((file) =>
      hardcodedUiText(fs.readFileSync(file, "utf8")).map(
        (text) => `${path.relative(UI_DIR, file)}: "${text}"`
      )
    );
    expect(report).toEqual([]);
  });
});

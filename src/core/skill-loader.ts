import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const cache = new Map<string, string>();

/**
 * Loads `skills/<name>/SKILL.md`, resolving across the source checkout, `dist/` and
 * `.github/extensions/molecode/`, or returns `fallback` when the file is not shipped.
 */
export function loadSkillMarkdown(skillName: string, fallback: string): string {
  const cached = cache.get(skillName);
  if (cached !== undefined) return cached;

  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "skills", skillName, "SKILL.md"),
    path.resolve(here, "..", "skills", skillName, "SKILL.md"),
    path.resolve(here, "..", "..", "skills", skillName, "SKILL.md"),
    path.resolve(process.cwd(), "skills", skillName, "SKILL.md")
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        const text = fs.readFileSync(candidate, "utf8").trim();
        cache.set(skillName, text);
        return text;
      }
    } catch {
      // Try the next candidate path
    }
  }
  cache.set(skillName, fallback);
  return fallback;
}

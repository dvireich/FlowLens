import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const CONTRIBUTOR_SKILLS_DIR = path.join(ROOT, ".github", "skills");
const PRODUCT_SKILLS_DIR = path.join(ROOT, "skills");
const EXPECTED_CONTRIBUTOR_SKILLS = [
  "molecode-product-spirit",
  "molecode-ui-quality",
  "molecode-ai-operations",
  "molecode-delivery",
  "molecode-release-and-readme"
];
const POINTER_FILES = ["CLAUDE.md", "GEMINI.md", ".github/copilot-instructions.md", ".cursor/rules/molecode.mdc"];
/** Agent Skills spec: lowercase letters, digits and hyphens, matching the folder, at most 64 characters. */
const SKILL_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_SKILL_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 1024;
/** A backticked path into the repository, e.g. `src/ui/chromeSafeZone.tsx`; placeholders and globs are skipped. */
const REPO_PATH = /^(?:src|tests|scripts|docs|skills|assets|\.github|\.cursor)\/[^\s*<>]+$/;

function read(relativePath: string): string {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

function parseFrontmatter(markdown: string): Record<string, string> | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(markdown);
  if (!match) return null;
  const fields: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const field = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (!field) return null;
    fields[field[1]] = field[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return fields;
}

function skillDirs(dir: string): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

function brokenReferences(relativeFile: string): string[] {
  const text = read(relativeFile);
  const broken: string[] = [];
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(?:[a-z]+:|#)/i.test(target)) continue;
    const resolved = path.resolve(path.dirname(path.join(ROOT, relativeFile)), target.split("#")[0]);
    if (!fs.existsSync(resolved)) broken.push(`link ${target}`);
  }
  for (const [, code] of text.matchAll(/`([^`\n]+)`/g)) {
    const candidate = code.replace(/\/$/, "");
    if (REPO_PATH.test(candidate) && !fs.existsSync(path.join(ROOT, candidate))) broken.push(`path ${code}`);
  }
  return broken;
}

describe("AI agent guidance", () => {
  it("AGENTS.md is the entry point and links every contributor skill", () => {
    const agents = read("AGENTS.md");
    for (const skill of EXPECTED_CONTRIBUTOR_SKILLS) {
      expect(agents, skill).toContain(`.github/skills/${skill}/SKILL.md`);
    }
  });

  it("every tool-specific file only points to AGENTS.md", () => {
    for (const file of POINTER_FILES) {
      expect(read(file), file).toContain("AGENTS.md");
    }
    expect(parseFrontmatter(read(".cursor/rules/molecode.mdc"))?.alwaysApply).toBe("true");
  });

  it("every skill has valid frontmatter whose name matches its folder", () => {
    const contributorSkills = skillDirs(CONTRIBUTOR_SKILLS_DIR);
    expect(contributorSkills).toEqual(expect.arrayContaining(EXPECTED_CONTRIBUTOR_SKILLS));
    const all = [
      ...contributorSkills.map((name) => path.join(CONTRIBUTOR_SKILLS_DIR, name)),
      ...skillDirs(PRODUCT_SKILLS_DIR).map((name) => path.join(PRODUCT_SKILLS_DIR, name))
    ];
    for (const dir of all) {
      const label = path.relative(ROOT, dir);
      const skillFile = path.join(dir, "SKILL.md");
      expect(fs.existsSync(skillFile), `${label}/SKILL.md exists`).toBe(true);
      const frontmatter = parseFrontmatter(fs.readFileSync(skillFile, "utf8"));
      expect(frontmatter, `${label} frontmatter`).not.toBeNull();
      const { name = "", description = "" } = frontmatter ?? {};
      expect(name, `${label} name`).toBe(path.basename(dir));
      expect(SKILL_NAME.test(name) && name.length <= MAX_SKILL_NAME_LENGTH, `${label} name format`).toBe(true);
      expect(description.length > 0 && description.length <= MAX_DESCRIPTION_LENGTH, `${label} description`).toBe(true);
    }
  });

  it("the guidance only cites files that exist", () => {
    const guidance = [
      "AGENTS.md",
      ...POINTER_FILES,
      ...skillDirs(CONTRIBUTOR_SKILLS_DIR).map((name) => `.github/skills/${name}/SKILL.md`)
    ];
    for (const file of guidance) {
      expect(brokenReferences(file), file).toEqual([]);
    }
  });
});

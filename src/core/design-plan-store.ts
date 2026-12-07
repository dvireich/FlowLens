import fs from "node:fs";
import path from "node:path";
import type { DesignPlan } from "./types.js";

/** Design proposals live with the repository, one JSON file each, so they survive restarts. */
export const DESIGN_PLANS_DIR = path.join(".molecode", "plans");

const PLAN_ID = /^plan-[a-z0-9]{8}$/;

export function isDesignPlanId(id: string): boolean {
  return PLAN_ID.test(id);
}

function planPath(repoPath: string, id: string): string {
  if (!isDesignPlanId(id)) throw new Error(`Invalid plan id: ${id}`);
  return path.join(repoPath, DESIGN_PLANS_DIR, `${id}.json`);
}

function isPlan(value: unknown): value is DesignPlan {
  const p = value as Partial<DesignPlan> | null;
  return Boolean(
    p &&
      typeof p.id === "string" &&
      isDesignPlanId(p.id) &&
      p.delta &&
      typeof p.delta === "object" &&
      typeof (p.delta as { op?: unknown }).op === "string"
  );
}

/** Every saved plan of a repository, oldest first; unreadable files are skipped. */
export function loadDesignPlans(repoPath: string): DesignPlan[] {
  const dir = path.join(repoPath, DESIGN_PLANS_DIR);
  let names: string[];
  try {
    names = fs.readdirSync(dir).filter((n) => n.endsWith(".json"));
  } catch {
    return [];
  }
  const plans: DesignPlan[] = [];
  for (const name of names) {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
      if (isPlan(parsed)) plans.push(parsed);
    } catch {
      // A half-written or hand-edited file is left alone rather than breaking the map.
    }
  }
  return plans.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

export function saveDesignPlan(repoPath: string, plan: DesignPlan): void {
  const file = planPath(repoPath, plan.id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(plan, null, 2)}\n`);
  fs.renameSync(tmp, file);
}

export function deleteDesignPlan(repoPath: string, id: string): void {
  try {
    fs.rmSync(planPath(repoPath, id), { force: true });
  } catch {
    // Already gone.
  }
}

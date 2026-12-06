import fs from "node:fs";
import path from "node:path";
import type { ArchNode, SubsystemInfo } from "./types.js";

const IGNORED_SEGMENTS = new Set([
  ".git",
  ".github",
  "node_modules",
  "dist",
  "build",
  "out",
  "coverage",
  ".next",
  ".nuxt",
  "bin",
  "obj",
  ".venv",
  "venv",
  "__pycache__",
  ".flowlens",
  "test-results",
  "playwright-report",
  "scripts",
  "test",
  "tests",
  "__tests__",
  "e2e"
]);

const MONOREPO_CONTAINER_KINDS: Record<string, SubsystemInfo["kind"]> = {
  services: "service",
  microservices: "service",
  apps: "service",
  packages: "package",
  libs: "package"
};

const ACRONYMS = new Set([
  "api",
  "ui",
  "cli",
  "sdk",
  "mcp",
  "db",
  "sql",
  "http",
  "auth",
  "sso",
  "jwt",
  "ai",
  "ml",
  "io"
]);

export function isSubsystemManifestPath(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, "/");
  const segments = norm.split("/");
  for (let i = 0; i < segments.length - 1; i++) {
    if (IGNORED_SEGMENTS.has(segments[i]!.toLowerCase())) {
      return false;
    }
  }
  const base = path.posix.basename(norm);
  const lowerBase = base.toLowerCase();
  return (
    lowerBase.endsWith(".csproj") ||
    lowerBase.endsWith(".fsproj") ||
    lowerBase === "package.json" ||
    lowerBase === "pyproject.toml" ||
    lowerBase === "go.mod" ||
    lowerBase === "cargo.toml"
  );
}

function classifyManifestKind(
  manifestRelPath: string,
  rootPath: string
): SubsystemInfo["kind"] {
  const lower = path.posix.basename(manifestRelPath).toLowerCase();
  if (lower.endsWith(".csproj") || lower.endsWith(".fsproj")) {
    return "dotnet";
  }
  if (lower === "pyproject.toml") {
    return "python";
  }
  if (lower === "go.mod") {
    return "go";
  }
  if (lower === "cargo.toml") {
    return "rust";
  }
  if (rootPath.startsWith("packages/") || rootPath.startsWith("libs/")) {
    return "package";
  }
  if (rootPath.startsWith("services/") || rootPath.startsWith("microservices/")) {
    return "service";
  }
  return "node";
}

function humanizeSubsystemName(rootPath: string, manifestPath?: string): string {
  let rawBase = path.posix.basename(rootPath);
  if (manifestPath) {
    const ext = path.posix.extname(manifestPath);
    if (ext.toLowerCase() === ".csproj" || ext.toLowerCase() === ".fsproj") {
      rawBase = path.posix.basename(manifestPath, ext);
    }
  }

  const words = rawBase
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);

  if (words.length === 0) {
    return rootPath;
  }

  return words
    .map((w) => {
      const low = w.toLowerCase();
      if (low === "api" || low === "ui" || low === "cli" || low === "sdk" || low === "mcp") {
        return low.toUpperCase();
      }
      if (ACRONYMS.has(low) && w === w.toUpperCase()) {
        return w;
      }
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(" ");
}

function buildSubsystemId(rootPath: string): string {
  return rootPath
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function scanWorkingTreeManifestPaths(repoPath: string): string[] {
  const manifests: string[] = [];
  const walk = (dir: string, relPrefix = ""): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (IGNORED_SEGMENTS.has(entry.name.toLowerCase())) {
          continue;
        }
        walk(
          path.join(dir, entry.name),
          relPrefix ? `${relPrefix}/${entry.name}` : entry.name
        );
      } else if (entry.isFile()) {
        const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        if (isSubsystemManifestPath(relPath)) {
          manifests.push(relPath);
        }
      }
    }
  };
  walk(repoPath);
  manifests.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return manifests;
}

interface CandidateSubsystem {
  id: string;
  name: string;
  rootPath: string;
  kind: SubsystemInfo["kind"];
}

export function detectSubsystems(
  nodes: ArchNode[],
  allFilePaths: string[],
  manifestPaths: string[] = []
): SubsystemInfo[] {
  const candidatesByRoot = new Map<string, CandidateSubsystem>();

  for (const rawManifest of manifestPaths) {
    const norm = rawManifest.replace(/\\/g, "/");
    if (!isSubsystemManifestPath(norm)) {
      continue;
    }
    const dir = path.posix.dirname(norm);
    if (!dir || dir === ".") {
      continue;
    }
    if (!candidatesByRoot.has(dir)) {
      candidatesByRoot.set(dir, {
        id: buildSubsystemId(dir),
        name: humanizeSubsystemName(dir, norm),
        rootPath: dir,
        kind: classifyManifestKind(norm, dir)
      });
    }
  }

  const allPaths = new Set<string>(allFilePaths.map((p) => p.replace(/\\/g, "/")));
  for (const node of nodes) {
    if (node.kind !== "external" && node.filePath) {
      allPaths.add(node.filePath.replace(/\\/g, "/"));
    }
  }

  for (const filePath of allPaths) {
    const segments = filePath.split("/");
    if (segments.length < 3) {
      continue;
    }
    const container = segments[0]!.toLowerCase();
    const containerKind = MONOREPO_CONTAINER_KINDS[container];
    if (!containerKind) {
      continue;
    }
    const subFolder = segments[1]!;
    if (!subFolder || IGNORED_SEGMENTS.has(subFolder.toLowerCase())) {
      continue;
    }
    const rootPath = `${segments[0]}/${subFolder}`;
    if (!candidatesByRoot.has(rootPath)) {
      candidatesByRoot.set(rootPath, {
        id: buildSubsystemId(rootPath),
        name: humanizeSubsystemName(rootPath),
        rootPath,
        kind: containerKind
      });
    }
  }

  if (candidatesByRoot.size < 2) {
    for (const node of nodes) {
      delete node.subsystemId;
    }
    return [];
  }

  // Sort candidates longest-rootPath-first so nested packages match their deepest root
  const sortedCandidates = Array.from(candidatesByRoot.values()).sort((a, b) => {
    if (b.rootPath.length !== a.rootPath.length) {
      return b.rootPath.length - a.rootPath.length;
    }
    return a.rootPath < b.rootPath ? -1 : a.rootPath > b.rootPath ? 1 : 0;
  });

  // Ensure unique IDs across distinct rootPaths
  const seenIds = new Set<string>();
  for (const cand of sortedCandidates) {
    let uniqueId = cand.id;
    let suffix = 2;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${cand.id}-${suffix}`;
      suffix += 1;
    }
    cand.id = uniqueId;
    seenIds.add(uniqueId);
  }

  const nodeAssignments = new Map<ArchNode, CandidateSubsystem>();
  const countsByRoot = new Map<string, { nodeCount: number; changedCount: number }>();

  for (const node of nodes) {
    if (node.kind === "external") {
      continue;
    }
    const normPath = node.filePath.replace(/\\/g, "/");
    let matched: CandidateSubsystem | undefined;
    for (const cand of sortedCandidates) {
      if (normPath.startsWith(`${cand.rootPath}/`)) {
        matched = cand;
        break;
      }
    }
    if (!matched) {
      continue;
    }
    nodeAssignments.set(node, matched);
    const stat = countsByRoot.get(matched.rootPath) ?? {
      nodeCount: 0,
      changedCount: 0
    };
    stat.nodeCount += 1;
    if (node.diffStatus !== "unchanged") {
      stat.changedCount += 1;
    }
    countsByRoot.set(matched.rootPath, stat);
  }

  const activeRoots = Array.from(countsByRoot.entries()).filter(
    ([, c]) => c.nodeCount > 0
  );

  if (activeRoots.length < 2) {
    for (const node of nodes) {
      delete node.subsystemId;
    }
    return [];
  }

  for (const node of nodes) {
    const assigned = nodeAssignments.get(node);
    if (assigned) {
      node.subsystemId = assigned.id;
    } else {
      delete node.subsystemId;
    }
  }

  const subsystems: SubsystemInfo[] = activeRoots
    .map(([rootPath, stat]) => {
      const cand = candidatesByRoot.get(rootPath)!;
      return {
        id: cand.id,
        name: cand.name,
        rootPath: cand.rootPath,
        kind: cand.kind,
        nodeCount: stat.nodeCount,
        changedCount: stat.changedCount
      };
    })
    .sort((a, b) => (a.rootPath < b.rootPath ? -1 : a.rootPath > b.rootPath ? 1 : 0));

  return subsystems;
}

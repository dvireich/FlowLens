import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { normalizeLocalPathInput } from "../core/target-resolver.js";
import { notADirectory, notReadable, pathNotFound } from "../core/target-errors.js";

export interface DirectoryEntry {
  name: string;
  path: string;
  isGitRepository: boolean;
}

/** One folder's sub-folders, for picking a folder to open. Files are never listed or read. */
export interface DirectoryListing {
  path: string;
  /** Absent at a filesystem root. */
  parent?: string;
  isGitRepository: boolean;
  entries: DirectoryEntry[];
  home: string;
  /** Where browsing can start: drives on Windows, `/` elsewhere. */
  roots: string[];
}

/** Folders past this many are left out; nobody picks from a longer list. */
const MAX_ENTRIES = 500;

function isGitRepositoryFolder(dirPath: string): boolean {
  // `.git` is a folder in a clone and a file in a worktree or submodule.
  return fs.existsSync(path.join(dirPath, ".git"));
}

function listRoots(platform: NodeJS.Platform): string[] {
  if (platform !== "win32") return ["/"];
  const drives: string[] = [];
  for (let code = "A".charCodeAt(0); code <= "Z".charCodeAt(0); code += 1) {
    const drive = `${String.fromCharCode(code)}:\\`;
    if (fs.existsSync(drive)) drives.push(drive);
  }
  return drives;
}

/** Lists the folders in a folder, git repositories marked; hidden folders are left out. */
export function listDirectory(
  requestedPath: string | undefined,
  options: { homeDir?: string; platform?: NodeJS.Platform } = {}
): DirectoryListing {
  const home = options.homeDir ?? os.homedir();
  const platform = options.platform ?? process.platform;
  const typed = requestedPath?.trim() ? normalizeLocalPathInput(requestedPath, home) : home;
  const dirPath = path.resolve(home, typed);
  if (!fs.existsSync(dirPath)) {
    throw pathNotFound(dirPath);
  }
  if (!fs.statSync(dirPath).isDirectory()) {
    throw notADirectory(dirPath);
  }

  const entries: DirectoryEntry[] = [];
  let dirents: fs.Dirent[];
  try {
    dirents = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    throw notReadable(dirPath);
  }
  for (const dirent of dirents) {
    if (dirent.name.startsWith(".")) continue;
    const childPath = path.join(dirPath, dirent.name);
    let isDirectory = dirent.isDirectory();
    if (!isDirectory && dirent.isSymbolicLink()) {
      try {
        isDirectory = fs.statSync(childPath).isDirectory();
      } catch {
        isDirectory = false;
      }
    }
    if (!isDirectory) continue;
    entries.push({
      name: dirent.name,
      path: childPath,
      isGitRepository: isGitRepositoryFolder(childPath)
    });
    if (entries.length >= MAX_ENTRIES) break;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

  const parent = path.dirname(dirPath);
  return {
    path: dirPath,
    ...(parent !== dirPath ? { parent } : {}),
    isGitRepository: isGitRepositoryFolder(dirPath),
    entries,
    home,
    roots: listRoots(platform)
  };
}

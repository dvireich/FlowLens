/** Why a target could not be opened; the UI words each one in the user's language. */
export type TargetErrorCode =
  | "path_not_found"
  | "not_a_directory"
  | "not_git_repository"
  | "not_readable"
  | "empty_target";

/** A target that cannot be opened; the map that is on screen stays. */
export class TargetResolutionError extends Error {
  readonly code: TargetErrorCode;
  readonly targetPath: string;

  constructor(code: TargetErrorCode, targetPath: string, message: string) {
    super(message);
    this.name = "TargetResolutionError";
    this.code = code;
    this.targetPath = targetPath;
  }
}

export function pathNotFound(targetPath: string): TargetResolutionError {
  return new TargetResolutionError(
    "path_not_found",
    targetPath,
    `Target path or reference not found: ${targetPath}`
  );
}

export function notADirectory(targetPath: string): TargetResolutionError {
  return new TargetResolutionError(
    "not_a_directory",
    targetPath,
    `Not a folder: ${targetPath}`
  );
}

export function notGitRepository(targetPath: string): TargetResolutionError {
  return new TargetResolutionError(
    "not_git_repository",
    targetPath,
    `Branches, comparisons and pull requests need a git repository; ${targetPath} is a plain folder.`
  );
}

export function notReadable(targetPath: string): TargetResolutionError {
  return new TargetResolutionError(
    "not_readable",
    targetPath,
    `MoleCode is not allowed to read ${targetPath}.`
  );
}

export function emptyTarget(targetPath: string): TargetResolutionError {
  return new TargetResolutionError(
    "empty_target",
    targetPath,
    `No code MoleCode can read was found in ${targetPath}.`
  );
}

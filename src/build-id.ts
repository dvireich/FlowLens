declare const __MOLECODE_BUILD_ID__: string | undefined;

/**
 * Which version of the source this bundle was built from (`scripts/build-id.mjs`); "dev" when it
 * runs unbundled (tests, a dev server), where it cannot be compared.
 */
export const BUILD_ID: string =
  typeof __MOLECODE_BUILD_ID__ === "string" ? __MOLECODE_BUILD_ID__ : "dev";

/**
 * True when the page and its server come from different builds: the files were updated (an
 * extension reinstalled) while an older server kept running.
 */
export function isStaleServer(pageBuildId: string, serverBuildId: string | undefined): boolean {
  if (pageBuildId === "dev") return false;
  // A server too old to report its build predates this check, so it is older than the page.
  if (serverBuildId === undefined) return true;
  return serverBuildId !== "dev" && serverBuildId !== pageBuildId;
}

import { useCallback, useEffect, useState } from "react";
import { ArrowUp, Folder, FolderGit2, Home, HardDrive, X } from "lucide-react";
import { listDirectory, targetErrorMessage } from "../api";
import { useT } from "../i18n";
import type { DirectoryListing, RecentTarget } from "../types";

export interface DirectoryBrowserProps {
  /** Folders opened lately; browsing can start from any of them. */
  recentFolders: RecentTarget[];
  disabled: boolean;
  onOpen: (folderPath: string) => void;
  onClose: () => void;
}

/**
 * Picks a folder on this computer. A web page cannot open the system's folder dialog, so the
 * MoleCode server lists folders (names only, never file contents) and the user walks them.
 */
export function DirectoryBrowser({
  recentFolders,
  disabled,
  onOpen,
  onClose
}: DirectoryBrowserProps) {
  const t = useT();
  const [listing, setListing] = useState<DirectoryListing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const browse = useCallback(async (dirPath?: string) => {
    setLoading(true);
    setError(null);
    try {
      setListing(await listDirectory(dirPath));
    } catch (err) {
      setError(targetErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void browse();
  }, [browse]);

  return (
    <div
      className="fl-dir-browser"
      data-testid="directory-browser"
      role="group"
      aria-label={t("omnibar.browser.label")}
    >
      <div className="fl-dir-browser-bar">
        <button
          type="button"
          className="fl-dir-browser-icon-btn"
          onClick={() => listing?.parent && void browse(listing.parent)}
          disabled={!listing?.parent || loading}
          title={t("omnibar.browser.up")}
          aria-label={t("omnibar.browser.up")}
          data-testid="directory-up"
        >
          <ArrowUp size={12} />
        </button>
        <button
          type="button"
          className="fl-dir-browser-icon-btn"
          onClick={() => void browse(listing?.home)}
          disabled={loading}
          title={t("omnibar.browser.home")}
          aria-label={t("omnibar.browser.home")}
        >
          <Home size={12} />
        </button>
        <span
          className="fl-dir-browser-path"
          dir="ltr"
          title={listing?.path}
          data-testid="directory-path"
        >
          {listing?.path ?? ""}
        </span>
        <button
          type="button"
          className="fl-dir-browser-icon-btn"
          onClick={onClose}
          title={t("omnibar.browser.close")}
          aria-label={t("omnibar.browser.close")}
        >
          <X size={12} />
        </button>
      </div>

      {((listing?.roots.length ?? 0) > 1 || recentFolders.length > 0) && (
        <div className="fl-dir-browser-starts">
          {(listing?.roots.length ?? 0) > 1 &&
            listing!.roots.map((root) => (
              <button
                key={root}
                type="button"
                className="fl-dir-browser-start"
                onClick={() => void browse(root)}
                dir="ltr"
              >
                <HardDrive size={11} />
                <span>{root}</span>
              </button>
            ))}
          {recentFolders.map((r) => (
            <button
              key={r.id}
              type="button"
              className="fl-dir-browser-start"
              onClick={() => void browse(r.repoPath)}
              title={r.repoPath}
              dir="auto"
            >
              {r.isGitRepository ? <FolderGit2 size={11} /> : <Folder size={11} />}
              <span>{r.repoName}</span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="fl-target-inline-error" role="alert" dir="auto">
          {error}
        </p>
      )}

      <div className="fl-dir-browser-list" aria-busy={loading}>
        {loading && !listing ? (
          <p className="fl-sidebar-omni-empty">{t("omnibar.browser.loading")}</p>
        ) : listing && listing.entries.length === 0 ? (
          <p className="fl-sidebar-omni-empty">{t("omnibar.browser.empty")}</p>
        ) : (
          listing?.entries.map((entry) => (
            <button
              key={entry.path}
              type="button"
              className="fl-sidebar-omni-row"
              data-testid="directory-entry"
              data-name={entry.name}
              onClick={() => void browse(entry.path)}
            >
              {entry.isGitRepository ? <FolderGit2 size={12} /> : <Folder size={12} />}
              <span className="fl-sidebar-omni-row-text" dir="auto">
                {entry.name}
              </span>
              {entry.isGitRepository && (
                <span className="fl-mini-tag is-emerald">{t("omnibar.browser.gitTag")}</span>
              )}
            </button>
          ))
        )}
      </div>

      <button
        type="button"
        className="fl-btn fl-btn-primary fl-btn-sm fl-dir-browser-open"
        data-testid="directory-open"
        disabled={!listing || loading || disabled}
        onClick={() => listing && onOpen(listing.path)}
      >
        {listing?.isGitRepository ? <FolderGit2 size={12} /> : <Folder size={12} />}
        <span>{t("omnibar.browser.openThis")}</span>
      </button>
    </div>
  );
}

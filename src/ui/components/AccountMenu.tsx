import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronUp,
  ExternalLink,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  UserCheck,
  X
} from "lucide-react";
import type { AuthStatusPayload, ConnectedAccountProfile } from "../types";
import { ExternalServiceEmblem } from "./ExternalServiceIcon";

export interface AccountMenuProps {
  authStatus: AuthStatusPayload | null;
  collapsed: boolean;
  onConnect: (params: {
    provider: "github" | "azdo";
    mode?: "ambient" | "token" | "web";
    token?: string;
    hostOrOrg?: string;
  }) => Promise<void>;
  onDisconnect: (provider: "github" | "azdo") => Promise<void>;
}

function getInitials(profile?: ConnectedAccountProfile | null): string {
  const raw = profile?.name || profile?.login || profile?.email || "";
  if (!raw) return "?";
  const parts = raw
    .replace(/@.*$/, "")
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return raw.slice(0, 2).toUpperCase();
}

function formatAuthSourceLabel(source: string): string {
  switch (source) {
    case "gh-cli":
      return "GitHub CLI";
    case "git-credential":
      return "Git Credentials";
    case "token":
      return "Personal Token";
    case "env":
      return "Environment";
    case "az-cli":
      return "Azure CLI";
    case "signed-out":
      return "Signed out";
    default:
      return "Not connected";
  }
}

function AvatarCircle({
  profile,
  size = 28
}: {
  profile: ConnectedAccountProfile | null;
  size?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [profile?.avatarUrl]);

  if (profile?.connected && profile.avatarUrl && !imgFailed) {
    return (
      <span
        className="fl-account-avatar-wrap is-connected"
        style={{ width: `${size}px`, height: `${size}px` }}
      >
        <img
          src={profile.avatarUrl}
          alt={profile.name || profile.login || "Connected user"}
          className="fl-account-avatar-img"
          onError={() => setImgFailed(true)}
        />
        <span className="fl-account-online-dot" />
      </span>
    );
  }

  return (
    <span
      className={`fl-account-avatar-wrap ${
        profile?.connected ? "is-connected" : "is-guest"
      }`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <span className="fl-account-monogram">
        {profile?.connected ? getInitials(profile) : <LogIn size={13} />}
      </span>
      {profile?.connected && <span className="fl-account-online-dot" />}
    </span>
  );
}

export function AccountMenu({
  authStatus,
  collapsed,
  onConnect,
  onDisconnect
}: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const [busyProvider, setBusyProvider] = useState<"github" | "azdo" | null>(
    null
  );
  const [tokenFormProvider, setTokenFormProvider] = useState<
    "github" | "azdo" | null
  >(null);
  const [tokenValue, setTokenValue] = useState("");
  const [hostOrOrgValue, setHostOrOrgValue] = useState("");
  const [anchorRect, setAnchorRect] = useState<{
    top: number;
    bottom: number;
    left: number;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const gh = authStatus?.github ?? null;
  const az = authStatus?.azdo ?? null;
  const primary = gh?.connected ? gh : az?.connected ? az : null;
  const connectedCount = (gh?.connected ? 1 : 0) + (az?.connected ? 1 : 0);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  const toggleMenu = () => {
    if (!open && triggerRef.current) {
      const r = triggerRef.current.getBoundingClientRect();
      setAnchorRect({ top: r.top, bottom: r.bottom, left: r.left });
    }
    setOpen((v) => !v);
    setTokenFormProvider(null);
    setTokenValue("");
  };

  const handleDisconnect = async (provider: "github" | "azdo") => {
    setBusyProvider(provider);
    try {
      await onDisconnect(provider);
    } finally {
      setBusyProvider(null);
    }
  };

  const handleQuickConnect = async (
    provider: "github" | "azdo",
    mode: "ambient" | "web"
  ) => {
    setBusyProvider(provider);
    try {
      await onConnect({ provider, mode });
    } finally {
      setBusyProvider(null);
    }
  };

  const handleTokenSubmit = async (
    e: React.FormEvent,
    provider: "github" | "azdo"
  ) => {
    e.preventDefault();
    if (!tokenValue.trim()) return;
    setBusyProvider(provider);
    try {
      await onConnect({
        provider,
        mode: "token",
        token: tokenValue.trim(),
        hostOrOrg: hostOrOrgValue.trim() || undefined
      });
      setTokenValue("");
      setTokenFormProvider(null);
    } finally {
      setBusyProvider(null);
    }
  };

  const renderProviderCard = (
    provider: "github" | "azdo",
    profile: ConnectedAccountProfile | null
  ) => {
    const isGh = provider === "github";
    const title = isGh ? "GitHub" : "Azure DevOps";
    const isBusy = busyProvider === provider;
    const showTokenForm = tokenFormProvider === provider;

    return (
      <div
        key={provider}
        className={`fl-acct-provider-card ${
          profile?.connected ? "is-connected" : "is-disconnected"
        }`}
      >
        <div className="fl-acct-provider-top">
          <div className="fl-acct-provider-id">
            <ExternalServiceEmblem
              kind={isGh ? "github" : "azure-devops"}
              size={30}
            />
            <div className="fl-acct-provider-meta">
              <div className="fl-acct-provider-title-row">
                <strong>{title}</strong>
                <span
                  className={`fl-acct-status-pill ${
                    profile?.connected ? "is-on" : "is-off"
                  }`}
                >
                  {profile?.connected
                    ? formatAuthSourceLabel(profile.authSource)
                    : profile?.disconnectedByUser
                      ? "Signed out"
                      : "Not signed in"}
                </span>
              </div>

              {profile?.connected ? (
                <div className="fl-acct-user-line">
                  <AvatarCircle profile={profile} size={18} />
                  <span className="fl-acct-user-handle">
                    {profile.name
                      ? `${profile.name}${
                          profile.login ? ` (@${profile.login})` : ""
                        }`
                      : profile.login
                        ? `@${profile.login}`
                        : profile.email || "Authenticated Account"}
                  </span>
                  {profile.profileUrl && (
                    <a
                      href={profile.profileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="fl-acct-ext-link"
                      title="Open profile"
                    >
                      <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              ) : (
                <p className="fl-acct-disconnected-sub">
                  {isGh
                    ? "Sign in to load private GitHub PRs and merge directly."
                    : "Sign in to inspect Azure DevOps PRs and branches."}
                </p>
              )}
            </div>
          </div>

          {profile?.connected ? (
            <button
              type="button"
              className="fl-acct-signout-btn"
              disabled={isBusy}
              onClick={() => void handleDisconnect(provider)}
            >
              {isBusy ? (
                <Loader2 size={12} className="fl-spin" />
              ) : (
                <LogOut size={12} />
              )}
              <span>Sign out</span>
            </button>
          ) : (
            <div className="fl-acct-signin-actions">
              <button
                type="button"
                className="fl-acct-signin-btn is-primary"
                disabled={isBusy}
                onClick={() => void handleQuickConnect(provider, "ambient")}
                title="Detect signed-in CLI or Git Credential Manager account"
              >
                {isBusy ? (
                  <Loader2 size={12} className="fl-spin" />
                ) : (
                  <RefreshCw size={12} />
                )}
                <span>Sign in</span>
              </button>
              <button
                type="button"
                className="fl-acct-signin-btn"
                disabled={isBusy}
                onClick={() => {
                  setTokenFormProvider(showTokenForm ? null : provider);
                  setTokenValue("");
                  setHostOrOrgValue(profile?.hostOrOrg ?? "");
                }}
                title="Sign in with Personal Access Token"
              >
                <KeyRound size={12} />
                <span>Token</span>
              </button>
            </div>
          )}
        </div>

        {showTokenForm && (
          <form
            className="fl-acct-token-form"
            onSubmit={(e) => void handleTokenSubmit(e, provider)}
          >
            <input
              type="password"
              value={tokenValue}
              onChange={(e) => setTokenValue(e.target.value)}
              placeholder={
                isGh
                  ? "Paste GitHub token (ghp_... or github_pat_...)"
                  : "Paste Azure DevOps PAT..."
              }
              className="fl-lux-input"
              autoFocus
            />
            <div className="fl-acct-token-row">
              <input
                type="text"
                value={hostOrOrgValue}
                onChange={(e) => setHostOrOrgValue(e.target.value)}
                placeholder={
                  isGh
                    ? "github.com (optional GHE host)"
                    : "https://dev.azure.com/your-org"
                }
                className="fl-lux-input"
              />
              <button
                type="submit"
                className="fl-btn fl-btn-primary fl-btn-sm"
                disabled={!tokenValue.trim() || isBusy}
              >
                <Check size={12} />
                <span>Connect</span>
              </button>
            </div>
          </form>
        )}
      </div>
    );
  };

  return (
    <>
      {collapsed ? (
        <button
          ref={triggerRef}
          type="button"
          className="fl-rail-avatar-btn"
          onClick={toggleMenu}
          title={
            primary
              ? `Signed in as ${primary.name || primary.login || "Account"} (click to manage)`
              : "Sign in to GitHub or Azure DevOps"
          }
          aria-label="Account and Sign-In Menu"
        >
          <AvatarCircle profile={primary} size={28} />
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          className={`fl-sidebar-account-pill ${open ? "is-open" : ""}`}
          onClick={toggleMenu}
          aria-expanded={open}
          aria-label="Account and Sign-In Menu"
        >
          <AvatarCircle profile={primary} size={30} />
          <div className="fl-sidebar-account-copy">
            <span className="fl-sidebar-account-name">
              {primary
                ? primary.name || (primary.login ? `@${primary.login}` : "Connected")
                : "Sign in to GitHub / ADO"}
            </span>
            <span className="fl-sidebar-account-sub">
              {primary
                ? `${
                    primary.provider === "github" ? "GitHub" : "Azure DevOps"
                  }${
                    connectedCount > 1 ? " + 1 more" : ""
                  } · ${
                    primary.login ? `@${primary.login}` : formatAuthSourceLabel(primary.authSource)
                  }`
                : "Connect account for private PRs"}
            </span>
          </div>
          <ChevronUp size={14} className="fl-sidebar-account-chevron" />
        </button>
      )}

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fl-acct-popover-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setOpen(false);
              }
            }}
          >
            <div
              className="fl-acct-popover"
              role="dialog"
              aria-label="Connected Accounts"
              style={{
                left: `${Math.max(
                  24,
                  Math.min(
                    (anchorRect?.left ?? 24) + 8,
                    (typeof window !== "undefined" ? window.innerWidth : 1280) -
                      380
                  )
                )}px`,
                bottom: `${Math.max(
                  24,
                  Math.min(
                    (typeof window !== "undefined" ? window.innerHeight : 860) -
                      (anchorRect?.top ?? 780) +
                      12,
                    (typeof window !== "undefined" ? window.innerHeight : 860) -
                      320
                  )
                )}px`
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="fl-acct-popover-header">
                <div className="fl-acct-popover-title">
                  <UserCheck size={14} className="is-violet-icon" />
                  <span>Connected Accounts</span>
                </div>
                <button
                  type="button"
                  className="fl-icon-ghost-btn"
                  onClick={() => setOpen(false)}
                  aria-label="Close accounts menu"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="fl-acct-popover-list">
                {renderProviderCard("github", gh)}
                {renderProviderCard("azdo", az)}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

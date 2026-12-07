import { useEffect, useState } from "react";
import {
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  GitPullRequest,
  Loader2,
  Monitor,
  Moon,
  Plug,
  RefreshCw,
  Sliders,
  Sparkles,
  Sun,
  Terminal,
  X,
  Zap
} from "lucide-react";
import {
  installIntegration,
  testAiConnection,
  testForgeConnection
} from "../api";
import type {
  AiProviderId,
  CheckHealthState,
  ConnectionTestResult,
  MoleCodeSettings,
  MoleCodeSnapshot,
  UiLanguage,
  UiTheme
} from "../types";
import { ExternalServiceEmblem } from "./ExternalServiceIcon";
import { HighlightedCodeBlock } from "./HighlightedCode";

interface SettingsModalProps {
  snapshot: MoleCodeSnapshot;
  initialSettings: MoleCodeSettings;
  onSaveSettings: (next: MoleCodeSettings) => Promise<void>;
  onClose: () => void;
}

type SettingsTab = "ai" | "forges" | "integrations" | "preferences";

interface ProviderCardSpec {
  id: AiProviderId;
  title: string;
  subtitle: string;
  badge?: string;
  needsConfig: boolean;
}

const AI_PROVIDER_CARDS: ProviderCardSpec[] = [
  {
    id: "auto",
    title: "Auto (Zero-Config)",
    subtitle: "Uses your signed-in GitHub Copilot or Claude session automatically",
    badge: "Recommended",
    needsConfig: false
  },
  {
    id: "copilot",
    title: "GitHub Copilot",
    subtitle: "Native Copilot CLI & workspace session integration",
    needsConfig: false
  },
  {
    id: "claude",
    title: "Claude Code",
    subtitle: "Local Anthropic Claude Code CLI agent",
    needsConfig: false
  },
  {
    id: "openai",
    title: "OpenAI / Compatible",
    subtitle: "GPT-4.1, o3, Azure OpenAI, or any v1 chat endpoint",
    needsConfig: true
  },
  {
    id: "anthropic",
    title: "Anthropic API",
    subtitle: "Direct Claude Sonnet / Opus API key connection",
    needsConfig: true
  },
  {
    id: "gemini",
    title: "Google Gemini",
    subtitle: "Direct Gemini Pro / Flash API key connection",
    needsConfig: true
  },
  {
    id: "ollama",
    title: "Ollama (Local)",
    subtitle: "100% offline local models on localhost:11434",
    needsConfig: true
  },
  {
    id: "custom",
    title: "Custom Agent CLI",
    subtitle: "Bring any shell command or internal company agent",
    needsConfig: true
  }
];

function ProviderBrandEmblem({ id }: { id: AiProviderId }) {
  switch (id) {
    case "auto":
      return (
        <span className="fl-prov-emblem is-violet">
          <Sparkles size={16} />
        </span>
      );
    case "copilot":
      return <ExternalServiceEmblem kind="github" size={32} />;
    case "claude":
    case "anthropic":
      return (
        <span className="fl-prov-emblem is-amber">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
            <path
              d="M14.2 5L19.5 19H16.8L15.6 15.6H10.9L9.7 19H7L12.3 5H14.2ZM13.25 8.6L11.75 13.1H14.75L13.25 8.6Z"
              fill="currentColor"
            />
          </svg>
        </span>
      );
    case "openai":
      return (
        <span className="fl-prov-emblem is-emerald">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
            <circle
              cx="12"
              cy="12"
              r="7.5"
              stroke="currentColor"
              strokeWidth="2"
            />
            <circle cx="12" cy="12" r="2.5" fill="currentColor" />
          </svg>
        </span>
      );
    case "gemini":
      return (
        <span className="fl-prov-emblem is-sky">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
            <path
              d="M12 3C12.6 8.2 15.8 11.4 21 12C15.8 12.6 12.6 15.8 12 21C11.4 15.8 8.2 12.6 3 12C8.2 11.4 11.4 8.2 12 3Z"
              fill="currentColor"
            />
          </svg>
        </span>
      );
    case "ollama":
      return (
        <span className="fl-prov-emblem is-slate">
          <Monitor size={15} />
        </span>
      );
    case "custom":
      return (
        <span className="fl-prov-emblem is-slate">
          <Terminal size={15} />
        </span>
      );
  }
}

function LuxurySwitch({
  checked,
  onChange,
  label,
  description
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div
      className="fl-lux-switch-row"
      onClick={() => onChange(!checked)}
    >
      <div className="fl-lux-switch-copy">
        <strong>{label}</strong>
        {description && <p>{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`fl-lux-switch ${checked ? "is-on" : ""}`}
        onClick={(e) => {
          e.stopPropagation();
          onChange(!checked);
        }}
      >
        <span className="fl-lux-switch-thumb" />
      </button>
    </div>
  );
}

function StatusDotPill({
  state,
  text
}: {
  state: CheckHealthState;
  text: string;
}) {
  return (
    <span className={`fl-lux-status-pill is-${state}`}>
      <span className="fl-lux-status-dot" />
      <span>{text}</span>
    </span>
  );
}

export function SettingsModal({
  snapshot,
  initialSettings,
  onSaveSettings,
  onClose
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>("ai");
  const [draft, setDraft] = useState<MoleCodeSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [showSecrets, setShowSecrets] = useState(false);
  const [separatePrAgent, setSeparatePrAgent] = useState<boolean>(
    initialSettings.ai.agentProvider !== initialSettings.ai.understandingProvider
  );
  const [ghAdvancedOpen, setGhAdvancedOpen] = useState<boolean>(
    Boolean(
      initialSettings.forges.githubToken ||
        (initialSettings.forges.githubHost &&
          initialSettings.forges.githubHost !== "github.com")
    )
  );
  const [azdoAdvancedOpen, setAzdoAdvancedOpen] = useState<boolean>(
    Boolean(
      initialSettings.forges.azdoPat || initialSettings.forges.azdoOrgUrl
    )
  );

  const [checkingAll, setCheckingAll] = useState(false);
  const [aiTest, setAiTest] = useState<ConnectionTestResult | null>(null);
  const [testingAi, setTestingAi] = useState(false);
  const [ghTest, setGhTest] = useState<ConnectionTestResult | null>(null);
  const [testingGh, setTestingGh] = useState(false);
  const [azdoTest, setAzdoTest] = useState<ConnectionTestResult | null>(null);
  const [testingAzdo, setTestingAzdo] = useState(false);

  const [installingTarget, setInstallingTarget] = useState<
    "copilot" | "claude" | null
  >(null);
  const [installMessage, setInstallMessage] = useState<string | null>(null);
  const [copiedMcp, setCopiedMcp] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const caps = snapshot.capabilities;

  const aiHealth: { state: CheckHealthState; label: string; reason: string } =
    aiTest
      ? {
          state: aiTest.health,
          label:
            aiTest.health === "connected"
              ? `Verified${aiTest.latencyMs ? ` · ${aiTest.latencyMs}ms` : ""}`
              : aiTest.health === "unknown"
                ? "Unreachable"
                : "Needs setup",
          reason: aiTest.message
        }
      : caps.agents.copilotCli ||
          caps.agents.claudeCli ||
          caps.agents.openAiKey ||
          caps.agents.anthropicKey ||
          Boolean(
            draft.ai.openAiApiKey ||
              draft.ai.anthropicApiKey ||
              draft.ai.geminiApiKey
          )
        ? {
            state: "connected",
            label: "Ready",
            reason:
              "Signed-in AI runtime detected and ready for flow explanations, Q&A, and automated PRs."
          }
        : {
            state: "missing",
            label: "Static mode",
            reason:
              "Deterministic code & flow analysis works immediately; connect an AI provider below for Q&A and PR automation."
          };

  const ghAuth = caps.forges.githubAuth;
  const ghHealth: { state: CheckHealthState; label: string; reason: string } =
    ghTest
      ? {
          state: ghTest.health,
          label: ghTest.health === "connected" ? "Connected" : "Needs sign-in",
          reason: ghTest.message
        }
      : ghAuth !== "unauthenticated" || Boolean(draft.forges.githubToken)
        ? {
            state: "connected",
            label: "Connected",
            reason: `Authenticated to ${draft.forges.githubHost || "github.com"} for PR inspection, creation, and merging.`
          }
        : {
            state: "missing",
            label: "Not signed in",
            reason:
              "Sign in via GitHub CLI (`gh auth login`) or add a Personal Access Token."
          };

  const azdoAuth = caps.forges.azdoAuth;
  const azdoHealth: { state: CheckHealthState; label: string; reason: string } =
    azdoTest
      ? {
          state: azdoTest.health,
          label:
            azdoTest.health === "connected" ? "Connected" : "Not configured",
          reason: azdoTest.message
        }
      : azdoAuth !== "unauthenticated" || Boolean(draft.forges.azdoPat)
        ? {
            state: "connected",
            label: "Connected",
            reason:
              "Authenticated for Azure DevOps pull requests and branch comparisons."
          }
        : {
            state: "missing",
            label: "Optional",
            reason:
              "Connect only when working with dev.azure.com or visualstudio.com repositories."
          };

  const selectPrimaryProvider = (id: AiProviderId) => {
    setDraft((prev) => ({
      ...prev,
      ai: {
        ...prev.ai,
        understandingProvider: id,
        agentProvider: separatePrAgent ? prev.ai.agentProvider : id
      }
    }));
  };

  const getProviderReadiness = (id: AiProviderId): string => {
    if (id === "auto") {
      return caps.agents.copilotCli || caps.agents.claudeCli
        ? "Ready"
        : "Auto";
    }
    if (id === "copilot") return caps.agents.copilotCli ? "Detected" : "CLI";
    if (id === "claude") return caps.agents.claudeCli ? "Detected" : "CLI";
    if (id === "openai") {
      return caps.agents.openAiKey || draft.ai.openAiApiKey ? "Key set" : "API key";
    }
    if (id === "anthropic") {
      return caps.agents.anthropicKey || draft.ai.anthropicApiKey
        ? "Key set"
        : "API key";
    }
    if (id === "gemini") return draft.ai.geminiApiKey ? "Key set" : "API key";
    if (id === "ollama") return "Local";
    return draft.ai.customCliTemplate ? "Configured" : "Template";
  };

  const runTestAi = async () => {
    setTestingAi(true);
    try {
      const res = await testAiConnection(draft);
      setAiTest(res);
    } finally {
      setTestingAi(false);
    }
  };

  const runTestGh = async () => {
    setTestingGh(true);
    try {
      const res = await testForgeConnection("github", draft);
      setGhTest(res);
    } finally {
      setTestingGh(false);
    }
  };

  const runTestAzdo = async () => {
    setTestingAzdo(true);
    try {
      const res = await testForgeConnection("azdo", draft);
      setAzdoTest(res);
    } finally {
      setTestingAzdo(false);
    }
  };

  const handleCheckEverythingAgain = async () => {
    setCheckingAll(true);
    try {
      await Promise.all([runTestAi(), runTestGh(), runTestAzdo()]);
    } finally {
      setCheckingAll(false);
    }
  };

  const handleInstall = async (target: "copilot" | "claude") => {
    setInstallingTarget(target);
    setInstallMessage(null);
    try {
      const res = await installIntegration(target);
      setDraft((prev) => ({
        ...prev,
        integrations: {
          ...prev.integrations,
          copilotExtensionInstalled:
            target === "copilot"
              ? res.ok
              : prev.integrations.copilotExtensionInstalled,
          claudeMcpInstalled:
            target === "claude" ? res.ok : prev.integrations.claudeMcpInstalled,
          mcpConfigSnippet: res.snippet || prev.integrations.mcpConfigSnippet
        }
      }));
      setInstallMessage(res.message);
    } catch (err) {
      setInstallMessage(
        err instanceof Error ? err.message : "Failed to install integration."
      );
    } finally {
      setInstallingTarget(null);
    }
  };

  const handleCopyMcp = async () => {
    try {
      await navigator.clipboard.writeText(draft.integrations.mcpConfigSnippet);
      setCopiedMcp(true);
      window.setTimeout(() => setCopiedMcp(false), 2000);
    } catch {
      setCopiedMcp(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedBanner(null);
    try {
      await onSaveSettings(draft);
      setSavedBanner("Saved changes");
      window.setTimeout(() => setSavedBanner(null), 2400);
    } finally {
      setSaving(false);
    }
  };

  const selectedProvider = draft.ai.understandingProvider;
  const activeConfigProviders = new Set<AiProviderId>([
    selectedProvider,
    ...(separatePrAgent ? [draft.ai.agentProvider] : [])
  ]);

  return (
    <div
      className="fl-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="fl-settings-modal fl-lux-settings"
        role="dialog"
        aria-modal="true"
        aria-label="MoleCode Settings"
      >
        <header className="fl-lux-settings-header">
          <div className="fl-lux-settings-title-group">
            <h2 className="fl-modal-title">Settings</h2>
            <p className="fl-modal-subtitle">
              AI engine, Git accounts, editor plugins &amp; workspace preferences
            </p>
          </div>

          <div className="fl-modal-header-right">
            <button
              type="button"
              className="fl-btn fl-btn-secondary fl-btn-sm"
              disabled={checkingAll}
              onClick={() => void handleCheckEverythingAgain()}
            >
              <RefreshCw size={12} className={checkingAll ? "fl-spin" : ""} />
              <span>Verify Connections</span>
            </button>
            <button
              type="button"
              className="fl-icon-ghost-btn"
              onClick={onClose}
              aria-label="Close settings"
            >
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="fl-lux-settings-body">
          <nav className="fl-lux-settings-nav" aria-label="Settings Categories">
            <button
              type="button"
              className={`fl-lux-nav-item ${tab === "ai" ? "is-active" : ""}`}
              onClick={() => setTab("ai")}
            >
              <Bot size={15} />
              <span>AI Engine</span>
              <span
                className={`fl-lux-nav-dot is-${aiHealth.state}`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              className={`fl-lux-nav-item ${
                tab === "forges" ? "is-active" : ""
              }`}
              onClick={() => setTab("forges")}
            >
              <GitPullRequest size={15} />
              <span>Git &amp; Pull Requests</span>
              <span
                className={`fl-lux-nav-dot is-${ghHealth.state}`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              className={`fl-lux-nav-item ${
                tab === "integrations" ? "is-active" : ""
              }`}
              onClick={() => setTab("integrations")}
            >
              <Plug size={15} />
              <span>Editor &amp; MCP Plugins</span>
            </button>

            <button
              type="button"
              className={`fl-lux-nav-item ${
                tab === "preferences" ? "is-active" : ""
              }`}
              onClick={() => setTab("preferences")}
            >
              <Sliders size={15} />
              <span>Appearance</span>
            </button>
          </nav>

          <div className="fl-lux-settings-content">
            {tab === "ai" && (
              <div className="fl-lux-section-stack">
                <div className="fl-lux-banner-card">
                  <div className="fl-lux-banner-copy">
                    <div className="fl-lux-banner-top">
                      <strong>Active AI Runtime</strong>
                      <StatusDotPill
                        state={aiHealth.state}
                        text={aiHealth.label}
                      />
                    </div>
                    <p>{aiHealth.reason}</p>
                  </div>
                  <button
                    type="button"
                    className="fl-btn fl-btn-secondary fl-btn-sm"
                    disabled={testingAi}
                    onClick={() => void runTestAi()}
                  >
                    {testingAi ? (
                      <Loader2 size={13} className="fl-spin" />
                    ) : (
                      <Zap size={13} />
                    )}
                    <span>Verify</span>
                  </button>
                </div>

                <div>
                  <div className="fl-lux-group-header">
                    <span className="fl-lux-group-label">
                      Choose AI Provider
                    </span>
                    {AI_PROVIDER_CARDS.some(
                      (c) => activeConfigProviders.has(c.id) && c.needsConfig
                    ) && (
                      <button
                        type="button"
                        className="fl-link-btn"
                        onClick={() => setShowSecrets((v) => !v)}
                      >
                        {showSecrets ? <EyeOff size={12} /> : <Eye size={12} />}
                        <span>{showSecrets ? "Hide keys" : "Reveal keys"}</span>
                      </button>
                    )}
                  </div>

                  <div className="fl-prov-card-grid">
                    {AI_PROVIDER_CARDS.map((card) => {
                      const active = selectedProvider === card.id;
                      const readiness = getProviderReadiness(card.id);
                      return (
                        <button
                          key={card.id}
                          type="button"
                          className={`fl-prov-card ${
                            active ? "is-selected" : ""
                          }`}
                          onClick={() => selectPrimaryProvider(card.id)}
                        >
                          <div className="fl-prov-card-top">
                            <ProviderBrandEmblem id={card.id} />
                            <span
                              className={`fl-prov-ready-tag ${
                                readiness === "Ready" ||
                                readiness === "Detected" ||
                                readiness === "Key set"
                                  ? "is-ready"
                                  : ""
                              }`}
                            >
                              {card.badge || readiness}
                            </span>
                          </div>
                          <strong className="fl-prov-card-title">
                            {card.title}
                          </strong>
                          <span className="fl-prov-card-sub">
                            {card.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Progressive Disclosure: Only show config fields when a configurable provider is chosen! */}
                {activeConfigProviders.has("openai") && (
                  <div className="fl-lux-config-drawer">
                    <h5>OpenAI / Compatible Endpoint</h5>
                    <div className="fl-lux-fields-grid">
                      <label className="fl-lux-field">
                        <span>API Key</span>
                        <input
                          type={showSecrets ? "text" : "password"}
                          value={draft.ai.openAiApiKey}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, openAiApiKey: e.target.value }
                            }))
                          }
                          placeholder="sk-..."
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field">
                        <span>Model</span>
                        <input
                          type="text"
                          value={draft.ai.openAiModel}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, openAiModel: e.target.value }
                            }))
                          }
                          placeholder="gpt-4.1"
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field is-span-2">
                        <span>Base URL</span>
                        <input
                          type="text"
                          value={draft.ai.openAiBaseUrl}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, openAiBaseUrl: e.target.value }
                            }))
                          }
                          placeholder="https://api.openai.com/v1"
                          className="fl-lux-input"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {activeConfigProviders.has("anthropic") && (
                  <div className="fl-lux-config-drawer">
                    <h5>Anthropic Claude API</h5>
                    <div className="fl-lux-fields-grid">
                      <label className="fl-lux-field">
                        <span>API Key</span>
                        <input
                          type={showSecrets ? "text" : "password"}
                          value={draft.ai.anthropicApiKey}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, anthropicApiKey: e.target.value }
                            }))
                          }
                          placeholder="sk-ant-..."
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field">
                        <span>Model</span>
                        <input
                          type="text"
                          value={draft.ai.anthropicModel}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, anthropicModel: e.target.value }
                            }))
                          }
                          placeholder="claude-sonnet-4-5"
                          className="fl-lux-input"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {activeConfigProviders.has("gemini") && (
                  <div className="fl-lux-config-drawer">
                    <h5>Google Gemini API</h5>
                    <div className="fl-lux-fields-grid">
                      <label className="fl-lux-field">
                        <span>Gemini API Key</span>
                        <input
                          type={showSecrets ? "text" : "password"}
                          value={draft.ai.geminiApiKey}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, geminiApiKey: e.target.value }
                            }))
                          }
                          placeholder="AIza..."
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field">
                        <span>Model</span>
                        <input
                          type="text"
                          value={draft.ai.geminiModel}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, geminiModel: e.target.value }
                            }))
                          }
                          placeholder="gemini-2.5-pro"
                          className="fl-lux-input"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {activeConfigProviders.has("ollama") && (
                  <div className="fl-lux-config-drawer">
                    <h5>Ollama Local Runtime</h5>
                    <div className="fl-lux-fields-grid">
                      <label className="fl-lux-field">
                        <span>Base URL</span>
                        <input
                          type="text"
                          value={draft.ai.ollamaBaseUrl}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, ollamaBaseUrl: e.target.value }
                            }))
                          }
                          placeholder="http://localhost:11434/v1"
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field">
                        <span>Local Model</span>
                        <input
                          type="text"
                          value={draft.ai.ollamaModel}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, ollamaModel: e.target.value }
                            }))
                          }
                          placeholder="qwen2.5-coder:14b"
                          className="fl-lux-input"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {activeConfigProviders.has("custom") && (
                  <div className="fl-lux-config-drawer">
                    <h5>Custom Agent CLI Command</h5>
                    <label className="fl-lux-field">
                      <span>
                        Shell command template (supports <code>{"{prompt}"}</code>{" "}
                        or <code>{"{promptFile}"}</code>)
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        value={draft.ai.customCliTemplate}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            ai: { ...p.ai, customCliTemplate: e.target.value }
                          }))
                        }
                        placeholder="copilot -p {prompt}"
                        className="fl-lux-input is-mono"
                      />
                    </label>
                  </div>
                )}

                <div className="fl-lux-card">
                  <LuxurySwitch
                    checked={separatePrAgent}
                    onChange={(enabled) => {
                      setSeparatePrAgent(enabled);
                      if (!enabled) {
                        setDraft((p) => ({
                          ...p,
                          ai: {
                            ...p.ai,
                            agentProvider: p.ai.understandingProvider
                          }
                        }));
                      }
                    }}
                    label="Use a separate agent for Pull Request code edits"
                    description="Route automated worktree code changes to a dedicated coding CLI while keeping Q&A on your primary model."
                  />

                  {separatePrAgent && (
                    <div className="fl-lux-pill-selector">
                      {AI_PROVIDER_CARDS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className={`fl-lux-choice-pill ${
                            draft.ai.agentProvider === c.id ? "is-active" : ""
                          }`}
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, agentProvider: c.id }
                            }))
                          }
                        >
                          {c.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === "forges" && (
              <div className="fl-lux-section-stack">
                {/* GitHub Connection Card */}
                <div className="fl-lux-card">
                  <div className="fl-lux-forge-row">
                    <div className="fl-lux-forge-id">
                      <ExternalServiceEmblem kind="github" size={36} />
                      <div className="fl-lux-forge-copy">
                        <div className="fl-lux-banner-top">
                          <strong>GitHub</strong>
                          <StatusDotPill
                            state={ghHealth.state}
                            text={ghHealth.label}
                          />
                        </div>
                        <p>{ghHealth.reason}</p>
                      </div>
                    </div>
                    <div className="fl-lux-forge-actions">
                      <button
                        type="button"
                        className="fl-btn fl-btn-secondary fl-btn-sm"
                        disabled={testingGh}
                        onClick={() => void runTestGh()}
                      >
                        {testingGh ? (
                          <Loader2 size={12} className="fl-spin" />
                        ) : (
                          <Zap size={12} />
                        )}
                        <span>Test</span>
                      </button>
                      <button
                        type="button"
                        className="fl-btn fl-btn-ghost fl-btn-sm"
                        onClick={() => setGhAdvancedOpen((v) => !v)}
                      >
                        <span>Configure</span>
                        {ghAdvancedOpen ? (
                          <ChevronUp size={12} />
                        ) : (
                          <ChevronDown size={12} />
                        )}
                      </button>
                    </div>
                  </div>

                  {ghAdvancedOpen && (
                    <div className="fl-lux-fields-grid is-nested">
                      <label className="fl-lux-field">
                        <span>Personal Access Token (optional)</span>
                        <input
                          type={showSecrets ? "text" : "password"}
                          value={draft.forges.githubToken}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              forges: {
                                ...p.forges,
                                githubToken: e.target.value
                              }
                            }))
                          }
                          placeholder="ghp_... or github_pat_..."
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field">
                        <span>GitHub / Enterprise Host</span>
                        <input
                          type="text"
                          value={draft.forges.githubHost}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              forges: {
                                ...p.forges,
                                githubHost: e.target.value
                              }
                            }))
                          }
                          placeholder="github.com"
                          className="fl-lux-input"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Azure DevOps Connection Card */}
                <div className="fl-lux-card">
                  <div className="fl-lux-forge-row">
                    <div className="fl-lux-forge-id">
                      <ExternalServiceEmblem kind="azure-devops" size={36} />
                      <div className="fl-lux-forge-copy">
                        <div className="fl-lux-banner-top">
                          <strong>Azure DevOps</strong>
                          <StatusDotPill
                            state={azdoHealth.state}
                            text={azdoHealth.label}
                          />
                        </div>
                        <p>{azdoHealth.reason}</p>
                      </div>
                    </div>
                    <div className="fl-lux-forge-actions">
                      <button
                        type="button"
                        className="fl-btn fl-btn-secondary fl-btn-sm"
                        disabled={testingAzdo}
                        onClick={() => void runTestAzdo()}
                      >
                        {testingAzdo ? (
                          <Loader2 size={12} className="fl-spin" />
                        ) : (
                          <Zap size={12} />
                        )}
                        <span>Test</span>
                      </button>
                      <button
                        type="button"
                        className="fl-btn fl-btn-ghost fl-btn-sm"
                        onClick={() => setAzdoAdvancedOpen((v) => !v)}
                      >
                        <span>Configure</span>
                        {azdoAdvancedOpen ? (
                          <ChevronUp size={12} />
                        ) : (
                          <ChevronDown size={12} />
                        )}
                      </button>
                    </div>
                  </div>

                  {azdoAdvancedOpen && (
                    <div className="fl-lux-fields-grid is-nested">
                      <label className="fl-lux-field">
                        <span>Personal Access Token (optional)</span>
                        <input
                          type={showSecrets ? "text" : "password"}
                          value={draft.forges.azdoPat}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              forges: { ...p.forges, azdoPat: e.target.value }
                            }))
                          }
                          placeholder="Azure DevOps PAT"
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field">
                        <span>Default Organization URL</span>
                        <input
                          type="text"
                          value={draft.forges.azdoOrgUrl}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              forges: {
                                ...p.forges,
                                azdoOrgUrl: e.target.value
                              }
                            }))
                          }
                          placeholder="https://dev.azure.com/your-org"
                          className="fl-lux-input"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Pull Request Workflow Defaults */}
                <div className="fl-lux-card fl-lux-stack-sm">
                  <h5 className="fl-lux-card-heading">
                    Pull Request Workflow Defaults
                  </h5>

                  <LuxurySwitch
                    checked={draft.forges.createPrAsDraft}
                    onChange={(checked) =>
                      setDraft((p) => ({
                        ...p,
                        forges: { ...p.forges, createPrAsDraft: checked }
                      }))
                    }
                    label="Open agent pull requests as Draft"
                    description="Creates newly generated PRs in Draft state so you can review the visual diff before marking Ready."
                  />

                  <LuxurySwitch
                    checked={draft.forges.enableAzdoMcp}
                    onChange={(checked) =>
                      setDraft((p) => ({
                        ...p,
                        forges: { ...p.forges, enableAzdoMcp: checked }
                      }))
                    }
                    label="Enable Azure DevOps MCP bridge"
                    description="Allows local MCP hosts to inspect Azure DevOps pull request threads and metadata."
                  />

                  <label className="fl-lux-field">
                    <span>Generated Branch Prefix</span>
                    <input
                      type="text"
                      value={draft.forges.branchPrefix}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          forges: {
                            ...p.forges,
                            branchPrefix: e.target.value
                          }
                        }))
                      }
                      placeholder="molecode/"
                      className="fl-lux-input is-mono"
                    />
                  </label>
                </div>
              </div>
            )}

            {tab === "integrations" && (
              <div className="fl-lux-section-stack">
                {installMessage && (
                  <div className="fl-inline-banner">{installMessage}</div>
                )}

                <div className="fl-lux-card">
                  <div className="fl-lux-forge-row">
                    <div className="fl-lux-forge-id">
                      <ExternalServiceEmblem kind="github" size={36} />
                      <div className="fl-lux-forge-copy">
                        <div className="fl-lux-banner-top">
                          <strong>GitHub Copilot Canvas &amp; CLI</strong>
                          <StatusDotPill
                            state={
                              draft.integrations.copilotExtensionInstalled
                                ? "connected"
                                : "missing"
                            }
                            text={
                              draft.integrations.copilotExtensionInstalled
                                ? "Installed"
                                : "Not installed"
                            }
                          />
                        </div>
                        <p>
                          Embeds MoleCode directly inside the GitHub Copilot side-panel
                          Canvas and contributes <code>molecode_*</code> tools.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="fl-btn fl-btn-primary fl-btn-sm"
                      disabled={installingTarget === "copilot"}
                      onClick={() => void handleInstall("copilot")}
                    >
                      {installingTarget === "copilot" ? (
                        <Loader2 size={12} className="fl-spin" />
                      ) : (
                        <Plug size={12} />
                      )}
                      <span>
                        {draft.integrations.copilotExtensionInstalled
                          ? "Update"
                          : "Install"}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="fl-lux-card">
                  <div className="fl-lux-forge-row">
                    <div className="fl-lux-forge-id">
                      <ProviderBrandEmblem id="claude" />
                      <div className="fl-lux-forge-copy">
                        <div className="fl-lux-banner-top">
                          <strong>Claude Code (MCP Server)</strong>
                          <StatusDotPill
                            state={
                              draft.integrations.claudeMcpInstalled
                                ? "connected"
                                : "missing"
                            }
                            text={
                              draft.integrations.claudeMcpInstalled
                                ? "Registered"
                                : "Ready to register"
                            }
                          />
                        </div>
                        <p>
                          Connects MoleCode system flow summaries, blast-radius diffs,
                          and pinned review notes to Claude Code.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="fl-btn fl-btn-primary fl-btn-sm"
                      disabled={installingTarget === "claude"}
                      onClick={() => void handleInstall("claude")}
                    >
                      {installingTarget === "claude" ? (
                        <Loader2 size={12} className="fl-spin" />
                      ) : (
                        <Plug size={12} />
                      )}
                      <span>
                        {draft.integrations.claudeMcpInstalled
                          ? "Update"
                          : "Register"}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="fl-lux-card fl-lux-stack-sm">
                  <div className="fl-section-row-between">
                    <div>
                      <h5 className="fl-lux-card-heading">
                        MCP Configuration for Cursor / Windsurf
                      </h5>
                      <p className="fl-muted-note">
                        Add to your editor&apos;s <code>mcp.json</code> to expose MoleCode
                        tools to any MCP host.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="fl-btn fl-btn-secondary fl-btn-sm"
                      onClick={() => void handleCopyMcp()}
                    >
                      {copiedMcp ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedMcp ? "Copied" : "Copy JSON"}</span>
                    </button>
                  </div>

                  <HighlightedCodeBlock
                    code={draft.integrations.mcpConfigSnippet}
                    filePathOrHint="json"
                    showLineNumbers={false}
                    className="fl-code-viewer"
                  />
                </div>
              </div>
            )}

            {tab === "preferences" && (
              <div className="fl-lux-section-stack">
                <div>
                  <span className="fl-lux-group-label">Appearance Theme</span>
                  <div className="fl-lux-choice-cards-3">
                    {(
                      [
                        {
                          id: "dark",
                          title: "Obsidian Dark",
                          sub: "High-contrast deep slate",
                          icon: <Moon size={15} />
                        },
                        {
                          id: "light",
                          title: "Alabaster Light",
                          sub: "Crisp daylight paper",
                          icon: <Sun size={15} />
                        },
                        {
                          id: "system",
                          title: "Match Host / OS",
                          sub: "Syncs with Copilot theme",
                          icon: <Monitor size={15} />
                        }
                      ] as Array<{
                        id: UiTheme;
                        title: string;
                        sub: string;
                        icon: React.ReactNode;
                      }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`fl-lux-pref-card ${
                          draft.preferences.theme === opt.id ? "is-selected" : ""
                        }`}
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            preferences: { ...p.preferences, theme: opt.id }
                          }))
                        }
                      >
                        <span className="fl-lux-pref-icon">{opt.icon}</span>
                        <strong>{opt.title}</strong>
                        <span>{opt.sub}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="fl-lux-group-label">
                    Explanation &amp; Q&amp;A Language
                  </span>
                  <div className="fl-lux-choice-cards-3">
                    {(
                      [
                        {
                          id: "auto",
                          title: "Auto (Bilingual)",
                          sub: "Matches English or עברית"
                        },
                        {
                          id: "en",
                          title: "English",
                          sub: "Left-to-right English"
                        },
                        {
                          id: "he",
                          title: "עברית",
                          sub: "תצוגת ימין-לשמאל מלאה"
                        }
                      ] as Array<{
                        id: UiLanguage;
                        title: string;
                        sub: string;
                      }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`fl-lux-pref-card ${
                          draft.preferences.language === opt.id
                            ? "is-selected"
                            : ""
                        }`}
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            preferences: {
                              ...p.preferences,
                              language: opt.id
                            }
                          }))
                        }
                      >
                        <strong>{opt.title}</strong>
                        <span>{opt.sub}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="fl-lux-card">
                  <LuxurySwitch
                    checked={draft.preferences.autoRefreshWatcher}
                    onChange={(checked) =>
                      setDraft((p) => ({
                        ...p,
                        preferences: {
                          ...p.preferences,
                          autoRefreshWatcher: checked
                        }
                      }))
                    }
                    label="Live Working-Tree Watcher"
                    description="Automatically refreshes flows via Server-Sent Events the instant files change on disk."
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <footer className="fl-lux-settings-footer">
          <div className="fl-footer-status">
            {savedBanner && (
              <span className="fl-save-toast">
                <Check size={12} /> {savedBanner}
              </span>
            )}
          </div>
          <div className="fl-modal-footer-actions">
            <button
              type="button"
              className="fl-btn fl-btn-ghost"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              className="fl-btn fl-btn-primary"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              {saving ? (
                <Loader2 size={14} className="fl-spin" />
              ) : (
                <Check size={14} />
              )}
              <span>Save Changes</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}


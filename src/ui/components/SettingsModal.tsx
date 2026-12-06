import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  GitPullRequest,
  HelpCircle,
  Loader2,
  Plug,
  RefreshCw,
  Save,
  Sliders,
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
  FlowLensSettings,
  FlowLensSnapshot
} from "../types";

interface SettingsModalProps {
  snapshot: FlowLensSnapshot;
  initialSettings: FlowLensSettings;
  onSaveSettings: (next: FlowLensSettings) => Promise<void>;
  onClose: () => void;
}

type SettingsTab = "ai" | "forges" | "integrations" | "preferences";

const AI_PROVIDER_OPTIONS: Array<{ id: AiProviderId; label: string }> = [
  { id: "auto", label: "Auto (Best Detected Provider)" },
  { id: "copilot", label: "GitHub Copilot" },
  { id: "claude", label: "Claude Code" },
  { id: "openai", label: "OpenAI / Compatible API" },
  { id: "ollama", label: "Ollama (Local Models)" },
  { id: "anthropic", label: "Anthropic API" },
  { id: "gemini", label: "Google Gemini API" },
  { id: "custom", label: "Custom Agent CLI" }
];

function formatTimeShort(iso?: string): string {
  if (!iso) {
    return "just now";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "just now";
  }
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function renderStatusBadge(health: CheckHealthState, text: string) {
  if (health === "connected") {
    return (
      <span className="fl-health-pill is-connected">
        <CheckCircle2 size={12} />
        <span>{text}</span>
      </span>
    );
  }
  if (health === "detected") {
    return (
      <span className="fl-health-pill is-detected">
        <CheckCircle2 size={12} />
        <span>{text}</span>
      </span>
    );
  }
  if (health === "unknown") {
    return (
      <span className="fl-health-pill is-unknown">
        <HelpCircle size={12} />
        <span>{text}</span>
      </span>
    );
  }
  return (
    <span className="fl-health-pill is-missing">
      <AlertTriangle size={12} />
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
  const [draft, setDraft] = useState<FlowLensSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [showSecrets, setShowSecrets] = useState(false);

  const [checkingAll, setCheckingAll] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string>(
    initialSettings.status?.checkedAt || new Date().toISOString()
  );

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
              ? `Connected ✓${aiTest.latencyMs ? ` (${aiTest.latencyMs}ms)` : ""}`
              : aiTest.health === "unknown"
                ? "Couldn't check — try again"
                : "Not Configured",
          reason: aiTest.message
        }
      : caps.agents.copilotCli ||
          caps.agents.claudeCli ||
          caps.agents.openAiKey ||
          caps.agents.anthropicKey ||
          Boolean(draft.ai.openAiApiKey || draft.ai.anthropicApiKey || draft.ai.geminiApiKey)
        ? {
            state: "detected",
            label: `Detected (${caps.agents.preferredProvider})`,
            reason:
              "Ready for architecture synthesis, deep Q&A, and automated PR changes."
          }
        : {
            state: "missing",
            label: "Not Configured",
            reason:
              "Configure an AI CLI or API key below — without it, AI Q&A and automated PR edits fall back to static analysis."
          };

  const ghAuth = caps.forges.githubAuth;
  const ghHealth: { state: CheckHealthState; label: string; reason: string } =
    ghTest
      ? {
          state: ghTest.health,
          label:
            ghTest.health === "connected"
              ? `Connected ✓${ghTest.latencyMs ? ` (${ghTest.latencyMs}ms)` : ""}`
              : ghTest.health === "unknown"
                ? "Couldn't check — try again"
                : "Not Configured",
          reason: ghTest.message
        }
      : ghAuth !== "unauthenticated" || Boolean(draft.forges.githubToken)
        ? {
            state: "detected",
            label: `Detected (${draft.forges.githubToken ? "token" : ghAuth})`,
            reason: `Authenticated for ${draft.forges.githubHost} pull requests and branch comparisons.`
          }
        : {
            state: "missing",
            label: "Not Configured",
            reason:
              "Blocks private GitHub PR inspection and 1-click PR creation. Sign in with gh CLI or add a token below."
          };

  const azdoAuth = caps.forges.azdoAuth;
  const azdoHealth: { state: CheckHealthState; label: string; reason: string } =
    azdoTest
      ? {
          state: azdoTest.health,
          label:
            azdoTest.health === "connected"
              ? `Connected ✓${azdoTest.latencyMs ? ` (${azdoTest.latencyMs}ms)` : ""}`
              : azdoTest.health === "unknown"
                ? "Couldn't check — try again"
                : "Not Configured",
          reason: azdoTest.message
        }
      : azdoAuth !== "unauthenticated" || Boolean(draft.forges.azdoPat)
        ? {
            state: "detected",
            label: `Detected (${draft.forges.azdoPat ? "PAT" : azdoAuth})`,
            reason:
              "Ready to inspect dev.azure.com / visualstudio.com pull requests and create branches."
          }
        : {
            state: "missing",
            label: "Not Configured",
            reason:
              "Needed only for Azure DevOps repositories — blocks private ADO PR fetch and PR creation."
          };

  const runTestAi = async () => {
    setTestingAi(true);
    try {
      const res = await testAiConnection(draft);
      setAiTest(res);
      setLastCheckedAt(res.checkedAt);
    } finally {
      setTestingAi(false);
    }
  };

  const runTestGh = async () => {
    setTestingGh(true);
    try {
      const res = await testForgeConnection("github", draft);
      setGhTest(res);
      setLastCheckedAt(res.checkedAt);
    } finally {
      setTestingGh(false);
    }
  };

  const runTestAzdo = async () => {
    setTestingAzdo(true);
    try {
      const res = await testForgeConnection("azdo", draft);
      setAzdoTest(res);
      setLastCheckedAt(res.checkedAt);
    } finally {
      setTestingAzdo(false);
    }
  };

  const handleCheckEverythingAgain = async () => {
    setCheckingAll(true);
    try {
      await Promise.all([runTestAi(), runTestGh(), runTestAzdo()]);
      setLastCheckedAt(new Date().toISOString());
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
      setSavedBanner("Settings saved ✓");
      window.setTimeout(() => setSavedBanner(null), 2400);
    } finally {
      setSaving(false);
    }
  };

  const activeProviders = new Set([
    draft.ai.understandingProvider,
    draft.ai.agentProvider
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
        className="fl-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label="FlowLens Settings"
      >
        {/* Modal Header + Status-First Summary Strip */}
        <div className="fl-modal-header">
          <div>
            <h2 className="fl-modal-title">FlowLens Settings</h2>
            <p className="fl-modal-subtitle">
              Live capability status, AI providers, Git forges &amp; 1-click IDE
              integrations
            </p>
          </div>

          <div className="fl-modal-header-right">
            <span className="fl-checked-at">
              Checked at {formatTimeShort(lastCheckedAt)}
            </span>
            <button
              type="button"
              className="fl-btn fl-btn-secondary fl-btn-sm"
              disabled={checkingAll}
              onClick={() => void handleCheckEverythingAgain()}
            >
              <RefreshCw size={12} className={checkingAll ? "fl-spin" : ""} />
              <span>Check everything again</span>
            </button>
            <button
              type="button"
              className="fl-icon-btn"
              onClick={onClose}
              aria-label="Close settings"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="fl-status-overview-bar">
          <div className="fl-status-summary-chip">
            <span className="fl-status-name">AI Engine:</span>
            {renderStatusBadge(aiHealth.state, aiHealth.label)}
          </div>
          <div className="fl-status-summary-chip">
            <span className="fl-status-name">GitHub:</span>
            {renderStatusBadge(ghHealth.state, ghHealth.label)}
          </div>
          <div className="fl-status-summary-chip">
            <span className="fl-status-name">Azure DevOps:</span>
            {renderStatusBadge(azdoHealth.state, azdoHealth.label)}
          </div>
        </div>

        <div className="fl-settings-body">
          {/* Sidebar Navigation */}
          <nav className="fl-settings-nav" aria-label="Settings Categories">
            <button
              type="button"
              className={`fl-settings-nav-btn ${
                tab === "ai" ? "is-active" : ""
              }`}
              onClick={() => setTab("ai")}
            >
              <Bot size={15} />
              <div>
                <strong>AI &amp; Agents</strong>
                <span>Bring Your Own AI</span>
              </div>
            </button>

            <button
              type="button"
              className={`fl-settings-nav-btn ${
                tab === "forges" ? "is-active" : ""
              }`}
              onClick={() => setTab("forges")}
            >
              <GitPullRequest size={15} />
              <div>
                <strong>Git Forges</strong>
                <span>GitHub &amp; Azure DevOps</span>
              </div>
            </button>

            <button
              type="button"
              className={`fl-settings-nav-btn ${
                tab === "integrations" ? "is-active" : ""
              }`}
              onClick={() => setTab("integrations")}
            >
              <Plug size={15} />
              <div>
                <strong>Integrations</strong>
                <span>Copilot, Claude &amp; MCP</span>
              </div>
            </button>

            <button
              type="button"
              className={`fl-settings-nav-btn ${
                tab === "preferences" ? "is-active" : ""
              }`}
              onClick={() => setTab("preferences")}
            >
              <Sliders size={15} />
              <div>
                <strong>Preferences</strong>
                <span>Language, Theme &amp; Live Watch</span>
              </div>
            </button>
          </nav>

          {/* Tab Content */}
          <div className="fl-settings-panel">
            {tab === "ai" && (
              <div className="fl-settings-stack">
                <div className="fl-status-action-card">
                  <div className="fl-status-card-info">
                    <div className="fl-status-card-title-row">
                      <strong>AI &amp; Coding Agent Connection</strong>
                      {renderStatusBadge(aiHealth.state, aiHealth.label)}
                    </div>
                    <p>{aiHealth.reason}</p>
                    <div className="fl-detected-cli-pills">
                      <span
                        className={`fl-mini-tag ${
                          caps.agents.copilotCli ? "is-emerald" : ""
                        }`}
                      >
                        Copilot CLI: {caps.agents.copilotCli ? "Found" : "Absent"}
                      </span>
                      <span
                        className={`fl-mini-tag ${
                          caps.agents.claudeCli ? "is-emerald" : ""
                        }`}
                      >
                        Claude CLI: {caps.agents.claudeCli ? "Found" : "Absent"}
                      </span>
                      <span
                        className={`fl-mini-tag ${
                          caps.agents.openAiKey ? "is-emerald" : ""
                        }`}
                      >
                        OPENAI_API_KEY:{" "}
                        {caps.agents.openAiKey ? "Detected" : "Not set"}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="fl-btn fl-btn-primary"
                    disabled={testingAi}
                    onClick={() => void runTestAi()}
                  >
                    {testingAi ? (
                      <Loader2 size={14} className="fl-spin" />
                    ) : (
                      <Zap size={14} />
                    )}
                    <span>Test AI Connection</span>
                  </button>
                </div>

                <div className="fl-form-grid-2">
                  <label className="fl-field-label">
                    <span>System Flow &amp; Deep Q&amp;A Provider</span>
                    <select
                      value={draft.ai.understandingProvider}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          ai: {
                            ...prev.ai,
                            understandingProvider: e.target
                              .value as AiProviderId
                          }
                        }))
                      }
                      className="fl-select"
                    >
                      {AI_PROVIDER_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="fl-field-label">
                    <span>Code Changes &amp; PR Agent Provider</span>
                    <select
                      value={draft.ai.agentProvider}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          ai: {
                            ...prev.ai,
                            agentProvider: e.target.value as AiProviderId
                          }
                        }))
                      }
                      className="fl-select"
                    >
                      {AI_PROVIDER_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="fl-section-row-between">
                  <h4 className="fl-sub-heading">
                    Provider Endpoints, Models &amp; Keys
                  </h4>
                  <button
                    type="button"
                    className="fl-link-btn"
                    onClick={() => setShowSecrets((v) => !v)}
                  >
                    {showSecrets ? <EyeOff size={12} /> : <Eye size={12} />}
                    <span>{showSecrets ? "Hide keys" : "Show keys"}</span>
                  </button>
                </div>

                {(activeProviders.has("openai") ||
                  activeProviders.has("auto")) && (
                  <div className="fl-form-card">
                    <h5>OpenAI / OpenAI-Compatible Endpoint</h5>
                    <div className="fl-form-grid-3">
                      <label className="fl-field-label">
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
                          className="fl-text-input"
                        />
                      </label>
                      <label className="fl-field-label">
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
                          className="fl-text-input"
                        />
                      </label>
                      <label className="fl-field-label">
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
                          className="fl-text-input"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {activeProviders.has("ollama") && (
                  <div className="fl-form-card">
                    <h5>Ollama (Local Inference)</h5>
                    <div className="fl-form-grid-2">
                      <label className="fl-field-label">
                        <span>Ollama Base URL</span>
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
                          className="fl-text-input"
                        />
                      </label>
                      <label className="fl-field-label">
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
                          className="fl-text-input"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {activeProviders.has("anthropic") && (
                  <div className="fl-form-card">
                    <h5>Anthropic Claude API</h5>
                    <div className="fl-form-grid-2">
                      <label className="fl-field-label">
                        <span>Anthropic API Key</span>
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
                          className="fl-text-input"
                        />
                      </label>
                      <label className="fl-field-label">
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
                          placeholder="claude-sonnet-4-20250514"
                          className="fl-text-input"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {activeProviders.has("gemini") && (
                  <div className="fl-form-card">
                    <h5>Google Gemini API</h5>
                    <div className="fl-form-grid-2">
                      <label className="fl-field-label">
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
                          className="fl-text-input"
                        />
                      </label>
                      <label className="fl-field-label">
                        <span>Gemini Model</span>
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
                          className="fl-text-input"
                        />
                      </label>
                    </div>
                  </div>
                )}

                <div className="fl-form-card">
                  <h5>Custom Agent CLI Command Template</h5>
                  <label className="fl-field-label">
                    <span>
                      Command template (supports <code>{"{{prompt}}"}</code> and{" "}
                      <code>{"{{worktree}}"}</code>)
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
                      placeholder="copilot -p {{prompt}}"
                      className="fl-text-input is-mono"
                    />
                  </label>
                </div>
              </div>
            )}

            {tab === "forges" && (
              <div className="fl-settings-stack">
                <div className="fl-status-action-card">
                  <div className="fl-status-card-info">
                    <div className="fl-status-card-title-row">
                      <strong>GitHub &amp; GitHub Enterprise</strong>
                      {renderStatusBadge(ghHealth.state, ghHealth.label)}
                    </div>
                    <p>{ghHealth.reason}</p>
                  </div>

                  <button
                    type="button"
                    className="fl-btn fl-btn-secondary"
                    disabled={testingGh}
                    onClick={() => void runTestGh()}
                  >
                    {testingGh ? (
                      <Loader2 size={14} className="fl-spin" />
                    ) : (
                      <Zap size={14} />
                    )}
                    <span>Test GitHub</span>
                  </button>
                </div>

                <div className="fl-form-grid-2">
                  <label className="fl-field-label">
                    <span>GitHub Personal Access Token (optional if gh/GCM active)</span>
                    <input
                      type={showSecrets ? "text" : "password"}
                      value={draft.forges.githubToken}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          forges: { ...p.forges, githubToken: e.target.value }
                        }))
                      }
                      placeholder="ghp_... or github_pat_..."
                      className="fl-text-input"
                    />
                  </label>

                  <label className="fl-field-label">
                    <span>GitHub / GHE Host</span>
                    <input
                      type="text"
                      value={draft.forges.githubHost}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          forges: { ...p.forges, githubHost: e.target.value }
                        }))
                      }
                      placeholder="github.com"
                      className="fl-text-input"
                    />
                  </label>
                </div>

                <div className="fl-status-action-card">
                  <div className="fl-status-card-info">
                    <div className="fl-status-card-title-row">
                      <strong>Azure DevOps Services / Server</strong>
                      {renderStatusBadge(azdoHealth.state, azdoHealth.label)}
                    </div>
                    <p>{azdoHealth.reason}</p>
                  </div>

                  <button
                    type="button"
                    className="fl-btn fl-btn-secondary"
                    disabled={testingAzdo}
                    onClick={() => void runTestAzdo()}
                  >
                    {testingAzdo ? (
                      <Loader2 size={14} className="fl-spin" />
                    ) : (
                      <Zap size={14} />
                    )}
                    <span>Test Azure DevOps</span>
                  </button>
                </div>

                <div className="fl-form-grid-2">
                  <label className="fl-field-label">
                    <span>Azure DevOps PAT (optional if GCM / az CLI active)</span>
                    <input
                      type={showSecrets ? "text" : "password"}
                      value={draft.forges.azdoPat}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          forges: { ...p.forges, azdoPat: e.target.value }
                        }))
                      }
                      placeholder="Azure DevOps Personal Access Token"
                      className="fl-text-input"
                    />
                  </label>

                  <label className="fl-field-label">
                    <span>Default Azure DevOps Org URL</span>
                    <input
                      type="text"
                      value={draft.forges.azdoOrgUrl}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          forges: { ...p.forges, azdoOrgUrl: e.target.value }
                        }))
                      }
                      placeholder="https://dev.azure.com/your-org"
                      className="fl-text-input"
                    />
                  </label>
                </div>

                <div className="fl-form-card">
                  <h5>Pull Request &amp; Branch Defaults</h5>
                  <div className="fl-form-grid-2">
                    <label className="fl-field-label">
                      <span>Agent Branch Prefix</span>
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
                        placeholder="flowlens/"
                        className="fl-text-input is-mono"
                      />
                    </label>

                    <div className="fl-toggles-column">
                      <label className="fl-toggle-row">
                        <input
                          type="checkbox"
                          checked={draft.forges.createPrAsDraft}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              forges: {
                                ...p.forges,
                                createPrAsDraft: e.target.checked
                              }
                            }))
                          }
                        />
                        <span>Create agent Pull Requests as Draft</span>
                      </label>

                      <label className="fl-toggle-row">
                        <input
                          type="checkbox"
                          checked={draft.forges.enableAzdoMcp}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              forges: {
                                ...p.forges,
                                enableAzdoMcp: e.target.checked
                              }
                            }))
                          }
                        />
                        <span>Enable Azure DevOps MCP bridge</span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === "integrations" && (
              <div className="fl-settings-stack">
                {installMessage && (
                  <div className="fl-inline-banner">{installMessage}</div>
                )}

                <div className="fl-status-action-card">
                  <div className="fl-status-card-info">
                    <div className="fl-status-card-title-row">
                      <strong>GitHub Copilot Extension &amp; Canvas</strong>
                      {renderStatusBadge(
                        draft.integrations.copilotExtensionInstalled
                          ? "connected"
                          : "missing",
                        draft.integrations.copilotExtensionInstalled
                          ? "Installed ✓"
                          : "Not Installed"
                      )}
                    </div>
                    <p>
                      Registers <code>@flowlens</code> tools and live visual
                      canvas directly inside GitHub Copilot.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="fl-btn fl-btn-primary"
                    disabled={installingTarget === "copilot"}
                    onClick={() => void handleInstall("copilot")}
                  >
                    {installingTarget === "copilot" ? (
                      <Loader2 size={14} className="fl-spin" />
                    ) : (
                      <Plug size={14} />
                    )}
                    <span>
                      {draft.integrations.copilotExtensionInstalled
                        ? "Reinstall into GitHub Copilot"
                        : "Install into GitHub Copilot"}
                    </span>
                  </button>
                </div>

                <div className="fl-status-action-card">
                  <div className="fl-status-card-info">
                    <div className="fl-status-card-title-row">
                      <strong>Claude Code MCP Server</strong>
                      {renderStatusBadge(
                        draft.integrations.claudeMcpInstalled
                          ? "connected"
                          : "missing",
                        draft.integrations.claudeMcpInstalled
                          ? "Installed ✓"
                          : "Not Installed"
                      )}
                    </div>
                    <p>
                      Wires FlowLens graph snapshot, blast-radius diff, and
                      pinned visual feedback tools into Claude Code.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="fl-btn fl-btn-primary"
                    disabled={installingTarget === "claude"}
                    onClick={() => void handleInstall("claude")}
                  >
                    {installingTarget === "claude" ? (
                      <Loader2 size={14} className="fl-spin" />
                    ) : (
                      <Plug size={14} />
                    )}
                    <span>
                      {draft.integrations.claudeMcpInstalled
                        ? "Reinstall into Claude Code"
                        : "Install into Claude Code"}
                    </span>
                  </button>
                </div>

                <div className="fl-form-card">
                  <div className="fl-section-row-between">
                    <div>
                      <h5>MCP JSON for Cursor / Windsurf / Cline</h5>
                      <p className="fl-muted-note">
                        Paste into your editor&apos;s <code>mcp.json</code>{" "}
                        configuration file.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="fl-btn fl-btn-secondary fl-btn-sm"
                      onClick={() => void handleCopyMcp()}
                    >
                      {copiedMcp ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedMcp ? "Copied ✓" : "Copy MCP JSON"}</span>
                    </button>
                  </div>

                  <pre className="fl-code-viewer" dir="ltr">
                    <code>{draft.integrations.mcpConfigSnippet}</code>
                  </pre>
                </div>
              </div>
            )}

            {tab === "preferences" && (
              <div className="fl-settings-stack">
                <div className="fl-form-grid-2">
                  <label className="fl-field-label">
                    <span>Interface &amp; Card Language</span>
                    <select
                      value={draft.preferences.language}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          preferences: {
                            ...p.preferences,
                            language: e.target.value as
                              | "auto"
                              | "en"
                              | "he"
                          }
                        }))
                      }
                      className="fl-select"
                    >
                      <option value="auto">
                        Auto (Bilingual English + עברית RTL)
                      </option>
                      <option value="he">עברית (Hebrew RTL)</option>
                      <option value="en">English</option>
                    </select>
                  </label>

                  <label className="fl-field-label">
                    <span>Appearance Theme</span>
                    <select
                      value={draft.preferences.theme}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          preferences: {
                            ...p.preferences,
                            theme: e.target.value as
                              | "dark"
                              | "light"
                              | "system"
                          }
                        }))
                      }
                      className="fl-select"
                    >
                      <option value="dark">Obsidian Dark (Default)</option>
                      <option value="light">Alabaster Light</option>
                      <option value="system">
                        System / GitHub Copilot Canvas
                      </option>
                    </select>
                  </label>
                </div>

                <div className="fl-form-card">
                  <label className="fl-toggle-row">
                    <input
                      type="checkbox"
                      checked={draft.preferences.autoRefreshWatcher}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          preferences: {
                            ...p.preferences,
                            autoRefreshWatcher: e.target.checked
                          }
                        }))
                      }
                    />
                    <div>
                      <strong>Auto-Refresh File Watcher</strong>
                      <p className="fl-muted-note">
                        Automatically re-synthesize the live graph when local
                        working-tree files change on disk.
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="fl-modal-footer">
          <div className="fl-footer-status">
            {savedBanner && (
              <span className="fl-save-toast">{savedBanner}</span>
            )}
          </div>
          <div className="fl-modal-footer-actions">
            <button
              type="button"
              className="fl-btn fl-btn-ghost"
              onClick={onClose}
            >
              Close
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
                <Save size={14} />
              )}
              <span>Save Settings</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

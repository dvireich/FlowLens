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
  changeIntegration,
  testAiConnection,
  testForgeConnection
} from "../api";
import type {
  AiProviderId,
  CheckHealthState,
  ConnectionTestResult,
  IntegrationToolId,
  IntegrationToolStatus,
  MoleCodeSettings,
  MoleCodeSnapshot,
  UiLanguage,
  UiTheme
} from "../types";
import { AgentToolIcon } from "./AgentToolIcon";
import { ExternalServiceEmblem } from "./ExternalServiceIcon";
import { HighlightedCodeBlock } from "./HighlightedCode";
import {
  getLanguage,
  LANGUAGE_CODES,
  resolveUiLanguage,
  Trans,
  useT,
  type Translator
} from "../i18n";

interface SettingsModalProps {
  snapshot: MoleCodeSnapshot;
  initialSettings: MoleCodeSettings;
  onSaveSettings: (next: MoleCodeSettings) => Promise<void>;
  onClose: () => void;
}

type SettingsTab = "ai" | "forges" | "integrations" | "preferences";

type ProviderKey =
  | "auto"
  | "copilot"
  | "claude"
  | "codex"
  | "geminiCli"
  | "cursor"
  | "openai"
  | "anthropic"
  | "gemini"
  | "ollama"
  | "custom"
  | "aider";

interface ProviderCardSpec {
  id: AiProviderId;
  key: ProviderKey;
  /** CLI invocation shown in the subtitle; code, so never translated. */
  command?: string;
  recommended?: boolean;
  needsConfig: boolean;
}

const AI_PROVIDER_CARDS: ProviderCardSpec[] = [
  { id: "auto", key: "auto", recommended: true, needsConfig: false },
  { id: "copilot", key: "copilot", needsConfig: false },
  { id: "claude", key: "claude", needsConfig: false },
  { id: "codex", key: "codex", command: "codex exec", needsConfig: false },
  { id: "gemini-cli", key: "geminiCli", needsConfig: false },
  { id: "cursor", key: "cursor", command: "cursor-agent -p", needsConfig: false },
  { id: "openai", key: "openai", needsConfig: true },
  { id: "anthropic", key: "anthropic", needsConfig: true },
  { id: "gemini", key: "gemini", needsConfig: true },
  { id: "ollama", key: "ollama", needsConfig: true },
  { id: "custom", key: "custom", needsConfig: true }
];

/** Agents that only make changes: offered for pull requests, not for answering questions. */
const CHANGE_ONLY_PROVIDER_CARDS: ProviderCardSpec[] = [
  { id: "aider", key: "aider", needsConfig: false }
];

const AGENT_PROVIDER_CARDS = [...AI_PROVIDER_CARDS, ...CHANGE_ONLY_PROVIDER_CARDS];

interface ProviderReadiness {
  label: string;
  ready: boolean;
}

type IntegrationToolKey =
  | "copilot"
  | "claudeCode"
  | "codex"
  | "cursor"
  | "windsurf"
  | "vscode"
  | "gemini"
  | "claudeDesktop";

interface IntegrationToolCard {
  id: IntegrationToolId;
  name: string;
  key: IntegrationToolKey;
}

const INTEGRATION_TOOL_CARDS: IntegrationToolCard[] = [
  { id: "copilot", name: "GitHub Copilot", key: "copilot" },
  { id: "claude-code", name: "Claude Code", key: "claudeCode" },
  { id: "codex", name: "OpenAI Codex", key: "codex" },
  { id: "cursor", name: "Cursor", key: "cursor" },
  { id: "windsurf", name: "Windsurf", key: "windsurf" },
  { id: "vscode", name: "VS Code", key: "vscode" },
  { id: "gemini", name: "Gemini CLI", key: "gemini" },
  { id: "claude-desktop", name: "Claude Desktop", key: "claudeDesktop" }
];

function toolStatusPill(
  t: Translator,
  status: IntegrationToolStatus | undefined
): {
  className: string;
  text: string;
} {
  if (status?.installed) {
    return { className: "is-connected", text: t("settings.integrations.status.installed") };
  }
  if (status?.detected) {
    return { className: "is-ready", text: t("settings.integrations.status.detected") };
  }
  return { className: "", text: t("settings.integrations.status.notFound") };
}
function ProviderBrandEmblem({ id }: { id: AiProviderId }) {
  switch (id) {
    case "auto":
      return (
        <span className="fl-prov-emblem is-violet">
          <Sparkles size={16} />
        </span>
      );
    case "copilot":
      return <AgentToolIcon id="copilot" />;
    case "claude":
      return <AgentToolIcon id="claude-code" />;
    case "codex":
      return <AgentToolIcon id="codex" />;
    case "gemini-cli":
      return <AgentToolIcon id="gemini" />;
    case "cursor":
      return <AgentToolIcon id="cursor" />;
    case "aider":
      return <AgentToolIcon id="aider" />;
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
  const t = useT();
  const [draft, setDraft] = useState<MoleCodeSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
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

  const [toolBusy, setToolBusy] = useState<IntegrationToolId | "all" | null>(null);
  const [installMessage, setInstallMessage] = useState<string | null>(null);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [agentTest, setAgentTest] = useState<ConnectionTestResult | null>(null);
  const [testingAgent, setTestingAgent] = useState(false);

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
              ? aiTest.latencyMs
                ? t("settings.ai.status.verifiedWithLatency", {
                    latency: aiTest.latencyMs
                  })
                : t("settings.ai.status.verified")
              : aiTest.health === "unknown"
                ? t("settings.ai.status.unreachable")
                : t("settings.ai.status.needsSetup"),
          reason: aiTest.message
        }
      : caps.agents.copilotCli ||
          caps.agents.claudeCli ||
          caps.agents.codexCli ||
          caps.agents.geminiCli ||
          caps.agents.cursorAgent ||
          caps.agents.openAiKey ||
          caps.agents.anthropicKey ||
          Boolean(
            draft.ai.openAiApiKey ||
              draft.ai.anthropicApiKey ||
              draft.ai.geminiApiKey
          )
        ? {
            state: "connected",
            label: t("settings.ai.status.ready"),
            reason: t("settings.ai.reasons.ready")
          }
        : {
            state: "missing",
            label: t("settings.ai.status.staticMode"),
            reason: t("settings.ai.reasons.staticMode")
          };

  const ghAuth = caps.forges.githubAuth;
  const ghHealth: { state: CheckHealthState; label: string; reason: string } =
    ghTest
      ? {
          state: ghTest.health,
          label:
            ghTest.health === "connected"
              ? t("settings.forges.status.connected")
              : t("settings.forges.status.needsSignIn"),
          reason: ghTest.message
        }
      : ghAuth !== "unauthenticated" || Boolean(draft.forges.githubToken)
        ? {
            state: "connected",
            label: t("settings.forges.status.connected"),
            reason: t("settings.forges.github.connectedReason", {
              host: draft.forges.githubHost || "github.com"
            })
          }
        : {
            state: "missing",
            label: t("settings.forges.status.notSignedIn"),
            reason: t("settings.forges.github.missingReason", {
              command: "`gh auth login`"
            })
          };

  const azdoAuth = caps.forges.azdoAuth;
  const azdoHealth: { state: CheckHealthState; label: string; reason: string } =
    azdoTest
      ? {
          state: azdoTest.health,
          label:
            azdoTest.health === "connected"
              ? t("settings.forges.status.connected")
              : t("settings.forges.status.notConfigured"),
          reason: azdoTest.message
        }
      : azdoAuth !== "unauthenticated" || Boolean(draft.forges.azdoPat)
        ? {
            state: "connected",
            label: t("settings.forges.status.connected"),
            reason: t("settings.forges.azdo.connectedReason")
          }
        : {
            state: "missing",
            label: t("settings.forges.status.optional"),
            reason: t("settings.forges.azdo.missingReason")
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

  const readinessOf = (
    ready: boolean,
    readyKey: "ready" | "detected" | "keySet",
    pendingKey: "auto" | "cli" | "apiKey"
  ): ProviderReadiness => ({
    ready,
    label: t(`settings.ai.readiness.${ready ? readyKey : pendingKey}`)
  });

  const getProviderReadiness = (id: AiProviderId): ProviderReadiness => {
    const cliDetected: Partial<Record<AiProviderId, boolean | undefined>> = {
      copilot: caps.agents.copilotCli,
      claude: caps.agents.claudeCli,
      codex: caps.agents.codexCli,
      "gemini-cli": caps.agents.geminiCli,
      cursor: caps.agents.cursorAgent,
      aider: caps.agents.aider
    };
    if (id === "auto") {
      return readinessOf(Object.values(cliDetected).some(Boolean), "ready", "auto");
    }
    if (id in cliDetected) {
      return readinessOf(Boolean(cliDetected[id]), "detected", "cli");
    }
    if (id === "openai") {
      return readinessOf(
        Boolean(caps.agents.openAiKey || draft.ai.openAiApiKey),
        "keySet",
        "apiKey"
      );
    }
    if (id === "anthropic") {
      return readinessOf(
        Boolean(caps.agents.anthropicKey || draft.ai.anthropicApiKey),
        "keySet",
        "apiKey"
      );
    }
    if (id === "gemini") {
      return readinessOf(Boolean(draft.ai.geminiApiKey), "keySet", "apiKey");
    }
    if (id === "ollama") {
      return { ready: false, label: t("settings.ai.readiness.local") };
    }
    return {
      ready: false,
      label: draft.ai.customCliTemplate
        ? t("settings.ai.readiness.configured")
        : t("settings.ai.readiness.template")
    };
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

  const runTestAgent = async () => {
    setTestingAgent(true);
    try {
      setAgentTest(await testAiConnection(draft, "agent"));
    } finally {
      setTestingAgent(false);
    }
  };

  const applyToolStatuses = (tools: IntegrationToolStatus[]) => {
    setDraft((prev) => ({
      ...prev,
      integrations: {
        ...prev.integrations,
        tools,
        copilotExtensionInstalled: tools.some((t) => t.id === "copilot" && t.installed),
        claudeMcpInstalled: tools.some((t) => t.id === "claude-code" && t.installed)
      }
    }));
  };

  const changeTool = async (id: IntegrationToolId, action: "install" | "uninstall") => {
    const res = await changeIntegration(id, action);
    if (res.tools) {
      applyToolStatuses(res.tools);
    }
    return res;
  };

  const handleToolChange = async (id: IntegrationToolId, action: "install" | "uninstall") => {
    setToolBusy(id);
    setInstallMessage(null);
    try {
      setInstallMessage((await changeTool(id, action)).message);
    } catch (err) {
      setInstallMessage(
        err instanceof Error ? err.message : t("settings.integrations.changeFailed")
      );
    } finally {
      setToolBusy(null);
    }
  };

  const toolStatuses = draft.integrations.tools;
  const statusOf = (id: IntegrationToolId) => toolStatuses.find((t) => t.id === id);
  const pendingDetected = toolStatuses.filter((t) => t.detected && !t.installed);

  const handleInstallAllDetected = async () => {
    setToolBusy("all");
    setInstallMessage(null);
    const done: string[] = [];
    try {
      for (const tool of pendingDetected) {
        const res = await changeTool(tool.id, "install");
        if (!res.ok) {
          throw new Error(res.message);
        }
        done.push(tool.name);
      }
      setInstallMessage(
        t("settings.integrations.registeredInAll", { names: t.formatList(done) })
      );
    } catch (err) {
      const error =
        err instanceof Error ? err.message : t("settings.integrations.changeFailed");
      setInstallMessage(
        done.length > 0
          ? t("settings.integrations.registeredInSomeThenFailed", {
              names: t.formatList(done),
              error
            })
          : error
      );
    } finally {
      setToolBusy(null);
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
    setSavedBanner(false);
    try {
      await onSaveSettings(draft);
      setSavedBanner(true);
      window.setTimeout(() => setSavedBanner(false), 2400);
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
        aria-label={t("settings.dialogLabel")}
      >
        <header className="fl-lux-settings-header">
          <div className="fl-lux-settings-title-group">
            <h2 className="fl-modal-title">{t("settings.title")}</h2>
            <p className="fl-modal-subtitle">{t("settings.subtitle")}</p>
          </div>

          <div className="fl-modal-header-right">
            <button
              type="button"
              className="fl-btn fl-btn-secondary fl-btn-sm"
              disabled={checkingAll}
              onClick={() => void handleCheckEverythingAgain()}
            >
              <RefreshCw size={12} className={checkingAll ? "fl-spin" : ""} />
              <span>{t("settings.verifyConnections")}</span>
            </button>
            <button
              type="button"
              className="fl-icon-ghost-btn"
              onClick={onClose}
              aria-label={t("settings.closeSettings")}
            >
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="fl-lux-settings-body">
          <nav
            className="fl-lux-settings-nav"
            aria-label={t("settings.nav.label")}
          >
            <button
              type="button"
              className={`fl-lux-nav-item ${tab === "ai" ? "is-active" : ""}`}
              onClick={() => setTab("ai")}
            >
              <Bot size={15} />
              <span>{t("settings.nav.ai")}</span>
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
              <span>{t("settings.nav.forges")}</span>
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
              <span>{t("settings.nav.integrations")}</span>
            </button>

            <button
              type="button"
              className={`fl-lux-nav-item ${
                tab === "preferences" ? "is-active" : ""
              }`}
              onClick={() => setTab("preferences")}
            >
              <Sliders size={15} />
              <span>{t("settings.nav.preferences")}</span>
            </button>
          </nav>

          <div className="fl-lux-settings-content">
            {tab === "ai" && (
              <div className="fl-lux-section-stack">
                <div className="fl-lux-banner-card">
                  <div className="fl-lux-banner-copy">
                    <div className="fl-lux-banner-top">
                      <strong>{t("settings.ai.activeRuntime")}</strong>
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
                    <span>{t("settings.ai.verify")}</span>
                  </button>
                </div>

                <div>
                  <div className="fl-lux-group-header">
                    <span className="fl-lux-group-label">
                      {t("settings.ai.chooseProvider")}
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
                        <span>
                          {showSecrets
                            ? t("settings.ai.hideKeys")
                            : t("settings.ai.revealKeys")}
                        </span>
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
                                readiness.ready ? "is-ready" : ""
                              }`}
                            >
                              {card.recommended
                                ? t("settings.ai.recommended")
                                : readiness.label}
                            </span>
                          </div>
                          <strong className="fl-prov-card-title">
                            {t(`settings.ai.providers.${card.key}.title`)}
                          </strong>
                          <span className="fl-prov-card-sub">
                            {t(`settings.ai.providers.${card.key}.subtitle`, {
                              command: card.command ?? ""
                            })}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Progressive Disclosure: Only show config fields when a configurable provider is chosen! */}
                {activeConfigProviders.has("openai") && (
                  <div className="fl-lux-config-drawer">
                    <h5>{t("settings.ai.drawers.openai")}</h5>
                    <div className="fl-lux-fields-grid">
                      <label className="fl-lux-field">
                        <span>{t("settings.ai.fields.apiKey")}</span>
                        <input
                          type={showSecrets ? "text" : "password"}
                          value={draft.ai.openAiApiKey}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, openAiApiKey: e.target.value }
                            }))
                          }
                          dir="ltr"
                          placeholder="sk-..."
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field">
                        <span>{t("settings.ai.fields.model")}</span>
                        <input
                          type="text"
                          value={draft.ai.openAiModel}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, openAiModel: e.target.value }
                            }))
                          }
                          dir="ltr"
                          placeholder="gpt-4.1"
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field is-span-2">
                        <span>{t("settings.ai.fields.baseUrl")}</span>
                        <input
                          type="text"
                          value={draft.ai.openAiBaseUrl}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, openAiBaseUrl: e.target.value }
                            }))
                          }
                          dir="ltr"
                          placeholder="https://api.openai.com/v1"
                          className="fl-lux-input"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {activeConfigProviders.has("anthropic") && (
                  <div className="fl-lux-config-drawer">
                    <h5>{t("settings.ai.drawers.anthropic")}</h5>
                    <div className="fl-lux-fields-grid">
                      <label className="fl-lux-field">
                        <span>{t("settings.ai.fields.apiKey")}</span>
                        <input
                          type={showSecrets ? "text" : "password"}
                          value={draft.ai.anthropicApiKey}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, anthropicApiKey: e.target.value }
                            }))
                          }
                          dir="ltr"
                          placeholder="sk-ant-..."
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field">
                        <span>{t("settings.ai.fields.model")}</span>
                        <input
                          type="text"
                          value={draft.ai.anthropicModel}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, anthropicModel: e.target.value }
                            }))
                          }
                          dir="ltr"
                          placeholder="claude-sonnet-4-5"
                          className="fl-lux-input"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {activeConfigProviders.has("gemini") && (
                  <div className="fl-lux-config-drawer">
                    <h5>{t("settings.ai.drawers.gemini")}</h5>
                    <div className="fl-lux-fields-grid">
                      <label className="fl-lux-field">
                        <span>{t("settings.ai.fields.geminiApiKey")}</span>
                        <input
                          type={showSecrets ? "text" : "password"}
                          value={draft.ai.geminiApiKey}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, geminiApiKey: e.target.value }
                            }))
                          }
                          dir="ltr"
                          placeholder="AIza..."
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field">
                        <span>{t("settings.ai.fields.model")}</span>
                        <input
                          type="text"
                          value={draft.ai.geminiModel}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, geminiModel: e.target.value }
                            }))
                          }
                          dir="ltr"
                          placeholder="gemini-2.5-pro"
                          className="fl-lux-input"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {activeConfigProviders.has("ollama") && (
                  <div className="fl-lux-config-drawer">
                    <h5>{t("settings.ai.drawers.ollama")}</h5>
                    <div className="fl-lux-fields-grid">
                      <label className="fl-lux-field">
                        <span>{t("settings.ai.fields.baseUrl")}</span>
                        <input
                          type="text"
                          value={draft.ai.ollamaBaseUrl}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, ollamaBaseUrl: e.target.value }
                            }))
                          }
                          dir="ltr"
                          placeholder="http://localhost:11434/v1"
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field">
                        <span>{t("settings.ai.fields.localModel")}</span>
                        <input
                          type="text"
                          value={draft.ai.ollamaModel}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              ai: { ...p.ai, ollamaModel: e.target.value }
                            }))
                          }
                          dir="ltr"
                          placeholder="qwen2.5-coder:14b"
                          className="fl-lux-input"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {activeConfigProviders.has("custom") && (
                  <div className="fl-lux-config-drawer">
                    <h5>{t("settings.ai.drawers.custom")}</h5>
                    <label className="fl-lux-field">
                      <span>
                        <Trans
                          k="settings.ai.fields.commandTemplate"
                          values={{
                            prompt: <code dir="ltr">{"{prompt}"}</code>,
                            promptFile: <code dir="ltr">{"{promptFile}"}</code>
                          }}
                        />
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
                    label={t("settings.ai.separateAgent.label")}
                    description={t("settings.ai.separateAgent.description")}
                  />

                  {separatePrAgent && (
                    <>
                      <div className="fl-lux-pill-selector">
                        {AGENT_PROVIDER_CARDS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            className={`fl-lux-choice-pill ${
                              draft.ai.agentProvider === c.id ? "is-active" : ""
                            }`}
                            onClick={() => {
                              setAgentTest(null);
                              setDraft((p) => ({
                                ...p,
                                ai: { ...p.ai, agentProvider: c.id }
                              }));
                            }}
                          >
                            {t(`settings.ai.providers.${c.key}.title`)}
                          </button>
                        ))}
                      </div>
                      <div className="fl-agent-test-row">
                        <button
                          type="button"
                          className="fl-btn fl-btn-secondary fl-btn-sm"
                          disabled={testingAgent}
                          onClick={() => void runTestAgent()}
                        >
                          {testingAgent ? (
                            <Loader2 size={12} className="fl-spin" />
                          ) : (
                            <Zap size={12} />
                          )}
                          <span>{t("settings.ai.testAgent")}</span>
                        </button>
                        {agentTest && (
                          <StatusDotPill
                            state={agentTest.health}
                            text={
                              agentTest.ok
                                ? t("settings.ai.status.ready")
                                : t("settings.ai.status.needsSetup")
                            }
                          />
                        )}
                        {agentTest && (
                          <span className="fl-agent-test-message" title={agentTest.message}>
                            {agentTest.message}
                          </span>
                        )}
                      </div>
                    </>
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
                        <span>{t("settings.forges.test")}</span>
                      </button>
                      <button
                        type="button"
                        className="fl-btn fl-btn-ghost fl-btn-sm"
                        onClick={() => setGhAdvancedOpen((v) => !v)}
                      >
                        <span>{t("settings.forges.configure")}</span>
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
                        <span>{t("settings.forges.tokenOptional")}</span>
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
                          dir="ltr"
                          placeholder={t("settings.forges.github.tokenPlaceholder")}
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field">
                        <span>{t("settings.forges.github.hostLabel")}</span>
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
                          dir="ltr"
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
                        <span>{t("settings.forges.test")}</span>
                      </button>
                      <button
                        type="button"
                        className="fl-btn fl-btn-ghost fl-btn-sm"
                        onClick={() => setAzdoAdvancedOpen((v) => !v)}
                      >
                        <span>{t("settings.forges.configure")}</span>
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
                        <span>{t("settings.forges.tokenOptional")}</span>
                        <input
                          type={showSecrets ? "text" : "password"}
                          value={draft.forges.azdoPat}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              forges: { ...p.forges, azdoPat: e.target.value }
                            }))
                          }
                          dir={draft.forges.azdoPat ? "ltr" : undefined}
                          placeholder={t("settings.forges.azdo.patPlaceholder")}
                          className="fl-lux-input"
                        />
                      </label>
                      <label className="fl-lux-field">
                        <span>{t("settings.forges.azdo.orgUrlLabel")}</span>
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
                          dir="ltr"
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
                    {t("settings.forges.workflow.heading")}
                  </h5>

                  <LuxurySwitch
                    checked={draft.forges.createPrAsDraft}
                    onChange={(checked) =>
                      setDraft((p) => ({
                        ...p,
                        forges: { ...p.forges, createPrAsDraft: checked }
                      }))
                    }
                    label={t("settings.forges.workflow.draftLabel")}
                    description={t("settings.forges.workflow.draftDescription")}
                  />

                  <LuxurySwitch
                    checked={draft.forges.enableAzdoMcp}
                    onChange={(checked) =>
                      setDraft((p) => ({
                        ...p,
                        forges: { ...p.forges, enableAzdoMcp: checked }
                      }))
                    }
                    label={t("settings.forges.workflow.azdoMcpLabel")}
                    description={t("settings.forges.workflow.azdoMcpDescription")}
                  />

                  <label className="fl-lux-field">
                    <span>{t("settings.forges.workflow.branchPrefix")}</span>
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
                      dir="ltr"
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

                <div className="fl-lux-banner-card">
                  <div className="fl-lux-banner-copy">
                    <div className="fl-lux-banner-top">
                      <strong>{t("settings.integrations.bannerTitle")}</strong>
                    </div>
                    <p>
                      {t("settings.integrations.bannerSummary", {
                        count: INTEGRATION_TOOL_CARDS.length,
                        detected: toolStatuses.filter((s) => s.detected).length,
                        installed: toolStatuses.filter((s) => s.installed).length
                      })}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="fl-btn fl-btn-primary fl-btn-sm"
                    disabled={toolBusy !== null || pendingDetected.length === 0}
                    onClick={() => void handleInstallAllDetected()}
                  >
                    {toolBusy === "all" ? (
                      <Loader2 size={12} className="fl-spin" />
                    ) : (
                      <Plug size={12} />
                    )}
                    <span>{t("settings.integrations.installAllDetected")}</span>
                  </button>
                </div>

                <ul
                  className="fl-tool-list"
                  aria-label={t("settings.integrations.toolsLabel")}
                >
                  {INTEGRATION_TOOL_CARDS.map((tool) => {
                    const status = statusOf(tool.id);
                    const pill = toolStatusPill(t, status);
                    const busy = toolBusy === tool.id;
                    return (
                      <li key={tool.id} className="fl-tool-row" data-tool={tool.id}>
                        <AgentToolIcon id={tool.id} size={34} />
                        <div className="fl-tool-copy">
                          <div className="fl-lux-banner-top">
                            <strong>{tool.name}</strong>
                            <span className={`fl-lux-status-pill ${pill.className}`}>
                              <span className="fl-lux-status-dot" />
                              <span>{pill.text}</span>
                            </span>
                          </div>
                          <p>
                            <Trans
                              k={`settings.integrations.tools.${tool.key}`}
                              values={{ tools: <code dir="ltr">molecode_*</code> }}
                            />
                          </p>
                          {status?.configPath && (
                            <code
                              className="fl-tool-path"
                              dir="ltr"
                              title={status.configPath}
                            >
                              {status.configPath}
                            </code>
                          )}
                        </div>
                        <div className="fl-lux-forge-actions">
                          {status?.installed && (
                            <button
                              type="button"
                              className="fl-btn fl-btn-ghost fl-btn-sm"
                              disabled={toolBusy !== null}
                              onClick={() => void handleToolChange(tool.id, "uninstall")}
                            >
                              <span>{t("settings.integrations.remove")}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className={`fl-btn fl-btn-sm ${
                              status?.installed ? "fl-btn-secondary" : "fl-btn-primary"
                            }`}
                            disabled={toolBusy !== null}
                            onClick={() => void handleToolChange(tool.id, "install")}
                          >
                            {busy ? (
                              <Loader2 size={12} className="fl-spin" />
                            ) : (
                              <Plug size={12} />
                            )}
                            <span>
                              {status?.installed
                                ? t("settings.integrations.update")
                                : t("settings.integrations.install")}
                            </span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="fl-lux-card fl-lux-stack-sm">
                  <div className="fl-section-row-between">
                    <div>
                      <h5 className="fl-lux-card-heading">
                        {t("settings.integrations.mcp.heading")}
                      </h5>
                      <p className="fl-muted-note">
                        {t("settings.integrations.mcp.hint")}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="fl-btn fl-btn-secondary fl-btn-sm"
                      onClick={() => void handleCopyMcp()}
                    >
                      {copiedMcp ? <Check size={12} /> : <Copy size={12} />}
                      <span>
                        {copiedMcp
                          ? t("common.copied")
                          : t("settings.integrations.copyJson")}
                      </span>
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
                  <span className="fl-lux-group-label">
                    {t("settings.preferences.themeTitle")}
                  </span>
                  <div className="fl-lux-choice-cards-3">
                    {(
                      [
                        {
                          id: "dark",
                          title: t("settings.preferences.themes.dark.title"),
                          sub: t("settings.preferences.themes.dark.subtitle"),
                          icon: <Moon size={15} />
                        },
                        {
                          id: "light",
                          title: t("settings.preferences.themes.light.title"),
                          sub: t("settings.preferences.themes.light.subtitle"),
                          icon: <Sun size={15} />
                        },
                        {
                          id: "system",
                          title: t("settings.preferences.themes.system.title"),
                          sub: t("settings.preferences.themes.system.subtitle"),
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
                    {t("language.sectionTitle")}
                  </span>
                  <p className="fl-lux-group-hint">{t("language.sectionHint")}</p>
                  <div className="fl-lux-choice-cards-3">
                    {(
                      [
                        {
                          id: "auto",
                          title: t("language.systemDefault"),
                          sub: t("language.systemDefaultHint", {
                            language: getLanguage(
                              resolveUiLanguage(
                                "auto",
                                draft.preferences.systemLanguage
                              )
                            ).nativeName
                          }),
                          lang: undefined
                        },
                        ...LANGUAGE_CODES.map((code) => ({
                          id: code,
                          title: getLanguage(code).nativeName,
                          sub:
                            getLanguage(code).englishName === getLanguage(code).nativeName
                              ? ""
                              : getLanguage(code).englishName,
                          lang: getLanguage(code).locale
                        }))
                      ] as Array<{
                        id: UiLanguage;
                        title: string;
                        sub: string;
                        lang: string | undefined;
                      }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-language-option={opt.id}
                        aria-pressed={draft.preferences.language === opt.id}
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
                        <strong lang={opt.lang}>{opt.title}</strong>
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
                    label={t("settings.preferences.watcher.label")}
                    description={t("settings.preferences.watcher.description")}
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
                <Check size={12} /> {t("settings.footer.saved")}
              </span>
            )}
          </div>
          <div className="fl-modal-footer-actions">
            <button
              type="button"
              className="fl-btn fl-btn-ghost"
              onClick={onClose}
            >
              {t("common.cancel")}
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
              <span>{t("settings.footer.saveChanges")}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}


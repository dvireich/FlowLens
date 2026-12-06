#!/usr/bin/env node
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/providers/settings-store.ts
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
function createDefaultSettings() {
  return {
    ai: {
      understandingProvider: "auto",
      agentProvider: "auto",
      openai: {
        baseUrl: "https://api.openai.com/v1",
        model: "gpt-4.1"
      },
      ollama: {
        baseUrl: "http://127.0.0.1:11434/v1",
        model: "qwen2.5-coder:latest"
      },
      anthropic: {
        baseUrl: "https://api.anthropic.com",
        model: "claude-sonnet-4-5"
      },
      gemini: {
        model: "gemini-2.5-pro"
      },
      customCli: {
        name: "",
        promptCommand: "",
        agentCommand: ""
      }
    },
    forges: {
      createPrAsDraft: false,
      branchPrefix: "flowlens/",
      enableAzureDevOpsMcp: true
    },
    preferences: {
      language: "auto",
      theme: "dark",
      autoRefreshWatcher: true
    }
  };
}
function resolveHomeDirectory(options) {
  const env = options?.env ?? process.env;
  if (options?.homeDir) {
    return options.homeDir;
  }
  if (env.FLOWLENS_HOME && env.FLOWLENS_HOME.trim().length > 0) {
    return env.FLOWLENS_HOME.trim();
  }
  return os.homedir();
}
function getSettingsFilePath(options) {
  const env = options?.env ?? process.env;
  if (options?.settingsPath) {
    return options.settingsPath;
  }
  if (env.FLOWLENS_SETTINGS_PATH && env.FLOWLENS_SETTINGS_PATH.trim().length > 0) {
    return env.FLOWLENS_SETTINGS_PATH.trim();
  }
  const homeDir = resolveHomeDirectory(options);
  return path.join(homeDir, ".flowlens", "settings.json");
}
function resolveSecretUpdate(incoming, existing) {
  if (incoming === void 0 || incoming === MASKED_SECRET) {
    return existing;
  }
  if (incoming === null) {
    return void 0;
  }
  const trimmed = incoming.trim();
  return trimmed.length > 0 ? trimmed : void 0;
}
function resolveOptionalString(incoming, existing) {
  if (incoming === void 0) {
    return existing;
  }
  if (incoming === null) {
    return void 0;
  }
  const trimmed = incoming.trim();
  return trimmed.length > 0 ? trimmed : void 0;
}
function normalizeProvider(value, fallback) {
  if (typeof value === "string" && VALID_AI_PROVIDERS.has(value)) {
    return value;
  }
  return fallback;
}
function mergeSettings(current, partial) {
  if (!partial) {
    return structuredClone(current);
  }
  const ai = partial.ai ?? {};
  const forges = partial.forges ?? {};
  const preferences = partial.preferences ?? {};
  const language = typeof preferences.language === "string" && VALID_LANGUAGES.has(preferences.language) ? preferences.language : current.preferences.language;
  const theme = typeof preferences.theme === "string" && VALID_THEMES.has(preferences.theme) ? preferences.theme : current.preferences.theme;
  const openaiApiKey = resolveSecretUpdate(
    ai.openai?.apiKey,
    current.ai.openai.apiKey
  );
  const anthropicApiKey = resolveSecretUpdate(
    ai.anthropic?.apiKey,
    current.ai.anthropic.apiKey
  );
  const geminiApiKey = resolveSecretUpdate(
    ai.gemini?.apiKey,
    current.ai.gemini.apiKey
  );
  const geminiBaseUrl = resolveOptionalString(
    ai.gemini?.baseUrl,
    current.ai.gemini.baseUrl
  );
  const copilotModel = resolveOptionalString(
    ai.copilotModel,
    current.ai.copilotModel
  );
  const claudeModel = resolveOptionalString(
    ai.claudeModel,
    current.ai.claudeModel
  );
  const githubToken = resolveSecretUpdate(
    forges.githubToken,
    current.forges.githubToken
  );
  const githubEnterpriseHost = resolveOptionalString(
    forges.githubEnterpriseHost,
    current.forges.githubEnterpriseHost
  );
  const azureDevOpsPat = resolveSecretUpdate(
    forges.azureDevOpsPat,
    current.forges.azureDevOpsPat
  );
  const azureDevOpsDefaultOrgUrl = resolveOptionalString(
    forges.azureDevOpsDefaultOrgUrl,
    current.forges.azureDevOpsDefaultOrgUrl
  );
  return {
    ai: {
      understandingProvider: normalizeProvider(
        ai.understandingProvider,
        current.ai.understandingProvider
      ),
      agentProvider: normalizeProvider(
        ai.agentProvider,
        current.ai.agentProvider
      ),
      ...copilotModel ? { copilotModel } : {},
      ...claudeModel ? { claudeModel } : {},
      openai: {
        baseUrl: typeof ai.openai?.baseUrl === "string" && ai.openai.baseUrl.trim().length > 0 ? ai.openai.baseUrl.trim() : current.ai.openai.baseUrl,
        ...openaiApiKey ? { apiKey: openaiApiKey } : {},
        model: typeof ai.openai?.model === "string" && ai.openai.model.trim().length > 0 ? ai.openai.model.trim() : current.ai.openai.model
      },
      ollama: {
        baseUrl: typeof ai.ollama?.baseUrl === "string" && ai.ollama.baseUrl.trim().length > 0 ? ai.ollama.baseUrl.trim() : current.ai.ollama.baseUrl,
        model: typeof ai.ollama?.model === "string" && ai.ollama.model.trim().length > 0 ? ai.ollama.model.trim() : current.ai.ollama.model
      },
      anthropic: {
        baseUrl: typeof ai.anthropic?.baseUrl === "string" && ai.anthropic.baseUrl.trim().length > 0 ? ai.anthropic.baseUrl.trim() : current.ai.anthropic.baseUrl,
        ...anthropicApiKey ? { apiKey: anthropicApiKey } : {},
        model: typeof ai.anthropic?.model === "string" && ai.anthropic.model.trim().length > 0 ? ai.anthropic.model.trim() : current.ai.anthropic.model
      },
      gemini: {
        ...geminiApiKey ? { apiKey: geminiApiKey } : {},
        ...geminiBaseUrl ? { baseUrl: geminiBaseUrl } : {},
        model: typeof ai.gemini?.model === "string" && ai.gemini.model.trim().length > 0 ? ai.gemini.model.trim() : current.ai.gemini.model
      },
      customCli: {
        name: typeof ai.customCli?.name === "string" ? ai.customCli.name.trim() : current.ai.customCli.name,
        promptCommand: typeof ai.customCli?.promptCommand === "string" ? ai.customCli.promptCommand.trim() : current.ai.customCli.promptCommand,
        agentCommand: typeof ai.customCli?.agentCommand === "string" ? ai.customCli.agentCommand.trim() : current.ai.customCli.agentCommand
      }
    },
    forges: {
      ...githubToken ? { githubToken } : {},
      ...githubEnterpriseHost ? { githubEnterpriseHost } : {},
      ...azureDevOpsPat ? { azureDevOpsPat } : {},
      ...azureDevOpsDefaultOrgUrl ? { azureDevOpsDefaultOrgUrl } : {},
      createPrAsDraft: typeof forges.createPrAsDraft === "boolean" ? forges.createPrAsDraft : current.forges.createPrAsDraft,
      branchPrefix: typeof forges.branchPrefix === "string" && forges.branchPrefix.trim().length > 0 ? forges.branchPrefix.trim() : current.forges.branchPrefix,
      enableAzureDevOpsMcp: typeof forges.enableAzureDevOpsMcp === "boolean" ? forges.enableAzureDevOpsMcp : current.forges.enableAzureDevOpsMcp
    },
    preferences: {
      language,
      theme,
      autoRefreshWatcher: typeof preferences.autoRefreshWatcher === "boolean" ? preferences.autoRefreshWatcher : current.preferences.autoRefreshWatcher
    }
  };
}
function loadSettings(options) {
  const defaults = createDefaultSettings();
  const filePath = getSettingsFilePath(options);
  if (!fs.existsSync(filePath)) {
    return defaults;
  }
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return mergeSettings(defaults, parsed);
  } catch {
    return defaults;
  }
}
function saveSettings(partial, options) {
  const platform = options?.platform ?? process.platform;
  const filePath = getSettingsFilePath(options);
  const dirPath = path.dirname(filePath);
  const current = loadSettings(options);
  const next = mergeSettings(current, partial);
  fs.mkdirSync(dirPath, { recursive: true, mode: 448 });
  if (platform !== "win32") {
    try {
      fs.chmodSync(dirPath, 448);
    } catch {
    }
  }
  const tempFilePath = path.join(
    dirPath,
    `.settings.${process.pid}.${Date.now()}.${crypto.randomUUID()}.tmp`
  );
  const serialized = `${JSON.stringify(next, null, 2)}
`;
  try {
    fs.writeFileSync(tempFilePath, serialized, { encoding: "utf8", mode: 384 });
    if (platform !== "win32") {
      fs.chmodSync(tempFilePath, 384);
    }
    let lastRenameErr;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        fs.renameSync(tempFilePath, filePath);
        lastRenameErr = void 0;
        break;
      } catch (renameErr) {
        lastRenameErr = renameErr;
        const code = renameErr instanceof Error && "code" in renameErr ? renameErr.code : void 0;
        if (code !== "EPERM" && code !== "EACCES" && code !== "EBUSY") {
          throw renameErr;
        }
      }
    }
    if (lastRenameErr) {
      throw lastRenameErr;
    }
    if (platform !== "win32") {
      fs.chmodSync(filePath, 384);
    }
  } catch (error) {
    if (fs.existsSync(tempFilePath)) {
      try {
        fs.unlinkSync(tempFilePath);
      } catch {
      }
    }
    throw error;
  }
  return next;
}
function resolveExecutableInPath(binaryName, options) {
  const env = options?.env ?? process.env;
  const platform = options?.platform ?? process.platform;
  const rawPath = env.PATH ?? env.Path ?? env.path ?? "";
  if (!rawPath) {
    return void 0;
  }
  const pathDelimiter = platform === "win32" ? ";" : ":";
  const pathDirs = rawPath.split(pathDelimiter).map((entry) => entry.trim().replace(/^"(.*)"$/, "$1")).filter((entry) => entry.length > 0);
  const extensions = [];
  if (platform === "win32") {
    const rawPathExt = env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD;.PS1";
    const parsedExts = rawPathExt.split(";").map((ext) => ext.trim()).filter((ext) => ext.length > 0);
    const lowerBinary = binaryName.toLowerCase();
    const alreadyHasKnownExt = parsedExts.some(
      (ext) => lowerBinary.endsWith(ext.toLowerCase())
    );
    if (alreadyHasKnownExt) {
      extensions.push("");
    } else {
      for (const ext of parsedExts) {
        extensions.push(ext.toLowerCase(), ext.toUpperCase());
      }
      extensions.push("");
    }
  } else {
    extensions.push("");
  }
  const uniqueExtensions = Array.from(new Set(extensions));
  for (const dir of pathDirs) {
    for (const ext of uniqueExtensions) {
      const candidate = path.join(dir, `${binaryName}${ext}`);
      try {
        const stat = fs.statSync(candidate);
        if (!stat.isFile()) {
          continue;
        }
        if (platform !== "win32") {
          fs.accessSync(candidate, fs.constants.X_OK);
        }
        return candidate;
      } catch {
        continue;
      }
    }
  }
  return void 0;
}
var MASKED_SECRET, VALID_AI_PROVIDERS, VALID_LANGUAGES, VALID_THEMES;
var init_settings_store = __esm({
  "src/providers/settings-store.ts"() {
    "use strict";
    MASKED_SECRET = "********";
    VALID_AI_PROVIDERS = /* @__PURE__ */ new Set([
      "auto",
      "copilot",
      "claude",
      "openai",
      "anthropic",
      "gemini",
      "ollama",
      "custom-cli"
    ]);
    VALID_LANGUAGES = /* @__PURE__ */ new Set(["auto", "he", "en"]);
    VALID_THEMES = /* @__PURE__ */ new Set(["system", "dark", "light"]);
  }
});

// src/providers/ai-provider.ts
import { spawn } from "node:child_process";
import * as crypto2 from "node:crypto";
import * as fs2 from "node:fs";
import * as os2 from "node:os";
import * as path2 from "node:path";
function tokenizeCommandTemplate(command) {
  const tokens = [];
  let current = "";
  let inQuotes = null;
  let tokenStarted = false;
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    if (inQuotes === "'") {
      if (ch === "'") {
        inQuotes = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (inQuotes === '"') {
      if (ch === "\\") {
        const next = command[i + 1];
        if (next === '"' || next === "\\") {
          current += next;
          i += 1;
          continue;
        }
      }
      if (ch === '"') {
        inQuotes = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      inQuotes = ch;
      tokenStarted = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (tokenStarted) {
        tokens.push(current);
        current = "";
        tokenStarted = false;
      }
      continue;
    }
    current += ch;
    tokenStarted = true;
  }
  if (inQuotes !== null) {
    throw new Error(`Unterminated quote in custom CLI command: ${command}`);
  }
  if (tokenStarted) {
    tokens.push(current);
  }
  return tokens;
}
function escapeWinCmdArgument(arg) {
  const cleanArg = arg.replace(/\0/g, "");
  let escaped = cleanArg.replace(/(\\*)"/g, '$1$1\\"');
  escaped = escaped.replace(/(\\*)$/, "$1$1");
  escaped = `"${escaped}"`;
  return escaped.replace(/[()%!^"<>&|]/g, "^$&");
}
async function runSafeSubprocess(executable, args, options) {
  const env = { ...process.env, ...options?.env };
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
  const isBareName = !executable.includes("/") && !executable.includes("\\");
  const resolvedExecutable = isBareName ? resolveExecutableInPath(executable, { env }) ?? executable : executable;
  let spawnFile = resolvedExecutable;
  let spawnArgs = args;
  let windowsVerbatimArguments = false;
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(resolvedExecutable)) {
    const comSpec = env.ComSpec ?? env.COMSPEC ?? "cmd.exe";
    const quotedParts = [
      escapeWinCmdArgument(resolvedExecutable),
      ...args.map((arg) => escapeWinCmdArgument(arg))
    ];
    spawnFile = comSpec;
    spawnArgs = ["/d", "/s", "/c", `"${quotedParts.join(" ")}"`];
    windowsVerbatimArguments = true;
  }
  return new Promise((resolve2, reject) => {
    const child = spawn(spawnFile, spawnArgs, {
      cwd: options?.cwd,
      env,
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments,
      stdio: ["pipe", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    let stdoutRemainder = "";
    let stderrRemainder = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        reject(
          new Error(
            `Command "${executable}" timed out after ${timeoutMs}ms.`
          )
        );
      }
    }, timeoutMs);
    const flushLines = (chunkStr, isStderr) => {
      if (!options?.onLine) {
        return;
      }
      const combined = (isStderr ? stderrRemainder : stdoutRemainder) + chunkStr;
      const parts = combined.split(/\r?\n/);
      const remainder = parts.pop() ?? "";
      if (isStderr) {
        stderrRemainder = remainder;
      } else {
        stdoutRemainder = remainder;
      }
      for (const line of parts) {
        if (line.trim().length > 0) {
          options.onLine(line);
        }
      }
    };
    child.stdout.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stdout += text;
      flushLines(text, false);
    });
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stderr += text;
      flushLines(text, true);
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (settled) {
        return;
      }
      settled = true;
      if (options?.onLine) {
        if (stdoutRemainder.trim().length > 0) {
          options.onLine(stdoutRemainder);
        }
        if (stderrRemainder.trim().length > 0) {
          options.onLine(stderrRemainder);
        }
      }
      resolve2({
        stdout,
        stderr,
        exitCode: code ?? 1
      });
    });
    child.stdin.on("error", () => {
    });
    if (options?.stdinText !== void 0) {
      child.stdin.write(options.stdinText, "utf8");
    }
    child.stdin.end();
  });
}
function normalizeBaseUrl(url) {
  return url.trim().replace(/\/+$/, "");
}
function resolveOpenAiApiKey(settings, env = process.env) {
  return settings.ai.openai.apiKey?.trim() || env.OPENAI_API_KEY?.trim() || void 0;
}
function resolveAnthropicApiKey(settings, env = process.env) {
  return settings.ai.anthropic.apiKey?.trim() || env.ANTHROPIC_API_KEY?.trim() || void 0;
}
function resolveGeminiApiKey(settings, env = process.env) {
  return settings.ai.gemini.apiKey?.trim() || env.GEMINI_API_KEY?.trim() || env.GOOGLE_API_KEY?.trim() || void 0;
}
function buildAutoCandidates(settings, mode, env = process.env) {
  const candidates = [];
  const pushUnique = (kind) => {
    if (!candidates.includes(kind)) {
      candidates.push(kind);
    }
  };
  const hasCopilot = Boolean(resolveExecutableInPath("copilot", { env }));
  const hasClaude = Boolean(resolveExecutableInPath("claude", { env }));
  const hasOpenAiKey = Boolean(resolveOpenAiApiKey(settings, env));
  const hasAnthropicKey = Boolean(resolveAnthropicApiKey(settings, env));
  const hasGeminiKey = Boolean(resolveGeminiApiKey(settings, env));
  const hasCustomPrompt = settings.ai.customCli.promptCommand.trim().length > 0;
  const hasCustomAgent = settings.ai.customCli.agentCommand.trim().length > 0 || hasCustomPrompt;
  if (mode === "agent") {
    if (hasCopilot) {
      pushUnique("copilot");
    }
    if (hasClaude) {
      pushUnique("claude");
    }
    if (hasCustomAgent) {
      pushUnique("custom-cli");
    }
    if (hasOpenAiKey) {
      pushUnique("openai");
    }
    if (hasAnthropicKey) {
      pushUnique("anthropic");
    }
    if (hasGeminiKey) {
      pushUnique("gemini");
    }
    pushUnique("ollama");
    return candidates;
  }
  if (hasOpenAiKey) {
    pushUnique("openai");
  }
  if (hasAnthropicKey) {
    pushUnique("anthropic");
  }
  if (hasGeminiKey) {
    pushUnique("gemini");
  }
  if (hasCopilot) {
    pushUnique("copilot");
  }
  if (hasClaude) {
    pushUnique("claude");
  }
  if (hasCustomPrompt) {
    pushUnique("custom-cli");
  }
  pushUnique("ollama");
  return candidates;
}
async function completeWithOpenAiCompatible(providerKind, prompt, settings, options) {
  const config = providerKind === "openai" ? settings.ai.openai : settings.ai.ollama;
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const endpoint = baseUrl.endsWith("/chat/completions") ? baseUrl : `${baseUrl}/chat/completions`;
  const env = options?.env ?? process.env;
  const apiKey = providerKind === "openai" ? resolveOpenAiApiKey(settings, env) : void 0;
  if (providerKind === "openai" && !apiKey && baseUrl.includes("api.openai.com")) {
    throw new Error(
      "OpenAI API key is not configured in FlowLens settings or OPENAI_API_KEY."
    );
  }
  const messages = [];
  if (options?.systemPrompt) {
    messages.push({ role: "system", content: options.systemPrompt });
  }
  messages.push({ role: "user", content: prompt });
  const headers = {
    "content-type": "application/json"
  };
  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }
  const body = {
    model: config.model,
    messages
  };
  if (options?.jsonMode) {
    body.response_format = { type: "json_object" };
  }
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const rawBody = await response.text();
  if (!response.ok) {
    throw new Error(
      `${providerKind} HTTP ${response.status}: ${rawBody.slice(0, 400)}`
    );
  }
  const parsed = JSON.parse(rawBody);
  const content = parsed.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error(`${providerKind} response did not include message content.`);
  }
  return content.trim();
}
async function completeWithAnthropic(prompt, settings, options) {
  const env = options?.env ?? process.env;
  const apiKey = resolveAnthropicApiKey(settings, env);
  if (!apiKey) {
    throw new Error(
      "Anthropic API key is not configured in FlowLens settings or ANTHROPIC_API_KEY."
    );
  }
  const baseUrl = normalizeBaseUrl(settings.ai.anthropic.baseUrl);
  const endpoint = baseUrl.endsWith("/v1") ? `${baseUrl}/messages` : `${baseUrl}/v1/messages`;
  let systemPrompt = options?.systemPrompt ?? "";
  if (options?.jsonMode) {
    const jsonInstruction = "Respond strictly with a single valid JSON object and no surrounding markdown fences or commentary.";
    systemPrompt = systemPrompt ? `${systemPrompt}

${jsonInstruction}` : jsonInstruction;
  }
  const body = {
    model: settings.ai.anthropic.model,
    max_tokens: 8192,
    messages: [{ role: "user", content: prompt }]
  };
  if (systemPrompt) {
    body.system = systemPrompt;
  }
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const rawBody = await response.text();
  if (!response.ok) {
    throw new Error(
      `anthropic HTTP ${response.status}: ${rawBody.slice(0, 400)}`
    );
  }
  const parsed = JSON.parse(rawBody);
  const text = (parsed.content ?? []).filter((block) => block.type === "text" || typeof block.text === "string").map((block) => block.text ?? "").join("").trim();
  if (!text) {
    throw new Error("Anthropic response did not contain any text blocks.");
  }
  return text;
}
async function completeWithGemini(prompt, settings, options) {
  const env = options?.env ?? process.env;
  const apiKey = resolveGeminiApiKey(settings, env);
  if (!apiKey) {
    throw new Error(
      "Gemini API key is not configured in FlowLens settings or GEMINI_API_KEY."
    );
  }
  const rawBaseUrl = settings.ai.gemini.baseUrl?.trim() || env.GEMINI_BASE_URL?.trim() || "https://generativelanguage.googleapis.com";
  const baseUrl = normalizeBaseUrl(rawBaseUrl);
  const model = settings.ai.gemini.model || "gemini-2.5-pro";
  const endpoint = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = {
    contents: [
      {
        role: "user",
        parts: [{ text: prompt }]
      }
    ]
  };
  if (options?.systemPrompt) {
    body.systemInstruction = {
      parts: [{ text: options.systemPrompt }]
    };
  }
  if (options?.jsonMode) {
    body.generationConfig = {
      responseMimeType: "application/json"
    };
  }
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const rawBody = await response.text();
  if (!response.ok) {
    throw new Error(`gemini HTTP ${response.status}: ${rawBody.slice(0, 400)}`);
  }
  const parsed = JSON.parse(rawBody);
  const text = (parsed.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? "").join("").trim();
  if (!text) {
    throw new Error("Gemini response did not contain candidate text.");
  }
  return text;
}
function combinePromptsForCli(prompt, options) {
  const parts = [];
  if (options?.systemPrompt) {
    parts.push(options.systemPrompt);
  }
  if (options?.jsonMode) {
    parts.push(
      "IMPORTANT: Output ONLY a single valid JSON object without markdown code fences or extra prose."
    );
  }
  parts.push(prompt);
  return parts.join("\n\n");
}
async function executeCustomCliTemplate(commandTemplate, fullPrompt, options) {
  const trimmedTemplate = commandTemplate.trim();
  if (!trimmedTemplate) {
    throw new Error("Custom CLI command is not configured.");
  }
  const rawTokens = tokenizeCommandTemplate(trimmedTemplate);
  if (rawTokens.length === 0) {
    throw new Error("Custom CLI command resolved to zero tokens.");
  }
  const usesPromptToken = rawTokens.some((tok) => tok.includes("{prompt}"));
  const usesPromptFile = rawTokens.some((tok) => tok.includes("{promptFile}"));
  let tempPromptFilePath;
  if (usesPromptFile) {
    tempPromptFilePath = path2.join(
      os2.tmpdir(),
      `flowlens-prompt-${process.pid}-${crypto2.randomUUID()}.txt`
    );
    fs2.writeFileSync(tempPromptFilePath, fullPrompt, {
      encoding: "utf8",
      mode: 384
    });
  }
  try {
    const resolvedTokens = rawTokens.map((tok) => {
      let updated = tok;
      if (usesPromptToken) {
        updated = updated.replaceAll("{prompt}", fullPrompt);
      }
      if (usesPromptFile && tempPromptFilePath) {
        updated = updated.replaceAll("{promptFile}", tempPromptFilePath);
      }
      return updated;
    });
    const [executable, ...args] = resolvedTokens;
    const stdinText = !usesPromptToken && !usesPromptFile ? fullPrompt : void 0;
    const result = await runSafeSubprocess(executable, args, {
      cwd: options?.cwd,
      stdinText,
      timeoutMs: options?.timeoutMs,
      onLine: options?.onLine,
      env: options?.env
    });
    if (result.exitCode !== 0) {
      throw new Error(
        `Custom CLI exited with code ${result.exitCode}: ${(result.stderr || result.stdout).trim().slice(0, 400)}`
      );
    }
    return result.stdout.trim();
  } finally {
    if (tempPromptFilePath && fs2.existsSync(tempPromptFilePath)) {
      try {
        fs2.unlinkSync(tempPromptFilePath);
      } catch {
      }
    }
  }
}
async function completeWithSingleProvider(provider, prompt, settings, options) {
  switch (provider) {
    case "openai":
    case "ollama":
      return completeWithOpenAiCompatible(provider, prompt, settings, options);
    case "anthropic":
      return completeWithAnthropic(prompt, settings, options);
    case "gemini":
      return completeWithGemini(prompt, settings, options);
    case "copilot": {
      const fullPrompt = combinePromptsForCli(prompt, options);
      const args = ["-p", fullPrompt, "--silent"];
      if (settings.ai.copilotModel) {
        args.push("--model", settings.ai.copilotModel);
      }
      const res = await runSafeSubprocess("copilot", args, {
        cwd: options?.cwd,
        timeoutMs: options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS,
        env: options?.env
      });
      if (res.exitCode !== 0) {
        throw new Error(
          `copilot CLI exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
        );
      }
      return res.stdout.trim();
    }
    case "claude": {
      const fullPrompt = combinePromptsForCli(prompt, options);
      const args = ["-p", fullPrompt];
      if (settings.ai.claudeModel) {
        args.push("--model", settings.ai.claudeModel);
      }
      const res = await runSafeSubprocess("claude", args, {
        cwd: options?.cwd,
        timeoutMs: options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS,
        env: options?.env
      });
      if (res.exitCode !== 0) {
        throw new Error(
          `claude CLI exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
        );
      }
      return res.stdout.trim();
    }
    case "custom-cli": {
      const fullPrompt = combinePromptsForCli(prompt, options);
      return executeCustomCliTemplate(
        settings.ai.customCli.promptCommand,
        fullPrompt,
        {
          cwd: options?.cwd,
          timeoutMs: options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS,
          env: options?.env
        }
      );
    }
  }
}
async function completePrompt(prompt, options) {
  const settings = options?.settings ?? loadSettings();
  const configured = options?.providerOverride ?? settings.ai.understandingProvider ?? "auto";
  if (configured !== "auto") {
    const text = await completeWithSingleProvider(
      configured,
      prompt,
      settings,
      options
    );
    return { text, providerUsed: configured };
  }
  const candidates = buildAutoCandidates(
    settings,
    "understanding",
    options?.env
  );
  const errors = [];
  for (const candidate of candidates) {
    try {
      const text = await completeWithSingleProvider(
        candidate,
        prompt,
        settings,
        options
      );
      return { text, providerUsed: candidate };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      errors.push(`${candidate}: ${msg}`);
    }
  }
  throw new Error(
    `All auto AI providers failed. Attempted: ${errors.join(" | ")}`
  );
}
function extractAzureDevOpsOrgSlug(orgOrUrl) {
  const trimmed = orgOrUrl.trim();
  if (!trimmed) {
    return "";
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const vsMatch = /^([^.]+)\.visualstudio\.com$/i.exec(parsed.hostname);
      if (vsMatch?.[1]) {
        return vsMatch[1];
      }
      const firstSeg = parsed.pathname.split("/").map((seg) => seg.trim()).filter((seg) => seg.length > 0)[0];
      return firstSeg ? decodeURIComponent(firstSeg) : "";
    } catch {
      return trimmed;
    }
  }
  return trimmed.replace(/^\/+|\/+$/g, "");
}
function buildCopilotWorktreeArgs(params) {
  const args = ["-p", params.prompt, "--allow-all-tools"];
  if (params.settings.ai.copilotModel) {
    args.push("--model", params.settings.ai.copilotModel);
  }
  const rawOrg = params.azureDevOpsOrg ?? params.settings.forges.azureDevOpsDefaultOrgUrl;
  const orgSlug = rawOrg ? extractAzureDevOpsOrgSlug(rawOrg) : "";
  if (orgSlug && params.settings.forges.enableAzureDevOpsMcp) {
    const mcpConfig = JSON.stringify({
      mcpServers: {
        "azure-devops": {
          command: "npx",
          args: ["-y", "@azure-devops/mcp", orgSlug]
        }
      }
    });
    args.push("--additional-mcp-config", mcpConfig);
  }
  return args;
}
function resolveSafeWorktreePath(worktreePath, candidateFilePath) {
  if (!candidateFilePath || candidateFilePath.includes("\0")) {
    throw new Error("Invalid filePath in edit plan: empty or contains null byte.");
  }
  const trimmed = candidateFilePath.trim();
  if (trimmed.length === 0 || trimmed.startsWith("/") || trimmed.startsWith("\\") || /^[a-zA-Z]:/.test(trimmed)) {
    throw new Error(
      `Unsafe absolute or drive-prefixed path rejected: "${candidateFilePath}"`
    );
  }
  const normalizedSlashes = trimmed.replace(/\\/g, "/");
  const rawSegments = normalizedSlashes.split("/");
  const cleanSegments = [];
  for (const seg of rawSegments) {
    if (seg === "" || seg === ".") {
      continue;
    }
    if (seg === "..") {
      throw new Error(
        `Path traversal ("..") rejected for worktree edit: "${candidateFilePath}"`
      );
    }
    cleanSegments.push(seg);
  }
  if (cleanSegments.length === 0) {
    throw new Error(`Edit filePath resolves to worktree root: "${candidateFilePath}"`);
  }
  if (cleanSegments[0].toLowerCase() === ".git") {
    throw new Error(
      `Refusing to modify .git metadata inside worktree: "${candidateFilePath}"`
    );
  }
  const realWorktreeRoot = fs2.realpathSync(worktreePath);
  const resolvedTarget = path2.resolve(realWorktreeRoot, ...cleanSegments);
  const relativeFromRoot = path2.relative(realWorktreeRoot, resolvedTarget);
  if (!relativeFromRoot || relativeFromRoot.startsWith("..") || path2.isAbsolute(relativeFromRoot)) {
    throw new Error(
      `Resolved path escapes worktree boundary: "${candidateFilePath}"`
    );
  }
  let probePath = resolvedTarget;
  while (!fs2.existsSync(probePath)) {
    const parent = path2.dirname(probePath);
    if (parent === probePath) {
      break;
    }
    probePath = parent;
  }
  if (fs2.existsSync(probePath)) {
    const realAncestor = fs2.realpathSync(probePath);
    const ancestorRel = path2.relative(realWorktreeRoot, realAncestor);
    if (ancestorRel.startsWith("..") || path2.isAbsolute(ancestorRel)) {
      throw new Error(
        `Symlink escape outside worktree rejected: "${candidateFilePath}"`
      );
    }
  }
  try {
    const stat = fs2.lstatSync(resolvedTarget);
    if (stat.isSymbolicLink()) {
      const realLinkTarget = fs2.realpathSync(resolvedTarget);
      const linkRel = path2.relative(realWorktreeRoot, realLinkTarget);
      if (linkRel.startsWith("..") || path2.isAbsolute(linkRel)) {
        throw new Error(
          `Target symlink points outside worktree: "${candidateFilePath}"`
        );
      }
    }
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") {
    } else {
      throw err;
    }
  }
  return resolvedTarget;
}
function parseStructuredEditPlan(rawOutput) {
  const trimmed = rawOutput.trim();
  const candidates = [trimmed];
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenceMatch?.[1]) {
    candidates.push(fenceMatch[1].trim());
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }
  let parsed;
  let parsedOk = false;
  for (const candidate of candidates) {
    try {
      parsed = JSON.parse(candidate);
      parsedOk = true;
      break;
    } catch {
      continue;
    }
  }
  if (!parsedOk || !parsed || typeof parsed !== "object") {
    throw new Error(
      `Model did not return a valid JSON edit plan: ${trimmed.slice(0, 300)}`
    );
  }
  const record = parsed;
  if (!Array.isArray(record.edits)) {
    throw new Error("Structured edit plan JSON is missing an 'edits' array.");
  }
  const summary = typeof record.summary === "string" && record.summary.trim().length > 0 ? record.summary.trim() : `Applied ${record.edits.length} file edit(s).`;
  const edits = record.edits.map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new Error(`Edit #${idx} is not an object.`);
    }
    const rawEdit = item;
    if (typeof rawEdit.filePath !== "string") {
      throw new Error(`Edit #${idx} is missing a string 'filePath'.`);
    }
    if (rawEdit.operation !== "modify" && rawEdit.operation !== "create" && rawEdit.operation !== "delete") {
      throw new Error(
        `Edit #${idx} has unsupported operation "${String(rawEdit.operation)}".`
      );
    }
    return {
      filePath: rawEdit.filePath,
      operation: rawEdit.operation,
      ...typeof rawEdit.search === "string" ? { search: rawEdit.search } : {},
      ...typeof rawEdit.replace === "string" ? { replace: rawEdit.replace } : {},
      ...typeof rawEdit.fullContent === "string" ? { fullContent: rawEdit.fullContent } : {}
    };
  });
  return { summary, edits };
}
function replaceSubstringLiterally(content, search, replacement) {
  if (search.length === 0) {
    throw new Error("Modify edit 'search' string cannot be empty.");
  }
  const directIdx = content.indexOf(search);
  if (directIdx !== -1) {
    return content.slice(0, directIdx) + replacement + content.slice(directIdx + search.length);
  }
  const usesCrlf = content.includes("\r\n");
  if (usesCrlf && !search.includes("\r\n") && search.includes("\n")) {
    const crlfSearch = search.replace(/\n/g, "\r\n");
    const crlfIdx = content.indexOf(crlfSearch);
    if (crlfIdx !== -1) {
      const crlfReplacement = replacement.includes("\r\n") ? replacement : replacement.replace(/\n/g, "\r\n");
      return content.slice(0, crlfIdx) + crlfReplacement + content.slice(crlfIdx + crlfSearch.length);
    }
  }
  throw new Error(
    `Could not find 'search' snippet in target file (${JSON.stringify(search.slice(0, 80))}).`
  );
}
function applyStructuredEditPlan(worktreePath, plan, onLog) {
  const virtualFiles = /* @__PURE__ */ new Map();
  const stagedActions = [];
  for (const edit of plan.edits) {
    const resolvedPath = resolveSafeWorktreePath(worktreePath, edit.filePath);
    const readCurrent = () => {
      if (virtualFiles.has(resolvedPath)) {
        const cached = virtualFiles.get(resolvedPath);
        return cached === null ? void 0 : cached;
      }
      if (!fs2.existsSync(resolvedPath)) {
        return void 0;
      }
      return fs2.readFileSync(resolvedPath, "utf8");
    };
    if (edit.operation === "create") {
      const content = edit.fullContent ?? edit.replace ?? "";
      virtualFiles.set(resolvedPath, content);
      stagedActions.push({
        kind: "write",
        resolvedPath,
        relPath: edit.filePath,
        op: "create",
        content
      });
    } else if (edit.operation === "modify") {
      const existing = readCurrent();
      if (existing === void 0) {
        throw new Error(
          `Cannot modify non-existent file "${edit.filePath}" inside worktree.`
        );
      }
      let updated;
      if (typeof edit.search === "string") {
        updated = replaceSubstringLiterally(
          existing,
          edit.search,
          edit.replace ?? ""
        );
      } else if (typeof edit.fullContent === "string") {
        updated = edit.fullContent;
      } else {
        throw new Error(
          `Modify edit for "${edit.filePath}" must provide either 'search'/'replace' or 'fullContent'.`
        );
      }
      virtualFiles.set(resolvedPath, updated);
      stagedActions.push({
        kind: "write",
        resolvedPath,
        relPath: edit.filePath,
        op: "modify",
        content: updated
      });
    } else if (edit.operation === "delete") {
      virtualFiles.set(resolvedPath, null);
      stagedActions.push({
        kind: "delete",
        resolvedPath,
        relPath: edit.filePath
      });
    }
  }
  for (const action of stagedActions) {
    if (action.kind === "write") {
      fs2.mkdirSync(path2.dirname(action.resolvedPath), { recursive: true });
      fs2.writeFileSync(action.resolvedPath, action.content, "utf8");
      onLog?.(`[${action.op}] ${action.relPath}`);
    } else if (fs2.existsSync(action.resolvedPath)) {
      fs2.unlinkSync(action.resolvedPath);
      onLog?.(`[delete] ${action.relPath}`);
    }
  }
}
function collectWorktreeContext(worktreePath, prompt) {
  const realRoot = fs2.realpathSync(worktreePath);
  const allRelativeFiles = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs2.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (IGNORED_WORKTREE_DIRS.has(entry.name)) {
        continue;
      }
      const fullPath = path2.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        continue;
      }
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path2.extname(entry.name).toLowerCase();
        if (BINARY_EXTENSIONS.has(ext)) {
          continue;
        }
        const rel = path2.relative(realRoot, fullPath).replace(/\\/g, "/");
        allRelativeFiles.push(rel);
      }
    }
  };
  walk(realRoot);
  allRelativeFiles.sort();
  const lowerPrompt = prompt.toLowerCase();
  const promptTokens = Array.from(
    new Set(
      lowerPrompt.split(/[^a-z0-9_./-]+/).filter((tok) => tok.length >= 3)
    )
  );
  const scoredFiles = allRelativeFiles.map((relPath) => {
    const lowerPath = relPath.toLowerCase();
    const baseName = path2.posix.basename(lowerPath);
    let score = 0;
    if (lowerPrompt.includes(lowerPath)) {
      score += 100;
    } else if (lowerPrompt.includes(baseName)) {
      score += 50;
    }
    for (const tok of promptTokens) {
      if (lowerPath.includes(tok)) {
        score += 10;
      }
    }
    return { relPath, score };
  }).sort((a, b) => b.score - a.score || a.relPath.localeCompare(b.relPath));
  let totalBytes = 0;
  const fileSections = [];
  for (const { relPath } of scoredFiles) {
    if (totalBytes >= MAX_WORKTREE_CONTEXT_BYTES) {
      break;
    }
    const absPath = path2.join(realRoot, ...relPath.split("/"));
    let buf;
    try {
      buf = fs2.readFileSync(absPath);
    } catch {
      continue;
    }
    if (buf.subarray(0, 512).includes(0)) {
      continue;
    }
    const truncated = buf.byteLength > MAX_SINGLE_FILE_BYTES ? `${buf.subarray(0, MAX_SINGLE_FILE_BYTES).toString("utf8")}
/* ... truncated ... */` : buf.toString("utf8");
    const section = `--- FILE: ${relPath} ---
${truncated}`;
    const sectionBytes = Buffer.byteLength(section, "utf8");
    if (totalBytes + sectionBytes > MAX_WORKTREE_CONTEXT_BYTES && fileSections.length > 0) {
      break;
    }
    fileSections.push(section);
    totalBytes += sectionBytes;
  }
  return [
    `Workspace file tree (${allRelativeFiles.length} files):`,
    allRelativeFiles.map((f) => `- ${f}`).join("\n") || "(empty worktree)",
    "",
    "Relevant file contents:",
    fileSections.join("\n\n") || "(no existing text files)"
  ].join("\n");
}
async function executeWithSingleAgentProvider(provider, params, settings) {
  const { worktreePath, prompt, onLog } = params;
  const timeoutMs = params.timeoutMs ?? DEFAULT_AGENT_TIMEOUT_MS;
  if (!fs2.existsSync(worktreePath) || !fs2.statSync(worktreePath).isDirectory()) {
    throw new Error(`Worktree path does not exist or is not a directory: ${worktreePath}`);
  }
  if (provider === "copilot") {
    const args = buildCopilotWorktreeArgs({
      prompt,
      settings,
      azureDevOpsOrg: params.azureDevOpsOrg
    });
    const extraEnv = { ...params.env };
    if (settings.forges.azureDevOpsPat) {
      extraEnv.AZURE_DEVOPS_EXT_PAT = settings.forges.azureDevOpsPat;
    }
    onLog?.(`Running GitHub Copilot CLI agent in ${worktreePath}...`);
    const res = await runSafeSubprocess("copilot", args, {
      cwd: worktreePath,
      timeoutMs,
      onLine: onLog,
      env: extraEnv
    });
    if (res.exitCode !== 0) {
      throw new Error(
        `copilot agent exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
      );
    }
    return {
      providerUsed: "copilot",
      summary: res.stdout.trim() || "Completed changes via GitHub Copilot CLI."
    };
  }
  if (provider === "claude") {
    const args = ["-p", prompt, "--dangerously-skip-permissions"];
    if (settings.ai.claudeModel) {
      args.push("--model", settings.ai.claudeModel);
    }
    onLog?.(`Running Claude Code CLI agent in ${worktreePath}...`);
    const res = await runSafeSubprocess("claude", args, {
      cwd: worktreePath,
      timeoutMs,
      onLine: onLog,
      env: params.env
    });
    if (res.exitCode !== 0) {
      throw new Error(
        `claude agent exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
      );
    }
    return {
      providerUsed: "claude",
      summary: res.stdout.trim() || "Completed changes via Claude Code CLI."
    };
  }
  if (provider === "custom-cli") {
    const cmdTemplate = settings.ai.customCli.agentCommand.trim() || settings.ai.customCli.promptCommand.trim();
    onLog?.(
      `Running custom CLI agent (${settings.ai.customCli.name || "custom-cli"}) in ${worktreePath}...`
    );
    const output = await executeCustomCliTemplate(cmdTemplate, prompt, {
      cwd: worktreePath,
      timeoutMs,
      onLine: onLog,
      env: params.env
    });
    return {
      providerUsed: "custom-cli",
      summary: output || "Completed changes via custom CLI agent."
    };
  }
  onLog?.(`Gathering worktree context for ${provider} structured file editor...`);
  const contextText = collectWorktreeContext(worktreePath, prompt);
  const systemPrompt = [
    "You are FlowLens's deterministic coding agent.",
    "Inspect the provided workspace files and produce a precise file edit plan as a strict JSON object with the exact schema:",
    '{ "summary": "concise summary of changes", "edits": [ { "filePath": "relative/path/inside/worktree.ts", "operation": "modify" | "create" | "delete", "search": "exact substring to replace (for modify)", "replace": "replacement substring (for modify)", "fullContent": "complete file contents (for create, or full-file modify)" } ] }',
    "Rules:",
    "1. Every filePath MUST be a relative path inside the workspace. Never use '..' or absolute paths.",
    "2. For 'modify', prefer exact 'search' and 'replace' snippets copied verbatim from the current file.",
    "3. Output ONLY valid JSON."
  ].join("\n");
  const fullUserPrompt = `${contextText}

--- TASK ---
${prompt}`;
  onLog?.(`Requesting structured edit plan from ${provider}...`);
  const completion = await completePrompt(fullUserPrompt, {
    systemPrompt,
    cwd: worktreePath,
    jsonMode: true,
    timeoutMs,
    settings,
    providerOverride: provider,
    env: params.env
  });
  const plan = parseStructuredEditPlan(completion.text);
  applyStructuredEditPlan(worktreePath, plan, onLog);
  return {
    providerUsed: provider,
    summary: plan.summary
  };
}
async function executeCodeChangesInWorktree(params) {
  const settings = params.settings ?? loadSettings();
  const configured = params.providerOverride ?? settings.ai.agentProvider ?? "auto";
  if (configured !== "auto") {
    return executeWithSingleAgentProvider(configured, params, settings);
  }
  const candidates = buildAutoCandidates(settings, "agent", params.env);
  const errors = [];
  for (const candidate of candidates) {
    try {
      return await executeWithSingleAgentProvider(candidate, params, settings);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      errors.push(`${candidate}: ${msg}`);
    }
  }
  throw new Error(
    `All auto agent providers failed. Attempted: ${errors.join(" | ")}`
  );
}
async function testAiConnection(overrideSettings) {
  const baseSettings = loadSettings();
  const effectiveSettings = mergeSettings(baseSettings, overrideSettings);
  const configuredProvider = effectiveSettings.ai.understandingProvider;
  const start = performance.now();
  try {
    const result = await completePrompt("Reply with the single word OK.", {
      settings: effectiveSettings,
      timeoutMs: 15e3
    });
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    return {
      ok: true,
      provider: result.providerUsed,
      latencyMs,
      message: `Connected to ${result.providerUsed} (${result.text.slice(0, 80)})`
    };
  } catch (error) {
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      provider: configuredProvider,
      latencyMs,
      message
    };
  }
}
var DEFAULT_PROMPT_TIMEOUT_MS, DEFAULT_AGENT_TIMEOUT_MS, MAX_WORKTREE_CONTEXT_BYTES, MAX_SINGLE_FILE_BYTES, IGNORED_WORKTREE_DIRS, BINARY_EXTENSIONS;
var init_ai_provider = __esm({
  "src/providers/ai-provider.ts"() {
    "use strict";
    init_settings_store();
    DEFAULT_PROMPT_TIMEOUT_MS = 12e4;
    DEFAULT_AGENT_TIMEOUT_MS = 6e5;
    MAX_WORKTREE_CONTEXT_BYTES = 12e4;
    MAX_SINGLE_FILE_BYTES = 32e3;
    IGNORED_WORKTREE_DIRS = /* @__PURE__ */ new Set([
      ".git",
      "node_modules",
      "dist",
      "build",
      "out",
      ".next",
      ".nuxt",
      ".turbo",
      "coverage",
      "target",
      "vendor",
      ".venv",
      "venv",
      "__pycache__",
      ".flowlens"
    ]);
    BINARY_EXTENSIONS = /* @__PURE__ */ new Set([
      ".png",
      ".jpg",
      ".jpeg",
      ".gif",
      ".webp",
      ".ico",
      ".bmp",
      ".pdf",
      ".zip",
      ".tar",
      ".gz",
      ".7z",
      ".rar",
      ".exe",
      ".dll",
      ".so",
      ".dylib",
      ".wasm",
      ".woff",
      ".woff2",
      ".ttf",
      ".otf",
      ".eot",
      ".mp3",
      ".mp4",
      ".mov",
      ".avi",
      ".sqlite",
      ".db"
    ]);
  }
});

// src/core/git-utils.ts
import { execFile } from "node:child_process";
import fs3 from "node:fs";
import path3 from "node:path";
import { promisify } from "node:util";
async function runCmd(cmd, args, cwd, timeoutMs = 3e4) {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      cwd,
      timeout: timeoutMs,
      maxBuffer: 25 * 1024 * 1024,
      windowsHide: true
    });
    return { stdout, stderr, code: 0 };
  } catch (err) {
    const e = err;
    return {
      stdout: e.stdout ?? "",
      stderr: e.stderr ?? e.message ?? "",
      code: typeof e.code === "number" ? e.code : 1
    };
  }
}
async function resolveGitRoot(dirPath) {
  const resolved = path3.resolve(dirPath);
  if (!fs3.existsSync(resolved)) {
    return null;
  }
  const res = await runCmd("git", ["rev-parse", "--show-toplevel"], resolved);
  if (res.code !== 0 || !res.stdout.trim()) {
    return null;
  }
  return path3.normalize(res.stdout.trim());
}
async function detectDefaultBranch(repoPath) {
  const sym = await runCmd("git", ["symbolic-ref", "refs/remotes/origin/HEAD"], repoPath);
  if (sym.code === 0 && sym.stdout.trim()) {
    const ref = sym.stdout.trim().replace(/^refs\/remotes\/origin\//, "");
    if (ref) {
      return ref;
    }
  }
  for (const candidate of ["main", "master", "develop"]) {
    const check = await runCmd("git", ["rev-parse", "--verify", candidate], repoPath);
    if (check.code === 0) {
      return candidate;
    }
    const remoteCheck = await runCmd(
      "git",
      ["rev-parse", "--verify", `origin/${candidate}`],
      repoPath
    );
    if (remoteCheck.code === 0) {
      return candidate;
    }
  }
  const cur = await getCurrentBranch(repoPath);
  return cur || "main";
}
async function getCurrentBranch(repoPath) {
  const res = await runCmd("git", ["branch", "--show-current"], repoPath);
  if (res.code === 0 && res.stdout.trim()) {
    return res.stdout.trim();
  }
  const rev = await runCmd("git", ["rev-parse", "--short", "HEAD"], repoPath);
  return rev.code === 0 && rev.stdout.trim() ? rev.stdout.trim() : "main";
}
async function hasHeadCommit(repoPath) {
  const res = await runCmd("git", ["rev-parse", "--verify", "HEAD"], repoPath);
  return res.code === 0;
}
async function listBranches(repoPath, defaultBranch, currentBranch) {
  const res = await runCmd(
    "git",
    ["for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes/origin"],
    repoPath
  );
  if (res.code !== 0) {
    return [];
  }
  const seenLocal = /* @__PURE__ */ new Set();
  const branches = [];
  for (const rawLine of res.stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.endsWith("/HEAD")) {
      continue;
    }
    if (line.startsWith("refs/heads/")) {
      const name = line.slice("refs/heads/".length);
      seenLocal.add(name);
      branches.push({
        name,
        isRemote: false,
        isCurrent: name === currentBranch,
        isDefault: name === defaultBranch
      });
    } else if (line.startsWith("refs/remotes/origin/")) {
      const shortName = line.slice("refs/remotes/origin/".length);
      if (seenLocal.has(shortName)) {
        continue;
      }
      branches.push({
        name: `origin/${shortName}`,
        isRemote: true,
        isCurrent: false,
        isDefault: shortName === defaultBranch
      });
    }
  }
  branches.sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    if (a.isRemote !== b.isRemote) return a.isRemote ? 1 : -1;
    return a.name.localeCompare(b.name);
  });
  return branches;
}
function isSupportedSourceFile(relPath) {
  const normalized = relPath.replace(/\\/g, "/");
  const lower = normalized.toLowerCase();
  const segments = normalized.split("/");
  for (let i = 0; i < segments.length - 1; i++) {
    if (IGNORED_DIRS.has(segments[i].toLowerCase())) {
      return false;
    }
  }
  if (lower.endsWith(".min.js") || lower.endsWith(".bundle.js") || lower.endsWith(".d.ts") || /\.(?:test|spec|config)\.[a-z0-9]+$/i.test(lower) || lower.startsWith(".github/extensions/") && lower.endsWith("/extension.mjs")) {
    return false;
  }
  const ext = path3.posix.extname(normalized).toLowerCase();
  return SUPPORTED_SOURCE_EXTENSIONS.has(ext);
}
async function readSourceTree(repoPath, ref) {
  const files = /* @__PURE__ */ new Map();
  if (ref === "WORKING") {
    const walk = (dir, relPrefix = "") => {
      let entries;
      try {
        entries = fs3.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (entry.isDirectory()) {
          if (IGNORED_DIRS.has(entry.name)) {
            continue;
          }
          walk(
            path3.join(dir, entry.name),
            relPrefix ? `${relPrefix}/${entry.name}` : entry.name
          );
        } else if (entry.isFile()) {
          const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
          if (!isSupportedSourceFile(relPath)) {
            continue;
          }
          try {
            const stat = fs3.statSync(path3.join(dir, entry.name));
            if (stat.size <= 512 * 1024) {
              files.set(relPath, fs3.readFileSync(path3.join(dir, entry.name), "utf8"));
            }
          } catch {
          }
        }
      }
    };
    walk(repoPath);
    return files;
  }
  const ls = await runCmd("git", ["ls-tree", "-r", "--name-only", ref], repoPath);
  if (ls.code !== 0) {
    return files;
  }
  const candidatePaths = ls.stdout.split(/\r?\n/).map((p) => p.trim()).filter((p) => p.length > 0 && isSupportedSourceFile(p));
  const chunkSize = 24;
  for (let i = 0; i < candidatePaths.length; i += chunkSize) {
    const batch = candidatePaths.slice(i, i + chunkSize);
    await Promise.all(
      batch.map(async (relPath) => {
        const show = await runCmd("git", ["show", `${ref}:${relPath}`], repoPath);
        if (show.code === 0 && show.stdout.length <= 512 * 1024) {
          files.set(relPath, show.stdout);
        }
      })
    );
  }
  return files;
}
function parseUnifiedDiff(rawDiff) {
  const result = /* @__PURE__ */ new Map();
  if (!rawDiff.trim()) {
    return result;
  }
  const blocks = rawDiff.split(/^diff --git /m).slice(1);
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const header = lines[0] ?? "";
    const headerMatch = header.match(/^a\/(.+?) b\/(.+)$/);
    if (!headerMatch) {
      continue;
    }
    const oldPath = headerMatch[1];
    const newPath = headerMatch[2];
    let status = "modified";
    if (block.includes("\nnew file mode ") || block.includes("\r\nnew file mode ")) {
      status = "added";
    } else if (block.includes("\ndeleted file mode ") || block.includes("\r\ndeleted file mode ")) {
      status = "removed";
    }
    const addedLines = /* @__PURE__ */ new Set();
    const removedLines = /* @__PURE__ */ new Set();
    const hunkLines = [];
    let oldLine = 0;
    let newLine = 0;
    let inHunk = false;
    for (const line of lines.slice(1)) {
      const hunkMatch = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (hunkMatch) {
        oldLine = Number.parseInt(hunkMatch[1], 10);
        newLine = Number.parseInt(hunkMatch[2], 10);
        inHunk = true;
        hunkLines.push(line);
        continue;
      }
      if (!inHunk) {
        continue;
      }
      if (line.startsWith("+") && !line.startsWith("+++")) {
        addedLines.add(newLine);
        newLine += 1;
        hunkLines.push(line);
      } else if (line.startsWith("-") && !line.startsWith("---")) {
        removedLines.add(oldLine);
        oldLine += 1;
        hunkLines.push(line);
      } else if (line.startsWith(" ")) {
        oldLine += 1;
        newLine += 1;
        hunkLines.push(line);
      }
    }
    const key = status === "removed" ? oldPath : newPath;
    result.set(key, {
      filePath: key,
      oldPath: oldPath !== newPath ? oldPath : void 0,
      status,
      addedLines,
      removedLines,
      hunks: hunkLines.slice(0, 120).join("\n")
    });
  }
  return result;
}
async function computeGitDiffRecords(repoPath, baseRef, headRef) {
  if (!baseRef) {
    return /* @__PURE__ */ new Map();
  }
  if (headRef === "WORKING") {
    const hasHead = await hasHeadCommit(repoPath);
    const diffRes2 = hasHead ? await runCmd("git", ["--no-pager", "diff", "--unified=3", baseRef], repoPath) : { stdout: "", stderr: "", code: 0 };
    const map = parseUnifiedDiff(diffRes2.stdout);
    const untracked = await runCmd(
      "git",
      ["ls-files", "--others", "--exclude-standard"],
      repoPath
    );
    if (untracked.code === 0 && untracked.stdout.trim()) {
      for (const rawRel of untracked.stdout.split(/\r?\n/)) {
        const rel = rawRel.trim().replace(/\\/g, "/");
        if (!rel || !isSupportedSourceFile(rel)) {
          continue;
        }
        try {
          const full = path3.join(repoPath, rel);
          const content = fs3.readFileSync(full, "utf8");
          const lineCount = content.split(/\r?\n/).length;
          const addedLines = /* @__PURE__ */ new Set();
          for (let i = 1; i <= lineCount; i++) {
            addedLines.add(i);
          }
          const preview = content.split(/\r?\n/).slice(0, 60).map((l) => `+${l}`).join("\n");
          map.set(rel, {
            filePath: rel,
            status: "added",
            addedLines,
            removedLines: /* @__PURE__ */ new Set(),
            hunks: `@@ -0,0 +1,${lineCount} @@
${preview}`
          });
        } catch {
        }
      }
    }
    return map;
  }
  if (baseRef === headRef) {
    return /* @__PURE__ */ new Map();
  }
  let diffRes = await runCmd(
    "git",
    ["--no-pager", "diff", "--unified=3", `${baseRef}...${headRef}`],
    repoPath
  );
  if (diffRes.code !== 0) {
    diffRes = await runCmd(
      "git",
      ["--no-pager", "diff", "--unified=3", baseRef, headRef],
      repoPath
    );
  }
  return parseUnifiedDiff(diffRes.stdout);
}
var execFileAsync, IGNORED_DIRS, SUPPORTED_SOURCE_EXTENSIONS;
var init_git_utils = __esm({
  "src/core/git-utils.ts"() {
    "use strict";
    execFileAsync = promisify(execFile);
    IGNORED_DIRS = /* @__PURE__ */ new Set([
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
    SUPPORTED_SOURCE_EXTENSIONS = /* @__PURE__ */ new Set([
      ".cs",
      ".ts",
      ".tsx",
      ".js",
      ".jsx",
      ".mjs",
      ".cjs",
      ".py",
      ".go",
      ".rs",
      ".java"
    ]);
  }
});

// src/core/forge.ts
import { spawn as spawn2 } from "node:child_process";
import fs4 from "node:fs";
import os3 from "node:os";
import path4 from "node:path";
function getConfigFilePath() {
  return path4.join(os3.homedir(), ".flowlens", "config.json");
}
function readStoredTokens() {
  try {
    const providerCfg = loadSettings();
    const filePath = getConfigFilePath();
    let legacy = {};
    if (fs4.existsSync(filePath)) {
      legacy = JSON.parse(fs4.readFileSync(filePath, "utf8"));
    }
    return {
      githubToken: providerCfg.forges.githubToken ?? legacy.githubToken,
      azdoToken: providerCfg.forges.azureDevOpsPat ?? legacy.azdoToken
    };
  } catch {
    return {};
  }
}
function saveStoredTokens(partial) {
  const filePath = getConfigFilePath();
  fs4.mkdirSync(path4.dirname(filePath), { recursive: true });
  const current = readStoredTokens();
  const merged = { ...current, ...partial };
  fs4.writeFileSync(filePath, JSON.stringify(merged, null, 2), {
    encoding: "utf8",
    mode: 384
  });
}
async function queryGitCredentialFill(host, urlPath = "") {
  return new Promise((resolve2) => {
    let settled = false;
    const finish = (val) => {
      if (!settled) {
        settled = true;
        resolve2(val);
      }
    };
    let child;
    try {
      child = spawn2("git", ["credential", "fill"], {
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: "0",
          GCM_INTERACTIVE: "never"
        },
        windowsHide: true
      });
    } catch {
      finish(null);
      return;
    }
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
      }
      finish(null);
    }, 3e3);
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += chunk.toString("utf8");
    });
    child.on("error", () => {
      clearTimeout(timer);
      finish(null);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0 || !out.trim()) {
        finish(null);
        return;
      }
      const kv = /* @__PURE__ */ new Map();
      for (const line of out.split(/\r?\n/)) {
        const eq = line.indexOf("=");
        if (eq > 0) {
          kv.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim());
        }
      }
      const password = kv.get("password");
      if (!password) {
        finish(null);
        return;
      }
      finish({ username: kv.get("username"), password });
    });
    const payload = [
      "protocol=https",
      `host=${host}`,
      ...urlPath ? [`path=${urlPath.replace(/^\//, "")}`] : [],
      "",
      ""
    ].join("\n");
    child.stdin.write(payload);
    child.stdin.end();
  });
}
async function resolveGitHubAuth(host = "github.com", cwd = process.cwd()) {
  const stored = readStoredTokens();
  const envToken = process.env.FLOWLENS_GITHUB_TOKEN || process.env.GITHUB_TOKEN || process.env.GH_TOKEN || stored.githubToken;
  if (envToken?.trim()) {
    return { token: envToken.trim(), source: "env" };
  }
  const ghRes = await runCmd("gh", ["auth", "token", "--hostname", host], cwd, 4e3);
  if (ghRes.code === 0 && ghRes.stdout.trim()) {
    return { token: ghRes.stdout.trim(), source: "gh-cli" };
  }
  const cred = await queryGitCredentialFill(host);
  if (cred?.password) {
    return { token: cred.password, source: "git-credential" };
  }
  return { source: "unauthenticated" };
}
async function resolveAzdoAuth(host = "dev.azure.com", orgPath = "", cwd = process.cwd()) {
  const stored = readStoredTokens();
  const pat = process.env.FLOWLENS_AZDO_TOKEN || process.env.AZURE_DEVOPS_EXT_PAT || process.env.AZDO_PAT || stored.azdoToken;
  if (pat?.trim()) {
    const basic = Buffer.from(`:${pat.trim()}`).toString("base64");
    return { header: `Basic ${basic}`, source: "env" };
  }
  if (process.env.SYSTEM_ACCESSTOKEN?.trim()) {
    return {
      header: `Bearer ${process.env.SYSTEM_ACCESSTOKEN.trim()}`,
      source: "env"
    };
  }
  const cred = await queryGitCredentialFill(host, orgPath);
  if (cred?.password) {
    const basic = Buffer.from(`${cred.username ?? ""}:${cred.password}`).toString(
      "base64"
    );
    return { header: `Basic ${basic}`, source: "git-credential" };
  }
  const azRes = await runCmd(
    "az",
    [
      "account",
      "get-access-token",
      "--resource",
      "499b84ac-1321-427f-aa17-267ca6975798",
      "--query",
      "accessToken",
      "-o",
      "tsv"
    ],
    cwd,
    6e3
  );
  if (azRes.code === 0 && azRes.stdout.trim()) {
    return { header: `Bearer ${azRes.stdout.trim()}`, source: "az-cli" };
  }
  return { source: "unauthenticated" };
}
function parseForgeUrlOrRemote(rawUrl) {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  const azdoSsh = trimmed.match(
    /^git@ssh\.dev\.azure\.com:v3\/([^/]+)\/([^/]+)\/([^/]+?)(?:\.git)?$/i
  );
  if (azdoSsh) {
    const [, org, project, repo] = azdoSsh;
    const webUrl = `https://dev.azure.com/${org}/${project}/_git/${repo}`;
    return {
      forge: {
        provider: "azdo",
        host: "dev.azure.com",
        ownerOrOrg: org,
        project: decodeURIComponent(project),
        repoName: decodeURIComponent(repo),
        fullName: `${org}/${decodeURIComponent(project)}/${decodeURIComponent(repo)}`,
        orgUrl: `https://dev.azure.com/${org}`,
        webUrl,
        cloneUrl: webUrl
      },
      targetKind: "repo"
    };
  }
  const vsSsh = trimmed.match(
    /^[^@]+@vs-ssh\.visualstudio\.com:v3\/([^/]+)\/([^/]+)\/([^/]+?)(?:\.git)?$/i
  );
  if (vsSsh) {
    const [, org, project, repo] = vsSsh;
    const webUrl = `https://${org}.visualstudio.com/${project}/_git/${repo}`;
    return {
      forge: {
        provider: "azdo",
        host: `${org}.visualstudio.com`,
        ownerOrOrg: org,
        project: decodeURIComponent(project),
        repoName: decodeURIComponent(repo),
        fullName: `${org}/${decodeURIComponent(project)}/${decodeURIComponent(repo)}`,
        orgUrl: `https://${org}.visualstudio.com`,
        webUrl,
        cloneUrl: webUrl
      },
      targetKind: "repo"
    };
  }
  if (/^https?:\/\//i.test(trimmed)) {
    let parsedUrl;
    try {
      parsedUrl = new URL(trimmed);
    } catch {
      return null;
    }
    const host = parsedUrl.hostname;
    const cleanHost = host.toLowerCase();
    const pathname = parsedUrl.pathname.replace(/\/+$/, "");
    if (cleanHost === "dev.azure.com") {
      const m = pathname.match(
        /^\/([^/]+)\/([^/]+)\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i
      );
      const shortM = !m ? pathname.match(/^\/([^/]+)\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i) : null;
      if (m || shortM) {
        const org = decodeURIComponent(m ? m[1] : shortM[1]);
        const project = decodeURIComponent(m ? m[2] : shortM[2]);
        const repo = decodeURIComponent(m ? m[3] : shortM[2]);
        const prStr = m ? m[4] : shortM[3];
        const webUrl = `https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(
          project
        )}/_git/${encodeURIComponent(repo)}`;
        const versionParam = parsedUrl.searchParams.get("version");
        const branchFromVersion = versionParam && versionParam.startsWith("GB") ? versionParam.slice(2) : void 0;
        return {
          forge: {
            provider: "azdo",
            host: "dev.azure.com",
            ownerOrOrg: org,
            project,
            repoName: repo,
            fullName: `${org}/${project}/${repo}`,
            orgUrl: `https://dev.azure.com/${encodeURIComponent(org)}`,
            webUrl,
            cloneUrl: webUrl
          },
          targetKind: prStr ? "pr" : branchFromVersion ? "branch" : "repo",
          prNumber: prStr ? Number.parseInt(prStr, 10) : void 0,
          branchName: branchFromVersion
        };
      }
    }
    if (cleanHost.endsWith(".visualstudio.com")) {
      const org = host.split(".")[0];
      const withCol = pathname.match(
        /^\/(DefaultCollection|[^/]+Collection)\/([^/]+)\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i
      );
      const direct = !withCol ? pathname.match(
        /^\/([^/]+)\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i
      ) : null;
      const rootGit = !withCol && !direct ? pathname.match(/^\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i) : null;
      if (withCol || direct || rootGit) {
        const collection = withCol ? decodeURIComponent(withCol[1]) : void 0;
        const project = decodeURIComponent(
          withCol ? withCol[2] : direct ? direct[1] : rootGit[1]
        );
        const repo = decodeURIComponent(
          withCol ? withCol[3] : direct ? direct[2] : rootGit[1]
        );
        const prStr = withCol ? withCol[4] : direct ? direct[3] : rootGit[2];
        const colPrefix = collection ? `/${collection}` : "";
        const webUrl = `https://${host}${colPrefix}/${encodeURIComponent(
          project
        )}/_git/${encodeURIComponent(repo)}`;
        const versionParam = parsedUrl.searchParams.get("version");
        const branchFromVersion = versionParam && versionParam.startsWith("GB") ? versionParam.slice(2) : void 0;
        return {
          forge: {
            provider: "azdo",
            host,
            ownerOrOrg: org,
            collection,
            project,
            repoName: repo,
            fullName: `${org}/${project}/${repo}`,
            orgUrl: `https://${host}${colPrefix}`,
            webUrl,
            cloneUrl: webUrl
          },
          targetKind: prStr ? "pr" : branchFromVersion ? "branch" : "repo",
          prNumber: prStr ? Number.parseInt(prStr, 10) : void 0,
          branchName: branchFromVersion
        };
      }
    }
    const ghPr = pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)(?:\/.*)?$/i);
    if (ghPr) {
      const [, owner, repo, prNum] = ghPr;
      const webUrl = `https://${host}/${owner}/${repo}`;
      return {
        forge: {
          provider: "github",
          host,
          ownerOrOrg: owner,
          repoName: repo,
          fullName: `${owner}/${repo}`,
          webUrl,
          cloneUrl: `${webUrl}.git`
        },
        targetKind: "pr",
        prNumber: Number.parseInt(prNum, 10)
      };
    }
    const ghCompare = pathname.match(/^\/([^/]+)\/([^/]+)\/compare\/(.+?)\.\.\.?(.+)$/i);
    if (ghCompare) {
      const [, owner, repo, baseRef, headRef] = ghCompare;
      const webUrl = `https://${host}/${owner}/${repo}`;
      return {
        forge: {
          provider: "github",
          host,
          ownerOrOrg: owner,
          repoName: repo,
          fullName: `${owner}/${repo}`,
          webUrl,
          cloneUrl: `${webUrl}.git`
        },
        targetKind: "compare",
        baseRef: decodeURIComponent(baseRef),
        headRef: decodeURIComponent(headRef)
      };
    }
    const ghTree = pathname.match(/^\/([^/]+)\/([^/]+)\/tree\/(.+)$/i);
    if (ghTree) {
      const [, owner, repo, branchName] = ghTree;
      const webUrl = `https://${host}/${owner}/${repo}`;
      return {
        forge: {
          provider: "github",
          host,
          ownerOrOrg: owner,
          repoName: repo,
          fullName: `${owner}/${repo}`,
          webUrl,
          cloneUrl: `${webUrl}.git`
        },
        targetKind: "branch",
        branchName: decodeURIComponent(branchName)
      };
    }
    const ghRepo = pathname.match(/^\/([^/]+)\/([^/#?]+?)(?:\.git)?$/i);
    if (ghRepo && !pathname.includes("/_git/")) {
      const [, owner, repo] = ghRepo;
      const webUrl = `https://${host}/${owner}/${repo}`;
      return {
        forge: {
          provider: "github",
          host,
          ownerOrOrg: owner,
          repoName: repo,
          fullName: `${owner}/${repo}`,
          webUrl,
          cloneUrl: `${webUrl}.git`
        },
        targetKind: "repo"
      };
    }
  }
  const ghSsh = trimmed.match(/^git@([^:]+):([^/]+)\/([^/]+?)(?:\.git)?$/i);
  if (ghSsh) {
    const [, host, owner, repo] = ghSsh;
    const webUrl = `https://${host}/${owner}/${repo}`;
    return {
      forge: {
        provider: "github",
        host,
        ownerOrOrg: owner,
        repoName: repo,
        fullName: `${owner}/${repo}`,
        webUrl,
        cloneUrl: `${webUrl}.git`
      },
      targetKind: "repo"
    };
  }
  return null;
}
function buildLocalForgeRef(repoPath) {
  const repoName = path4.basename(repoPath);
  return {
    provider: "local",
    host: "localhost",
    fullName: repoName,
    repoName,
    ownerOrOrg: "local",
    webUrl: "",
    cloneUrl: repoPath
  };
}
async function detectRepoForge(repoPath) {
  const res = await runCmd("git", ["remote", "get-url", "origin"], repoPath);
  if (res.code === 0 && res.stdout.trim()) {
    const parsed = parseForgeUrlOrRemote(res.stdout.trim());
    if (parsed) {
      return parsed.forge;
    }
  }
  return buildLocalForgeRef(repoPath);
}
async function findMatchingLocalCheckout(targetForge, cwd) {
  const candidateRoots = /* @__PURE__ */ new Set();
  candidateRoots.add(path4.resolve(cwd));
  const parentDir = path4.dirname(path4.resolve(cwd));
  if (parentDir && parentDir !== path4.resolve(cwd)) {
    try {
      const entries = fs4.readdirSync(parentDir, { withFileTypes: true });
      for (const entry of entries.slice(0, 80)) {
        if (entry.isDirectory()) {
          candidateRoots.add(path4.join(parentDir, entry.name));
        }
      }
    } catch {
    }
  }
  if (process.env.FLOWLENS_SEARCH_DIRS) {
    for (const root of process.env.FLOWLENS_SEARCH_DIRS.split(path4.delimiter)) {
      if (!root.trim()) continue;
      try {
        const resolved = path4.resolve(root.trim());
        candidateRoots.add(resolved);
        for (const entry of fs4.readdirSync(resolved, { withFileTypes: true }).slice(0, 80)) {
          if (entry.isDirectory()) {
            candidateRoots.add(path4.join(resolved, entry.name));
          }
        }
      } catch {
      }
    }
  }
  const targetKey = `${targetForge.provider}:${targetForge.fullName}`.toLowerCase();
  for (const dir of candidateRoots) {
    if (!fs4.existsSync(path4.join(dir, ".git"))) {
      continue;
    }
    const forge = await detectRepoForge(dir);
    const key = `${forge.provider}:${forge.fullName}`.toLowerCase();
    if (key === targetKey) {
      return dir;
    }
  }
  return null;
}
function getGitHubApiBase(host) {
  return host.toLowerCase() === "github.com" ? "https://api.github.com" : `https://${host}/api/v3`;
}
function getAzdoApiBase(forge) {
  const base = forge.orgUrl ?? `https://${forge.host}/${forge.ownerOrOrg}`;
  const projectPart = forge.project ? `/${encodeURIComponent(forge.project)}` : "";
  return `${base}${projectPart}/_apis/git/repositories/${encodeURIComponent(
    forge.repoName
  )}`;
}
async function listForgeOpenPullRequests(repoPath, forge) {
  if (forge.provider === "github") {
    const auth = await resolveGitHubAuth(forge.host, repoPath);
    try {
      const apiUrl = `${getGitHubApiBase(forge.host)}/repos/${forge.ownerOrOrg}/${forge.repoName}/pulls?state=open&per_page=20`;
      const headers = {
        Accept: "application/vnd.github+json",
        "User-Agent": "FlowLens/1.0"
      };
      if (auth.token) {
        headers.Authorization = `Bearer ${auth.token}`;
      }
      const resp = await fetch(apiUrl, {
        headers,
        signal: AbortSignal.timeout(8e3)
      });
      if (resp.ok) {
        const items = await resp.json();
        return items.map((pr) => ({
          number: pr.number,
          title: pr.title,
          author: pr.user?.login ?? "unknown",
          state: pr.state.toUpperCase(),
          headRefName: pr.head.ref,
          baseRefName: pr.base.ref,
          url: pr.html_url
        }));
      }
    } catch {
    }
    const ghRes = await runCmd(
      "gh",
      [
        "pr",
        "list",
        "--repo",
        forge.host === "github.com" ? forge.fullName : `${forge.host}/${forge.fullName}`,
        "--state",
        "open",
        "--limit",
        "20",
        "--json",
        "number,title,author,state,headRefName,baseRefName,url"
      ],
      repoPath,
      8e3
    );
    if (ghRes.code === 0 && ghRes.stdout.trim()) {
      try {
        const parsed = JSON.parse(ghRes.stdout);
        return parsed.map((p) => ({
          number: p.number,
          title: p.title,
          author: p.author?.login ?? "unknown",
          state: p.state,
          headRefName: p.headRefName,
          baseRefName: p.baseRefName,
          url: p.url
        }));
      } catch {
        return [];
      }
    }
    return [];
  }
  if (forge.provider === "azdo") {
    const auth = await resolveAzdoAuth(forge.host, forge.ownerOrOrg, repoPath);
    if (auth.header) {
      try {
        const apiUrl = `${getAzdoApiBase(
          forge
        )}/pullrequests?searchCriteria.status=active&$top=20&api-version=7.1`;
        const resp = await fetch(apiUrl, {
          headers: {
            Accept: "application/json",
            Authorization: auth.header,
            "User-Agent": "FlowLens/1.0"
          },
          signal: AbortSignal.timeout(8e3)
        });
        if (resp.ok) {
          const data = await resp.json();
          return (data.value ?? []).map((pr) => ({
            number: pr.pullRequestId,
            title: pr.title,
            author: pr.createdBy?.displayName ?? pr.createdBy?.uniqueName ?? "unknown",
            state: pr.status.toUpperCase(),
            headRefName: pr.sourceRefName.replace(/^refs\/heads\//, ""),
            baseRefName: pr.targetRefName.replace(/^refs\/heads\//, ""),
            url: `${forge.webUrl}/pullrequest/${pr.pullRequestId}`
          }));
        }
      } catch {
      }
    }
    if (forge.orgUrl && forge.project) {
      const azRes = await runCmd(
        "az",
        [
          "repos",
          "pr",
          "list",
          "--org",
          forge.orgUrl,
          "--project",
          forge.project,
          "--repository",
          forge.repoName,
          "--status",
          "active",
          "-o",
          "json"
        ],
        repoPath,
        1e4
      );
      if (azRes.code === 0 && azRes.stdout.trim()) {
        try {
          const list = JSON.parse(azRes.stdout);
          return list.map((pr) => ({
            number: pr.pullRequestId,
            title: pr.title,
            author: pr.createdBy?.displayName ?? "unknown",
            state: pr.status.toUpperCase(),
            headRefName: pr.sourceRefName.replace(/^refs\/heads\//, ""),
            baseRefName: pr.targetRefName.replace(/^refs\/heads\//, ""),
            url: `${forge.webUrl}/pullrequest/${pr.pullRequestId}`
          }));
        } catch {
          return [];
        }
      }
    }
  }
  return [];
}
async function fetchForgePullRequestMetadata(repoPath, forge, prNumber) {
  if (forge.provider === "github") {
    const auth = await resolveGitHubAuth(forge.host, repoPath);
    try {
      const apiUrl = `${getGitHubApiBase(forge.host)}/repos/${forge.ownerOrOrg}/${forge.repoName}/pulls/${prNumber}`;
      const headers = {
        Accept: "application/vnd.github+json",
        "User-Agent": "FlowLens/1.0"
      };
      if (auth.token) {
        headers.Authorization = `Bearer ${auth.token}`;
      }
      const resp = await fetch(apiUrl, {
        headers,
        signal: AbortSignal.timeout(8e3)
      });
      if (resp.ok) {
        const pr = await resp.json();
        return {
          number: pr.number,
          title: pr.title,
          author: pr.user?.login ?? "unknown",
          state: pr.state.toUpperCase(),
          headRefName: pr.head.ref,
          baseRefName: pr.base.ref,
          url: pr.html_url,
          additions: pr.additions,
          deletions: pr.deletions,
          body: pr.body ?? void 0
        };
      }
    } catch {
    }
    const ghArgs = [
      "pr",
      "view",
      String(prNumber),
      "--repo",
      forge.host === "github.com" ? forge.fullName : `${forge.host}/${forge.fullName}`,
      "--json",
      "number,title,author,state,headRefName,baseRefName,url,additions,deletions,body"
    ];
    const ghRes = await runCmd("gh", ghArgs, repoPath, 1e4);
    if (ghRes.code === 0 && ghRes.stdout.trim()) {
      try {
        const p = JSON.parse(ghRes.stdout);
        return {
          number: p.number,
          title: p.title,
          author: p.author?.login ?? "unknown",
          state: p.state,
          headRefName: p.headRefName,
          baseRefName: p.baseRefName,
          url: p.url,
          additions: p.additions,
          deletions: p.deletions,
          body: p.body
        };
      } catch {
        return void 0;
      }
    }
  }
  if (forge.provider === "azdo") {
    const auth = await resolveAzdoAuth(forge.host, forge.ownerOrOrg, repoPath);
    if (auth.header) {
      try {
        const apiUrl = `${getAzdoApiBase(
          forge
        )}/pullrequests/${prNumber}?api-version=7.1`;
        const resp = await fetch(apiUrl, {
          headers: {
            Accept: "application/json",
            Authorization: auth.header,
            "User-Agent": "FlowLens/1.0"
          },
          signal: AbortSignal.timeout(8e3)
        });
        if (resp.ok) {
          const pr = await resp.json();
          return {
            number: pr.pullRequestId,
            title: pr.title,
            author: pr.createdBy?.displayName ?? pr.createdBy?.uniqueName ?? "unknown",
            state: pr.status.toUpperCase(),
            headRefName: pr.sourceRefName.replace(/^refs\/heads\//, ""),
            baseRefName: pr.targetRefName.replace(/^refs\/heads\//, ""),
            url: `${forge.webUrl}/pullrequest/${pr.pullRequestId}`,
            body: pr.description
          };
        }
      } catch {
      }
    }
    if (forge.orgUrl) {
      const azRes = await runCmd(
        "az",
        [
          "repos",
          "pr",
          "show",
          "--id",
          String(prNumber),
          "--org",
          forge.orgUrl,
          "-o",
          "json"
        ],
        repoPath,
        1e4
      );
      if (azRes.code === 0 && azRes.stdout.trim()) {
        try {
          const pr = JSON.parse(azRes.stdout);
          return {
            number: pr.pullRequestId,
            title: pr.title,
            author: pr.createdBy?.displayName ?? "unknown",
            state: pr.status.toUpperCase(),
            headRefName: pr.sourceRefName.replace(/^refs\/heads\//, ""),
            baseRefName: pr.targetRefName.replace(/^refs\/heads\//, ""),
            url: `${forge.webUrl}/pullrequest/${pr.pullRequestId}`,
            body: pr.description
          };
        } catch {
          return void 0;
        }
      }
    }
  }
  return void 0;
}
async function createForgePullRequest(input) {
  const { repoPath, forge, sourceBranch, targetBranch, title, body } = input;
  if (forge.provider === "github") {
    const auth = await resolveGitHubAuth(forge.host, repoPath);
    if (auth.token) {
      try {
        const apiUrl = `${getGitHubApiBase(forge.host)}/repos/${forge.ownerOrOrg}/${forge.repoName}/pulls`;
        const resp = await fetch(apiUrl, {
          method: "POST",
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${auth.token}`,
            "Content-Type": "application/json",
            "User-Agent": "FlowLens/1.0"
          },
          body: JSON.stringify({
            title,
            head: sourceBranch,
            base: targetBranch,
            body
          }),
          signal: AbortSignal.timeout(15e3)
        });
        if (resp.ok) {
          const created = await resp.json();
          return { number: created.number, url: created.html_url };
        }
      } catch {
      }
    }
    const ghCreate = await runCmd(
      "gh",
      [
        "pr",
        "create",
        "--head",
        sourceBranch,
        "--base",
        targetBranch,
        "--title",
        title,
        "--body",
        body
      ],
      repoPath,
      2e4
    );
    if (ghCreate.code === 0 && ghCreate.stdout.trim()) {
      const url = ghCreate.stdout.trim().split(/\r?\n/).pop().trim();
      const numMatch = url.match(/\/pull\/(\d+)/);
      return {
        number: numMatch ? Number.parseInt(numMatch[1], 10) : 1,
        url
      };
    }
    throw new Error(
      `Failed to create GitHub PR: ${ghCreate.stderr || "Configure GITHUB_TOKEN or authenticate git/gh."}`
    );
  }
  if (forge.provider === "azdo") {
    const auth = await resolveAzdoAuth(forge.host, forge.ownerOrOrg, repoPath);
    if (auth.header) {
      const apiUrl = `${getAzdoApiBase(forge)}/pullrequests?api-version=7.1`;
      const resp = await fetch(apiUrl, {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: auth.header,
          "Content-Type": "application/json",
          "User-Agent": "FlowLens/1.0"
        },
        body: JSON.stringify({
          sourceRefName: sourceBranch.startsWith("refs/heads/") ? sourceBranch : `refs/heads/${sourceBranch}`,
          targetRefName: targetBranch.startsWith("refs/heads/") ? targetBranch : `refs/heads/${targetBranch}`,
          title,
          description: body
        }),
        signal: AbortSignal.timeout(15e3)
      });
      if (resp.ok) {
        const created = await resp.json();
        return {
          number: created.pullRequestId,
          url: `${forge.webUrl}/pullrequest/${created.pullRequestId}`
        };
      }
    }
    if (forge.orgUrl && forge.project) {
      const azCreate = await runCmd(
        "az",
        [
          "repos",
          "pr",
          "create",
          "--org",
          forge.orgUrl,
          "--project",
          forge.project,
          "--repository",
          forge.repoName,
          "--source-branch",
          sourceBranch,
          "--target-branch",
          targetBranch,
          "--title",
          title,
          "--description",
          body,
          "-o",
          "json"
        ],
        repoPath,
        2e4
      );
      if (azCreate.code === 0 && azCreate.stdout.trim()) {
        const parsed = JSON.parse(azCreate.stdout);
        return {
          number: parsed.pullRequestId,
          url: `${forge.webUrl}/pullrequest/${parsed.pullRequestId}`
        };
      }
    }
    throw new Error(
      "Failed to create Azure DevOps PR. Authenticate Git Credential Manager or set AZURE_DEVOPS_EXT_PAT."
    );
  }
  throw new Error("Cannot create a remote Pull Request on a local-only repository without an origin remote.");
}
var init_forge = __esm({
  "src/core/forge.ts"() {
    "use strict";
    init_settings_store();
    init_git_utils();
  }
});

// src/core/agent-bridge.ts
import { randomUUID as randomUUID3 } from "node:crypto";
import fs5 from "node:fs";
import os4 from "node:os";
import path5 from "node:path";
function invalidateCapabilitiesCache() {
  authProbeCache = null;
}
async function commandExists(cmd, cwd) {
  const cached = cliProbeCache.get(cmd);
  if (cached !== void 0) {
    return cached;
  }
  const resolved = resolveExecutableInPath(cmd);
  if (resolved) {
    cliProbeCache.set(cmd, true);
    return true;
  }
  const res = await runCmd(cmd, ["--version"], cwd, 3500);
  const ok = res.code === 0;
  cliProbeCache.set(cmd, ok);
  return ok;
}
async function detectEnvironmentCapabilities(cwd, forge) {
  const [gitOk, copilotOk, claudeOk, codexOk, npxOk] = await Promise.all([
    commandExists("git", cwd),
    commandExists("copilot", cwd),
    commandExists("claude", cwd),
    commandExists("codex", cwd),
    commandExists("npx", cwd)
  ]);
  const cacheKey = `${forge.provider}:${forge.host}:${forge.ownerOrOrg}`;
  let ghSource = "unauthenticated";
  let azSource = "unauthenticated";
  if (authProbeCache && authProbeCache.key === cacheKey && Date.now() < authProbeCache.expiresAt) {
    ghSource = authProbeCache.ghSource;
    azSource = authProbeCache.azSource;
  } else {
    const ghAuthPromise = resolveGitHubAuth(
      forge.provider === "github" ? forge.host : "github.com",
      cwd
    );
    const azAuthPromise = forge.provider === "azdo" ? resolveAzdoAuth(forge.host, forge.ownerOrOrg, cwd) : Promise.resolve({
      source: process.env.FLOWLENS_AZDO_TOKEN || process.env.AZURE_DEVOPS_EXT_PAT || process.env.AZDO_PAT || process.env.SYSTEM_ACCESSTOKEN ? "env" : "unauthenticated"
    });
    const [ghAuth, azAuth] = await Promise.all([ghAuthPromise, azAuthPromise]);
    ghSource = ghAuth.source;
    azSource = azAuth.source;
    authProbeCache = {
      key: cacheKey,
      expiresAt: Date.now() + 6e4,
      ghSource,
      azSource
    };
  }
  const openAiKey = Boolean(
    process.env.OPENAI_API_KEY?.trim() || loadSettings().ai.openai.apiKey
  );
  const anthropicKey = Boolean(
    process.env.ANTHROPIC_API_KEY?.trim() || loadSettings().ai.anthropic.apiKey
  );
  const githubModelsToken = Boolean(
    process.env.GITHUB_TOKEN?.trim() || ghSource !== "unauthenticated"
  );
  let preferredProvider = "deterministic-structural";
  if (copilotOk) preferredProvider = "copilot-cli";
  else if (claudeOk) preferredProvider = "claude-cli";
  else if (codexOk) preferredProvider = "codex-cli";
  else if (anthropicKey) preferredProvider = "anthropic-api";
  else if (openAiKey) preferredProvider = "openai-api";
  return {
    platform: process.platform,
    gitAvailable: gitOk,
    agents: {
      copilotCli: copilotOk,
      claudeCli: claudeOk,
      codexCli: codexOk,
      openAiKey,
      anthropicKey,
      githubModelsToken,
      mcpHostReady: true,
      preferredProvider
    },
    forges: {
      githubAuth: ghSource,
      azdoAuth: azSource,
      azdoMcpAvailable: npxOk
    }
  };
}
function buildElementContext(snapshot, req) {
  const referencedFiles = /* @__PURE__ */ new Set();
  const sections = [
    `Repository: ${snapshot.target.repoName} (${snapshot.target.displayLabel})`,
    `Main System Flow: ${snapshot.mainFlow.narrative}`
  ];
  let deterministicSummary = "";
  if (req.elementType === "stage") {
    const stage = snapshot.mainFlow.stages.find((s) => s.id === req.elementId);
    if (stage) {
      stage.primaryFiles.forEach((f) => referencedFiles.add(f));
      const stageNodes = snapshot.nodes.filter((n) => stage.nodeIds.includes(n.id));
      sections.push(
        `Selected Main Flow Stage: ${stage.title} (${stage.layer})`,
        `Description: ${stage.description}`,
        `Primary Files: ${stage.primaryFiles.join(", ")}`,
        `Components (${stageNodes.length}):
` + stageNodes.slice(0, 12).map((n) => `- ${n.name} [${n.diffStatus}] (${n.filePath}:${n.startLine}): ${n.summary}`).join("\n")
      );
      deterministicSummary = `### ${stage.title}

${stage.description}

**Key Components (${stageNodes.length}):**
` + stageNodes.slice(0, 8).map(
        (n) => `- **\`${n.name}\`** (\`${n.filePath}:${n.startLine}\`, status: \`${n.diffStatus}\`) \u2014 ${n.summary}`
      ).join("\n") + (stage.diffCounts.added + stage.diffCounts.modified + stage.diffCounts.removed > 0 ? `

**Active Diff Impact:** +${stage.diffCounts.added} added, ~${stage.diffCounts.modified} modified, -${stage.diffCounts.removed} removed.` : "");
    }
  } else if (req.elementType === "improvement") {
    const imp = snapshot.improvements.find((i) => i.id === req.elementId);
    if (imp) {
      imp.affectedFiles.forEach((f) => referencedFiles.add(f));
      sections.push(
        `Selected Improvement Hotspot: ${imp.title} (Severity: ${imp.severity})`,
        `What to change: ${imp.whatToChange}`,
        `Why it matters: ${imp.whyItMatters}`,
        `Affected files: ${imp.affectedFiles.join(", ")}`
      );
      deterministicSummary = `### \u2728 ${imp.title}

- **What to change:** ${imp.whatToChange}
- **Why it matters:** ${imp.whyItMatters}
- **Affected files:** ${imp.affectedFiles.map((f) => `\`${f}\``).join(", ")}`;
    }
  } else if (req.elementType === "edge") {
    const edge = snapshot.edges.find((e) => e.id === req.elementId) ?? (() => {
      const fe = snapshot.mainFlow.edges.find((m) => m.id === req.elementId);
      return fe && fe.underlyingEdgeIds[0] ? snapshot.edges.find((e) => e.id === fe.underlyingEdgeIds[0]) : void 0;
    })();
    if (edge) {
      const src = snapshot.nodes.find((n) => n.id === edge.source);
      const dst = snapshot.nodes.find((n) => n.id === edge.target);
      if (src && src.filePath !== "external") referencedFiles.add(src.filePath);
      if (dst && dst.filePath !== "external") referencedFiles.add(dst.filePath);
      sections.push(
        `Selected Dependency Arrow: ${src?.name ?? edge.source} -> ${dst?.name ?? edge.target}`,
        `Relationship Kind: ${edge.kind} (${edge.label ?? "call"}), Diff Status: ${edge.diffStatus}`,
        src?.codeSnippet ? `Caller Snippet (${src.filePath}):
${src.codeSnippet}` : "",
        dst?.codeSnippet ? `Target Snippet (${dst.filePath}):
${dst.codeSnippet}` : ""
      );
      deterministicSummary = `### Flow Connection: \`${src?.name ?? edge.source}\` \u2192 \`${dst?.name ?? edge.target}\`

- **Kind:** \`${edge.kind}\`${edge.viaInterface ? ` (resolved via DI interface \`${edge.viaInterface}\`)` : ""}
- **Call / Trigger:** \`${edge.label ?? "dependency"}\`
- **Diff Status:** \`${edge.diffStatus}\`
` + (src ? `- **Source:** \`${src.filePath}:${src.startLine}\` (${src.layer} layer)
` : "") + (dst ? `- **Target:** \`${dst.filePath}:${dst.startLine}\` (${dst.layer} layer)` : "");
    }
  } else {
    const node = snapshot.nodes.find((n) => n.id === req.elementId) ?? snapshot.nodes.find((n) => n.methods.some((m) => m.id === req.elementId));
    if (node) {
      if (node.filePath !== "external") referencedFiles.add(node.filePath);
      const inbound = snapshot.edges.filter((e) => e.target === node.id).map((e) => {
        const s = snapshot.nodes.find((n) => n.id === e.source);
        return `${s?.name ?? e.source} (${e.label ?? e.kind})`;
      });
      const outbound = snapshot.edges.filter((e) => e.source === node.id).map((e) => {
        const t = snapshot.nodes.find((n) => n.id === e.target);
        return `${t?.name ?? e.target} (${e.label ?? e.kind})`;
      });
      sections.push(
        `Selected Component: ${node.name} (${node.kind}, layer: ${node.layer}, diff: ${node.diffStatus})`,
        `Location: ${node.filePath}:${node.startLine}-${node.endLine}`,
        `Summary: ${node.summary}`,
        node.diffSummary ? `Diff Summary: ${node.diffSummary}` : "",
        `Inbound Callers (${inbound.length}): ${inbound.join(", ") || "Entrypoint / None"}`,
        `Outbound Calls (${outbound.length}): ${outbound.join(", ") || "Leaf / None"}`,
        `Methods: ${node.methods.map((m) => `${m.signature} [${m.diffStatus}]`).join("; ")}`,
        node.codeSnippet ? `Source Code:
${node.codeSnippet}` : "",
        node.diffHunk ? `Git Diff Hunk:
${node.diffHunk}` : ""
      );
      deterministicSummary = `### \`${node.name}\` (${node.layer} layer)

${node.summary}

- **Location:** \`${node.filePath}:${node.startLine}-${node.endLine}\`
- **Diff Status:** \`${node.diffStatus}\`${node.diffSummary ? ` \u2014 ${node.diffSummary}` : ""}
- **Inbound Callers (${inbound.length}):** ${inbound.slice(0, 6).join(", ") || "Top-level entrypoint"}
- **Outbound Dependencies (${outbound.length}):** ${outbound.slice(0, 6).join(", ") || "None (leaf component)"}
` + (node.methods.length > 0 ? `- **Methods (${node.methods.length}):** ${node.methods.slice(0, 6).map((m) => `\`${m.signature}\` (${m.diffStatus})`).join(", ")}` : "");
    }
  }
  return {
    contextMarkdown: sections.filter(Boolean).join("\n\n"),
    referencedFiles: Array.from(referencedFiles),
    deterministicFallback: deterministicSummary || `FlowLens structural context for \`${req.elementId}\` in ${snapshot.target.repoName}.`
  };
}
async function answerDeepQuestion(snapshot, req, customRunner) {
  const { contextMarkdown, referencedFiles, deterministicFallback } = buildElementContext(snapshot, req);
  const fullPrompt = [
    "You are FlowLens, an architectural intelligence assistant.",
    "Answer the developer's question concisely and accurately using ONLY the grounded repository code, call graph, and Git diff context below.",
    "Reply in the same language as the developer's question (e.g., Hebrew if asked in Hebrew, English if asked in English).",
    "Cite exact symbol names and file:line locations where relevant.",
    "",
    "=== GROUNDED GRAPH CONTEXT ===",
    contextMarkdown,
    "",
    "=== DEVELOPER QUESTION ===",
    req.question
  ].join("\n");
  if (customRunner) {
    const answer = await customRunner(fullPrompt, snapshot, req);
    return { answer, provider: "custom-agent", referencedFiles };
  }
  if (process.env.FLOWLENS_DISABLE_CLI_AGENT !== "1") {
    try {
      const result = await completePrompt(fullPrompt, {
        cwd: snapshot.target.repoPath,
        timeoutMs: 45e3
      });
      if (result.text.trim()) {
        return {
          answer: result.text.trim(),
          provider: result.providerUsed,
          referencedFiles
        };
      }
    } catch {
    }
  }
  return {
    answer: `${deterministicFallback}

> **Question:** ${req.question}
> *Synthesized directly from FlowLens static AST, DI call graph, and Git diff.*`,
    provider: "deterministic-structural",
    referencedFiles
  };
}
function buildPrDescriptionWithAssessment(commitSha, items, forge) {
  const bulletSummary = items.map(
    (item) => `- **${item.targetLabel}**${item.filePath ? ` (\`${item.filePath}\`)` : ""}: ${item.instruction}`
  ).join("\n");
  if (forge.provider !== "github") {
    return [
      "## Summary",
      "Automated architectural update generated from interactive **FlowLens** graph review.",
      "",
      "### Applied Graph Instructions",
      bulletSummary
    ].join("\n");
  }
  return [
    "<!-- copilot-assessment:v1 -->",
    "### Agent assessment",
    "",
    "Self-reported assessment, not an independent review.",
    "",
    `Assessed revision: \`${commitSha}\``,
    "",
    "| Dimension | Assessment | Rationale |",
    "|---|---|---|",
    "| Change confidence | 8/10 | \u2191 Changes were generated against grounded FlowLens call-graph and file-span context in an isolated Git worktree.<br>\u2193 Downstream runtime integration and CI checks remain pending review. |",
    "<!-- /copilot-assessment -->",
    "",
    "## FlowLens Visual Architecture Update",
    "",
    bulletSummary
  ].join("\n");
}
function slugifyBranchSegment(text) {
  const clean = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 28);
  return clean || "graph-update";
}
async function executeAgentChanges(snapshot, req, onProgress, customApplier) {
  const runId = randomUUID3().slice(0, 8);
  const items = [];
  if (req.items && req.items.length > 0) {
    items.push(...req.items);
  }
  if (req.improvementId) {
    const imp = snapshot.improvements.find((i) => i.id === req.improvementId);
    if (imp) {
      items.push({
        id: imp.id,
        targetType: "improvement",
        targetId: imp.id,
        targetLabel: imp.title,
        filePath: imp.affectedFiles[0],
        instruction: imp.suggestedPrompt,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
  }
  if (req.directInstruction) {
    items.push({
      id: `direct-${runId}`,
      ...req.directInstruction,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  }
  if (items.length === 0 && snapshot.pinnedChanges.length > 0) {
    items.push(...snapshot.pinnedChanges);
  }
  if (items.length === 0) {
    throw new Error("No change instructions or improvement cards selected to apply.");
  }
  const state = {
    runId,
    status: "running",
    mode: req.mode,
    startedAt: (/* @__PURE__ */ new Date()).toISOString(),
    step: "Preparing architectural context...",
    logs: [`Queued ${items.length} graph change instruction(s).`]
  };
  const emit = (step, logLine) => {
    state.step = step;
    if (logLine) state.logs.push(logLine);
    onProgress({ ...state, logs: [...state.logs] });
  };
  emit(state.step);
  const agentPrompt = [
    "Apply the following architectural/code modifications cleanly and minimally in this repository.",
    "Preserve existing behavior outside the requested scope and keep imports/types valid.",
    "",
    ...items.map(
      (item, idx) => `${idx + 1}. Target: ${item.targetLabel}${item.filePath ? ` (File: ${item.filePath}${item.line ? `:${item.line}` : ""})` : ""}
   Instruction: ${item.instruction}`
    )
  ].join("\n");
  const runCodingCliInDir = async (workDir) => {
    if (customApplier) {
      await customApplier({ worktreePath: workDir, prompt: agentPrompt, items, snapshot });
      return;
    }
    await executeCodeChangesInWorktree({
      worktreePath: workDir,
      prompt: agentPrompt,
      azureDevOpsOrg: snapshot.target.forge.provider === "azdo" ? snapshot.target.forge.ownerOrOrg : void 0,
      onLog: (line) => {
        if (line.trim()) {
          state.logs.push(line.trim());
          onProgress({ ...state, logs: [...state.logs] });
        }
      }
    });
  };
  if (req.mode === "local") {
    try {
      emit("Running coding agent on working tree...", "Invoking coding agent in local checkout.");
      await runCodingCliInDir(snapshot.target.repoPath);
      state.status = "succeeded";
      state.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
      emit("Changes applied to local working tree", "Working tree updated successfully.");
      return state;
    } catch (err) {
      state.status = "failed";
      state.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
      state.error = err instanceof Error ? err.message : String(err);
      emit("Agent execution failed", state.error);
      return state;
    }
  }
  const repoPath = snapshot.target.repoPath;
  const baseBranch = snapshot.target.prMetadata?.baseRefName ?? snapshot.target.defaultBranch;
  const branchName = `flowlens/${slugifyBranchSegment(
    req.title ?? items[0].targetLabel
  )}-${runId}`;
  const worktreeDir = path5.join(os4.tmpdir(), "flowlens-worktrees", `wt-${runId}`);
  fs5.mkdirSync(path5.dirname(worktreeDir), { recursive: true });
  try {
    emit(
      `Creating isolated Git worktree (${branchName})...`,
      `Creating worktree at ${worktreeDir} from ${baseBranch}`
    );
    const startRefCheck = await runCmd(
      "git",
      ["rev-parse", "--verify", `origin/${baseBranch}`],
      repoPath
    );
    const startPoint = startRefCheck.code === 0 ? `origin/${baseBranch}` : baseBranch;
    const wtAdd = await runCmd(
      "git",
      ["worktree", "add", "-b", branchName, worktreeDir, startPoint],
      repoPath,
      3e4
    );
    if (wtAdd.code !== 0) {
      throw new Error(`Failed to create Git worktree: ${wtAdd.stderr}`);
    }
    emit("Running autonomous coding agent in isolated worktree...", "Agent modifying files...");
    await runCodingCliInDir(worktreeDir);
    const statusRes = await runCmd("git", ["status", "--porcelain"], worktreeDir);
    if (!statusRes.stdout.trim()) {
      throw new Error("Agent finished without producing any file changes.");
    }
    emit("Committing changes...", "Staging and committing changes with Co-authored-by trailer.");
    await runCmd("git", ["add", "-A"], worktreeDir);
    const commitTitle = req.title?.trim() || `FlowLens: ${items[0].targetLabel}`.slice(0, 72);
    const commitMsg = `${commitTitle}

Co-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>`;
    const commitRes = await runCmd(
      "git",
      [
        "-c",
        "user.name=FlowLens Agent",
        "-c",
        "user.email=flowlens@users.noreply.github.com",
        "commit",
        "-m",
        commitMsg
      ],
      worktreeDir
    );
    if (commitRes.code !== 0) {
      throw new Error(`Git commit failed: ${commitRes.stderr || commitRes.stdout}`);
    }
    const shaRes = await runCmd("git", ["rev-parse", "HEAD"], worktreeDir);
    const commitSha = shaRes.stdout.trim();
    state.branchName = branchName;
    state.commitSha = commitSha;
    const hasOrigin = (await runCmd("git", ["remote", "get-url", "origin"], worktreeDir)).code === 0;
    if (hasOrigin) {
      emit(`Pushing branch ${branchName} to origin...`, `Pushing ${branchName}...`);
      const pushRes = await runCmd(
        "git",
        ["push", "-u", "origin", branchName],
        worktreeDir,
        45e3
      );
      if (pushRes.code === 0 && snapshot.target.forge.provider !== "local") {
        emit("Creating Pull Request...", "Opening Pull Request on forge...");
        const prBody = buildPrDescriptionWithAssessment(
          commitSha,
          items,
          snapshot.target.forge
        );
        const createdPr = await createForgePullRequest({
          repoPath: worktreeDir,
          forge: snapshot.target.forge,
          sourceBranch: branchName,
          targetBranch: baseBranch,
          title: commitTitle,
          body: prBody
        });
        state.prNumber = createdPr.number;
        state.prUrl = createdPr.url;
        state.logs.push(`Created Pull Request #${createdPr.number}: ${createdPr.url}`);
      } else if (pushRes.code !== 0) {
        state.logs.push(
          `Branch committed locally as ${branchName} (push skipped/failed: ${pushRes.stderr.trim()}).`
        );
      }
    }
    state.status = "succeeded";
    state.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
    emit(
      state.prUrl ? `Pull Request #${state.prNumber} created \u2014 refreshing graph diff!` : `Branch ${branchName} committed \u2014 refreshing graph diff!`
    );
    return state;
  } catch (err) {
    state.status = "failed";
    state.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
    state.error = err instanceof Error ? err.message : String(err);
    emit("Agent PR workflow failed", state.error);
    return state;
  } finally {
    await runCmd("git", ["worktree", "remove", "--force", worktreeDir], repoPath, 15e3);
    try {
      fs5.rmSync(worktreeDir, { recursive: true, force: true });
    } catch {
    }
  }
}
var cliProbeCache, authProbeCache;
var init_agent_bridge = __esm({
  "src/core/agent-bridge.ts"() {
    "use strict";
    init_ai_provider();
    init_settings_store();
    init_forge();
    init_git_utils();
    cliProbeCache = /* @__PURE__ */ new Map();
    authProbeCache = null;
  }
});

// src/core/analyzer/polyglot-parser.ts
import path6 from "node:path";
function detectLanguage(filePath) {
  const ext = path6.posix.extname(filePath.replace(/\\/g, "/")).toLowerCase();
  if (ext === ".cs") return "csharp";
  if (ext === ".ts" || ext === ".tsx") return "typescript";
  if (ext === ".js" || ext === ".jsx" || ext === ".mjs" || ext === ".cjs") {
    return "javascript";
  }
  if (ext === ".py") return "python";
  return "other";
}
function classifyLayer(filePath, symbolName, kind, content) {
  const norm = filePath.replace(/\\/g, "/").toLowerCase();
  const lowerName = symbolName.toLowerCase();
  if (norm.includes("/ui/") || norm.includes("/components/") || norm.includes("/pages/") || norm.includes("/views/") || norm.includes("/frontend/") || norm.endsWith(".tsx") || norm.endsWith(".jsx")) {
    return "presentation";
  }
  if (norm.includes("/controllers/") || norm.includes("/endpoints/") || norm.includes("/routes/") || norm.includes("/api/") || norm.includes("/mcp/") || norm.includes("/server/") || norm.endsWith("cli.ts") || norm.endsWith("extension.ts") || kind === "controller" || lowerName.endsWith("controller") || lowerName.endsWith("endpoint") || lowerName.endsWith("router") || content.includes("[ApiController]") || content.includes("@Controller")) {
    return "api";
  }
  if (norm.includes("/repositories/") || norm.includes("/persistence/") || norm.includes("/data/") || norm.includes("/infra/") || norm.includes("/infrastructure/") || norm.includes("/adapters/") || norm.includes("/gateways/") || kind === "repository" || lowerName.endsWith("repository") || lowerName.endsWith("dbcontext") || lowerName.endsWith("gateway") || lowerName.endsWith("client") || lowerName.includes("git")) {
    return "infrastructure";
  }
  if (norm.includes("/services/") || norm.includes("/application/") || norm.includes("/usecases/") || norm.includes("/handlers/") || norm.includes("/orchestrat") || norm.includes("/analyzer/") || kind === "service" || lowerName.endsWith("service") || lowerName.endsWith("handler") || lowerName.endsWith("orchestrator") || lowerName.endsWith("synthesizer") || lowerName.endsWith("resolver") || lowerName.endsWith("bridge") || lowerName.endsWith("engine")) {
    return "application";
  }
  if (norm.includes("/types") || norm.includes("/shared/") || norm.includes("/common/") || norm.includes("/utils/") || lowerName.endsWith("options") || lowerName.endsWith("config") || lowerName.endsWith("types")) {
    return "shared";
  }
  return "domain";
}
function findMatchingBraceLine(lines, startIndex) {
  let depth = 0;
  let seenOpen = false;
  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === "{") {
        depth += 1;
        seenOpen = true;
      } else if (ch === "}") {
        depth -= 1;
        if (seenOpen && depth <= 0) {
          return i + 1;
        }
      }
    }
    if (!seenOpen && line.trim().endsWith(";") && i > startIndex) {
      return i + 1;
    }
  }
  return Math.min(lines.length, startIndex + 25);
}
function extractLeadingDocComment(lines, zeroBasedLine) {
  const collected = [];
  for (let i = zeroBasedLine - 1; i >= Math.max(0, zeroBasedLine - 10); i--) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("///") || trimmed.startsWith("*") || trimmed.startsWith("/**") || trimmed.startsWith("*/") || trimmed.startsWith("//") || trimmed.startsWith("#")) {
      const cleaned = trimmed.replace(/^\/\/\/?\s?/, "").replace(/^\/\*\*?\s?/, "").replace(/^\*\/$/, "").replace(/^\*\s?/, "").replace(/^#\s?/, "").replace(/<\/?summary>/gi, "").trim();
      if (cleaned && !cleaned.startsWith("@")) {
        collected.unshift(cleaned);
      }
    } else if (trimmed.startsWith("[") || trimmed.startsWith("@")) {
      continue;
    } else {
      break;
    }
  }
  return collected.join(" ").slice(0, 220);
}
function humanizeIdentifier(name) {
  return name.replace(/^I([A-Z])/, "$1").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
}
function synthesizeRolePhrase(symbolName, kind, layer) {
  const lower = symbolName.toLowerCase();
  if (kind === "interface") return "Service Contract & Boundary";
  if (kind === "controller" || lower.includes("controller") || lower.includes("router")) {
    return "API Ingress & Request Routing";
  }
  if (lower.includes("mcp")) return "MCP Protocol Server";
  if (lower.includes("http") || lower.includes("server")) return "Loopback HTTP & SSE Host";
  if (lower.includes("cli")) return "Command-Line Entrypoint";
  if (lower.includes("extension") || lower.includes("canvas")) {
    return "Copilot Canvas & Tool Bridge";
  }
  if (lower.includes("resolver") || lower.includes("target")) {
    return "Target, PR & Branch Resolution";
  }
  if (lower.includes("parser") || lower.includes("analyzer")) {
    return "Polyglot AST & Call Extraction";
  }
  if (lower.includes("diff")) return "Semantic Git Diff & Blast Radius";
  if (lower.includes("synthesizer") || lower.includes("flow")) {
    return "System Flow Stage Synthesis";
  }
  if (lower.includes("improvement") || lower.includes("hotspot")) {
    return "Architectural Hotspot Detector";
  }
  if (lower.includes("forge") || lower.includes("github") || lower.includes("azdo")) {
    return "GitHub & Azure DevOps Client";
  }
  if (lower.includes("agent") || lower.includes("bridge") || lower.includes("ai")) {
    return "AI Q&A & Worktree PR Runner";
  }
  if (lower.includes("setting") || lower.includes("config")) {
    return "Configuration & Secret Store";
  }
  if (lower.includes("fraud") || lower.includes("risk") || lower.includes("validat")) {
    return "Policy & Risk Validation";
  }
  if (lower.includes("orchestrat") || lower.includes("workflow")) {
    return "Core Workflow Orchestration";
  }
  if (kind === "repository" || lower.includes("repo") || lower.includes("ledger") || lower.includes("store")) {
    return "Data Persistence & Storage";
  }
  if (layer === "presentation" || kind === "component") {
    return "Interactive UI View Component";
  }
  if (layer === "domain" || kind === "record") {
    return "Domain Entity & Rules";
  }
  if (layer === "infrastructure") {
    return "Infrastructure & System Adapter";
  }
  if (layer === "shared") {
    return "Shared Contracts & Helpers";
  }
  return `${humanizeIdentifier(symbolName)} Service`;
}
function synthesizeFunctionalSummary(params) {
  const { name, kind, layer, docComment, methods, fields } = params;
  if (docComment && docComment.trim().length >= 18) {
    return docComment.trim();
  }
  const publicMethods = methods.map((m) => m.name).filter((m) => m !== "entrypoint" && !m.startsWith("_"));
  const topMethods = publicMethods.slice(0, 3).map((m) => `${m}()`);
  const collaborators = Array.from(
    new Set(
      [
        ...fields.map((f) => f.typeName.replace(/<.*>$/, "").replace(/\?$/, "").trim()).filter(
          (t) => t.length > 2 && !/^(string|number|boolean|int|decimal|float|double|void|any|unknown|Date|interface|type)$/i.test(
            t
          )
        ),
        ...methods.flatMap(
          (m) => m.callsInternal.map((c) => c.split(".")[0]).filter((c) => c.length > 2)
        )
      ].filter((c) => c !== name)
    )
  ).slice(0, 3);
  const externals = Array.from(
    new Set(methods.flatMap((m) => m.callsExternal))
  ).slice(0, 2);
  if (kind === "interface") {
    return topMethods.length > 0 ? `Defines the ${humanizeIdentifier(name)} contract (${topMethods.join(
      ", "
    )}) decoupling callers from concrete implementations.` : `Defines the ${humanizeIdentifier(name)} abstraction boundary across layers.`;
  }
  const parts = [];
  if (topMethods.length > 0) {
    const actionVerb = layer === "presentation" ? "Renders interactive UI state and handles" : layer === "api" ? "Handles incoming requests via" : layer === "infrastructure" ? "Executes infrastructure operations through" : layer === "domain" ? "Enforces domain logic and invariants via" : "Coordinates core workflow operations through";
    parts.push(`${actionVerb} ${topMethods.join(", ")}`);
  } else if (fields.length > 0) {
    parts.push(
      `Models ${fields.slice(0, 3).map((f) => f.name).join(", ")} data contracts`
    );
  } else {
    parts.push(`Implements ${humanizeIdentifier(name).toLowerCase()} logic in the ${layer} layer`);
  }
  if (collaborators.length > 0) {
    parts.push(`delegating across ${collaborators.join(", ")}`);
  }
  if (externals.length > 0) {
    parts.push(`and interfacing with ${externals.join(" & ")}`);
  }
  return `${parts.join(", ")}.`;
}
function scanMethodCallsAndExternals(nodeId, methodName, bodyLines, startLine, fieldTypeMap, callsOut, externalsOut, methodInternalOut, methodExternalOut) {
  const fullBody = bodyLines.join("\n");
  const hasTryCatch = /\btry\s*\{|\btry\s*:|\.catch\s*\(/.test(fullBody);
  for (const ext of EXTERNAL_PATTERNS) {
    const matchIndex = bodyLines.findIndex((l) => ext.regex.test(l));
    if (matchIndex !== -1) {
      externalsOut.push({
        sourceNodeId: nodeId,
        sourceMethodName: methodName,
        externalCategory: ext.category,
        externalLabel: ext.label,
        hasTryCatch,
        line: startLine + matchIndex
      });
      if (!methodExternalOut.includes(ext.label)) {
        methodExternalOut.push(ext.label);
      }
    }
  }
  const ignoredVerbs = /* @__PURE__ */ new Set([
    "if",
    "for",
    "while",
    "switch",
    "catch",
    "return",
    "new",
    "typeof",
    "sizeof",
    "nameof",
    "await",
    "throw",
    "super",
    "console",
    "Math",
    "JSON",
    "Object",
    "Array",
    "Promise",
    "String",
    "Number",
    "Boolean",
    "Set",
    "Map",
    "Date",
    "RegExp",
    "Error",
    "path",
    "fs"
  ]);
  const seenCalls = /* @__PURE__ */ new Set();
  for (let idx = 0; idx < bodyLines.length; idx++) {
    const line = bodyLines[idx];
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("*")) {
      continue;
    }
    const memberCallRegex = /(?:this\.)?([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
    let m;
    while ((m = memberCallRegex.exec(line)) !== null) {
      const rawReceiver = m[1];
      const calleeMethod = m[2];
      if (ignoredVerbs.has(rawReceiver) || ignoredVerbs.has(calleeMethod)) {
        continue;
      }
      const mappedType = fieldTypeMap.get(rawReceiver) ?? fieldTypeMap.get(`_${rawReceiver}`) ?? rawReceiver;
      const key = `${mappedType}.${calleeMethod}`;
      if (!seenCalls.has(key)) {
        seenCalls.add(key);
        callsOut.push({
          sourceNodeId: nodeId,
          sourceMethodName: methodName,
          receiverName: mappedType,
          targetName: calleeMethod,
          line: startLine + idx
        });
        methodInternalOut.push(key);
      }
    }
    const directCallRegex = /\b(?:new\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
    while ((m = directCallRegex.exec(line)) !== null) {
      const fnName = m[1];
      if (ignoredVerbs.has(fnName) || fnName === methodName || fnName.length < 3) {
        continue;
      }
      if (!seenCalls.has(fnName)) {
        seenCalls.add(fnName);
        callsOut.push({
          sourceNodeId: nodeId,
          sourceMethodName: methodName,
          targetName: fnName,
          line: startLine + idx
        });
      }
    }
  }
}
function inferNodeKind(declaredKind, symbolName, filePath) {
  const lower = symbolName.toLowerCase();
  if (declaredKind === "interface") return "interface";
  if (declaredKind === "record" || declaredKind === "struct") return "record";
  if (lower.endsWith("controller") || lower.endsWith("endpoint")) return "controller";
  if (lower.endsWith("repository") || lower.endsWith("store") || lower.endsWith("dbcontext")) {
    return "repository";
  }
  if (lower.endsWith("service") || lower.endsWith("handler") || lower.endsWith("orchestrator") || lower.endsWith("resolver") || lower.endsWith("synthesizer") || lower.endsWith("engine")) {
    return "service";
  }
  if (filePath.endsWith(".tsx") || filePath.endsWith(".jsx")) {
    return "component";
  }
  if (declaredKind === "module") return "module";
  return "class";
}
function parseCSharpFile(filePath, content) {
  const lines = content.split(/\r?\n/);
  const nodes = [];
  const imports = [];
  const calls = [];
  const externalCalls = [];
  const diRegistrations = [];
  for (const line of lines) {
    const usingMatch = line.match(/^\s*using\s+([A-Za-z0-9_.]+)\s*;/);
    if (usingMatch) {
      imports.push(usingMatch[1]);
    }
    const diMatch = line.match(
      /\bAdd(?:Scoped|Transient|Singleton)\s*<\s*([A-Za-z0-9_]+)\s*,\s*([A-Za-z0-9_]+)\s*>/
    );
    if (diMatch) {
      diRegistrations.push({
        interfaceName: diMatch[1],
        implementationName: diMatch[2],
        filePath
      });
    }
  }
  const typeRegex = /^\s*(?:public|internal|private|protected|sealed|abstract|partial|static|\s)*\b(class|interface|record|struct)\s+([A-Za-z_][A-Za-z0-9_]*)(?:<[^>]+>)?(?:\s*\(([^)]*)\))?(?:\s*:\s*([^{]+))?/;
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(typeRegex);
    if (!match) {
      continue;
    }
    const rawKind = match[1];
    const typeName = match[2];
    const primaryCtorParams = match[3] ?? "";
    const baseListRaw = match[4] ?? "";
    const startLine = i + 1;
    const endLine = findMatchingBraceLine(lines, i);
    const kind = inferNodeKind(rawKind, typeName, filePath);
    const layer = classifyLayer(filePath, typeName, kind, content);
    const nodeId = `${filePath}::${typeName}`;
    const implementsInterfaces = baseListRaw.split(",").map((s) => s.trim().replace(/<.*>$/, "")).filter((s) => s.length > 0 && !s.includes("("));
    const fields = [];
    const fieldTypeMap = /* @__PURE__ */ new Map();
    if (primaryCtorParams.trim()) {
      for (const param of primaryCtorParams.split(",")) {
        const pm = param.trim().match(/([A-Za-z0-9_<>?]+)\s+([A-Za-z_][A-Za-z0-9_]*)$/);
        if (pm) {
          const cleanType = pm[1].replace(/<.*>$/, "").replace(/\?$/, "");
          fields.push({
            name: pm[2],
            typeName: pm[1],
            visibility: "ctor",
            line: startLine,
            diffStatus: "unchanged"
          });
          fieldTypeMap.set(pm[2], cleanType);
        }
      }
    }
    const methods = [];
    const typeBodyLines = lines.slice(i + 1, endLine - 1);
    const propOrFieldRegex = /^\s*(public|private|protected|internal)?\s*(?:readonly\s+)?([A-Za-z_][A-Za-z0-9_<>?[\]]+)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:\{\s*get;|;|=)/;
    const methodRegex = /^\s*(public|private|protected|internal)?\s*(?:static\s+|virtual\s+|override\s+|async\s+)*([A-Za-z_][A-Za-z0-9_<>?[\]]+)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/;
    const ctorRegex = new RegExp(
      `^\\s*(?:public|private|protected|internal)\\s+${typeName}\\s*\\(([^)]*)\\)`
    );
    for (let relIdx = 0; relIdx < typeBodyLines.length; relIdx++) {
      const absIdx = i + 1 + relIdx;
      const line = typeBodyLines[relIdx];
      const ctorMatch = line.match(ctorRegex);
      if (ctorMatch) {
        const params = ctorMatch[1];
        for (const p of params.split(",")) {
          const pm = p.trim().match(/([A-Za-z0-9_<>?]+)\s+([A-Za-z_][A-Za-z0-9_]*)$/);
          if (pm) {
            const cleanType = pm[1].replace(/<.*>$/, "").replace(/\?$/, "");
            fieldTypeMap.set(pm[2], cleanType);
            if (!fields.some((f) => f.name === pm[2] || f.name === `_${pm[2]}`)) {
              fields.push({
                name: pm[2],
                typeName: pm[1],
                visibility: "injected",
                line: absIdx + 1,
                diffStatus: "unchanged"
              });
            }
          }
        }
        continue;
      }
      const fieldMatch = line.match(propOrFieldRegex);
      if (fieldMatch && !line.includes("(") && !["return", "var", "await", "throw", "using"].includes(fieldMatch[2])) {
        const cleanType = fieldMatch[2].replace(/<.*>$/, "").replace(/\?$/, "");
        fields.push({
          name: fieldMatch[3],
          typeName: fieldMatch[2],
          visibility: fieldMatch[1] ?? "private",
          line: absIdx + 1,
          diffStatus: "unchanged"
        });
        fieldTypeMap.set(fieldMatch[3], cleanType);
        continue;
      }
      const mMatch = line.match(methodRegex);
      if (mMatch && !["if", "for", "foreach", "while", "switch", "catch", "using"].includes(mMatch[3]) && mMatch[3] !== typeName) {
        const mStart = absIdx + 1;
        const mEnd = kind === "interface" || line.trim().endsWith(";") ? mStart : findMatchingBraceLine(lines, absIdx);
        const mBody = lines.slice(absIdx, mEnd);
        const callsInternal = [];
        const callsExternal = [];
        scanMethodCallsAndExternals(
          nodeId,
          mMatch[3],
          mBody,
          mStart,
          fieldTypeMap,
          calls,
          externalCalls,
          callsInternal,
          callsExternal
        );
        const doc2 = extractLeadingDocComment(lines, absIdx);
        methods.push({
          id: `${nodeId}#${mMatch[3]}`,
          name: mMatch[3],
          signature: `${mMatch[3]}(${mMatch[4].trim()})`,
          returnType: mMatch[2],
          startLine: mStart,
          endLine: mEnd,
          diffStatus: "unchanged",
          summary: doc2 || `${humanizeIdentifier(mMatch[3])} -> ${mMatch[2]}`,
          codeSnippet: mBody.slice(0, 35).join("\n"),
          callsInternal,
          callsExternal
        });
        relIdx += Math.max(0, mEnd - mStart);
      }
    }
    const doc = extractLeadingDocComment(lines, i);
    nodes.push({
      id: nodeId,
      name: typeName,
      role: synthesizeRolePhrase(typeName, kind, layer),
      kind,
      language: "csharp",
      layer,
      filePath,
      startLine,
      endLine,
      diffStatus: "unchanged",
      inBlastRadius: false,
      summary: synthesizeFunctionalSummary({
        name: typeName,
        kind,
        layer,
        docComment: doc,
        methods,
        fields
      }),
      codeSnippet: lines.slice(i, Math.min(endLine, i + 45)).join("\n"),
      implementsInterfaces,
      fields,
      methods,
      improvementIds: []
    });
  }
  return {
    filePath,
    language: "csharp",
    nodes,
    imports,
    calls,
    externalCalls,
    diRegistrations
  };
}
function parseTsJsFile(filePath, content, language) {
  const lines = content.split(/\r?\n/);
  const nodes = [];
  const imports = [];
  const calls = [];
  const externalCalls = [];
  const diRegistrations = [];
  const importedSymbolMap = /* @__PURE__ */ new Map();
  const multiLineImportRegex = /\bimport\s+(?:type\s+)?([\s\S]*?)\s+from\s+["']([^"']+)["']/g;
  let impMatch;
  while ((impMatch = multiLineImportRegex.exec(content)) !== null) {
    const clause = impMatch[1];
    const spec = impMatch[2];
    imports.push(spec);
    const braceMatch = clause.match(/\{([\s\S]*?)\}/);
    if (braceMatch) {
      for (const token of braceMatch[1].split(",")) {
        const clean = token.replace(/\btype\s+/, "").trim().split(/\s+as\s+/).pop()?.trim();
        if (clean) {
          importedSymbolMap.set(clean, spec);
        }
      }
    }
  }
  const classOrInterfaceRegex = /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?(class|interface)\s+([A-Za-z_][A-Za-z0-9_]*)(?:<[^>]+>)?(?:\s+extends\s+([A-Za-z0-9_.,\s<>]+))?(?:\s+implements\s+([A-Za-z0-9_.,\s<>]+))?\s*\{/;
  const coveredLines = /* @__PURE__ */ new Set();
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(classOrInterfaceRegex);
    if (!m) {
      continue;
    }
    const rawKind = m[1];
    const typeName = m[2];
    const extendsPart = m[3] ?? "";
    const implPart = m[4] ?? "";
    const endLine = findMatchingBraceLine(lines, i);
    const isArchitecturalInterface = /^I[A-Z]/.test(typeName) || /(?:Service|Repository|Gateway|Client|Store|Engine|Orchestrator|Bus)$/i.test(
      typeName
    );
    if (rawKind === "interface" && !isArchitecturalInterface) {
      continue;
    }
    for (let ln = i + 1; ln <= endLine; ln++) {
      coveredLines.add(ln);
    }
    const startLine = i + 1;
    const kind = inferNodeKind(rawKind, typeName, filePath);
    const layer = classifyLayer(filePath, typeName, kind, content);
    const nodeId = `${filePath}::${typeName}`;
    const implementsInterfaces = [...extendsPart.split(","), ...implPart.split(",")].map((s) => s.trim().replace(/<.*>$/, "")).filter((s) => s.length > 0);
    const fields = [];
    const fieldTypeMap = /* @__PURE__ */ new Map();
    const methods = [];
    for (let absIdx = i + 1; absIdx < endLine - 1; absIdx++) {
      const line = lines[absIdx];
      const fieldMatch = line.match(
        /^\s*(?:public|private|protected|readonly|\s)*([A-Za-z_][A-Za-z0-9_]*)\??\s*:\s*([A-Za-z0-9_<>[\]|&\s]+?)\s*[;=]/
      );
      if (fieldMatch && !line.includes("(")) {
        const cleanType = fieldMatch[2].trim().replace(/<.*>$/, "");
        fields.push({
          name: fieldMatch[1],
          typeName: fieldMatch[2].trim(),
          line: absIdx + 1,
          diffStatus: "unchanged"
        });
        fieldTypeMap.set(fieldMatch[1], cleanType);
        continue;
      }
      const ctorParamRegex = /\b(?:private|public|protected|readonly)\s+(?:readonly\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*:\s*([A-Za-z0-9_<>]+)/g;
      if (line.includes("constructor")) {
        let cm;
        while ((cm = ctorParamRegex.exec(line)) !== null) {
          const cleanType = cm[2].replace(/<.*>$/, "");
          fields.push({
            name: cm[1],
            typeName: cm[2],
            visibility: "injected",
            line: absIdx + 1,
            diffStatus: "unchanged"
          });
          fieldTypeMap.set(cm[1], cleanType);
        }
      }
      const methodMatch = line.match(
        /^\s*(?:public|private|protected|async|static|\s)*([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)(?:\s*:\s*([^{;]+))?\s*[{;]/
      );
      if (methodMatch && !["if", "for", "while", "switch", "catch", "constructor"].includes(
        methodMatch[1]
      )) {
        const mStart = absIdx + 1;
        const mEnd = line.trim().endsWith(";") ? mStart : findMatchingBraceLine(lines, absIdx);
        const mBody = lines.slice(absIdx, mEnd);
        const callsInternal = [];
        const callsExternal = [];
        scanMethodCallsAndExternals(
          nodeId,
          methodMatch[1],
          mBody,
          mStart,
          fieldTypeMap,
          calls,
          externalCalls,
          callsInternal,
          callsExternal
        );
        methods.push({
          id: `${nodeId}#${methodMatch[1]}`,
          name: methodMatch[1],
          signature: `${methodMatch[1]}(${methodMatch[2].trim()})`,
          returnType: methodMatch[3]?.trim(),
          startLine: mStart,
          endLine: mEnd,
          diffStatus: "unchanged",
          summary: extractLeadingDocComment(lines, absIdx) || humanizeIdentifier(methodMatch[1]),
          codeSnippet: mBody.slice(0, 35).join("\n"),
          callsInternal,
          callsExternal
        });
        absIdx = Math.max(absIdx, mEnd - 1);
      }
    }
    nodes.push({
      id: nodeId,
      name: typeName,
      role: synthesizeRolePhrase(typeName, kind, layer),
      kind,
      language,
      layer,
      filePath,
      startLine,
      endLine,
      diffStatus: "unchanged",
      inBlastRadius: false,
      summary: synthesizeFunctionalSummary({
        name: typeName,
        kind,
        layer,
        docComment: extractLeadingDocComment(lines, i),
        methods,
        fields
      }),
      codeSnippet: lines.slice(i, Math.min(endLine, i + 45)).join("\n"),
      implementsInterfaces,
      fields,
      methods,
      improvementIds: []
    });
  }
  const baseFileName = path6.posix.basename(filePath.replace(/\\/g, "/")).replace(/\.[A-Za-z0-9]+$/, "");
  const moduleDisplayName = baseFileName === "index" ? `${path6.posix.basename(path6.posix.dirname(filePath.replace(/\\/g, "/")))}/index` : baseFileName;
  const moduleMethods = [];
  const moduleFields = [];
  const moduleNodeId = `${filePath}::${moduleDisplayName}`;
  const fnRegex = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:<[^>]*>)?\s*\(([^)]*)\)(?:\s*:\s*([^{]+))?/;
  const arrowFnRegex = /^\s*(?:export\s+)?const\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?::\s*[^=]+)?=\s*(?:async\s*)?\(([^)]*)\)\s*(?::\s*[^=]+)?=>/;
  const exportedInterfaceRegex = /^\s*export\s+(?:interface|type)\s+([A-Za-z_][A-Za-z0-9_]*)/;
  for (let i = 0; i < lines.length; i++) {
    if (coveredLines.has(i + 1)) {
      continue;
    }
    const line = lines[i];
    const ifaceMatch = line.match(exportedInterfaceRegex);
    if (ifaceMatch) {
      moduleFields.push({
        name: ifaceMatch[1],
        typeName: line.includes("interface ") ? "interface" : "type",
        visibility: "export",
        line: i + 1,
        diffStatus: "unchanged"
      });
      continue;
    }
    const fnMatch = line.match(fnRegex) ?? line.match(arrowFnRegex);
    if (fnMatch) {
      const fnName = fnMatch[1];
      const fnParams = fnMatch[2] ?? "";
      const fnRet = fnMatch[3]?.trim();
      const mStart = i + 1;
      const mEnd = findMatchingBraceLine(lines, i);
      const mBody = lines.slice(i, mEnd);
      const callsInternal = [];
      const callsExternal = [];
      scanMethodCallsAndExternals(
        moduleNodeId,
        fnName,
        mBody,
        mStart,
        importedSymbolMap,
        calls,
        externalCalls,
        callsInternal,
        callsExternal
      );
      moduleMethods.push({
        id: `${moduleNodeId}#${fnName}`,
        name: fnName,
        signature: `${fnName}(${fnParams.trim()})`,
        returnType: fnRet,
        startLine: mStart,
        endLine: mEnd,
        diffStatus: "unchanged",
        summary: extractLeadingDocComment(lines, i) || humanizeIdentifier(fnName),
        codeSnippet: mBody.slice(0, 35).join("\n"),
        callsInternal,
        callsExternal
      });
      i = Math.max(i, mEnd - 1);
    }
  }
  if (moduleMethods.length > 0 || nodes.length === 0 && moduleFields.length > 0) {
    const kind = inferNodeKind("module", moduleDisplayName, filePath);
    const layer = classifyLayer(filePath, moduleDisplayName, kind, content);
    if (moduleMethods.length === 0) {
      scanMethodCallsAndExternals(
        moduleNodeId,
        void 0,
        lines,
        1,
        importedSymbolMap,
        calls,
        externalCalls,
        [],
        []
      );
    }
    nodes.push({
      id: moduleNodeId,
      name: moduleDisplayName,
      role: synthesizeRolePhrase(moduleDisplayName, kind, layer),
      kind,
      language,
      layer,
      filePath,
      startLine: 1,
      endLine: lines.length,
      diffStatus: "unchanged",
      inBlastRadius: false,
      summary: synthesizeFunctionalSummary({
        name: moduleDisplayName,
        kind,
        layer,
        docComment: extractLeadingDocComment(lines, 0),
        methods: moduleMethods,
        fields: moduleFields
      }),
      codeSnippet: lines.slice(0, 45).join("\n"),
      implementsInterfaces: [],
      fields: moduleFields.slice(0, 18),
      methods: moduleMethods,
      improvementIds: []
    });
  } else if (nodes.length === 0 && lines.length > 0) {
    const kind = inferNodeKind("module", moduleDisplayName, filePath);
    const layer = classifyLayer(filePath, moduleDisplayName, kind, content);
    const callsInternal = [];
    const callsExternal = [];
    scanMethodCallsAndExternals(
      moduleNodeId,
      "main",
      lines,
      1,
      importedSymbolMap,
      calls,
      externalCalls,
      callsInternal,
      callsExternal
    );
    nodes.push({
      id: moduleNodeId,
      name: moduleDisplayName,
      kind,
      language,
      layer,
      filePath,
      startLine: 1,
      endLine: lines.length,
      diffStatus: "unchanged",
      inBlastRadius: false,
      summary: `${humanizeIdentifier(moduleDisplayName)} entrypoint module`,
      codeSnippet: lines.slice(0, 45).join("\n"),
      implementsInterfaces: [],
      fields: [],
      methods: [
        {
          id: `${moduleNodeId}#entrypoint`,
          name: "entrypoint",
          signature: "entrypoint()",
          startLine: 1,
          endLine: lines.length,
          diffStatus: "unchanged",
          summary: "Module top-level execution",
          codeSnippet: lines.slice(0, 30).join("\n"),
          callsInternal,
          callsExternal
        }
      ],
      improvementIds: []
    });
  }
  return {
    filePath,
    language,
    nodes,
    imports,
    calls,
    externalCalls,
    diRegistrations
  };
}
function parsePythonFile(filePath, content) {
  const lines = content.split(/\r?\n/);
  const nodes = [];
  const imports = [];
  const calls = [];
  const externalCalls = [];
  for (const line of lines) {
    const imp = line.match(/^\s*(?:from\s+([A-Za-z0-9_.]+)\s+import|import\s+([A-Za-z0-9_.]+))/);
    if (imp) {
      imports.push(imp[1] ?? imp[2]);
    }
  }
  const findPythonBlockEnd = (startIdx, baseIndent) => {
    for (let j = startIdx + 1; j < lines.length; j++) {
      const l = lines[j];
      if (!l.trim() || l.trim().startsWith("#")) {
        continue;
      }
      const indent = l.match(/^(\s*)/)?.[1].length ?? 0;
      if (indent <= baseIndent) {
        return j;
      }
    }
    return lines.length;
  };
  const moduleName = path6.posix.basename(filePath.replace(/\\/g, "/")).replace(/\.py$/, "");
  const moduleNodeId = `${filePath}::${moduleName}`;
  const moduleMethods = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const clsMatch = line.match(/^class\s+([A-Za-z_][A-Za-z0-9_]*)(?:\(([^)]*)\))?\s*:/);
    if (clsMatch) {
      const clsName = clsMatch[1];
      const bases = (clsMatch[2] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const endLine = findPythonBlockEnd(i, 0);
      const nodeId = `${filePath}::${clsName}`;
      const kind = inferNodeKind("class", clsName, filePath);
      const layer = classifyLayer(filePath, clsName, kind, content);
      const methods = [];
      const fields = [];
      const fieldMap = /* @__PURE__ */ new Map();
      for (let j = i + 1; j < endLine; j++) {
        const sub = lines[j];
        const fieldAttr = sub.match(/^\s{4}([A-Za-z_][A-Za-z0-9_]*)\s*:\s*([A-Za-z0-9_[\], ]+)/);
        if (fieldAttr) {
          fields.push({
            name: fieldAttr[1],
            typeName: fieldAttr[2].trim(),
            line: j + 1,
            diffStatus: "unchanged"
          });
          fieldMap.set(fieldAttr[1], fieldAttr[2].trim());
        }
        const defMatch = sub.match(/^\s{4}(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/);
        if (defMatch) {
          const mStart = j + 1;
          const mEnd = findPythonBlockEnd(j, 4);
          const mBody = lines.slice(j, mEnd);
          const callsInternal = [];
          const callsExternal = [];
          scanMethodCallsAndExternals(
            nodeId,
            defMatch[1],
            mBody,
            mStart,
            fieldMap,
            calls,
            externalCalls,
            callsInternal,
            callsExternal
          );
          methods.push({
            id: `${nodeId}#${defMatch[1]}`,
            name: defMatch[1],
            signature: `${defMatch[1]}(${defMatch[2].trim()})`,
            startLine: mStart,
            endLine: mEnd,
            diffStatus: "unchanged",
            summary: humanizeIdentifier(defMatch[1]),
            codeSnippet: mBody.slice(0, 30).join("\n"),
            callsInternal,
            callsExternal
          });
          j = Math.max(j, mEnd - 1);
        }
      }
      nodes.push({
        id: nodeId,
        name: clsName,
        kind,
        language: "python",
        layer,
        filePath,
        startLine: i + 1,
        endLine,
        diffStatus: "unchanged",
        inBlastRadius: false,
        summary: `${humanizeIdentifier(clsName)} (${kind} in ${layer} layer)`,
        codeSnippet: lines.slice(i, Math.min(endLine, i + 40)).join("\n"),
        implementsInterfaces: bases,
        fields,
        methods,
        improvementIds: []
      });
      i = Math.max(i, endLine - 1);
      continue;
    }
    const topDefMatch = line.match(/^(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/);
    if (topDefMatch) {
      const mStart = i + 1;
      const mEnd = findPythonBlockEnd(i, 0);
      const mBody = lines.slice(i, mEnd);
      const callsInternal = [];
      const callsExternal = [];
      scanMethodCallsAndExternals(
        moduleNodeId,
        topDefMatch[1],
        mBody,
        mStart,
        /* @__PURE__ */ new Map(),
        calls,
        externalCalls,
        callsInternal,
        callsExternal
      );
      moduleMethods.push({
        id: `${moduleNodeId}#${topDefMatch[1]}`,
        name: topDefMatch[1],
        signature: `${topDefMatch[1]}(${topDefMatch[2].trim()})`,
        startLine: mStart,
        endLine: mEnd,
        diffStatus: "unchanged",
        summary: humanizeIdentifier(topDefMatch[1]),
        codeSnippet: mBody.slice(0, 30).join("\n"),
        callsInternal,
        callsExternal
      });
      i = Math.max(i, mEnd - 1);
    }
  }
  if (moduleMethods.length > 0 || nodes.length === 0) {
    const layer = classifyLayer(filePath, moduleName, "module", content);
    nodes.push({
      id: moduleNodeId,
      name: moduleName,
      kind: "module",
      language: "python",
      layer,
      filePath,
      startLine: 1,
      endLine: lines.length,
      diffStatus: "unchanged",
      inBlastRadius: false,
      summary: `${humanizeIdentifier(moduleName)} Python module (${moduleMethods.length} functions)`,
      codeSnippet: lines.slice(0, 40).join("\n"),
      implementsInterfaces: [],
      fields: [],
      methods: moduleMethods,
      improvementIds: []
    });
  }
  return {
    filePath,
    language: "python",
    nodes,
    imports,
    calls,
    externalCalls,
    diRegistrations: []
  };
}
function parseGenericFile(filePath, content) {
  const lines = content.split(/\r?\n/);
  const baseName = path6.posix.basename(filePath.replace(/\\/g, "/")).replace(/\.[A-Za-z0-9]+$/, "");
  const nodeId = `${filePath}::${baseName}`;
  const layer = classifyLayer(filePath, baseName, "module", content);
  const calls = [];
  const externalCalls = [];
  scanMethodCallsAndExternals(
    nodeId,
    baseName,
    lines,
    1,
    /* @__PURE__ */ new Map(),
    calls,
    externalCalls,
    [],
    []
  );
  return {
    filePath,
    language: "other",
    nodes: [
      {
        id: nodeId,
        name: baseName,
        kind: "module",
        language: "other",
        layer,
        filePath,
        startLine: 1,
        endLine: lines.length,
        diffStatus: "unchanged",
        inBlastRadius: false,
        summary: `${humanizeIdentifier(baseName)} source module`,
        codeSnippet: lines.slice(0, 40).join("\n"),
        implementsInterfaces: [],
        fields: [],
        methods: [],
        improvementIds: []
      }
    ],
    imports: [],
    calls,
    externalCalls,
    diRegistrations: []
  };
}
function parseSourceFile(filePath, content) {
  const normalizedPath = filePath.replace(/\\/g, "/");
  const lang = detectLanguage(normalizedPath);
  if (lang === "csharp") {
    return parseCSharpFile(normalizedPath, content);
  }
  if (lang === "typescript" || lang === "javascript") {
    return parseTsJsFile(normalizedPath, content, lang);
  }
  if (lang === "python") {
    return parsePythonFile(normalizedPath, content);
  }
  return parseGenericFile(normalizedPath, content);
}
var EXTERNAL_PATTERNS;
var init_polyglot_parser = __esm({
  "src/core/analyzer/polyglot-parser.ts"() {
    "use strict";
    EXTERNAL_PATTERNS = [
      {
        regex: /\b(?:HttpClient|fetch|axios)\b/,
        category: "ext:http",
        label: "External HTTP / REST API"
      },
      {
        regex: /\b(?:DbContext|SqlConnection|Npgsql|PrismaClient|mongoose|sqlite|SELECT\s+.+\s+FROM|INSERT\s+INTO)\b/i,
        category: "ext:database",
        label: "Database / Persistence Store"
      },
      {
        regex: /\b(?:runCmd\(\s*["']git["']|execFile\([^)]*["']git["']|\bgit\s+(?:diff|fetch|clone|worktree))\b/,
        category: "ext:git",
        label: "Git VCS Engine"
      },
      {
        regex: /\b(?:runCmd\(\s*["']gh["']|execFile\([^)]*["']gh["']|\bgh\s+pr\b)/,
        category: "ext:github",
        label: "GitHub CLI / API"
      },
      {
        regex: /\b(?:copilot-sdk|joinSession|createCanvas|runCmd\(\s*["'](?:copilot|claude)["'])\b/,
        category: "ext:agent",
        label: "Copilot / Claude Agent Runtime"
      },
      {
        regex: /\b(?:fs\.(?:readFile|writeFile|readdir|watch|cpSync|mkdirSync)|File\.(?:ReadAll|WriteAll)|FileSystemWatcher)\b/,
        category: "ext:filesystem",
        label: "Local File System"
      },
      {
        regex: /\b(?:ServiceBus|RabbitMQ|Kafka|Redis|S3Client|BlobServiceClient)\b/,
        category: "ext:cloud",
        label: "Cloud Queue / Blob Service"
      }
    ];
  }
});

// src/core/analyzer/diff-engine.ts
import path7 from "node:path";
function hasAnyLineInRange(linesSet, startLine, endLine) {
  for (let ln = startLine; ln <= endLine; ln++) {
    if (linesSet.has(ln)) {
      return true;
    }
  }
  return false;
}
function resolveImportToFilePath(fromFile, importSpec, knownFiles) {
  if (!importSpec.startsWith(".")) {
    return null;
  }
  const fromDir = path7.posix.dirname(fromFile);
  const rawTarget = path7.posix.normalize(path7.posix.join(fromDir, importSpec)).replace(/\.(?:js|mjs|cjs)$/, "");
  const candidates = [
    rawTarget,
    `${rawTarget}.ts`,
    `${rawTarget}.tsx`,
    `${rawTarget}.js`,
    `${rawTarget}.jsx`,
    `${rawTarget}.mjs`,
    `${rawTarget}/index.ts`,
    `${rawTarget}/index.tsx`,
    `${rawTarget}/index.js`
  ];
  for (const c of candidates) {
    if (knownFiles.has(c)) {
      return c;
    }
  }
  return null;
}
function buildGraphFromParsedFiles(parsedFiles) {
  const nodes = [];
  const nodeById = /* @__PURE__ */ new Map();
  const nodesByName = /* @__PURE__ */ new Map();
  const nodesByMethodName = /* @__PURE__ */ new Map();
  const nodesByFile = /* @__PURE__ */ new Map();
  const knownFiles = /* @__PURE__ */ new Set();
  for (const pf of parsedFiles) {
    knownFiles.add(pf.filePath);
    nodesByFile.set(pf.filePath, pf.nodes);
    for (const node of pf.nodes) {
      nodes.push(node);
      nodeById.set(node.id, node);
      const byName = nodesByName.get(node.name) ?? [];
      byName.push(node);
      nodesByName.set(node.name, byName);
      for (const method of node.methods) {
        const byMethod = nodesByMethodName.get(method.name) ?? [];
        byMethod.push(node);
        nodesByMethodName.set(method.name, byMethod);
      }
    }
  }
  const interfaceToImpls = /* @__PURE__ */ new Map();
  for (const node of nodes) {
    for (const ifaceName of node.implementsInterfaces) {
      const ifaceNodes = nodesByName.get(ifaceName) ?? [];
      for (const ifaceNode of ifaceNodes) {
        if (ifaceNode.kind === "interface" || ifaceName.startsWith("I")) {
          const list = interfaceToImpls.get(ifaceNode.id) ?? [];
          if (!list.some((n) => n.id === node.id)) {
            list.push(node);
          }
          interfaceToImpls.set(ifaceNode.id, list);
        }
      }
    }
  }
  for (const pf of parsedFiles) {
    for (const reg of pf.diRegistrations) {
      const ifaceNodes = nodesByName.get(reg.interfaceName) ?? [];
      const implNodes = nodesByName.get(reg.implementationName) ?? [];
      for (const ifaceNode of ifaceNodes) {
        const list = interfaceToImpls.get(ifaceNode.id) ?? [];
        for (const impl of implNodes) {
          if (!list.some((n) => n.id === impl.id)) {
            list.push(impl);
          }
        }
        interfaceToImpls.set(ifaceNode.id, list);
      }
    }
  }
  const edgeMap = /* @__PURE__ */ new Map();
  const externalNodesMap = /* @__PURE__ */ new Map();
  const addEdge = (edge) => {
    if (edge.source === edge.target) {
      return;
    }
    if (!edgeMap.has(edge.id)) {
      edgeMap.set(edge.id, edge);
    }
  };
  for (const [ifaceId, impls] of interfaceToImpls.entries()) {
    for (const impl of impls) {
      addEdge({
        id: `impl::${impl.id}->${ifaceId}`,
        source: impl.id,
        target: ifaceId,
        kind: "implements",
        label: "implements",
        diffStatus: "unchanged"
      });
    }
  }
  for (const pf of parsedFiles) {
    const sourceFileNodes = pf.nodes;
    for (const imp of pf.imports) {
      const resolvedFile = resolveImportToFilePath(pf.filePath, imp, knownFiles);
      if (resolvedFile && sourceFileNodes.length > 0) {
        const targetFileNodes = nodesByFile.get(resolvedFile) ?? [];
        if (targetFileNodes.length > 0) {
          const src = sourceFileNodes[0];
          const dst = targetFileNodes[0];
          addEdge({
            id: `imp::${src.id}->${dst.id}`,
            source: src.id,
            target: dst.id,
            kind: "imports",
            label: "imports",
            diffStatus: "unchanged"
          });
        }
      }
    }
    for (const srcNode of pf.nodes) {
      for (const field of srcNode.fields) {
        const cleanType = field.typeName.replace(/<.*>$/, "").replace(/\?$/, "").trim();
        const targets = nodesByName.get(cleanType) ?? [];
        for (const target of targets) {
          if (target.id === srcNode.id) continue;
          addEdge({
            id: `inj::${srcNode.id}->${target.id}`,
            source: srcNode.id,
            target: target.id,
            kind: "injects",
            label: field.name,
            diffStatus: "unchanged"
          });
          const concreteImpls = interfaceToImpls.get(target.id) ?? [];
          for (const impl of concreteImpls) {
            addEdge({
              id: `di::${srcNode.id}->${impl.id}`,
              source: srcNode.id,
              target: impl.id,
              kind: "calls",
              label: `via ${target.name}`,
              diffStatus: "unchanged",
              isResolvedFromInterface: true,
              viaInterface: target.name
            });
          }
        }
      }
    }
    for (const call of pf.calls) {
      const srcNode = nodeById.get(call.sourceNodeId);
      if (!srcNode) continue;
      let matchedTargets = [];
      if (call.receiverName) {
        matchedTargets = nodesByName.get(call.receiverName) ?? [];
      }
      if (matchedTargets.length === 0) {
        const byType = nodesByName.get(call.targetName) ?? [];
        if (byType.length > 0) {
          matchedTargets = byType;
        } else {
          const byMethod = nodesByMethodName.get(call.targetName) ?? [];
          if (byMethod.length <= 3) {
            matchedTargets = byMethod;
          }
        }
      }
      for (const target of matchedTargets) {
        if (target.id === srcNode.id) continue;
        const isBypass = (srcNode.layer === "presentation" || srcNode.layer === "api") && target.layer === "infrastructure" && target.kind !== "interface" && nodes.some((n) => n.layer === "application");
        addEdge({
          id: `call::${srcNode.id}->${target.id}::${call.targetName}`,
          source: srcNode.id,
          target: target.id,
          kind: isBypass ? "layer_bypass" : "calls",
          label: `${call.targetName}()`,
          sourceMethod: call.sourceMethodName,
          targetMethod: call.targetName,
          diffStatus: "unchanged"
        });
        const concreteImpls = interfaceToImpls.get(target.id) ?? [];
        for (const impl of concreteImpls) {
          addEdge({
            id: `dicall::${srcNode.id}->${impl.id}::${call.targetName}`,
            source: srcNode.id,
            target: impl.id,
            kind: "calls",
            label: `${call.targetName}() via ${target.name}`,
            sourceMethod: call.sourceMethodName,
            targetMethod: call.targetName,
            diffStatus: "unchanged",
            isResolvedFromInterface: true,
            viaInterface: target.name
          });
        }
      }
    }
    for (const ext of pf.externalCalls) {
      let extNode = externalNodesMap.get(ext.externalCategory);
      if (!extNode) {
        extNode = {
          id: ext.externalCategory,
          name: ext.externalLabel,
          kind: "external",
          language: "external",
          layer: "external",
          filePath: "external",
          startLine: 1,
          endLine: 1,
          diffStatus: "unchanged",
          inBlastRadius: false,
          summary: `External boundary: ${ext.externalLabel}`,
          implementsInterfaces: [],
          fields: [],
          methods: [],
          improvementIds: []
        };
        externalNodesMap.set(ext.externalCategory, extNode);
        nodes.push(extNode);
        nodeById.set(extNode.id, extNode);
      }
      addEdge({
        id: `ext::${ext.sourceNodeId}->${extNode.id}`,
        source: ext.sourceNodeId,
        target: extNode.id,
        kind: "external_io",
        label: ext.sourceMethodName ? `from ${ext.sourceMethodName}()` : "I/O",
        sourceMethod: ext.sourceMethodName,
        diffStatus: "unchanged"
      });
    }
  }
  const KIND_PRIORITY = {
    layer_bypass: 0,
    calls: 1,
    external_io: 2,
    injects: 3,
    implements: 4,
    imports: 5
  };
  const bestByPair = /* @__PURE__ */ new Map();
  for (const edge of edgeMap.values()) {
    const pairKey = `${edge.source}=>${edge.target}`;
    const existing = bestByPair.get(pairKey);
    if (!existing) {
      bestByPair.set(pairKey, { ...edge });
      continue;
    }
    const edgeRank = KIND_PRIORITY[edge.kind] - (edge.isResolvedFromInterface ? 0.2 : 0);
    const existingRank = KIND_PRIORITY[existing.kind] - (existing.isResolvedFromInterface ? 0.2 : 0);
    if (edgeRank < existingRank) {
      const nextIsBypass = edge.kind === "layer_bypass";
      bestByPair.set(pairKey, {
        ...edge,
        viaInterface: nextIsBypass ? void 0 : edge.viaInterface ?? existing.viaInterface,
        isResolvedFromInterface: nextIsBypass ? false : edge.isResolvedFromInterface || existing.isResolvedFromInterface
      });
    } else if (existing.kind !== "layer_bypass") {
      if (!existing.viaInterface && edge.viaInterface) {
        existing.viaInterface = edge.viaInterface;
        existing.isResolvedFromInterface = true;
      }
    }
  }
  return { nodes, edges: Array.from(bestByPair.values()) };
}
async function analyzeRepositoryGraph(target) {
  const headFiles = await readSourceTree(target.repoPath, target.headRef);
  const diffRecords = await computeGitDiffRecords(
    target.repoPath,
    target.baseRef,
    target.headRef
  );
  const parsedHeadFiles = [];
  for (const [filePath, content] of headFiles.entries()) {
    parsedHeadFiles.push(parseSourceFile(filePath, content));
  }
  const headGraph = buildGraphFromParsedFiles(parsedHeadFiles);
  const baseChangedPaths = Array.from(diffRecords.values()).filter((d) => d.status === "modified" || d.status === "removed").map((d) => d.oldPath ?? d.filePath);
  const baseNodesById = /* @__PURE__ */ new Map();
  const baseEdgesById = /* @__PURE__ */ new Map();
  if (target.baseRef && baseChangedPaths.length > 0) {
    const baseTree = await readSourceTree(target.repoPath, target.baseRef);
    const parsedBaseSubset = [];
    for (const [fp, content] of baseTree.entries()) {
      parsedBaseSubset.push(parseSourceFile(fp, content));
    }
    const baseGraph = buildGraphFromParsedFiles(parsedBaseSubset);
    for (const bn of baseGraph.nodes) {
      baseNodesById.set(bn.id, bn);
    }
    for (const be of baseGraph.edges) {
      baseEdgesById.set(be.id, be);
    }
  }
  const headNodeIds = /* @__PURE__ */ new Set();
  for (const node of headGraph.nodes) {
    headNodeIds.add(node.id);
    if (node.kind === "external") {
      continue;
    }
    const fileDiff = diffRecords.get(node.filePath);
    if (!fileDiff) {
      node.diffStatus = "unchanged";
      continue;
    }
    node.diffHunk = fileDiff.hunks;
    const existedInBase = baseNodesById.has(node.id);
    if (fileDiff.status === "added" || !existedInBase) {
      node.diffStatus = "added";
      for (const f of node.fields) f.diffStatus = "added";
      for (const m of node.methods) {
        m.diffStatus = "added";
        m.diffHunk = fileDiff.hunks;
      }
      const mNames = node.methods.map((m) => `${m.name}()`).filter((m) => m !== "entrypoint()").slice(0, 3);
      node.diffSummary = mNames.length > 0 ? `Added ${node.kind} introducing ${mNames.join(", ")}` : `Newly added ${node.kind} in ${node.layer} layer`;
      continue;
    }
    const baseNode = baseNodesById.get(node.id);
    const baseMethodMap = new Map(baseNode.methods.map((m) => [m.name, m]));
    const baseFieldNames = new Set(baseNode.fields.map((f) => f.name));
    let addedMembers = 0;
    let modifiedMembers = 0;
    let removedMembers = 0;
    for (const field of node.fields) {
      if (!baseFieldNames.has(field.name)) {
        field.diffStatus = "added";
        addedMembers += 1;
      } else if (hasAnyLineInRange(fileDiff.addedLines, field.line, field.line)) {
        field.diffStatus = "modified";
        modifiedMembers += 1;
      }
    }
    for (const method of node.methods) {
      if (!baseMethodMap.has(method.name)) {
        method.diffStatus = "added";
        method.diffHunk = fileDiff.hunks;
        addedMembers += 1;
      } else if (hasAnyLineInRange(fileDiff.addedLines, method.startLine, method.endLine) || method.codeSnippet !== baseMethodMap.get(method.name)?.codeSnippet) {
        method.diffStatus = "modified";
        method.diffHunk = fileDiff.hunks;
        modifiedMembers += 1;
      }
    }
    const currentMethodNames = new Set(node.methods.map((m) => m.name));
    for (const baseMethod of baseNode.methods) {
      if (!currentMethodNames.has(baseMethod.name)) {
        node.methods.push({
          ...baseMethod,
          diffStatus: "removed",
          diffHunk: fileDiff.hunks
        });
        removedMembers += 1;
      }
    }
    const nodeTouched = addedMembers > 0 || modifiedMembers > 0 || removedMembers > 0 || hasAnyLineInRange(fileDiff.addedLines, node.startLine, node.endLine) || node.codeSnippet !== baseNode.codeSnippet;
    if (nodeTouched) {
      node.diffStatus = "modified";
      const addedM = node.methods.filter((m) => m.diffStatus === "added").map((m) => `+${m.name}()`).slice(0, 2);
      const modM = node.methods.filter((m) => m.diffStatus === "modified").map((m) => `~${m.name}()`).slice(0, 2);
      const remM = node.methods.filter((m) => m.diffStatus === "removed").map((m) => `-${m.name}()`).slice(0, 2);
      const addedF = node.fields.filter((f) => f.diffStatus === "added").map((f) => `+${f.name}`).slice(0, 2);
      const namedTokens = [...addedM, ...modM, ...remM, ...addedF];
      if (namedTokens.length > 0) {
        node.diffSummary = `Changed: ${namedTokens.join(", ")}`;
      } else {
        const parts = [];
        if (addedMembers > 0) parts.push(`+${addedMembers} added`);
        if (modifiedMembers > 0) parts.push(`~${modifiedMembers} modified`);
        if (removedMembers > 0) parts.push(`-${removedMembers} removed`);
        node.diffSummary = parts.length > 0 ? `Updated (${parts.join(", ")})` : "Internal logic updated";
      }
    }
  }
  for (const [baseId, baseNode] of baseNodesById.entries()) {
    if (baseNode.kind === "external" || headNodeIds.has(baseId)) {
      continue;
    }
    const baseDiff = diffRecords.get(baseNode.filePath);
    if (!baseDiff) {
      continue;
    }
    const removedMethods = baseNode.methods.map((m) => `${m.name}()`).slice(0, 2).join(", ");
    const removedClone = {
      ...baseNode,
      diffStatus: "removed",
      inBlastRadius: true,
      diffHunk: baseDiff.hunks,
      diffSummary: removedMethods ? `Deleted ${baseNode.kind} (${removedMethods})` : `Deleted ${baseNode.kind}`,
      fields: baseNode.fields.map((f) => ({ ...f, diffStatus: "removed" })),
      methods: baseNode.methods.map((m) => ({ ...m, diffStatus: "removed" }))
    };
    headGraph.nodes.push(removedClone);
    headNodeIds.add(removedClone.id);
  }
  const finalNodeMap = new Map(headGraph.nodes.map((n) => [n.id, n]));
  const headEdgeIds = /* @__PURE__ */ new Set();
  for (const edge of headGraph.edges) {
    headEdgeIds.add(edge.id);
    const src = finalNodeMap.get(edge.source);
    const dst = finalNodeMap.get(edge.target);
    if (src?.diffStatus === "added" || dst?.diffStatus === "added") {
      edge.diffStatus = "added";
    } else if (baseEdgesById.size > 0 && !baseEdgesById.has(edge.id)) {
      if (src?.diffStatus === "modified" || dst?.diffStatus === "modified") {
        edge.diffStatus = "added";
      }
    } else if (src?.diffStatus === "modified" && edge.sourceMethod) {
      const srcMethod = src.methods.find((m) => m.name === edge.sourceMethod);
      if (srcMethod?.diffStatus === "added") {
        edge.diffStatus = "added";
      } else if (srcMethod?.diffStatus === "modified") {
        edge.diffStatus = "modified";
      }
    }
  }
  for (const [baseEdgeId, baseEdge] of baseEdgesById.entries()) {
    if (headEdgeIds.has(baseEdgeId)) {
      continue;
    }
    if (!finalNodeMap.has(baseEdge.source) || !finalNodeMap.has(baseEdge.target)) {
      continue;
    }
    const srcDiff = diffRecords.has(finalNodeMap.get(baseEdge.source).filePath);
    const dstNode = finalNodeMap.get(baseEdge.target);
    const dstDiff = dstNode.kind === "external" || diffRecords.has(dstNode.filePath);
    if (srcDiff || dstDiff) {
      headGraph.edges.push({
        ...baseEdge,
        diffStatus: "removed"
      });
    }
  }
  const directChangedIds = new Set(
    headGraph.nodes.filter((n) => n.diffStatus !== "unchanged").map((n) => n.id)
  );
  for (const node of headGraph.nodes) {
    if (directChangedIds.has(node.id)) {
      node.inBlastRadius = true;
    }
  }
  for (const edge of headGraph.edges) {
    if (edge.diffStatus !== "unchanged" || directChangedIds.has(edge.source) || directChangedIds.has(edge.target)) {
      const src = finalNodeMap.get(edge.source);
      const dst = finalNodeMap.get(edge.target);
      if (src) src.inBlastRadius = true;
      if (dst) dst.inBlastRadius = true;
    }
  }
  return {
    graph: {
      totalFiles: headFiles.size,
      nodes: headGraph.nodes,
      edges: headGraph.edges,
      allFilePaths: Array.from(headFiles.keys())
    },
    parsedHeadFiles,
    diffRecords
  };
}
var init_diff_engine = __esm({
  "src/core/analyzer/diff-engine.ts"() {
    "use strict";
    init_git_utils();
    init_polyglot_parser();
  }
});

// src/core/flow-synthesizer.ts
function cleanConceptStem(rawName) {
  if (rawName.includes("/index")) {
    rawName = rawName.replace(/\/index$/, "");
  }
  const stripped = rawName.replace(/^I([A-Z])/, "$1").replace(
    /(?:Controller|Endpoint|Router|Page|View|Canvas|Drawer|Modal|Banner|Bar|Node|Service|Orchestrator|Engine|Synthesizer|Resolver|Repository|Store|Provider|Adapter|Client|Gateway|Helper|Utils|Manager|Bridge)$/i,
    ""
  ).replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
  const base = stripped.length >= 2 ? stripped : rawName.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
  return base.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => {
    const lower = w.toLowerCase();
    if (ACRONYM_MAP[lower]) return ACRONYM_MAP[lower];
    return w.charAt(0).toUpperCase() + w.slice(1);
  }).join(" ");
}
function buildDynamicStageTitle(layer, layerNodes) {
  if (layer === "external") {
    const extStems = Array.from(
      new Set(
        layerNodes.map(
          (n) => n.name.replace(/\s*\/.*$/, "").replace(/\b(?:External|Local|Engine|Store|Service|Runtime)\b/gi, "").trim()
        )
      )
    ).filter(Boolean);
    if (extStems.length === 1) return `${extStems[0]} Integration`;
    if (extStems.length >= 2) {
      return `${extStems.slice(0, 2).join(" & ")} Integrations`;
    }
    return "External System Integrations";
  }
  const nonInterfaces = layerNodes.filter((n) => n.kind !== "interface");
  const sourceList = nonInterfaces.length > 0 ? nonInterfaces : layerNodes;
  const stems = [];
  for (const n of sourceList) {
    const stem = cleanConceptStem(n.name);
    if (stem && !stems.some((s) => s.toLowerCase() === stem.toLowerCase())) {
      stems.push(stem);
    }
    if (stems.length >= 2) break;
  }
  const conceptPrefix = stems.length === 0 ? "" : stems.length === 1 ? stems[0] : `${stems[0]} & ${stems[1]}`;
  switch (layer) {
    case "presentation":
      return conceptPrefix ? `${conceptPrefix} UI & Views` : "Interactive UI & Views";
    case "api":
      return conceptPrefix ? `${conceptPrefix} API & Ingress` : "API & Request Ingress";
    case "application":
      return conceptPrefix ? `${conceptPrefix} Orchestration` : "Core Workflow Orchestration";
    case "domain":
      return conceptPrefix ? `${conceptPrefix} Domain Model` : "Core Domain Model";
    case "infrastructure":
      return conceptPrefix ? `${conceptPrefix} Persistence & Adapters` : "Persistence & Infrastructure";
    case "shared":
      return "Shared Contracts & Schemas";
    default:
      return conceptPrefix || "System Stage";
  }
}
function synthesizeMainSystemFlow(repoName, nodes, edges) {
  const nodesByLayer = /* @__PURE__ */ new Map();
  for (const node of nodes) {
    const list = nodesByLayer.get(node.layer) ?? [];
    list.push(node);
    nodesByLayer.set(node.layer, list);
  }
  const stages = [];
  const nodeToStageId = /* @__PURE__ */ new Map();
  let seq = 1;
  for (const bp of STAGE_BLUEPRINTS) {
    const layerNodes = nodesByLayer.get(bp.layer) ?? [];
    if (layerNodes.length === 0) {
      continue;
    }
    if (bp.layer === "shared" && stages.length >= 2) {
      const fallbackStage = stages.find((s) => s.layer === "domain") ?? stages.find((s) => s.layer === "application") ?? stages[stages.length - 1];
      if (fallbackStage) {
        for (const n of layerNodes) {
          n.stageId = fallbackStage.id;
          fallbackStage.nodeIds.push(n.id);
          nodeToStageId.set(n.id, fallbackStage.id);
        }
        fallbackStage.diffCounts.added += layerNodes.filter(
          (n) => n.diffStatus === "added"
        ).length;
        fallbackStage.diffCounts.modified += layerNodes.filter(
          (n) => n.diffStatus === "modified"
        ).length;
        fallbackStage.diffCounts.removed += layerNodes.filter(
          (n) => n.diffStatus === "removed"
        ).length;
        continue;
      }
    }
    const stageId = `stage:${bp.layer}`;
    const primaryFiles = Array.from(
      new Set(
        layerNodes.filter((n) => n.filePath !== "external").map((n) => n.filePath)
      )
    ).slice(0, 6);
    const concreteFirst = [
      ...layerNodes.filter((n) => n.kind !== "interface"),
      ...layerNodes.filter((n) => n.kind === "interface")
    ];
    const entrySymbols = concreteFirst.slice(0, 5).map((n) => n.name);
    const diffCounts = {
      added: layerNodes.filter((n) => n.diffStatus === "added").length,
      modified: layerNodes.filter((n) => n.diffStatus === "modified").length,
      removed: layerNodes.filter((n) => n.diffStatus === "removed").length
    };
    for (const n of layerNodes) {
      n.stageId = stageId;
      nodeToStageId.set(n.id, stageId);
    }
    const topNames = entrySymbols.slice(0, 3).join(", ");
    const keyOperations = Array.from(
      new Set(
        concreteFirst.flatMap((n) => n.methods.map((m) => m.name)).filter((m) => m !== "entrypoint" && !m.startsWith("_"))
      )
    ).slice(0, 3).map((m) => `${m}()`);
    const opsClause = keyOperations.length > 0 ? ` Key methods: ${keyOperations.join(", ")}.` : "";
    const description = `${topNames} ${bp.actionPhrase}.${opsClause}`;
    const dynamicTitle = buildDynamicStageTitle(bp.layer, concreteFirst);
    stages.push({
      id: stageId,
      order: seq++,
      title: dynamicTitle,
      subtitle: bp.subtitle,
      description,
      layer: bp.layer,
      nodeIds: layerNodes.map((n) => n.id),
      primaryFiles,
      entrySymbols,
      diffCounts,
      improvementIds: []
    });
  }
  const stageEdgeBuckets = /* @__PURE__ */ new Map();
  for (const edge of edges) {
    const srcStage = nodeToStageId.get(edge.source);
    const dstStage = nodeToStageId.get(edge.target);
    if (!srcStage || !dstStage || srcStage === dstStage) {
      continue;
    }
    const key = `${srcStage}=>${dstStage}`;
    const bucket = stageEdgeBuckets.get(key) ?? {
      sourceStageId: srcStage,
      targetStageId: dstStage,
      underlying: []
    };
    bucket.underlying.push(edge);
    stageEdgeBuckets.set(key, bucket);
  }
  const flowEdges = [];
  for (const [key, bucket] of stageEdgeBuckets.entries()) {
    let diffStatus = "unchanged";
    if (bucket.underlying.some((e) => e.diffStatus === "added")) {
      diffStatus = "added";
    } else if (bucket.underlying.some((e) => e.diffStatus === "modified")) {
      diffStatus = "modified";
    } else if (bucket.underlying.every((e) => e.diffStatus === "removed")) {
      diffStatus = "removed";
    }
    const sampleLabels = Array.from(
      new Set(
        bucket.underlying.map((e) => e.label).filter((l) => Boolean(l && l !== "imports"))
      )
    ).slice(0, 2);
    const label = sampleLabels.length > 0 ? `${sampleLabels.join(", ")}${bucket.underlying.length > sampleLabels.length ? ` (+${bucket.underlying.length - sampleLabels.length})` : ""}` : `${bucket.underlying.length} dependency link${bucket.underlying.length === 1 ? "" : "s"}`;
    flowEdges.push({
      id: `flowedge:${key}`,
      sourceStageId: bucket.sourceStageId,
      targetStageId: bucket.targetStageId,
      label,
      diffStatus,
      underlyingEdgeIds: bucket.underlying.map((e) => e.id)
    });
  }
  if (flowEdges.length === 0 && stages.length > 1) {
    for (let i = 0; i < stages.length - 1; i++) {
      flowEdges.push({
        id: `flowedge:${stages[i].id}=>${stages[i + 1].id}`,
        sourceStageId: stages[i].id,
        targetStageId: stages[i + 1].id,
        label: "pipeline flow",
        diffStatus: "unchanged",
        underlyingEdgeIds: []
      });
    }
  }
  const stageSummaryNames = stages.map((s) => s.title).join(" \u2192 ");
  const changedStages = stages.filter(
    (s) => s.diffCounts.added + s.diffCounts.modified + s.diffCounts.removed > 0
  );
  const diffSentence = changedStages.length > 0 ? ` Active changes touch ${changedStages.length} stage${changedStages.length === 1 ? "" : "s"} (${changedStages.map((s) => s.title).join(", ")}).` : " Working tree matches the baseline reference.";
  const narrative = `${repoName} flows across ${stages.length} architectural stage${stages.length === 1 ? "" : "s"}: ${stageSummaryNames}.${diffSentence}`;
  return {
    narrative,
    source: "deterministic",
    stages,
    edges: flowEdges
  };
}
var STAGE_BLUEPRINTS, ACRONYM_MAP;
var init_flow_synthesizer = __esm({
  "src/core/flow-synthesizer.ts"() {
    "use strict";
    STAGE_BLUEPRINTS = [
      {
        layer: "presentation",
        order: 1,
        subtitle: "User Interface & Interactive Views",
        actionPhrase: "renders interactive views, visual state, and user-driven actions"
      },
      {
        layer: "api",
        order: 2,
        subtitle: "Request Ingress & Command Routing",
        actionPhrase: "receives incoming requests, validates inputs, and dispatches handlers"
      },
      {
        layer: "application",
        order: 3,
        subtitle: "Core Workflows & Business Services",
        actionPhrase: "orchestrates business workflows, analysis rules, and cross-component coordination"
      },
      {
        layer: "domain",
        order: 4,
        subtitle: "Domain Entities & Business Rules",
        actionPhrase: "enforces core domain models, policies, and state invariants"
      },
      {
        layer: "infrastructure",
        order: 5,
        subtitle: "Data Persistence & System Adapters",
        actionPhrase: "manages persistence stores, repositories, and low-level system adapters"
      },
      {
        layer: "shared",
        order: 6,
        subtitle: "Shared Contracts & Helpers",
        actionPhrase: "defines shared data schemas, contracts, and cross-cutting utilities"
      },
      {
        layer: "external",
        order: 7,
        subtitle: "External Systems & I/O Boundaries",
        actionPhrase: "communicates with external APIs, databases, and runtime boundaries"
      }
    ];
    ACRONYM_MAP = {
      ui: "UI",
      api: "API",
      http: "HTTP",
      sse: "SSE",
      mcp: "MCP",
      cli: "CLI",
      sql: "SQL",
      db: "DB",
      pr: "PR",
      ai: "AI",
      ast: "AST",
      io: "I/O",
      git: "Git",
      azdo: "Azure DevOps"
    };
  }
});

// src/core/improvements.ts
function detectImprovements(nodes, edges, stages, parsedFiles, allFilePaths) {
  const recommendations = [];
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const attachImprovement = (rec) => {
    const affectedStageIds = /* @__PURE__ */ new Set();
    for (const nid of rec.affectedNodeIds) {
      const node = nodeById.get(nid);
      if (node) {
        if (!node.improvementIds.includes(rec.id)) {
          node.improvementIds.push(rec.id);
        }
        if (node.stageId) {
          affectedStageIds.add(node.stageId);
        }
      }
    }
    rec.affectedStageIds = Array.from(affectedStageIds);
    for (const stage of stages) {
      if (affectedStageIds.has(stage.id) && !stage.improvementIds.includes(rec.id)) {
        stage.improvementIds.push(rec.id);
      }
    }
    recommendations.push(rec);
  };
  const seenBypassCallers = /* @__PURE__ */ new Set();
  for (const edge of edges) {
    if (edge.kind !== "layer_bypass") {
      continue;
    }
    const src = nodeById.get(edge.source);
    const dst = nodeById.get(edge.target);
    if (!src || !dst || dst.kind === "interface") continue;
    const conceptKey = `${src.id}=>${dst.name.replace(/^I([A-Z])/, "$1")}`;
    if (seenBypassCallers.has(conceptKey)) continue;
    seenBypassCallers.add(conceptKey);
    const id = `imp:bypass:${src.name}->${dst.name}`;
    if (recommendations.some((r) => r.id === id)) continue;
    attachImprovement({
      id,
      title: `Decouple ${src.name} from direct ${dst.name} access`,
      severity: "high",
      category: "layer_bypass",
      whatToChange: `Route ${src.name} (${src.layer} layer) through an application service or interface instead of calling ${dst.name} (${dst.layer} layer) directly via ${edge.label ?? "direct call"}.`,
      whyItMatters: "Direct entrypoint-to-infrastructure coupling bypasses domain validation, duplicates orchestration rules across entrypoints, and makes unit testing harder.",
      affectedNodeIds: [src.id, dst.id],
      affectedStageIds: [],
      affectedFiles: Array.from(/* @__PURE__ */ new Set([src.filePath, dst.filePath])),
      suggestedPrompt: `Refactor ${src.name} in ${src.filePath} so it delegates ${edge.label ?? "infrastructure operations"} through the application/service layer instead of calling ${dst.name} (${dst.filePath}) directly. Preserve existing behavior and add or update tests.`,
      source: "static"
    });
  }
  const directedPairs = /* @__PURE__ */ new Map();
  for (const edge of edges) {
    if (edge.diffStatus === "removed") continue;
    const src = nodeById.get(edge.source);
    const dst = nodeById.get(edge.target);
    if (!src || !dst || src.kind === "external" || dst.kind === "external") {
      continue;
    }
    if (edge.kind === "implements") continue;
    directedPairs.set(`${src.id}=>${dst.id}`, edge);
  }
  const reportedCycles = /* @__PURE__ */ new Set();
  for (const [pairKey] of directedPairs.entries()) {
    const [aId, bId] = pairKey.split("=>");
    if (directedPairs.has(`${bId}=>${aId}`)) {
      const canonical = [aId, bId].sort().join("<->");
      if (reportedCycles.has(canonical)) continue;
      reportedCycles.add(canonical);
      const nodeA = nodeById.get(aId);
      const nodeB = nodeById.get(bId);
      attachImprovement({
        id: `imp:cycle:${nodeA.name}-${nodeB.name}`,
        title: `Break circular dependency between ${nodeA.name} and ${nodeB.name}`,
        severity: "high",
        category: "circular_dependency",
        whatToChange: `Extract the shared contract or callback shared by ${nodeA.name} and ${nodeB.name} into a dedicated interface or domain event so dependency flow becomes one-way.`,
        whyItMatters: "Mutual dependencies create tight ripple effects during AI-assisted edits, complicate initialization order, and prevent isolated module testing.",
        affectedNodeIds: [nodeA.id, nodeB.id],
        affectedStageIds: [],
        affectedFiles: Array.from(/* @__PURE__ */ new Set([nodeA.filePath, nodeB.filePath])),
        suggestedPrompt: `Break the circular dependency between ${nodeA.name} (${nodeA.filePath}) and ${nodeB.name} (${nodeB.filePath}) by extracting shared contracts or inverting one direction cleanly.`,
        source: "static"
      });
    }
  }
  const unhandledByNode = /* @__PURE__ */ new Map();
  for (const pf of parsedFiles) {
    for (const ext of pf.externalCalls) {
      if (!ext.hasTryCatch && !unhandledByNode.has(ext.sourceNodeId)) {
        unhandledByNode.set(ext.sourceNodeId, {
          label: ext.externalLabel,
          method: ext.sourceMethodName
        });
      }
    }
  }
  for (const [nid, info] of Array.from(unhandledByNode.entries()).slice(0, 2)) {
    const node = nodeById.get(nid);
    if (!node || node.diffStatus === "removed") continue;
    attachImprovement({
      id: `imp:io:${node.name}`,
      title: `Guard external I/O boundary in ${node.name}`,
      severity: "medium",
      category: "unhandled_external_io",
      whatToChange: `Add structured error handling, timeout/cancellation awareness, and actionable failure context around ${info.label} calls${info.method ? ` in ${info.method}()` : ""}.`,
      whyItMatters: "Unguarded external I/O boundaries propagate raw network, CLI, or storage exceptions up the call stack without diagnostic context.",
      affectedNodeIds: [node.id],
      affectedStageIds: [],
      affectedFiles: [node.filePath],
      suggestedPrompt: `Add structured error handling and clear diagnostic failure messages around external ${info.label} calls in ${node.name} (${node.filePath}).`,
      source: "static"
    });
  }
  const outboundTargetsByNode = /* @__PURE__ */ new Map();
  for (const edge of edges) {
    if (edge.diffStatus === "removed") continue;
    const set = outboundTargetsByNode.get(edge.source) ?? /* @__PURE__ */ new Set();
    set.add(edge.target);
    outboundTargetsByNode.set(edge.source, set);
  }
  const complexityCandidates = nodes.filter((node) => node.kind !== "external" && node.diffStatus !== "removed").map((node) => {
    const fanOut = outboundTargetsByNode.get(node.id)?.size ?? 0;
    const lineSpan = node.endLine - node.startLine + 1;
    const score = fanOut * 80 + node.methods.length * 25 + lineSpan;
    return { node, fanOut, lineSpan, score };
  }).filter(
    ({ fanOut, node, lineSpan }) => fanOut >= 7 || node.methods.length >= 15 || lineSpan >= 750
  ).sort((a, b) => b.score - a.score).slice(0, 2);
  for (const { node, fanOut, lineSpan } of complexityCandidates) {
    attachImprovement({
      id: `imp:complexity:${node.name}`,
      title: `Split responsibilities in hotspot ${node.name}`,
      severity: fanOut >= 8 || lineSpan >= 950 ? "high" : "medium",
      category: "god_component",
      whatToChange: `Extract cohesive sub-responsibilities from ${node.name} (${lineSpan} lines, ${node.methods.length} methods, ${fanOut} outbound dependencies) into focused collaborator modules.`,
      whyItMatters: "Concentrating too many responsibilities in one component increases merge conflicts, cognitive load during code review, and blast radius on every change.",
      affectedNodeIds: [node.id],
      affectedStageIds: [],
      affectedFiles: [node.filePath],
      suggestedPrompt: `Refactor ${node.name} in ${node.filePath} by extracting cohesive helper/collaborator modules so each unit has a single clear responsibility while keeping public behavior unchanged.`,
      source: "static"
    });
  }
  const hasAnyTestFiles = allFilePaths.some(
    (p) => /(?:test|spec)\.[A-Za-z0-9]+$/i.test(p) || p.toLowerCase().includes("test")
  );
  const changedCoreNodes = nodes.filter(
    (n) => (n.diffStatus === "added" || n.diffStatus === "modified") && (n.layer === "application" || n.layer === "domain" || n.layer === "api") && !/test|spec/i.test(n.filePath)
  );
  if (changedCoreNodes.length > 0 && !hasAnyTestFiles) {
    const topChanged = changedCoreNodes.slice(0, 3);
    attachImprovement({
      id: "imp:tests:changed-flow",
      title: `Add behavioral tests covering modified ${topChanged.map((n) => n.name).join(", ")}`,
      severity: "opportunity",
      category: "missing_tests",
      whatToChange: `Create focused automated tests exercising the primary scenarios and failure edge cases of ${topChanged.map((n) => n.name).join(", ")}.`,
      whyItMatters: "Automated behavioral contracts catch regressions immediately when AI coding agents iterate on these components.",
      affectedNodeIds: topChanged.map((n) => n.id),
      affectedStageIds: [],
      affectedFiles: Array.from(new Set(topChanged.map((n) => n.filePath))),
      suggestedPrompt: `Add focused automated behavioral tests covering ${topChanged.map((n) => `${n.name} (${n.filePath})`).join(", ")}, including happy path and failure edge cases.`,
      source: "static"
    });
  }
  return recommendations;
}
var init_improvements = __esm({
  "src/core/improvements.ts"() {
    "use strict";
  }
});

// src/core/target-resolver.ts
import fs6 from "node:fs";
import os5 from "node:os";
import path8 from "node:path";
function parseTargetInput(rawInput) {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed === ".") {
    return { kind: "local" };
  }
  const forgeParsed = parseForgeUrlOrRemote(trimmed);
  if (forgeParsed) {
    if (forgeParsed.targetKind === "pr") {
      return {
        kind: "pr",
        forge: forgeParsed.forge,
        prNumber: forgeParsed.prNumber
      };
    }
    if (forgeParsed.targetKind === "compare") {
      return {
        kind: "compare",
        forge: forgeParsed.forge,
        baseRef: forgeParsed.baseRef,
        headRef: forgeParsed.headRef
      };
    }
    return {
      kind: "branch",
      forge: forgeParsed.forge,
      branchName: forgeParsed.branchName
    };
  }
  const qualifiedPrMatch = trimmed.match(
    /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/
  );
  if (qualifiedPrMatch) {
    const [, owner, repo, numStr] = qualifiedPrMatch;
    const webUrl = `https://github.com/${owner}/${repo}`;
    return {
      kind: "pr",
      forge: {
        provider: "github",
        host: "github.com",
        ownerOrOrg: owner,
        repoName: repo,
        fullName: `${owner}/${repo}`,
        webUrl,
        cloneUrl: `${webUrl}.git`
      },
      prNumber: Number.parseInt(numStr, 10)
    };
  }
  const localPrMatch = trimmed.match(/^(?:pr[:/\s#]*)?#(\d+)$/i) ?? trimmed.match(/^pr[:/\s]+(\d+)$/i);
  if (localPrMatch) {
    return {
      kind: "pr",
      prNumber: Number.parseInt(localPrMatch[1], 10)
    };
  }
  if (!fs6.existsSync(trimmed) && /^[^\s\\]+?\.\.\.[^\s\\]+$/.test(trimmed)) {
    const [baseRef, headRef] = trimmed.split("...");
    return {
      kind: "compare",
      baseRef,
      headRef
    };
  }
  if (trimmed.startsWith("branch:")) {
    return {
      kind: "branch",
      branchName: trimmed.slice("branch:".length).trim()
    };
  }
  return {
    kind: "local",
    localPath: trimmed
  };
}
async function ensureCachedRemoteRepo(forge, cacheRoot) {
  const safeSlug = `${forge.provider}__${forge.host}__${forge.fullName}`.replace(
    /[^A-Za-z0-9_.-]/g,
    "__"
  );
  const targetDir = path8.join(cacheRoot, safeSlug);
  fs6.mkdirSync(cacheRoot, { recursive: true });
  if (!fs6.existsSync(path8.join(targetDir, ".git"))) {
    const gitClone = await runCmd(
      "git",
      ["clone", "--filter=blob:none", forge.cloneUrl, targetDir],
      cacheRoot,
      9e4
    );
    if (gitClone.code !== 0) {
      if (forge.provider === "github") {
        const ghClone = await runCmd(
          "gh",
          ["repo", "clone", forge.fullName, targetDir, "--", "--filter=blob:none"],
          cacheRoot,
          9e4
        );
        if (ghClone.code === 0) {
          return targetDir;
        }
      }
      throw new Error(
        `Failed to clone ${forge.fullName}: ${gitClone.stderr || "Authentication or network error"}`
      );
    }
  } else {
    await runCmd("git", ["fetch", "origin", "--prune"], targetDir, 3e4);
  }
  return targetDir;
}
async function fetchPrDetailsAndRefs(repoPath, forge, prNumber) {
  let metadata = await fetchForgePullRequestMetadata(repoPath, forge, prNumber);
  const localPrRef = `refs/flowlens/pr-${prNumber}`;
  let resolvedHeadRef;
  if (forge.provider === "azdo" && metadata?.headRefName) {
    const fetchAzBranch = await runCmd(
      "git",
      ["fetch", "origin", `+refs/heads/${metadata.headRefName}:${localPrRef}`],
      repoPath,
      3e4
    );
    if (fetchAzBranch.code === 0) {
      resolvedHeadRef = localPrRef;
    }
  }
  if (!resolvedHeadRef) {
    const fetchGhPr = await runCmd(
      "git",
      ["fetch", "origin", `+pull/${prNumber}/head:${localPrRef}`],
      repoPath,
      3e4
    );
    if (fetchGhPr.code === 0) {
      resolvedHeadRef = localPrRef;
    }
  }
  if (!resolvedHeadRef) {
    const fetchAzMerge = await runCmd(
      "git",
      ["fetch", "origin", `+refs/pull/${prNumber}/merge:${localPrRef}`],
      repoPath,
      3e4
    );
    if (fetchAzMerge.code === 0) {
      resolvedHeadRef = localPrRef;
    }
  }
  if (!resolvedHeadRef && metadata?.headRefName) {
    await runCmd("git", ["fetch", "origin", metadata.headRefName], repoPath, 2e4);
    for (const candidate of [`origin/${metadata.headRefName}`, metadata.headRefName]) {
      const check = await runCmd("git", ["rev-parse", "--verify", candidate], repoPath);
      if (check.code === 0) {
        resolvedHeadRef = candidate;
        break;
      }
    }
  }
  if (!resolvedHeadRef) {
    const existing = await runCmd("git", ["rev-parse", "--verify", localPrRef], repoPath);
    if (existing.code === 0) {
      resolvedHeadRef = localPrRef;
    } else {
      throw new Error(`Unable to fetch or resolve Pull Request #${prNumber} Git ref.`);
    }
  }
  const baseBranch = metadata?.baseRefName ?? await detectDefaultBranch(repoPath);
  await runCmd("git", ["fetch", "origin", baseBranch], repoPath, 2e4);
  let resolvedBaseRef = baseBranch;
  const checkOriginBase = await runCmd(
    "git",
    ["rev-parse", "--verify", `origin/${baseBranch}`],
    repoPath
  );
  if (checkOriginBase.code === 0) {
    resolvedBaseRef = `origin/${baseBranch}`;
  }
  if (!metadata) {
    const fallbackUrl = forge.provider === "azdo" ? `${forge.webUrl}/pullrequest/${prNumber}` : forge.provider === "github" ? `${forge.webUrl}/pull/${prNumber}` : `#${prNumber}`;
    metadata = {
      number: prNumber,
      title: `Pull Request #${prNumber}`,
      author: "unknown",
      state: "OPEN",
      headRefName: resolvedHeadRef,
      baseRefName: baseBranch,
      url: fallbackUrl
    };
  }
  return {
    headRef: resolvedHeadRef,
    baseRef: resolvedBaseRef,
    metadata
  };
}
async function resolveGitRef(repoPath, refName) {
  const direct = await runCmd("git", ["rev-parse", "--verify", refName], repoPath);
  if (direct.code === 0) {
    return refName;
  }
  const remoteRef = `origin/${refName}`;
  const remoteCheck = await runCmd("git", ["rev-parse", "--verify", remoteRef], repoPath);
  if (remoteCheck.code === 0) {
    return remoteRef;
  }
  await runCmd("git", ["fetch", "origin", refName], repoPath, 2e4);
  const afterFetch = await runCmd("git", ["rev-parse", "--verify", remoteRef], repoPath);
  if (afterFetch.code === 0) {
    return remoteRef;
  }
  throw new Error(`Git ref '${refName}' not found in ${repoPath}`);
}
async function resolveTarget(options) {
  const cwd = path8.resolve(options.cwd ?? process.cwd());
  const cacheDir = options.cacheDir ?? path8.join(os5.homedir(), ".flowlens", "repos");
  let rawInput = options.input?.trim() ?? "";
  if (!rawInput && options.pr !== void 0) {
    rawInput = `#${String(options.pr).replace(/^#/, "")}`;
  }
  const parsed = parseTargetInput(rawInput);
  let repoPath = null;
  const cwdGitRoot = await resolveGitRoot(cwd);
  if (parsed.localPath) {
    repoPath = await resolveGitRoot(parsed.localPath);
    if (!repoPath) {
      const candidate = path8.resolve(cwd, parsed.localPath);
      if (fs6.existsSync(candidate) && fs6.statSync(candidate).isDirectory()) {
        repoPath = await resolveGitRoot(candidate) ?? candidate;
      } else if (cwdGitRoot) {
        const checkBranch = await runCmd(
          "git",
          ["rev-parse", "--verify", parsed.localPath],
          cwdGitRoot
        );
        const checkOriginBranch = await runCmd(
          "git",
          ["rev-parse", "--verify", `origin/${parsed.localPath}`],
          cwdGitRoot
        );
        if (checkBranch.code === 0 || checkOriginBranch.code === 0) {
          repoPath = cwdGitRoot;
          parsed.kind = "branch";
          parsed.branchName = parsed.localPath;
          parsed.localPath = void 0;
        }
      }
      if (!repoPath) {
        throw new Error(`Target path or reference not found: ${parsed.localPath}`);
      }
    }
  } else if (parsed.forge) {
    repoPath = await findMatchingLocalCheckout(parsed.forge, cwd);
    if (!repoPath) {
      repoPath = await ensureCachedRemoteRepo(parsed.forge, cacheDir);
    }
  } else {
    repoPath = cwdGitRoot ?? cwd;
  }
  const detectedForge = await detectRepoForge(repoPath);
  const forge = parsed.forge ?? (detectedForge.provider !== "local" ? detectedForge : buildLocalForgeRef(repoPath));
  const githubHost = forge.provider === "github" ? forge.host : "github.com";
  const repoFullName = forge.provider !== "local" ? forge.fullName : void 0;
  const repoName = forge.repoName || path8.basename(repoPath);
  const defaultBranch = await detectDefaultBranch(repoPath);
  const currentBranch = await getCurrentBranch(repoPath);
  const availableBranches = await listBranches(repoPath, defaultBranch, currentBranch);
  const openPullRequests = await listForgeOpenPullRequests(repoPath, forge);
  if (parsed.kind === "pr" && parsed.prNumber !== void 0) {
    const prData = await fetchPrDetailsAndRefs(repoPath, forge, parsed.prNumber);
    return {
      rawInput: rawInput || `#${parsed.prNumber}`,
      kind: "pr",
      repoPath,
      repoName,
      forge,
      repoFullName,
      githubHost,
      defaultBranch,
      currentBranch,
      baseRef: prData.baseRef,
      headRef: prData.headRef,
      displayLabel: `PR #${prData.metadata.number}: ${prData.metadata.title}`,
      prMetadata: prData.metadata,
      availableBranches,
      openPullRequests
    };
  }
  if (parsed.kind === "compare" && parsed.baseRef && parsed.headRef || options.kind === "compare" && options.base && options.branch) {
    const baseInput = parsed.baseRef ?? options.base ?? defaultBranch;
    const headInput = parsed.headRef ?? options.branch ?? currentBranch;
    const resolvedBase = await resolveGitRef(repoPath, baseInput);
    const resolvedHead = await resolveGitRef(repoPath, headInput);
    return {
      rawInput: rawInput || `${baseInput}...${headInput}`,
      kind: "compare",
      repoPath,
      repoName,
      forge,
      repoFullName,
      githubHost,
      defaultBranch,
      currentBranch,
      baseRef: resolvedBase,
      headRef: resolvedHead,
      branchName: headInput,
      displayLabel: `${baseInput} \u2190 ${headInput}`,
      availableBranches,
      openPullRequests
    };
  }
  const requestedBranch = parsed.branchName ?? options.branch;
  if (parsed.kind === "branch" || options.kind === "branch" || requestedBranch) {
    const branchToLoad = requestedBranch ?? defaultBranch;
    const resolvedHead = await resolveGitRef(repoPath, branchToLoad);
    const baseCandidate = options.base ?? defaultBranch;
    let resolvedBase;
    if (options.base !== "none") {
      try {
        const candidateRef = await resolveGitRef(repoPath, baseCandidate);
        if (candidateRef !== resolvedHead && branchToLoad !== baseCandidate) {
          resolvedBase = candidateRef;
        }
      } catch {
        resolvedBase = void 0;
      }
    }
    return {
      rawInput: rawInput || branchToLoad,
      kind: "branch",
      repoPath,
      repoName,
      forge,
      repoFullName,
      githubHost,
      defaultBranch,
      currentBranch,
      baseRef: resolvedBase,
      headRef: resolvedHead,
      branchName: branchToLoad,
      displayLabel: resolvedBase ? `Branch ${branchToLoad} (vs ${baseCandidate})` : `Branch ${branchToLoad}`,
      availableBranches,
      openPullRequests
    };
  }
  const hasCommit = await hasHeadCommit(repoPath);
  return {
    rawInput: rawInput || repoPath,
    kind: "working",
    repoPath,
    repoName,
    forge,
    repoFullName,
    githubHost,
    defaultBranch,
    currentBranch,
    baseRef: hasCommit ? options.base ?? "HEAD" : void 0,
    headRef: "WORKING",
    branchName: currentBranch,
    displayLabel: `${repoName} (Working Tree on ${currentBranch})`,
    availableBranches,
    openPullRequests
  };
}
var init_target_resolver = __esm({
  "src/core/target-resolver.ts"() {
    "use strict";
    init_forge();
    init_git_utils();
  }
});

// src/core/engine.ts
var engine_exports = {};
__export(engine_exports, {
  FlowLensEngine: () => FlowLensEngine
});
import { randomUUID as randomUUID4 } from "node:crypto";
import { EventEmitter } from "node:events";
import fs7 from "node:fs";
var FlowLensEngine;
var init_engine = __esm({
  "src/core/engine.ts"() {
    "use strict";
    init_agent_bridge();
    init_diff_engine();
    init_flow_synthesizer();
    init_improvements();
    init_target_resolver();
    FlowLensEngine = class extends EventEmitter {
      currentTargetOpts;
      snapshot = null;
      pinnedChanges = [];
      activeAgentRun;
      watcher = null;
      debounceTimer = null;
      watchEnabled;
      questionRunner;
      changeApplier;
      constructor(options = {}) {
        super();
        this.currentTargetOpts = options.initialTarget ?? { cwd: process.cwd() };
        this.watchEnabled = options.watch ?? true;
        this.questionRunner = options.questionRunner;
        this.changeApplier = options.changeApplier;
      }
      async initialize() {
        const snap = await this.refresh();
        if (this.watchEnabled) {
          this.setupWatcher(snap.target.repoPath);
        }
        return snap;
      }
      async loadTarget(opts) {
        this.currentTargetOpts = {
          ...this.currentTargetOpts,
          ...opts
        };
        const snap = await this.refresh();
        if (this.watchEnabled) {
          this.setupWatcher(snap.target.repoPath);
        }
        return snap;
      }
      async getSnapshot() {
        if (!this.snapshot) {
          return this.initialize();
        }
        return this.snapshot;
      }
      async refresh() {
        const resolvedTarget = await resolveTarget(this.currentTargetOpts);
        const [analysis, capabilities] = await Promise.all([
          analyzeRepositoryGraph(resolvedTarget),
          detectEnvironmentCapabilities(resolvedTarget.repoPath, resolvedTarget.forge)
        ]);
        const { graph, parsedHeadFiles } = analysis;
        const mainFlow = synthesizeMainSystemFlow(
          resolvedTarget.repoName,
          graph.nodes,
          graph.edges
        );
        const improvements = detectImprovements(
          graph.nodes,
          graph.edges,
          mainFlow.stages,
          parsedHeadFiles,
          graph.allFilePaths
        );
        const addedNodes = graph.nodes.filter((n) => n.diffStatus === "added").length;
        const modifiedNodes = graph.nodes.filter((n) => n.diffStatus === "modified").length;
        const removedNodes = graph.nodes.filter((n) => n.diffStatus === "removed").length;
        const blastRadiusNodes = graph.nodes.filter((n) => n.inBlastRadius).length;
        const nextSnapshot = {
          generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
          target: resolvedTarget,
          capabilities,
          stats: {
            totalFiles: graph.totalFiles,
            totalNodes: graph.nodes.length,
            totalEdges: graph.edges.length,
            addedNodes,
            modifiedNodes,
            removedNodes,
            blastRadiusNodes,
            improvementsCount: improvements.length
          },
          mainFlow,
          nodes: graph.nodes,
          edges: graph.edges,
          improvements,
          pinnedChanges: [...this.pinnedChanges],
          activeAgentRun: this.activeAgentRun
        };
        this.snapshot = nextSnapshot;
        this.emit("snapshot", nextSnapshot);
        return nextSnapshot;
      }
      addPinnedChange(input) {
        const item = {
          ...input,
          id: `pin-${randomUUID4().slice(0, 8)}`,
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        this.pinnedChanges.push(item);
        if (this.snapshot) {
          this.snapshot = {
            ...this.snapshot,
            pinnedChanges: [...this.pinnedChanges]
          };
          this.emit("snapshot", this.snapshot);
        }
        return item;
      }
      removePinnedChange(id) {
        this.pinnedChanges = this.pinnedChanges.filter((p) => p.id !== id);
        if (this.snapshot) {
          this.snapshot = {
            ...this.snapshot,
            pinnedChanges: [...this.pinnedChanges]
          };
          this.emit("snapshot", this.snapshot);
        }
      }
      clearPinnedChanges() {
        this.pinnedChanges = [];
        if (this.snapshot) {
          this.snapshot = {
            ...this.snapshot,
            pinnedChanges: []
          };
          this.emit("snapshot", this.snapshot);
        }
      }
      getPendingFeedback() {
        return {
          target: this.snapshot?.target.displayLabel ?? "",
          repoPath: this.snapshot?.target.repoPath ?? process.cwd(),
          pinnedChanges: [...this.pinnedChanges],
          improvements: this.snapshot?.improvements ?? []
        };
      }
      async askQuestion(req) {
        const snap = await this.getSnapshot();
        return answerDeepQuestion(snap, req, this.questionRunner);
      }
      async applyChanges(req) {
        const snap = await this.getSnapshot();
        const result = await executeAgentChanges(
          snap,
          req,
          (progress) => {
            this.activeAgentRun = progress;
            if (this.snapshot) {
              this.snapshot = {
                ...this.snapshot,
                activeAgentRun: progress
              };
            }
            this.emit("agent-progress", progress);
          },
          this.changeApplier
        );
        if (result.status === "succeeded") {
          if (!req.directInstruction && !req.improvementId) {
            this.pinnedChanges = [];
          }
          if (result.prUrl) {
            await this.loadTarget({
              cwd: snap.target.repoPath,
              input: result.prUrl
            });
          } else if (result.branchName) {
            await this.loadTarget({
              cwd: snap.target.repoPath,
              kind: "branch",
              branch: result.branchName,
              base: snap.target.defaultBranch,
              input: ""
            });
          } else {
            await this.refresh();
          }
        }
        return result;
      }
      setupWatcher(repoPath) {
        this.stopWatcher();
        if (!fs7.existsSync(repoPath)) {
          return;
        }
        try {
          this.watcher = fs7.watch(
            repoPath,
            { recursive: true },
            (_eventType, filename) => {
              if (!filename) return;
              const norm = filename.replace(/\\/g, "/");
              if (norm.startsWith("node_modules/") || norm.startsWith("dist/") || norm.startsWith(".flowlens/") || norm.startsWith(".git/") && norm !== ".git/HEAD" && !norm.startsWith(".git/refs/")) {
                return;
              }
              if (this.debounceTimer) {
                clearTimeout(this.debounceTimer);
              }
              this.debounceTimer = setTimeout(() => {
                if (this.snapshot?.target.kind === "working") {
                  void this.refresh().catch(() => {
                  });
                }
              }, 350);
            }
          );
        } catch {
        }
      }
      stopWatcher() {
        if (this.debounceTimer) {
          clearTimeout(this.debounceTimer);
          this.debounceTimer = null;
        }
        if (this.watcher) {
          try {
            this.watcher.close();
          } catch {
          }
          this.watcher = null;
        }
      }
      dispose() {
        this.stopWatcher();
        this.removeAllListeners();
      }
    };
  }
});

// src/cli.ts
import { execFile as execFile2 } from "node:child_process";

// src/server/http-server.ts
init_engine();
import fs10 from "node:fs";
import http from "node:http";
import path11 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// src/core/settings.ts
init_ai_provider();
import fs8 from "node:fs";
import os6 from "node:os";
import path9 from "node:path";

// src/providers/forge-provider.ts
init_settings_store();
import { spawn as spawn3 } from "node:child_process";
var AZURE_DEVOPS_ENTRA_RESOURCE = "499b84ac-1321-427f-aa17-267ca6975798";
var CREDENTIAL_TIMEOUT_MS = 5e3;
function stripDotGit(repoName) {
  return repoName.replace(/\.git$/i, "");
}
function buildGitHubRepoInfo(params) {
  const cleanRepo = stripDotGit(params.repo);
  const origin = `${params.protocol}://${params.host}`;
  const isPublicGitHub = params.host.toLowerCase() === "github.com";
  const apiBaseUrl = params.apiBaseUrl ?? (isPublicGitHub ? `${params.protocol}://api.github.com` : `${origin}/api/v3`);
  return {
    kind: "github",
    host: params.host,
    protocol: params.protocol,
    owner: params.owner,
    repo: cleanRepo,
    webUrl: `${origin}/${encodeURIComponent(params.owner)}/${encodeURIComponent(cleanRepo)}`,
    apiBaseUrl
  };
}
function buildAzureDevOpsRepoInfo(params) {
  const cleanRepo = stripDotGit(params.repo);
  const cleanOrgUrl = params.orgUrl.replace(/\/+$/, "");
  return {
    kind: "azdo",
    host: params.host,
    protocol: params.protocol,
    org: params.org,
    orgUrl: cleanOrgUrl,
    project: params.project,
    repo: cleanRepo,
    webUrl: `${cleanOrgUrl}/${encodeURIComponent(params.project)}/_git/${encodeURIComponent(cleanRepo)}`
  };
}
function extractAzDoVersionBranch(versionParam) {
  if (!versionParam) {
    return void 0;
  }
  if (versionParam.startsWith("GB") && versionParam.length > 2) {
    return versionParam.slice(2);
  }
  return void 0;
}
function isForgeRepoInfo(value) {
  if (!value || typeof value !== "object") {
    return false;
  }
  const kind = value.kind;
  return kind === "github" || kind === "azdo";
}
function parseForgeTarget(rawInput, contextOrOptions) {
  const options = isForgeRepoInfo(contextOrOptions) ? { contextRepo: contextOrOptions } : contextOrOptions;
  const input = rawInput.trim();
  if (!input) {
    return {};
  }
  const prOnlyMatch = /^#(\d+)$/.exec(input);
  if (prOnlyMatch?.[1]) {
    return {
      ...options?.contextRepo ? { repo: options.contextRepo } : {},
      prNumber: Number.parseInt(prOnlyMatch[1], 10)
    };
  }
  const ghShorthandMatch = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:#(\d+))?$/.exec(
    input
  );
  if (ghShorthandMatch?.[1] && ghShorthandMatch[2] && !input.includes(":")) {
    const configuredGhe = options?.settings?.forges.githubEnterpriseHost?.trim();
    const gheHost = configuredGhe ? configuredGhe.replace(/^https?:\/\//i, "").replace(/\/+$/, "") : void 0;
    const host2 = options?.contextRepo?.kind === "github" ? options.contextRepo.host : gheHost || "github.com";
    const protocol2 = options?.contextRepo?.kind === "github" ? options.contextRepo.protocol : "https";
    const repo = buildGitHubRepoInfo({
      protocol: protocol2,
      host: host2,
      owner: ghShorthandMatch[1],
      repo: ghShorthandMatch[2]
    });
    return {
      repo,
      ...ghShorthandMatch[3] ? { prNumber: Number.parseInt(ghShorthandMatch[3], 10) } : {}
    };
  }
  const adoSshMatch = /^(?:ssh:\/\/)?(?:[^@]+@)?ssh\.dev\.azure\.com(?::\d+)?[:/]v3\/([^/]+)\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(
    input
  );
  if (adoSshMatch?.[1] && adoSshMatch[2] && adoSshMatch[3]) {
    const org = decodeURIComponent(adoSshMatch[1]);
    const project = decodeURIComponent(adoSshMatch[2]);
    const repoName = decodeURIComponent(adoSshMatch[3]);
    return {
      repo: buildAzureDevOpsRepoInfo({
        protocol: "https",
        host: "dev.azure.com",
        org,
        orgUrl: `https://dev.azure.com/${encodeURIComponent(org)}`,
        project,
        repo: repoName
      })
    };
  }
  const vsSshMatch = /^ssh:\/\/([^@]+)@vs-ssh\.visualstudio\.com(?::\d+)?\/(?:DefaultCollection\/)?([^/]+)\/_ssh\/([^/]+?)(?:\.git)?\/?$/i.exec(
    input
  );
  if (vsSshMatch?.[1] && vsSshMatch[2] && vsSshMatch[3]) {
    const org = decodeURIComponent(vsSshMatch[1]);
    const project = decodeURIComponent(vsSshMatch[2]);
    const repoName = decodeURIComponent(vsSshMatch[3]);
    const hasDefaultCollection = /\/DefaultCollection\//i.test(input);
    const host2 = `${org}.visualstudio.com`;
    const orgUrl = hasDefaultCollection ? `https://${host2}/DefaultCollection` : `https://${host2}`;
    return {
      repo: buildAzureDevOpsRepoInfo({
        protocol: "https",
        host: host2,
        org,
        orgUrl,
        project,
        repo: repoName
      })
    };
  }
  const scpGitMatch = /^(?:ssh:\/\/)?git@([^/:]+)[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(
    input
  );
  if (scpGitMatch?.[1] && scpGitMatch[2] && scpGitMatch[3]) {
    const host2 = scpGitMatch[1];
    return {
      repo: buildGitHubRepoInfo({
        protocol: "https",
        host: host2,
        owner: decodeURIComponent(scpGitMatch[2]),
        repo: decodeURIComponent(scpGitMatch[3])
      })
    };
  }
  let url;
  try {
    url = new URL(input);
  } catch {
    return {};
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return {};
  }
  const protocol = url.protocol === "http:" ? "http" : "https";
  const host = url.host;
  const origin = `${protocol}://${host}`;
  const rawSegments = url.pathname.split("/").filter((seg) => seg.length > 0);
  const segments = rawSegments.map((seg) => decodeURIComponent(seg));
  const vsDomainMatch = /^([^.]+)\.visualstudio\.com$/i.exec(url.hostname);
  const gitMarkerIdx = segments.findIndex(
    (seg) => seg.toLowerCase() === "_git"
  );
  if (vsDomainMatch?.[1] || gitMarkerIdx !== -1) {
    let org = "";
    let orgUrl = "";
    let project = "";
    let repoName = "";
    let rest = [];
    if (vsDomainMatch?.[1]) {
      org = vsDomainMatch[1];
      if (segments[0]?.toLowerCase() === "defaultcollection" && segments[2]?.toLowerCase() === "_git" && segments[1] && segments[3]) {
        orgUrl = `${origin}/DefaultCollection`;
        project = segments[1];
        repoName = segments[3];
        rest = segments.slice(4);
      } else if (segments[0]?.toLowerCase() === "defaultcollection" && segments[1]?.toLowerCase() === "_git" && segments[2]) {
        orgUrl = `${origin}/DefaultCollection`;
        project = segments[2];
        repoName = segments[2];
        rest = segments.slice(3);
      } else if (segments[1]?.toLowerCase() === "_git" && segments[0] && segments[2]) {
        orgUrl = origin;
        project = segments[0];
        repoName = segments[2];
        rest = segments.slice(3);
      } else if (segments[0]?.toLowerCase() === "_git" && segments[1]) {
        orgUrl = origin;
        project = segments[1];
        repoName = segments[1];
        rest = segments.slice(2);
      } else {
        return {};
      }
    } else if (gitMarkerIdx === 2 && segments[0] && segments[1] && segments[3]) {
      org = segments[0];
      orgUrl = `${origin}/${encodeURIComponent(org)}`;
      project = segments[1];
      repoName = segments[3];
      rest = segments.slice(4);
    } else if (gitMarkerIdx === 1 && segments[0] && segments[2]) {
      org = segments[0];
      orgUrl = `${origin}/${encodeURIComponent(org)}`;
      project = segments[2];
      repoName = segments[2];
      rest = segments.slice(3);
    } else {
      return {};
    }
    const repo = buildAzureDevOpsRepoInfo({
      protocol,
      host,
      org,
      orgUrl,
      project,
      repo: repoName
    });
    const result = { repo };
    if (rest[0]?.toLowerCase() === "pullrequest" && rest[1] && /^\d+$/.test(rest[1])) {
      result.prNumber = Number.parseInt(rest[1], 10);
    }
    const branchFromVersion = extractAzDoVersionBranch(
      url.searchParams.get("version")
    );
    if (branchFromVersion) {
      result.branch = branchFromVersion;
    }
    const baseVersion = extractAzDoVersionBranch(
      url.searchParams.get("baseVersion")
    );
    const targetVersion = extractAzDoVersionBranch(
      url.searchParams.get("targetVersion")
    );
    if (baseVersion) {
      result.baseBranch = baseVersion;
    }
    if (targetVersion) {
      result.headBranch = targetVersion;
      result.branch ??= targetVersion;
    }
    return result;
  }
  if (segments.length >= 2 && segments[0] && segments[1]) {
    let owner = segments[0];
    let repoName = segments[1];
    let rest = segments.slice(2);
    let customApiBaseUrl;
    if (segments[0].toLowerCase() === "api" && segments[1].toLowerCase() === "v3" && segments[2] && segments[3]) {
      owner = segments[2];
      repoName = segments[3];
      rest = segments.slice(4);
      customApiBaseUrl = `${origin}/api/v3`;
    }
    const repo = buildGitHubRepoInfo({
      protocol,
      host,
      owner,
      repo: repoName,
      apiBaseUrl: customApiBaseUrl
    });
    const result = { repo };
    if ((rest[0] === "pull" || rest[0] === "pulls") && rest[1] && /^\d+$/.test(rest[1])) {
      result.prNumber = Number.parseInt(rest[1], 10);
    } else if (rest[0] === "tree" && rest.length >= 2) {
      result.branch = rest.slice(1).join("/");
    } else if (rest[0] === "compare" && rest.length >= 2) {
      const compareExpr = rest.slice(1).join("/");
      const threeDotIdx = compareExpr.indexOf("...");
      const twoDotIdx = compareExpr.indexOf("..");
      if (threeDotIdx !== -1) {
        result.baseBranch = compareExpr.slice(0, threeDotIdx);
        result.headBranch = compareExpr.slice(threeDotIdx + 3);
        result.branch = result.headBranch;
      } else if (twoDotIdx !== -1) {
        result.baseBranch = compareExpr.slice(0, twoDotIdx);
        result.headBranch = compareExpr.slice(twoDotIdx + 2);
        result.branch = result.headBranch;
      }
    }
    return result;
  }
  return {};
}
async function runQuickCommand(executable, args, options) {
  const env = { ...process.env, ...options?.env };
  const resolved = resolveExecutableInPath(executable, { env });
  if (!resolved) {
    return null;
  }
  let spawnFile = resolved;
  let spawnArgs = args;
  let windowsVerbatimArguments = false;
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(resolved)) {
    const comSpec = env.ComSpec ?? env.COMSPEC ?? "cmd.exe";
    const escaped = [resolved, ...args].map(
      (arg) => `"${arg.replace(/"/g, '\\"')}"`.replace(/[()%!^"<>&|]/g, "^$&")
    );
    spawnFile = comSpec;
    spawnArgs = ["/d", "/s", "/c", `"${escaped.join(" ")}"`];
    windowsVerbatimArguments = true;
  }
  const timeoutMs = options?.timeoutMs ?? CREDENTIAL_TIMEOUT_MS;
  return new Promise((resolve2) => {
    const child = spawn3(spawnFile, spawnArgs, {
      env,
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments,
      stdio: ["pipe", "pipe", "pipe"]
    });
    let stdout = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        resolve2(null);
      }
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.on("error", () => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve2(null);
      }
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve2({ stdout, exitCode: code ?? 1 });
      }
    });
    child.stdin.on("error", () => {
    });
    if (options?.stdinText !== void 0) {
      child.stdin.write(options.stdinText, "utf8");
    }
    child.stdin.end();
  });
}
async function queryGitCredentialFill2(params, options) {
  const lines = [`protocol=${params.protocol}`, `host=${params.host}`];
  if (params.path) {
    lines.push(`path=${params.path}`);
  }
  const stdinPayload = `${lines.join("\n")}

`;
  if (options?.gitCredentialRunner) {
    return options.gitCredentialRunner(stdinPayload);
  }
  const result = await runQuickCommand(
    "git",
    ["-c", "credential.interactive=never", "credential", "fill"],
    {
      stdinText: stdinPayload,
      timeoutMs: CREDENTIAL_TIMEOUT_MS,
      env: {
        ...options?.env,
        GIT_TERMINAL_PROMPT: "0",
        GCM_INTERACTIVE: "never",
        GIT_ASKPASS: "",
        SSH_ASKPASS: ""
      }
    }
  );
  if (!result || result.exitCode !== 0) {
    return null;
  }
  let username;
  let password;
  for (const rawLine of result.stdout.split(/\r?\n/)) {
    const eqIndex = rawLine.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }
    const key = rawLine.slice(0, eqIndex).trim();
    const val = rawLine.slice(eqIndex + 1);
    if (key === "username" && val.length > 0) {
      username = val;
    } else if (key === "password" && val.length > 0) {
      password = val;
    }
  }
  if (!password) {
    return null;
  }
  return { username, password };
}
function encodeBasicPatHeader(pat, username = "") {
  const encoded = Buffer.from(`${username}:${pat}`, "utf8").toString("base64");
  return `Basic ${encoded}`;
}
function looksLikeJwtToken(token) {
  const parts = token.split(".");
  return parts.length === 3 && token.startsWith("eyJ");
}
async function resolveForgeCredential(target, options) {
  const settings = options?.settings ?? loadSettings();
  const env = options?.env ?? process.env;
  if (target.kind === "github") {
    if (settings.forges.githubToken?.trim()) {
      return {
        authorizationHeader: `Bearer ${settings.forges.githubToken.trim()}`,
        authSource: "settings:githubToken"
      };
    }
    if (env.GITHUB_TOKEN?.trim()) {
      return {
        authorizationHeader: `Bearer ${env.GITHUB_TOKEN.trim()}`,
        authSource: "env:GITHUB_TOKEN"
      };
    }
    if (env.GH_TOKEN?.trim()) {
      return {
        authorizationHeader: `Bearer ${env.GH_TOKEN.trim()}`,
        authSource: "env:GH_TOKEN"
      };
    }
    if (!options?.skipGitCredentialFill) {
      const cred = await queryGitCredentialFill2(
        {
          protocol: target.protocol,
          host: target.host,
          path: target.orgOrOwner
        },
        options
      );
      if (cred?.password) {
        return {
          authorizationHeader: `Bearer ${cred.password}`,
          authSource: "git-credential-fill"
        };
      }
    }
    if (!options?.skipCliFallback) {
      const ghArgs = ["auth", "token"];
      if (target.host && target.host.toLowerCase() !== "github.com") {
        ghArgs.push("--hostname", target.host);
      }
      const ghRes = await runQuickCommand("gh", ghArgs, {
        env: { ...env, GH_PROMPT_DISABLED: "1" }
      });
      const ghToken = ghRes?.exitCode === 0 ? ghRes.stdout.trim() : "";
      if (ghToken) {
        return {
          authorizationHeader: `Bearer ${ghToken}`,
          authSource: "gh-cli"
        };
      }
    }
    return null;
  }
  if (settings.forges.azureDevOpsPat?.trim()) {
    return {
      authorizationHeader: encodeBasicPatHeader(
        settings.forges.azureDevOpsPat.trim()
      ),
      authSource: "settings:azureDevOpsPat"
    };
  }
  if (env.AZURE_DEVOPS_EXT_PAT?.trim()) {
    return {
      authorizationHeader: encodeBasicPatHeader(
        env.AZURE_DEVOPS_EXT_PAT.trim()
      ),
      authSource: "env:AZURE_DEVOPS_EXT_PAT"
    };
  }
  if (env.SYSTEM_ACCESSTOKEN?.trim()) {
    const sysToken = env.SYSTEM_ACCESSTOKEN.trim();
    return {
      authorizationHeader: looksLikeJwtToken(sysToken) ? `Bearer ${sysToken}` : encodeBasicPatHeader(sysToken),
      authSource: "env:SYSTEM_ACCESSTOKEN"
    };
  }
  if (!options?.skipGitCredentialFill) {
    const cred = await queryGitCredentialFill2(
      {
        protocol: target.protocol,
        host: target.host,
        path: target.orgOrOwner
      },
      options
    );
    if (cred?.password) {
      const isBearer = cred.username?.toLowerCase() === "oauth" || looksLikeJwtToken(cred.password);
      return {
        authorizationHeader: isBearer ? `Bearer ${cred.password}` : encodeBasicPatHeader(cred.password),
        authSource: "git-credential-fill"
      };
    }
  }
  if (!options?.skipCliFallback) {
    const azRes = await runQuickCommand(
      "az",
      [
        "account",
        "get-access-token",
        "--resource",
        AZURE_DEVOPS_ENTRA_RESOURCE,
        "--query",
        "accessToken",
        "-o",
        "tsv"
      ],
      {
        env: {
          ...env,
          AZURE_CORE_NO_COLOR: "1",
          AZURE_CORE_ONLY_SHOW_ERRORS: "1"
        }
      }
    );
    const entraToken = azRes?.exitCode === 0 ? azRes.stdout.trim() : "";
    if (entraToken) {
      return {
        authorizationHeader: `Bearer ${entraToken}`,
        authSource: "az-cli"
      };
    }
  }
  return null;
}
function resolveAzDoOrgTarget(targetUrlOrOrg, settings) {
  const raw = targetUrlOrOrg?.trim() || settings.forges.azureDevOpsDefaultOrgUrl?.trim() || "";
  if (!raw) {
    return null;
  }
  const parsedTarget = parseForgeTarget(raw, { settings });
  if (parsedTarget.repo?.kind === "azdo") {
    return {
      protocol: parsedTarget.repo.protocol,
      host: parsedTarget.repo.host,
      org: parsedTarget.repo.org,
      orgUrl: parsedTarget.repo.orgUrl
    };
  }
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      const protocol = url.protocol === "http:" ? "http" : "https";
      const origin = `${protocol}://${url.host}`;
      const segs = url.pathname.split("/").filter((s) => s.length > 0).map((s) => decodeURIComponent(s));
      const vsMatch = /^([^.]+)\.visualstudio\.com$/i.exec(url.hostname);
      if (vsMatch?.[1]) {
        const hasDefaultCollection = segs[0]?.toLowerCase() === "defaultcollection";
        return {
          protocol,
          host: url.host,
          org: vsMatch[1],
          orgUrl: hasDefaultCollection ? `${origin}/DefaultCollection` : origin
        };
      }
      const org = segs[0] ?? "";
      return {
        protocol,
        host: url.host,
        org,
        orgUrl: org ? `${origin}/${encodeURIComponent(org)}` : origin
      };
    } catch {
      return null;
    }
  }
  const slug = raw.replace(/^\/+|\/+$/g, "");
  return {
    protocol: "https",
    host: "dev.azure.com",
    org: slug,
    orgUrl: `https://dev.azure.com/${encodeURIComponent(slug)}`
  };
}
async function testForgeConnection(kind, targetUrlOrOrg, options) {
  const fetchFn = options?.fetchImpl ?? fetch;
  const settings = options?.settings ?? loadSettings();
  const timeoutMs = options?.timeoutMs ?? 15e3;
  if (kind === "github") {
    let protocol = "https";
    let host = "github.com";
    const rawTarget = targetUrlOrOrg?.trim() || settings.forges.githubEnterpriseHost?.trim() || "github.com";
    if (/^https?:\/\//i.test(rawTarget)) {
      try {
        const url = new URL(rawTarget);
        protocol = url.protocol === "http:" ? "http" : "https";
        host = url.host;
      } catch {
        return {
          ok: false,
          authSource: "none",
          message: `Invalid GitHub host URL: ${rawTarget}`
        };
      }
    } else {
      host = rawTarget.replace(/\/+$/, "");
    }
    const cred2 = await resolveForgeCredential(
      { kind: "github", protocol, host },
      options
    );
    if (!cred2) {
      return {
        ok: false,
        authSource: "none",
        message: `No GitHub credentials found for ${host}. Configure a token or sign in with git.`
      };
    }
    const apiBaseUrl = host.toLowerCase() === "github.com" ? `${protocol}://api.github.com` : `${protocol}://${host}/api/v3`;
    try {
      const response = await fetchFn(`${apiBaseUrl}/user`, {
        method: "GET",
        headers: {
          "user-agent": "FlowLens/1.0",
          accept: "application/vnd.github+json",
          "x-github-api-version": "2022-11-28",
          authorization: cred2.authorizationHeader
        },
        signal: AbortSignal.timeout(timeoutMs)
      });
      const raw = await response.text();
      if (!response.ok) {
        return {
          ok: false,
          authSource: cred2.authSource,
          message: `GitHub authentication failed (HTTP ${response.status}): ${raw.slice(0, 200)}`
        };
      }
      const parsed = JSON.parse(raw);
      const user = parsed.login || parsed.name;
      return {
        ok: true,
        authSource: cred2.authSource,
        ...user ? { user } : {},
        message: user ? `Authenticated to ${host} as ${user}` : `Authenticated to ${host}`
      };
    } catch (error) {
      return {
        ok: false,
        authSource: cred2.authSource,
        message: error instanceof Error ? error.message : String(error)
      };
    }
  }
  const azTarget = resolveAzDoOrgTarget(targetUrlOrOrg, settings);
  if (!azTarget) {
    return {
      ok: false,
      authSource: "none",
      message: "No Azure DevOps organization URL provided or configured in settings."
    };
  }
  const cred = await resolveForgeCredential(
    {
      kind: "azdo",
      protocol: azTarget.protocol,
      host: azTarget.host,
      orgOrOwner: azTarget.org
    },
    options
  );
  if (!cred) {
    return {
      ok: false,
      authSource: "none",
      message: `No Azure DevOps credentials found for ${azTarget.orgUrl}.`
    };
  }
  try {
    const connResponse = await fetchFn(
      `${azTarget.orgUrl}/_apis/connectionData?api-version=7.1-preview`,
      {
        method: "GET",
        headers: {
          "user-agent": "FlowLens/1.0",
          accept: "application/json",
          authorization: cred.authorizationHeader
        },
        signal: AbortSignal.timeout(timeoutMs)
      }
    );
    if (connResponse.status === 404) {
      const projResponse = await fetchFn(
        `${azTarget.orgUrl}/_apis/projects?$top=1&api-version=7.1`,
        {
          method: "GET",
          headers: {
            "user-agent": "FlowLens/1.0",
            accept: "application/json",
            authorization: cred.authorizationHeader
          },
          signal: AbortSignal.timeout(timeoutMs)
        }
      );
      const projRaw = await projResponse.text();
      if (!projResponse.ok) {
        return {
          ok: false,
          authSource: cred.authSource,
          message: `Azure DevOps authentication failed (HTTP ${projResponse.status}): ${projRaw.slice(0, 200)}`
        };
      }
      return {
        ok: true,
        authSource: cred.authSource,
        message: `Authenticated to ${azTarget.orgUrl}`
      };
    }
    const raw = await connResponse.text();
    if (!connResponse.ok) {
      return {
        ok: false,
        authSource: cred.authSource,
        message: `Azure DevOps authentication failed (HTTP ${connResponse.status}): ${raw.slice(0, 200)}`
      };
    }
    const parsed = JSON.parse(raw);
    const user = parsed.authenticatedUser?.customDisplayName || parsed.authenticatedUser?.providerDisplayName;
    return {
      ok: true,
      authSource: cred.authSource,
      ...user ? { user } : {},
      message: user ? `Authenticated to ${azTarget.orgUrl} as ${user}` : `Authenticated to ${azTarget.orgUrl}`
    };
  } catch (error) {
    return {
      ok: false,
      authSource: cred.authSource,
      message: error instanceof Error ? error.message : String(error)
    };
  }
}

// src/core/settings.ts
init_settings_store();
init_agent_bridge();
init_forge();
var DEFAULT_MCP_SNIPPET = JSON.stringify(
  {
    mcpServers: {
      flowlens: {
        command: "npx",
        args: ["-y", "github:dvireich/FlowLens", "mcp"]
      }
    }
  },
  null,
  2
);
function maskPreview(val) {
  if (!val || val.trim().length === 0) return void 0;
  if (val === MASKED_SECRET || val.includes("\u2022\u2022\u2022\u2022")) return "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
  const trimmed = val.trim();
  if (trimmed.length <= 8) return "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
  return `${trimmed.slice(0, 4)}\u2022\u2022\u2022\u2022${trimmed.slice(-4)}`;
}
function mapToProviderKind(raw) {
  if (!raw) return "auto";
  if (raw === "copilot" || raw === "copilot-cli") return "copilot";
  if (raw === "claude" || raw === "claude-cli") return "claude";
  if (raw === "openai") return "openai";
  if (raw === "ollama") return "ollama";
  if (raw === "anthropic") return "anthropic";
  if (raw === "gemini") return "gemini";
  if (raw === "custom" || raw === "custom-cli") return "custom-cli";
  return "auto";
}
function isMaskedValue(val) {
  return typeof val === "string" && (val === MASKED_SECRET || val.includes("\u2022\u2022\u2022\u2022") || val === "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022");
}
function toProviderPartial(input) {
  const aiIn = typeof input.ai === "object" && input.ai !== null ? input.ai : input;
  const forgesIn = typeof input.forges === "object" && input.forges !== null ? input.forges : {};
  const prefsIn = typeof input.preferences === "object" && input.preferences !== null ? input.preferences : {};
  const understandingRaw = aiIn.understandingProvider ?? aiIn.provider;
  const agentRaw = aiIn.agentProvider ?? aiIn.provider;
  const genericApiKey = !isMaskedValue(aiIn.apiKey) ? aiIn.apiKey : void 0;
  const openAiKey = !isMaskedValue(aiIn.openAiApiKey) ? aiIn.openAiApiKey ?? (understandingRaw === "openai" ? genericApiKey : void 0) : MASKED_SECRET;
  const anthropicKey = !isMaskedValue(aiIn.anthropicApiKey) ? aiIn.anthropicApiKey ?? (understandingRaw === "anthropic" ? genericApiKey : void 0) : MASKED_SECRET;
  const geminiKey = !isMaskedValue(aiIn.geminiApiKey) ? aiIn.geminiApiKey ?? (understandingRaw === "gemini" ? genericApiKey : void 0) : MASKED_SECRET;
  const ghToken = !isMaskedValue(forgesIn.githubToken) ? forgesIn.githubToken : MASKED_SECRET;
  const azPat = !isMaskedValue(forgesIn.azdoPat ?? forgesIn.azureDevOpsPat) ? forgesIn.azdoPat ?? forgesIn.azureDevOpsPat : MASKED_SECRET;
  const customCmd = aiIn.customCliTemplate ?? aiIn.customCommand;
  const partial = {
    ai: {
      ...understandingRaw ? { understandingProvider: mapToProviderKind(understandingRaw) } : {},
      ...agentRaw ? { agentProvider: mapToProviderKind(agentRaw) } : {},
      openai: {
        ...typeof aiIn.openAiBaseUrl === "string" ? { baseUrl: aiIn.openAiBaseUrl } : typeof aiIn.baseUrl === "string" ? { baseUrl: aiIn.baseUrl } : {},
        ...typeof aiIn.openAiModel === "string" ? { model: aiIn.openAiModel } : typeof aiIn.model === "string" ? { model: aiIn.model } : {},
        ...openAiKey !== void 0 ? { apiKey: openAiKey } : {}
      },
      ollama: {
        ...typeof aiIn.ollamaBaseUrl === "string" ? { baseUrl: aiIn.ollamaBaseUrl } : {},
        ...typeof aiIn.ollamaModel === "string" ? { model: aiIn.ollamaModel } : {}
      },
      anthropic: {
        ...typeof aiIn.anthropicModel === "string" ? { model: aiIn.anthropicModel } : {},
        ...anthropicKey !== void 0 ? { apiKey: anthropicKey } : {}
      },
      gemini: {
        ...typeof aiIn.geminiModel === "string" ? { model: aiIn.geminiModel } : {},
        ...geminiKey !== void 0 ? { apiKey: geminiKey } : {}
      },
      ...customCmd !== void 0 ? {
        customCli: {
          name: "custom",
          promptCommand: customCmd,
          agentCommand: customCmd
        }
      } : {}
    },
    forges: {
      ...ghToken !== void 0 ? { githubToken: ghToken } : {},
      ...typeof forgesIn.githubHost === "string" ? { githubEnterpriseHost: forgesIn.githubHost } : {},
      ...azPat !== void 0 ? { azureDevOpsPat: azPat } : {},
      ...typeof forgesIn.azdoOrgUrl === "string" ? { azureDevOpsDefaultOrgUrl: forgesIn.azdoOrgUrl } : {},
      ...typeof forgesIn.createPrAsDraft === "boolean" ? { createPrAsDraft: forgesIn.createPrAsDraft } : {},
      ...typeof forgesIn.branchPrefix === "string" ? { branchPrefix: forgesIn.branchPrefix } : {},
      ...typeof forgesIn.enableAzdoMcp === "boolean" ? { enableAzureDevOpsMcp: forgesIn.enableAzdoMcp } : {}
    },
    preferences: {
      ...typeof prefsIn.language === "string" ? { language: prefsIn.language } : {},
      ...typeof prefsIn.theme === "string" ? { theme: prefsIn.theme } : {},
      ...typeof prefsIn.autoRefreshWatcher === "boolean" ? { autoRefreshWatcher: prefsIn.autoRefreshWatcher } : typeof prefsIn.autoRefreshOnSave === "boolean" ? { autoRefreshWatcher: prefsIn.autoRefreshOnSave } : {}
    }
  };
  return partial;
}
function isCopilotExtensionInstalled() {
  const copilotHome = process.env.COPILOT_HOME || path9.join(os6.homedir(), ".copilot");
  const extEntry = path9.join(copilotHome, "extensions", "flowlens", "extension.mjs");
  return fs8.existsSync(extEntry);
}
function isClaudeMcpInstalled() {
  const claudeJson = path9.join(os6.homedir(), ".claude.json");
  if (fs8.existsSync(claudeJson)) {
    try {
      const parsed = JSON.parse(fs8.readFileSync(claudeJson, "utf8"));
      if (parsed.mcpServers && "flowlens" in parsed.mcpServers) {
        return true;
      }
    } catch {
    }
  }
  return false;
}
function toUiSettings(raw, maskSecrets) {
  const activeKey = raw.ai.openai.apiKey || raw.ai.anthropic.apiKey || raw.ai.gemini.apiKey;
  return {
    ai: {
      provider: raw.ai.understandingProvider,
      understandingProvider: raw.ai.understandingProvider === "custom-cli" ? "custom" : raw.ai.understandingProvider,
      agentProvider: raw.ai.agentProvider === "custom-cli" ? "custom" : raw.ai.agentProvider,
      apiKey: maskSecrets ? maskPreview(activeKey) : activeKey,
      openAiApiKey: maskSecrets ? maskPreview(raw.ai.openai.apiKey) : raw.ai.openai.apiKey,
      openAiBaseUrl: raw.ai.openai.baseUrl,
      openAiModel: raw.ai.openai.model,
      ollamaBaseUrl: raw.ai.ollama.baseUrl,
      ollamaModel: raw.ai.ollama.model,
      anthropicApiKey: maskSecrets ? maskPreview(raw.ai.anthropic.apiKey) : raw.ai.anthropic.apiKey,
      anthropicModel: raw.ai.anthropic.model,
      geminiApiKey: maskSecrets ? maskPreview(raw.ai.gemini.apiKey) : raw.ai.gemini.apiKey,
      geminiModel: raw.ai.gemini.model,
      customCliTemplate: raw.ai.customCli.promptCommand
    },
    forges: {
      githubToken: maskSecrets ? maskPreview(raw.forges.githubToken) : raw.forges.githubToken,
      githubHost: raw.forges.githubEnterpriseHost || "github.com",
      azdoPat: maskSecrets ? maskPreview(raw.forges.azureDevOpsPat) : raw.forges.azureDevOpsPat,
      azdoOrgUrl: raw.forges.azureDevOpsDefaultOrgUrl || "",
      createPrAsDraft: raw.forges.createPrAsDraft,
      branchPrefix: raw.forges.branchPrefix,
      enableAzdoMcp: raw.forges.enableAzureDevOpsMcp
    },
    integrations: {
      copilotExtensionInstalled: isCopilotExtensionInstalled(),
      claudeMcpInstalled: isClaudeMcpInstalled(),
      mcpConfigSnippet: DEFAULT_MCP_SNIPPET
    },
    preferences: {
      language: raw.preferences.language,
      theme: raw.preferences.theme,
      autoRefreshWatcher: raw.preferences.autoRefreshWatcher,
      defaultView: "flow",
      autoRefreshOnSave: raw.preferences.autoRefreshWatcher,
      showImprovements: true
    }
  };
}
function updateSettings(patch) {
  const providerPartial = toProviderPartial(patch);
  const next = saveSettings(providerPartial);
  saveStoredTokens({
    githubToken: next.forges.githubToken,
    azdoToken: next.forges.azureDevOpsPat
  });
  invalidateCapabilitiesCache();
  if (next.forges.enableAzureDevOpsMcp) {
    process.env.FLOWLENS_ENABLE_AZDO_MCP = "1";
  }
  return toUiSettings(next, false);
}
async function buildSettingsResponse(cwd) {
  const raw = loadSettings();
  const forge = await detectRepoForge(cwd);
  const envCaps = await detectEnvironmentCapabilities(cwd, forge);
  const activeKey = raw.ai.openai.apiKey || raw.ai.anthropic.apiKey || raw.ai.gemini.apiKey;
  return {
    settings: toUiSettings(raw, true),
    maskedSecrets: {
      hasAiApiKey: Boolean(activeKey),
      aiApiKeyPreview: maskPreview(activeKey),
      hasGithubToken: Boolean(raw.forges.githubToken),
      githubTokenPreview: maskPreview(raw.forges.githubToken),
      hasAzdoPat: Boolean(raw.forges.azureDevOpsPat),
      azdoPatPreview: maskPreview(raw.forges.azureDevOpsPat)
    },
    capabilities: {
      platform: envCaps.platform,
      gitAvailable: envCaps.gitAvailable,
      copilotCli: envCaps.agents.copilotCli,
      claudeCli: envCaps.agents.claudeCli,
      codexCli: envCaps.agents.codexCli,
      gitCredential: envCaps.forges.githubAuth === "git-credential" || envCaps.forges.azdoAuth === "git-credential",
      githubAuthSource: envCaps.forges.githubAuth,
      azdoAuthSource: envCaps.forges.azdoAuth,
      azdoMcpAvailable: envCaps.forges.azdoMcpAvailable,
      copilotExtensionInstalled: isCopilotExtensionInstalled(),
      claudeMcpInstalled: isClaudeMcpInstalled(),
      preferredProvider: raw.ai.understandingProvider !== "auto" ? raw.ai.understandingProvider : envCaps.agents.preferredProvider
    }
  };
}
async function testAiProviderConnection(_cwd, override) {
  const partial = override ? toProviderPartial(override) : void 0;
  const result = await testAiConnection(partial);
  return {
    ok: result.ok,
    provider: result.provider,
    latencyMs: result.latencyMs,
    message: result.message
  };
}
async function testForgeProviderConnection(_cwd, targetProvider = "github", override) {
  const base = loadSettings();
  const effective = override ? mergeSettings(base, toProviderPartial({ forges: override })) : base;
  const targetHostOrOrg = targetProvider === "github" ? effective.forges.githubEnterpriseHost || "github.com" : effective.forges.azureDevOpsDefaultOrgUrl || "https://dev.azure.com";
  const res = await testForgeConnection(targetProvider, targetHostOrOrg, {
    settings: effective
  });
  return {
    ok: res.ok,
    provider: targetProvider,
    message: res.message
  };
}

// src/server/integrations.ts
import fs9 from "node:fs";
import os7 from "node:os";
import path10 from "node:path";
import { fileURLToPath } from "node:url";
function findPackageRoot() {
  let dir = path10.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i++) {
    if (fs9.existsSync(path10.join(dir, "package.json"))) {
      return dir;
    }
    const parent = path10.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}
function installCopilotExtension(customDestRoot) {
  const pkgRoot = findPackageRoot();
  const srcExtDir = path10.join(pkgRoot, ".github", "extensions", "flowlens");
  const srcExtFile = path10.join(srcExtDir, "extension.mjs");
  if (!fs9.existsSync(srcExtFile)) {
    throw new Error(
      `Built Copilot extension not found at ${srcExtFile}. Run 'npm run build' first.`
    );
  }
  const copilotHome = customDestRoot || process.env.COPILOT_HOME || path10.join(os7.homedir(), ".copilot");
  const destExtDir = path10.join(copilotHome, "extensions", "flowlens");
  if (path10.resolve(srcExtDir) !== path10.resolve(destExtDir)) {
    fs9.mkdirSync(path10.dirname(destExtDir), { recursive: true });
    fs9.rmSync(destExtDir, { recursive: true, force: true });
    fs9.cpSync(srcExtDir, destExtDir, { recursive: true });
  }
  const countFiles = (d) => {
    let count = 0;
    for (const ent of fs9.readdirSync(d, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        count += countFiles(path10.join(d, ent.name));
      } else {
        count += 1;
      }
    }
    return count;
  };
  return {
    installedPath: destExtDir,
    filesCopied: countFiles(destExtDir)
  };
}
function installClaudeMcpConfig(customClaudeJsonPath) {
  const pkgRoot = findPackageRoot();
  const cliPath = path10.join(pkgRoot, "dist", "cli.mjs");
  const configPath = customClaudeJsonPath || path10.join(os7.homedir(), ".claude.json");
  let existing = {};
  if (fs9.existsSync(configPath)) {
    try {
      existing = JSON.parse(fs9.readFileSync(configPath, "utf8"));
    } catch {
      existing = {};
    }
  }
  const mcpServers = existing.mcpServers ?? {};
  mcpServers.flowlens = fs9.existsSync(cliPath) ? {
    command: process.execPath,
    args: [cliPath, "mcp"]
  } : {
    command: "npx",
    args: ["-y", "github:dvireich/FlowLens", "mcp"]
  };
  existing.mcpServers = mcpServers;
  fs9.mkdirSync(path10.dirname(configPath), { recursive: true });
  fs9.writeFileSync(configPath, JSON.stringify(existing, null, 2), "utf8");
  return { configPath };
}
function installIntegrations(target) {
  const messages = [];
  const paths = [];
  if (target === "copilot" || target === "both") {
    const res = installCopilotExtension();
    messages.push(
      `Installed FlowLens Copilot Canvas Extension to ${res.installedPath} (${res.filesCopied} files).`
    );
    paths.push(res.installedPath);
  }
  if (target === "claude" || target === "both") {
    const res = installClaudeMcpConfig();
    messages.push(`Registered FlowLens MCP server in ${res.configPath}.`);
    paths.push(res.configPath);
  }
  return {
    ok: true,
    details: messages.join(" "),
    paths
  };
}

// src/server/http-server.ts
var MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};
function resolveDefaultStaticDir() {
  const here = path11.dirname(fileURLToPath2(import.meta.url));
  const candidates = [
    path11.join(here, "public"),
    path11.join(here, "..", "dist", "public"),
    path11.join(here, "..", "..", "dist", "public"),
    path11.join(process.cwd(), "dist", "public")
  ];
  for (const dir of candidates) {
    if (fs10.existsSync(path11.join(dir, "index.html"))) {
      return dir;
    }
  }
  return void 0;
}
function readJsonBody(req) {
  return new Promise((resolve2, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > 5 * 1024 * 1024) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim();
        resolve2(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}
function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(body);
}
function fallbackHtml(repoName) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FlowLens \u2014 ${repoName}</title>
  <style>
    :root { --status-bar-color: var(--background-color-default, #0f172a); }
    body { margin: 0; padding: 2rem; font-family: var(--font-sans, system-ui, sans-serif); background: var(--background-color-default, #0f172a); color: var(--text-color-default, #f8fafc); }
  </style>
</head>
<body>
  <h1>FlowLens</h1>
  <p>API active for <strong>${repoName}</strong>. Build static UI via <code>npm run build</code>.</p>
</body>
</html>`;
}
async function startFlowLensServer(options = {}) {
  const host = options.host ?? "127.0.0.1";
  const requestedPort = options.port ?? 0;
  const engine = new FlowLensEngine(options);
  await engine.initialize();
  const sseClients = /* @__PURE__ */ new Set();
  const broadcastSse = (eventName, data) => {
    const frame = `event: ${eventName}
data: ${JSON.stringify(data)}

`;
    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        sseClients.delete(client);
      }
    }
  };
  engine.on("snapshot", (snap) => {
    broadcastSse("snapshot", snap);
  });
  engine.on("agent-progress", (run) => {
    broadcastSse("agent_run", run);
  });
  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type"
        });
        res.end();
        return;
      }
      const reqUrl = new URL(req.url ?? "/", `http://${host}`);
      const pathname = reqUrl.pathname;
      if (req.method === "GET" && pathname === "/api/events") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": "*"
        });
        const currentSnap = await engine.getSnapshot();
        res.write(`event: status
data: ${JSON.stringify({ connected: true })}

`);
        res.write(`event: snapshot
data: ${JSON.stringify(currentSnap)}

`);
        sseClients.add(res);
        req.on("close", () => {
          sseClients.delete(res);
        });
        return;
      }
      if (req.method === "GET" && pathname === "/api/health") {
        const snap = await engine.getSnapshot();
        sendJson(res, 200, {
          ok: true,
          repoName: snap.target.repoName,
          target: snap.target.displayLabel
        });
        return;
      }
      if (req.method === "GET" && pathname === "/api/snapshot") {
        const snap = await engine.getSnapshot();
        sendJson(res, 200, snap);
        return;
      }
      if (req.method === "POST" && pathname === "/api/target") {
        const body = await readJsonBody(req);
        const snap = await engine.loadTarget({
          input: body.target ?? body.input ?? "",
          base: body.baseRef ?? body.base,
          branch: body.branch,
          pr: body.pr,
          kind: body.kind
        });
        sendJson(res, 200, snap);
        return;
      }
      if (req.method === "POST" && pathname === "/api/refresh") {
        const snap = await engine.refresh();
        sendJson(res, 200, snap);
        return;
      }
      if (req.method === "POST" && pathname === "/api/ask") {
        const body = await readJsonBody(req);
        if (!body.question?.trim()) {
          sendJson(res, 400, { error: "Question is required." });
          return;
        }
        const answer = await engine.askQuestion(body);
        sendJson(res, 200, answer);
        return;
      }
      if (req.method === "GET" && pathname === "/api/changes") {
        sendJson(res, 200, engine.getPendingFeedback());
        return;
      }
      if (req.method === "POST" && pathname === "/api/changes") {
        const body = await readJsonBody(req);
        if (!body.instruction?.trim() || !body.targetId) {
          sendJson(res, 400, { error: "targetId and instruction are required." });
          return;
        }
        const added = engine.addPinnedChange(body);
        const snap = await engine.getSnapshot();
        sendJson(res, 200, { item: added, pinnedChanges: snap.pinnedChanges });
        return;
      }
      if (req.method === "DELETE" && pathname.startsWith("/api/changes/")) {
        const id = decodeURIComponent(pathname.slice("/api/changes/".length));
        engine.removePinnedChange(id);
        const snap = await engine.getSnapshot();
        sendJson(res, 200, { pinnedChanges: snap.pinnedChanges });
        return;
      }
      if (req.method === "DELETE" && pathname === "/api/changes") {
        engine.clearPinnedChanges();
        sendJson(res, 200, { pinnedChanges: [] });
        return;
      }
      if (req.method === "POST" && (pathname === "/api/apply" || pathname === "/api/apply-changes")) {
        const body = await readJsonBody(req);
        const run = await engine.applyChanges({
          ...body,
          mode: body.mode ?? "pr"
        });
        const snap = await engine.getSnapshot();
        sendJson(res, run.status === "failed" ? 422 : 200, {
          run,
          snapshot: snap
        });
        return;
      }
      if (req.method === "GET" && pathname === "/api/settings") {
        const snap = await engine.getSnapshot();
        const resp = await buildSettingsResponse(snap.target.repoPath);
        sendJson(res, 200, resp);
        return;
      }
      if (req.method === "PUT" && pathname === "/api/settings") {
        const patch = await readJsonBody(req);
        updateSettings(patch);
        const snap = await engine.refresh();
        const resp = await buildSettingsResponse(snap.target.repoPath);
        sendJson(res, 200, resp);
        return;
      }
      if (req.method === "POST" && pathname === "/api/settings/test-ai") {
        const body = await readJsonBody(req);
        const snap = await engine.getSnapshot();
        const result = await testAiProviderConnection(snap.target.repoPath, body);
        sendJson(res, 200, result);
        return;
      }
      if (req.method === "POST" && pathname === "/api/settings/test-forge") {
        const body = await readJsonBody(req);
        const snap = await engine.getSnapshot();
        const requested = body.provider ?? body.forge;
        const targetProvider = requested === "azdo" ? "azdo" : requested === "github" ? "github" : snap.target.forge.provider === "azdo" ? "azdo" : "github";
        const forgesOverride = typeof body.forges === "object" && body.forges !== null ? body.forges : body;
        const result = await testForgeProviderConnection(
          snap.target.repoPath,
          targetProvider,
          forgesOverride
        );
        sendJson(res, 200, result);
        return;
      }
      if (req.method === "POST" && pathname === "/api/integrations/install") {
        const body = await readJsonBody(req);
        const rawTarget = body.target ?? body.integration ?? "both";
        const mappedTarget = rawTarget === "mcp" ? "claude" : rawTarget;
        const result = installIntegrations(mappedTarget);
        sendJson(res, 200, {
          ok: result.ok,
          target: rawTarget,
          installedPath: result.paths[0],
          details: result.details,
          message: result.details
        });
        return;
      }
      const staticDir = options.staticDir ?? resolveDefaultStaticDir();
      if (staticDir) {
        const relReq = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
        const resolvedAsset = path11.resolve(staticDir, relReq);
        if (resolvedAsset.startsWith(path11.resolve(staticDir)) && fs10.existsSync(resolvedAsset) && fs10.statSync(resolvedAsset).isFile()) {
          const ext = path11.extname(resolvedAsset).toLowerCase();
          res.writeHead(200, {
            "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream",
            "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
          });
          fs10.createReadStream(resolvedAsset).pipe(res);
          return;
        }
        if (!pathname.startsWith("/api/")) {
          const indexFile = path11.join(staticDir, "index.html");
          if (fs10.existsSync(indexFile)) {
            res.writeHead(200, {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-cache"
            });
            fs10.createReadStream(indexFile).pipe(res);
            return;
          }
        }
      }
      if (!pathname.startsWith("/api/")) {
        const snap = await engine.getSnapshot();
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(fallbackHtml(snap.target.repoName));
        return;
      }
      sendJson(res, 404, { error: `Unknown endpoint: ${req.method} ${pathname}` });
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : String(err)
      });
    }
  });
  await new Promise((resolve2, reject) => {
    server.once("error", reject);
    server.listen(requestedPort, host, () => resolve2());
  });
  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : requestedPort;
  const url = `http://${host}:${actualPort}/`;
  return {
    engine,
    server,
    port: actualPort,
    url,
    close: async () => {
      for (const client of sseClients) {
        try {
          client.end();
        } catch {
        }
      }
      sseClients.clear();
      engine.dispose();
      await new Promise((resolve2) => server.close(() => resolve2()));
    }
  };
}

// src/mcp/mcp-server.ts
var MCP_TOOLS = [
  {
    name: "flowlens_open",
    description: "Start or update the interactive FlowLens visual server for a repository path, branch, branch comparison, GitHub PR URL, or Azure DevOps PR URL, returning the live loopback URL and Main System Flow summary.",
    inputSchema: {
      type: "object",
      properties: {
        target: {
          type: "string",
          description: "Optional repo path, #123, owner/repo#123, GitHub PR/branch/compare URL, or Azure DevOps PR/repo URL."
        },
        baseRef: {
          type: "string",
          description: "Optional base branch/ref when comparing a branch."
        }
      }
    }
  },
  {
    name: "flowlens_summary",
    description: "Analyze a repository, branch, or Pull Request (GitHub or Azure DevOps) and return its Main System Flow stages, architectural diff blast radius (+added / ~modified / -removed), and Violet Improvement Recommendations.",
    inputSchema: {
      type: "object",
      properties: {
        target: {
          type: "string",
          description: "Optional repo path, #123, GitHub PR/branch/compare URL, or Azure DevOps PR URL."
        },
        baseRef: {
          type: "string",
          description: "Optional base branch/ref."
        }
      }
    }
  },
  {
    name: "flowlens_pending_feedback",
    description: "Retrieve user-pinned change instructions and Improvement Hotspot recommendations from the active FlowLens visual graph so the coding agent can implement them.",
    inputSchema: {
      type: "object",
      properties: {
        clearAfterRead: {
          type: "boolean",
          description: "If true, clears the pinned queue after reading."
        }
      }
    }
  },
  {
    name: "flowlens_ask",
    description: "Ask a grounded deep architectural question about a specific stage, class/module node, method, dependency arrow, or improvement hotspot in FlowLens.",
    inputSchema: {
      type: "object",
      properties: {
        elementType: {
          type: "string",
          enum: ["stage", "node", "edge", "method", "improvement"]
        },
        elementId: {
          type: "string",
          description: "ID of the graph element to inspect."
        },
        question: {
          type: "string",
          description: "Question to answer using exact source, callers/callees, and diff context."
        }
      },
      required: ["elementType", "elementId", "question"]
    }
  },
  {
    name: "flowlens_refresh",
    description: "Refresh the live FlowLens architectural graph and broadcast the updated diff over SSE to all connected browser/Canvas viewers.",
    inputSchema: {
      type: "object",
      properties: {}
    }
  }
];
function formatSnapshotSummaryMarkdown(snap, url) {
  const lines = [
    `# FlowLens: ${snap.target.displayLabel}`,
    url ? `Live Interactive Graph: ${url}` : "",
    `Forge: ${snap.target.forge.provider.toUpperCase()} (${snap.target.forge.fullName})`,
    `Stats: ${snap.stats.totalNodes} components, ${snap.stats.totalEdges} edges | Diff: +${snap.stats.addedNodes} added, ~${snap.stats.modifiedNodes} modified, -${snap.stats.removedNodes} removed | \u2728 ${snap.stats.improvementsCount} improvements`,
    "",
    "## Main System Flow",
    snap.mainFlow.narrative,
    ...snap.mainFlow.stages.map(
      (s) => `${s.order}. **${s.title}** (${s.layer}) \u2014 ${s.description} [diff: +${s.diffCounts.added}/~${s.diffCounts.modified}/-${s.diffCounts.removed}, \u2728 ${s.improvementIds.length}]`
    )
  ];
  if (snap.improvements.length > 0) {
    lines.push("", "## \u2728 Violet Improvement Recommendations");
    for (const imp of snap.improvements) {
      lines.push(
        `- **[${imp.severity.toUpperCase()}] ${imp.title}** (\`${imp.id}\`)
  - What to change: ${imp.whatToChange}
  - Why it matters: ${imp.whyItMatters}`
      );
    }
  }
  return lines.filter(Boolean).join("\n");
}
async function runMcpStdioServer(initialCwd = process.cwd()) {
  let activeServer = null;
  let framingMode = null;
  const ensureServer = async (target, baseRef) => {
    if (!activeServer) {
      activeServer = await startFlowLensServer({
        initialTarget: {
          cwd: initialCwd,
          input: target,
          base: baseRef
        }
      });
    } else if (target !== void 0 || baseRef !== void 0) {
      await activeServer.engine.loadTarget({
        cwd: initialCwd,
        input: target ?? "",
        base: baseRef
      });
    }
    return activeServer;
  };
  const writeResponse = (msg) => {
    const json = JSON.stringify(msg);
    if (framingMode === "content-length") {
      const byteLen = Buffer.byteLength(json, "utf8");
      process.stdout.write(`Content-Length: ${byteLen}\r
\r
${json}`);
    } else {
      process.stdout.write(`${json}
`);
    }
  };
  const handleRequest = async (req) => {
    if (req.id === void 0 || req.id === null) {
      return;
    }
    try {
      if (req.method === "initialize") {
        const clientVersion = req.params?.protocolVersion ?? "2024-11-05";
        writeResponse({
          jsonrpc: "2.0",
          id: req.id,
          result: {
            protocolVersion: clientVersion,
            capabilities: {
              tools: {}
            },
            serverInfo: {
              name: "flowlens",
              version: "1.0.0"
            }
          }
        });
        return;
      }
      if (req.method === "ping") {
        writeResponse({ jsonrpc: "2.0", id: req.id, result: {} });
        return;
      }
      if (req.method === "tools/list") {
        writeResponse({
          jsonrpc: "2.0",
          id: req.id,
          result: { tools: MCP_TOOLS }
        });
        return;
      }
      if (req.method === "tools/call") {
        const toolName = String(req.params?.name ?? "");
        const args = req.params?.arguments ?? {};
        if (toolName === "flowlens_open") {
          const srv = await ensureServer(
            args.target,
            args.baseRef
          );
          const snap = await srv.engine.getSnapshot();
          writeResponse({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              content: [
                {
                  type: "text",
                  text: formatSnapshotSummaryMarkdown(snap, srv.url)
                }
              ]
            }
          });
          return;
        }
        if (toolName === "flowlens_summary") {
          const srv = await ensureServer(
            args.target,
            args.baseRef
          );
          const snap = await srv.engine.getSnapshot();
          writeResponse({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              content: [
                {
                  type: "text",
                  text: formatSnapshotSummaryMarkdown(snap, srv.url)
                }
              ]
            }
          });
          return;
        }
        if (toolName === "flowlens_pending_feedback") {
          const srv = await ensureServer();
          const feedback = srv.engine.getPendingFeedback();
          if (args.clearAfterRead === true) {
            srv.engine.clearPinnedChanges();
          }
          writeResponse({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(feedback, null, 2)
                }
              ]
            }
          });
          return;
        }
        if (toolName === "flowlens_ask") {
          const srv = await ensureServer();
          const answer = await srv.engine.askQuestion({
            elementType: args.elementType,
            elementId: String(args.elementId ?? ""),
            question: String(args.question ?? "")
          });
          writeResponse({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              content: [
                {
                  type: "text",
                  text: answer.answer
                }
              ]
            }
          });
          return;
        }
        if (toolName === "flowlens_refresh") {
          const srv = await ensureServer();
          const snap = await srv.engine.refresh();
          writeResponse({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              content: [
                {
                  type: "text",
                  text: formatSnapshotSummaryMarkdown(snap, srv.url)
                }
              ]
            }
          });
          return;
        }
        writeResponse({
          jsonrpc: "2.0",
          id: req.id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` }
        });
        return;
      }
      writeResponse({
        jsonrpc: "2.0",
        id: req.id,
        error: { code: -32601, message: `Method not found: ${req.method}` }
      });
    } catch (err) {
      writeResponse({
        jsonrpc: "2.0",
        id: req.id,
        error: {
          code: -32e3,
          message: err instanceof Error ? err.message : String(err)
        }
      });
    }
  };
  let buffer = Buffer.alloc(0);
  const drainBuffer = () => {
    while (buffer.length > 0) {
      const preview = buffer.subarray(0, Math.min(buffer.length, 64)).toString("utf8");
      if (preview.startsWith("Content-Length:")) {
        framingMode = framingMode ?? "content-length";
        const headerEnd = buffer.indexOf("\r\n\r\n");
        if (headerEnd === -1) return;
        const headerStr = buffer.subarray(0, headerEnd).toString("utf8");
        const m = headerStr.match(/Content-Length:\s*(\d+)/i);
        if (!m) {
          buffer = buffer.subarray(headerEnd + 4);
          continue;
        }
        const bodyLen = Number.parseInt(m[1], 10);
        const totalNeeded = headerEnd + 4 + bodyLen;
        if (buffer.length < totalNeeded) return;
        const jsonBody = buffer.subarray(headerEnd + 4, totalNeeded).toString("utf8");
        buffer = buffer.subarray(totalNeeded);
        try {
          void handleRequest(JSON.parse(jsonBody));
        } catch {
        }
      } else {
        const nlIdx = buffer.indexOf("\n");
        if (nlIdx === -1) return;
        const line = buffer.subarray(0, nlIdx).toString("utf8").trim();
        buffer = buffer.subarray(nlIdx + 1);
        if (!line) continue;
        framingMode = framingMode ?? "line";
        try {
          void handleRequest(JSON.parse(line));
        } catch {
        }
      }
    }
  };
  process.stdin.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    drainBuffer();
  });
  const shutdown = async () => {
    if (activeServer) {
      await activeServer.close();
      activeServer = null;
    }
    process.exit(0);
  };
  process.stdin.on("end", () => {
    void shutdown();
  });
  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}

// src/cli.ts
function openBrowserCrossPlatform(url) {
  if (process.env.FLOWLENS_NO_OPEN === "1" || process.env.CI) {
    return;
  }
  try {
    if (process.platform === "win32") {
      execFile2("cmd", ["/c", "start", "", url], { windowsHide: true });
    } else if (process.platform === "darwin") {
      execFile2("open", [url]);
    } else {
      execFile2("xdg-open", [url]);
    }
  } catch {
  }
}
function printHelp() {
  process.stdout.write(`
FlowLens \u2014 Interactive System Flow, Visual Architecture Diff & Agent Control Plane

Usage:
  flowlens [target] [options]
  flowlens mcp [repo-path]
  flowlens install [--copilot | --claude | --both]
  flowlens summary [target]

Targets:
  .                                                    Current repository (Working Tree vs HEAD)
  /path/to/repo                                        Any local Git repository
  #123  or  owner/repo#123                             Pull Request by number
  https://github.com/owner/repo/pull/123               GitHub Pull Request URL
  https://github.com/owner/repo/tree/feature-branch    GitHub Branch URL
  https://github.com/owner/repo/compare/main...feat    GitHub Branch Comparison URL
  https://dev.azure.com/org/proj/_git/repo/pullrequest/42          Azure DevOps PR URL
  https://org.visualstudio.com/DefaultCollection/proj/_git/repo    Classic Azure DevOps URL

Options:
  --branch <name>       Inspect a branch without checking it out
  --base <ref>          Compare against a specific base ref (default: main/master)
  --pr <number>         Inspect a Pull Request by number
  --port <port>         Port to bind on 127.0.0.1 (default: 4477, or 0 for ephemeral)
  --no-open             Do not open browser automatically
  -h, --help            Show help
`);
}
async function main() {
  const args = process.argv.slice(2);
  if (args.includes("-h") || args.includes("--help")) {
    printHelp();
    return;
  }
  const subcmd = args[0];
  if (subcmd === "mcp") {
    const cwd = args[1] ?? process.cwd();
    await runMcpStdioServer(cwd);
    return;
  }
  if (subcmd === "install") {
    const onlyCopilot = args.includes("--copilot");
    const onlyClaude = args.includes("--claude");
    const target = onlyCopilot ? "copilot" : onlyClaude ? "claude" : "both";
    const res = installIntegrations(target);
    process.stdout.write(`\u2713 ${res.details}
`);
    return;
  }
  const isSummaryOnly = subcmd === "summary";
  const effectiveArgs = isSummaryOnly ? args.slice(1) : args;
  let targetInput;
  let branch;
  let base;
  let pr;
  let port = Number.parseInt(process.env.FLOWLENS_PORT ?? "4477", 10);
  let noOpen = false;
  for (let i = 0; i < effectiveArgs.length; i++) {
    const arg = effectiveArgs[i];
    if (arg === "--branch" && effectiveArgs[i + 1]) {
      branch = effectiveArgs[++i];
    } else if (arg === "--base" && effectiveArgs[i + 1]) {
      base = effectiveArgs[++i];
    } else if (arg === "--pr" && effectiveArgs[i + 1]) {
      pr = effectiveArgs[++i];
    } else if (arg === "--port" && effectiveArgs[i + 1]) {
      port = Number.parseInt(effectiveArgs[++i], 10);
    } else if (arg === "--no-open") {
      noOpen = true;
    } else if (!arg.startsWith("-") && !targetInput) {
      targetInput = arg;
    }
  }
  const kind = pr ? "pr" : branch && base ? "compare" : branch ? "branch" : void 0;
  if (isSummaryOnly) {
    const { FlowLensEngine: FlowLensEngine2 } = await Promise.resolve().then(() => (init_engine(), engine_exports));
    const engine = new FlowLensEngine2({
      watch: false,
      initialTarget: {
        cwd: process.cwd(),
        input: targetInput,
        branch,
        base,
        pr,
        kind
      }
    });
    const snap2 = await engine.initialize();
    process.stdout.write(
      JSON.stringify(
        {
          target: snap2.target.displayLabel,
          forge: snap2.target.forge,
          stats: snap2.stats,
          mainFlow: snap2.mainFlow,
          improvements: snap2.improvements
        },
        null,
        2
      ) + "\n"
    );
    engine.dispose();
    return;
  }
  let running;
  try {
    running = await startFlowLensServer({
      port,
      initialTarget: {
        cwd: process.cwd(),
        input: targetInput,
        branch,
        base,
        pr,
        kind
      }
    });
  } catch {
    running = await startFlowLensServer({
      port: 0,
      initialTarget: {
        cwd: process.cwd(),
        input: targetInput,
        branch,
        base,
        pr,
        kind
      }
    });
  }
  const snap = await running.engine.getSnapshot();
  process.stdout.write(
    `
\u2728 FlowLens running at ${running.url}
   Target: ${snap.target.displayLabel}
   Graph:  ${snap.mainFlow.stages.length} flow stages \xB7 ${snap.stats.totalNodes} components \xB7 \u2728 ${snap.stats.improvementsCount} improvements
   Press Ctrl+C to stop.

`
  );
  if (!noOpen) {
    openBrowserCrossPlatform(running.url);
  }
  const shutdown = async () => {
    await running.close();
    process.exit(0);
  };
  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}
main().catch((err) => {
  process.stderr.write(
    `FlowLens error: ${err instanceof Error ? err.message : String(err)}
`
  );
  process.exit(1);
});

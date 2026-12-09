import { spawn, type ChildProcess } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  AGENT_CLI_KINDS,
  AGENT_CLI_SPECS,
  buildAgentCliInvocation,
  isAgentCliInstalled,
  isAgentCliKind,
  type AgentCliKind,
  type AgentCliMode,
} from "./agent-clis.js";
import {
  loadSettings,
  mergeSettings,
  resolveExecutableInPath,
} from "./settings-store.js";
import type {
  AiConnectionTestResult,
  AiProviderKind,
  CompletePromptOptions,
  CompletePromptResult,
  DeepPartial,
  ExecuteCodeChangesParams,
  ExecuteCodeChangesResult,
  MoleCodeSettings,
  StructuredEditPlan,
  StructuredFileEdit,
} from "./types.js";

const DEFAULT_PROMPT_TIMEOUT_MS = 120_000;
const DEFAULT_AGENT_TIMEOUT_MS = 600_000;
/** Copilot CLI alone takes ~20s to cold-start, so a shorter probe reports a working provider as failed. */
const CONNECTION_TEST_TIMEOUT_MS = 60_000;
const MAX_WORKTREE_CONTEXT_BYTES = 120_000;
const MAX_SINGLE_FILE_BYTES = 32_000;

const IGNORED_WORKTREE_DIRS = new Set([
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
  ".molecode",
]);

const BINARY_EXTENSIONS = new Set([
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
  ".db",
]);

export function tokenizeCommandTemplate(command: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let inQuotes: "'" | '"' | null = null;
  let tokenStarted = false;

  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i]!;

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

function escapeWinCmdArgument(arg: string): string {
  const cleanArg = arg.replace(/\0/g, "");
  let escaped = cleanArg.replace(/(\\*)"/g, '$1$1\\"');
  escaped = escaped.replace(/(\\*)$/, "$1$1");
  escaped = `"${escaped}"`;
  return escaped.replace(/[()%!^"<>&|]/g, "^$&");
}

interface SubprocessOptions {
  cwd?: string;
  stdinText?: string;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
  onLine?: (line: string) => void;
  /** Kills the process and rejects at once. */
  signal?: AbortSignal;
}

const IS_WINDOWS = process.platform === "win32";
const KILL_GRACE_MS = 2_000;
/**
 * The process groups of CLIs that may still be running (macOS and Linux): those working, and those
 * told to stop until they are killed for good. Whatever is left when the server exits is killed.
 * A group found already gone is forgotten at once, so its id, once reused, is never signalled.
 */
export class ProcessGroups {
  private readonly live = new Set<number>();
  private readonly stopping = new Set<number>();

  constructor(
    private readonly kill: (pid: number, signal: NodeJS.Signals) => void = (pid, signal) => process.kill(pid, signal),
    private readonly later: (run: () => void, ms: number) => void = (run, ms) => setTimeout(run, ms).unref(),
    private readonly report: (message: string) => void = (message) => process.stderr.write(`[molecode:ai] ${message}\n`)
  ) {}

  track(group: number): void {
    this.live.add(group);
  }

  /** The CLI exited by itself: forget its group, unless it is being stopped (its helpers may live on). */
  exited(group: number): void {
    if (!this.stopping.has(group)) this.live.delete(group);
  }

  /**
   * SIGTERM to the whole group, then SIGKILL a moment later. Says whether the group got it, was
   * already gone, or refused it (it stays tracked, so SIGKILL is still tried).
   */
  stop(group: number): "sent" | "gone" | "refused" {
    this.stopping.add(group);
    const sent = this.signal(group, "SIGTERM");
    if (sent === "gone") return sent;
    this.later(() => {
      // Still refused: kept, so exiting tries once more.
      if (this.signal(group, "SIGKILL") !== "refused") this.forget(group);
    }, KILL_GRACE_MS);
    return sent;
  }

  killAll(): void {
    for (const group of [...this.live]) this.signal(group, "SIGKILL");
  }

  has(group: number): boolean {
    return this.live.has(group) || this.stopping.has(group);
  }

  /**
   * Only a group that no longer exists (ESRCH) is forgotten at once, so its id is never signalled
   * again once reused. Any other refusal is reported and the group kept, so SIGKILL still follows.
   */
  private signal(group: number, signal: NodeJS.Signals): "sent" | "gone" | "refused" {
    try {
      this.kill(-group, signal);
      return "sent";
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ESRCH") {
        this.forget(group);
        return "gone";
      }
      this.report(`could not send ${signal} to process group ${group}: ${code ?? (err as Error).message}`);
      return "refused";
    }
  }

  private forget(group: number): void {
    this.live.delete(group);
    this.stopping.delete(group);
  }
}

const processGroups = new ProcessGroups();
let processGroupsHooked = false;

function trackProcessGroup(child: ChildProcess): void {
  if (IS_WINDOWS || child.pid === undefined) return;
  processGroups.track(child.pid);
  if (!processGroupsHooked) {
    processGroupsHooked = true;
    process.on("exit", () => processGroups.killAll());
  }
}

/**
 * Ends a CLI and everything it started, so Stop and time limits never leave a model running. On
 * Windows an npm-installed CLI is a `.cmd` shim run by cmd.exe, and killing cmd.exe leaves the CLI
 * running, so the whole tree is ended; elsewhere the CLI runs in its own process group, which is
 * ended as one (a CLI's own tools and helpers included).
 */
function killProcessTree(child: ChildProcess): void {
  if (child.pid === undefined) {
    child.kill();
    return;
  }
  if (IS_WINDOWS) {
    const killer = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    killer.on("error", () => child.kill());
    return;
  }
  // The group gone or refusing the signal: the CLI itself is still told to stop.
  if (processGroups.stop(child.pid) !== "sent") child.kill();
}
/** A request's own time limit, joined with the caller's Stop when there is one (Node 20.0 has no `AbortSignal.any`). */
function withStop(timeout: AbortSignal, stop?: AbortSignal): AbortSignal {
  if (!stop) return timeout;
  const joined = new AbortController();
  for (const signal of [timeout, stop]) {
    if (signal.aborted) {
      joined.abort(signal.reason);
      break;
    }
    signal.addEventListener("abort", () => joined.abort(signal.reason), { once: true });
  }
  return joined.signal;
}

interface SubprocessResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export async function runSafeSubprocess(
  executable: string,
  args: string[],
  options?: SubprocessOptions
): Promise<SubprocessResult> {
  const env = { ...process.env, ...options?.env };
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;

  const isBareName = !executable.includes("/") && !executable.includes("\\");
  const resolvedExecutable = isBareName
    ? (resolveExecutableInPath(executable, { env }) ?? executable)
    : executable;

  let spawnFile = resolvedExecutable;
  let spawnArgs = args;
  let windowsVerbatimArguments = false;

  if (
    process.platform === "win32" &&
    /\.(cmd|bat)$/i.test(resolvedExecutable)
  ) {
    const comSpec = env.ComSpec ?? env.COMSPEC ?? "cmd.exe";
    const quotedParts = [
      escapeWinCmdArgument(resolvedExecutable),
      ...args.map((arg) => escapeWinCmdArgument(arg)),
    ];
    spawnFile = comSpec;
    spawnArgs = ["/d", "/s", "/c", `"${quotedParts.join(" ")}"`];
    windowsVerbatimArguments = true;
  }

  options?.signal?.throwIfAborted();
  return new Promise<SubprocessResult>((resolve, reject) => {
    const child = spawn(spawnFile, spawnArgs, {
      cwd: options?.cwd,
      env,
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments,
      // Its own process group (macOS, Linux), so everything it starts can be ended together.
      detached: !IS_WINDOWS,
      stdio: ["pipe", "pipe", "pipe"],
    });
    trackProcessGroup(child);

    let stdout = "";
    let stderr = "";
    let stdoutRemainder = "";
    let stderrRemainder = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        killProcessTree(child);
        reject(
          new Error(
            `Command "${executable}" timed out after ${timeoutMs}ms.`
          )
        );
      }
    }, timeoutMs);
    const onAbort = (): void => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      killProcessTree(child);
      reject(options!.signal!.reason instanceof Error ? options!.signal!.reason : new Error("Stopped."));
    };
    options?.signal?.addEventListener("abort", onAbort, { once: true });

    const flushLines = (chunkStr: string, isStderr: boolean): void => {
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

    child.stdout.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stdout += text;
      flushLines(text, false);
    });

    child.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stderr += text;
      flushLines(text, true);
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      options?.signal?.removeEventListener("abort", onAbort);
      if (child.pid !== undefined) processGroups.exited(child.pid);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (child.pid !== undefined) processGroups.exited(child.pid);
      options?.signal?.removeEventListener("abort", onAbort);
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
      resolve({
        stdout,
        stderr,
        exitCode: code ?? 1,
      });
    });

    child.stdin.on("error", () => {
      // Ignore EPIPE if the child exits before reading stdin.
    });

    if (options?.stdinText !== undefined) {
      child.stdin.write(options.stdinText, "utf8");
    }
    child.stdin.end();
  });
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function resolveOpenAiApiKey(
  settings: MoleCodeSettings,
  env: NodeJS.ProcessEnv = process.env
): string | undefined {
  return (
    settings.ai.openai.apiKey?.trim() ||
    env.OPENAI_API_KEY?.trim() ||
    undefined
  );
}

function resolveAnthropicApiKey(
  settings: MoleCodeSettings,
  env: NodeJS.ProcessEnv = process.env
): string | undefined {
  return (
    settings.ai.anthropic.apiKey?.trim() ||
    env.ANTHROPIC_API_KEY?.trim() ||
    undefined
  );
}

function resolveGeminiApiKey(
  settings: MoleCodeSettings,
  env: NodeJS.ProcessEnv = process.env
): string | undefined {
  return (
    settings.ai.gemini.apiKey?.trim() ||
    env.GEMINI_API_KEY?.trim() ||
    env.GOOGLE_API_KEY?.trim() ||
    undefined
  );
}

function buildAutoCandidates(
  settings: MoleCodeSettings,
  mode: "understanding" | "agent",
  env: NodeJS.ProcessEnv = process.env
): Exclude<AiProviderKind, "auto">[] {
  const candidates: Exclude<AiProviderKind, "auto">[] = [];
  const pushUnique = (kind: Exclude<AiProviderKind, "auto">): void => {
    if (!candidates.includes(kind)) {
      candidates.push(kind);
    }
  };

  const hasCopilot = Boolean(resolveExecutableInPath("copilot", { env }));
  const hasClaude = Boolean(resolveExecutableInPath("claude", { env }));
  const installedAgentClis = AGENT_CLI_KINDS.filter((kind) => isAgentCliInstalled(kind, env));
  const hasOpenAiKey = Boolean(resolveOpenAiApiKey(settings, env));
  const hasAnthropicKey = Boolean(resolveAnthropicApiKey(settings, env));
  const hasGeminiKey = Boolean(resolveGeminiApiKey(settings, env));
  const hasCustomPrompt = settings.ai.customCli.promptCommand.trim().length > 0;
  const hasCustomAgent =
    settings.ai.customCli.agentCommand.trim().length > 0 || hasCustomPrompt;

  if (mode === "agent") {
    if (hasCopilot) {
      pushUnique("copilot");
    }
    if (hasClaude) {
      pushUnique("claude");
    }
    installedAgentClis.forEach(pushUnique);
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
  installedAgentClis
    .filter((kind) => AGENT_CLI_SPECS[kind].canAnswer)
    .forEach(pushUnique);
  if (hasCustomPrompt) {
    pushUnique("custom-cli");
  }
  pushUnique("ollama");
  return candidates;
}

async function completeWithOpenAiCompatible(
  providerKind: "openai" | "ollama",
  prompt: string,
  settings: MoleCodeSettings,
  options?: CompletePromptOptions
): Promise<string> {
  const config =
    providerKind === "openai" ? settings.ai.openai : settings.ai.ollama;
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const endpoint = baseUrl.endsWith("/chat/completions")
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const env = options?.env ?? process.env;
  const apiKey =
    providerKind === "openai" ? resolveOpenAiApiKey(settings, env) : undefined;
  if (
    providerKind === "openai" &&
    !apiKey &&
    baseUrl.includes("api.openai.com")
  ) {
    throw new Error(
      "OpenAI API key is not configured in MoleCode settings or OPENAI_API_KEY."
    );
  }

  const messages: Array<{ role: "system" | "user"; content: string }> = [];
  if (options?.systemPrompt) {
    messages.push({ role: "system", content: options.systemPrompt });
  }
  messages.push({ role: "user", content: prompt });

  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }

  const body: Record<string, unknown> = {
    model: config.model,
    messages,
  };
  if (options?.jsonMode) {
    body.response_format = { type: "json_object" };
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: withStop(AbortSignal.timeout(timeoutMs), options?.signal),
  });

  const rawBody = await response.text();
  if (!response.ok) {
    throw new Error(
      `${providerKind} HTTP ${response.status}: ${rawBody.slice(0, 400)}`
    );
  }

  const parsed = JSON.parse(rawBody) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = parsed.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error(`${providerKind} response did not include message content.`);
  }
  return content.trim();
}

async function completeWithAnthropic(
  prompt: string,
  settings: MoleCodeSettings,
  options?: CompletePromptOptions
): Promise<string> {
  const env = options?.env ?? process.env;
  const apiKey = resolveAnthropicApiKey(settings, env);
  if (!apiKey) {
    throw new Error(
      "Anthropic API key is not configured in MoleCode settings or ANTHROPIC_API_KEY."
    );
  }

  const baseUrl = normalizeBaseUrl(settings.ai.anthropic.baseUrl);
  const endpoint = baseUrl.endsWith("/v1")
    ? `${baseUrl}/messages`
    : `${baseUrl}/v1/messages`;

  let systemPrompt = options?.systemPrompt ?? "";
  if (options?.jsonMode) {
    const jsonInstruction =
      "Respond strictly with a single valid JSON object and no surrounding markdown fences or commentary.";
    systemPrompt = systemPrompt
      ? `${systemPrompt}\n\n${jsonInstruction}`
      : jsonInstruction;
  }

  const body: Record<string, unknown> = {
    model: settings.ai.anthropic.model,
    max_tokens: 8192,
    messages: [{ role: "user", content: prompt }],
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
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
    signal: withStop(AbortSignal.timeout(timeoutMs), options?.signal),
  });

  const rawBody = await response.text();
  if (!response.ok) {
    throw new Error(
      `anthropic HTTP ${response.status}: ${rawBody.slice(0, 400)}`
    );
  }

  const parsed = JSON.parse(rawBody) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const text = (parsed.content ?? [])
    .filter((block) => block.type === "text" || typeof block.text === "string")
    .map((block) => block.text ?? "")
    .join("")
    .trim();

  if (!text) {
    throw new Error("Anthropic response did not contain any text blocks.");
  }
  return text;
}

async function completeWithGemini(
  prompt: string,
  settings: MoleCodeSettings,
  options?: CompletePromptOptions
): Promise<string> {
  const env = options?.env ?? process.env;
  const apiKey = resolveGeminiApiKey(settings, env);
  if (!apiKey) {
    throw new Error(
      "Gemini API key is not configured in MoleCode settings or GEMINI_API_KEY."
    );
  }

  const rawBaseUrl =
    settings.ai.gemini.baseUrl?.trim() ||
    env.GEMINI_BASE_URL?.trim() ||
    "https://generativelanguage.googleapis.com";
  const baseUrl = normalizeBaseUrl(rawBaseUrl);
  const model = settings.ai.gemini.model || "gemini-2.5-pro";
  const endpoint = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body: Record<string, unknown> = {
    contents: [
      {
        role: "user",
        parts: [{ text: prompt }],
      },
    ],
  };

  if (options?.systemPrompt) {
    body.systemInstruction = {
      parts: [{ text: options.systemPrompt }],
    };
  }

  if (options?.jsonMode) {
    body.generationConfig = {
      responseMimeType: "application/json",
    };
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify(body),
    signal: withStop(AbortSignal.timeout(timeoutMs), options?.signal),
  });

  const rawBody = await response.text();
  if (!response.ok) {
    throw new Error(`gemini HTTP ${response.status}: ${rawBody.slice(0, 400)}`);
  }

  const parsed = JSON.parse(rawBody) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  const text = (parsed.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("")
    .trim();

  if (!text) {
    throw new Error("Gemini response did not contain candidate text.");
  }
  return text;
}

function combinePromptsForCli(
  prompt: string,
  options?: CompletePromptOptions
): string {
  const parts: string[] = [];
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

async function executeCustomCliTemplate(
  commandTemplate: string,
  fullPrompt: string,
  options?: {
    cwd?: string;
    timeoutMs?: number;
    onLine?: (line: string) => void;
    env?: NodeJS.ProcessEnv;
    signal?: AbortSignal;
  }
): Promise<string> {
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

  let tempPromptFilePath: string | undefined;
  if (usesPromptFile) {
    tempPromptFilePath = path.join(
      os.tmpdir(),
      `molecode-prompt-${process.pid}-${crypto.randomUUID()}.txt`
    );
    fs.writeFileSync(tempPromptFilePath, fullPrompt, {
      encoding: "utf8",
      mode: 0o600,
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
    const stdinText =
      !usesPromptToken && !usesPromptFile ? fullPrompt : undefined;

    const result = await runSafeSubprocess(executable!, args, {
      cwd: options?.cwd,
      stdinText,
      timeoutMs: options?.timeoutMs,
      onLine: options?.onLine,
      env: options?.env,
      signal: options?.signal,
    });

    if (result.exitCode !== 0) {
      throw new Error(
        `Custom CLI exited with code ${result.exitCode}: ${(result.stderr || result.stdout).trim().slice(0, 400)}`
      );
    }

    return result.stdout.trim();
  } finally {
    if (tempPromptFilePath && fs.existsSync(tempPromptFilePath)) {
      try {
        fs.unlinkSync(tempPromptFilePath);
      } catch {
        // Ignore temp file cleanup errors.
      }
    }
  }
}

/**
 * Command lines are length-limited (about 32K characters on Windows), so a long prompt passed as
 * an argument fails to spawn (ENAMETOOLONG). Long prompts are written to a temp file, which the
 * Copilot CLI may read without extra permissions, and the argument only points at that file.
 */
const MAX_INLINE_CLI_PROMPT_CHARS = 24_000;
const MAX_PROMPT_FILE_LINE_CHARS = 1_500;

/**
 * File-reading tools truncate very long lines, so a one-line JSON payload is unreadable from a
 * file. Breaks long lines after commas that sit between JSON tokens (never inside a string), so
 * the payload still parses to the same value.
 */
export function reflowLongLines(text: string): string {
  return text
    .split("\n")
    .map((line) => (line.length <= MAX_PROMPT_FILE_LINE_CHARS ? line : breakOutsideStrings(line)))
    .join("\n");
}

function breakOutsideStrings(line: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const ch of line) {
    out += ch;
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === ",") {
      out += "\n";
    }
  }
  return out;
}
async function withCliSafePrompt(
  executable: string,
  fullPrompt: string,
  env: NodeJS.ProcessEnv | undefined,
  run: (cliPrompt: string) => Promise<string>
): Promise<string> {
  // A .cmd/.bat shim runs through cmd.exe, which ends the command at the first newline and caps
  // the line at 8K characters, so multi-line prompts must always travel through a file there.
  const resolved = resolveExecutableInPath(executable, { env: { ...process.env, ...env } }) ?? "";
  const runsThroughShellShim = process.platform === "win32" && /\.(cmd|bat)$/i.test(resolved);
  const maxInline =
    runsThroughShellShim && /\n/.test(fullPrompt) ? 0 : MAX_INLINE_CLI_PROMPT_CHARS;
  if (fullPrompt.length <= maxInline) {
    return run(fullPrompt);
  }
  const promptFile = path.join(
    os.tmpdir(),
    `molecode-prompt-${crypto.randomBytes(6).toString("hex")}.md`
  );
  fs.writeFileSync(promptFile, reflowLongLines(fullPrompt), "utf8");
  try {
    return await run(
      `Your complete task is written in the file ${promptFile}. Read that whole file and follow its instructions exactly. Reply only with what it asks for.`
    );
  } finally {
    try {
      fs.unlinkSync(promptFile);
    } catch {
      // Ignore temp file cleanup errors.
    }
  }
}

function listAiderFiles(dir: string | undefined): string[] {
  if (!dir || !fs.existsSync(dir)) {
    return [];
  }
  return fs.readdirSync(dir).filter((name) => name.startsWith(".aider"));
}

/** Runs Codex, Gemini, Cursor or Aider headlessly and returns what it printed. */
async function runAgentCli(
  kind: AgentCliKind,
  mode: AgentCliMode,
  prompt: string,
  options: {
    cwd?: string;
    timeoutMs: number;
    env?: NodeJS.ProcessEnv;
    onLine?: (line: string) => void;
    signal?: AbortSignal;
  }
): Promise<string> {
  const spec = AGENT_CLI_SPECS[kind];
  const run = async (cliPrompt: string, promptFilePath?: string): Promise<string> => {
    const invocation = buildAgentCliInvocation(kind, mode, cliPrompt, promptFilePath);
    const res = await runSafeSubprocess(spec.binary, invocation.args, {
      cwd: options.cwd,
      stdinText: invocation.stdinText,
      timeoutMs: options.timeoutMs,
      onLine: options.onLine,
      env: options.env,
      signal: options.signal,
    });
    if (res.exitCode !== 0) {
      throw new Error(
        `${spec.label} exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
      );
    }
    return res.stdout.trim();
  };

  if (kind === "aider") {
    const promptFile = path.join(
      os.tmpdir(),
      `molecode-task-${crypto.randomBytes(6).toString("hex")}.md`
    );
    fs.writeFileSync(promptFile, prompt, { encoding: "utf8", mode: 0o600 });
    // Aider leaves chat history (which holds the prompt) and a tags cache in the folder it runs in;
    // they must not end up in the pull request.
    const aiderFilesBefore = new Set(listAiderFiles(options.cwd));
    try {
      return await run(prompt, promptFile);
    } finally {
      fs.rmSync(promptFile, { force: true });
      for (const name of listAiderFiles(options.cwd)) {
        if (!aiderFilesBefore.has(name)) {
          fs.rmSync(path.join(options.cwd!, name), { recursive: true, force: true });
        }
      }
    }
  }
  if (kind === "cursor") {
    return withCliSafePrompt(spec.binary, prompt, options.env, (cliPrompt) => run(cliPrompt));
  }
  return run(prompt);
}

/** Copilot keeps only its file viewer: a long prompt arrives as a file it must read. */
export const COPILOT_TOOL_FREE_ARGS = ["--available-tools", "view"];
/** Claude Code without a shell, edits or the web. */
export const CLAUDE_TOOL_FREE_ARGS = ["--disallowedTools", "Bash", "Edit", "Write", "NotebookEdit", "WebFetch", "WebSearch"];

async function completeWithSingleProvider(
  provider: Exclude<AiProviderKind, "auto">,
  prompt: string,
  settings: MoleCodeSettings,
  options?: CompletePromptOptions
): Promise<string> {
  if (isAgentCliKind(provider)) {
    return runAgentCli(provider, "ask", combinePromptsForCli(prompt, options), {
      cwd: options?.cwd,
      timeoutMs: options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS,
      env: options?.env,
      signal: options?.signal,
    });
  }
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
      return withCliSafePrompt("copilot", fullPrompt, options?.env, async (cliPrompt) => {
        const args = ["-p", cliPrompt, "--silent"];
        if (options?.toolFree) args.push(...COPILOT_TOOL_FREE_ARGS);
        if (settings.ai.copilotModel) {
          args.push("--model", settings.ai.copilotModel);
        }
        const res = await runSafeSubprocess("copilot", args, {
          cwd: options?.cwd,
          timeoutMs: options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS,
          env: options?.env,
          signal: options?.signal,
        });
        if (res.exitCode !== 0) {
          throw new Error(
            `copilot CLI exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
          );
        }
        return res.stdout.trim();
      });
    }
    case "claude": {
      const fullPrompt = combinePromptsForCli(prompt, options);
      const args = ["-p", fullPrompt];
      if (options?.toolFree) args.push(...CLAUDE_TOOL_FREE_ARGS);
      if (settings.ai.claudeModel) {
        args.push("--model", settings.ai.claudeModel);
      }
      const res = await runSafeSubprocess("claude", args, {
        cwd: options?.cwd,
        timeoutMs: options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS,
        env: options?.env,
        signal: options?.signal,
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
          env: options?.env,
          signal: options?.signal,
        }
      );
    }
  }
}

export async function completePrompt(
  prompt: string,
  options?: CompletePromptOptions
): Promise<CompletePromptResult> {
  const settings = options?.settings ?? loadSettings();
  const configured =
    options?.providerOverride ?? settings.ai.understandingProvider ?? "auto";

  if (configured !== "auto") {
    options?.signal?.throwIfAborted();
    options?.onAttempt?.(configured);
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
  const errors: string[] = [];

  for (const candidate of candidates) {
    // Stopped: no other provider is asked.
    options?.signal?.throwIfAborted();
    options?.onAttempt?.(candidate);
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

export function extractAzureDevOpsOrgSlug(orgOrUrl: string): string {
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
      const firstSeg = parsed.pathname
        .split("/")
        .map((seg) => seg.trim())
        .filter((seg) => seg.length > 0)[0];
      return firstSeg ? decodeURIComponent(firstSeg) : "";
    } catch {
      return trimmed;
    }
  }
  return trimmed.replace(/^\/+|\/+$/g, "");
}

export function buildCopilotWorktreeArgs(params: {
  prompt: string;
  settings: MoleCodeSettings;
  azureDevOpsOrg?: string;
}): string[] {
  const args = ["-p", params.prompt, "--allow-all-tools"];
  if (params.settings.ai.copilotModel) {
    args.push("--model", params.settings.ai.copilotModel);
  }

  const rawOrg =
    params.azureDevOpsOrg ?? params.settings.forges.azureDevOpsDefaultOrgUrl;
  const orgSlug = rawOrg ? extractAzureDevOpsOrgSlug(rawOrg) : "";

  if (orgSlug && params.settings.forges.enableAzureDevOpsMcp) {
    const mcpConfig = JSON.stringify({
      mcpServers: {
        "azure-devops": {
          command: "npx",
          args: ["-y", "@azure-devops/mcp", orgSlug],
        },
      },
    });
    args.push("--additional-mcp-config", mcpConfig);
  }

  return args;
}

export function resolveSafeWorktreePath(
  worktreePath: string,
  candidateFilePath: string
): string {
  if (!candidateFilePath || candidateFilePath.includes("\0")) {
    throw new Error("Invalid filePath in edit plan: empty or contains null byte.");
  }

  const trimmed = candidateFilePath.trim();
  if (
    trimmed.length === 0 ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("\\") ||
    /^[a-zA-Z]:/.test(trimmed)
  ) {
    throw new Error(
      `Unsafe absolute or drive-prefixed path rejected: "${candidateFilePath}"`
    );
  }

  const normalizedSlashes = trimmed.replace(/\\/g, "/");
  const rawSegments = normalizedSlashes.split("/");
  const cleanSegments: string[] = [];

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

  if (cleanSegments[0]!.toLowerCase() === ".git") {
    throw new Error(
      `Refusing to modify .git metadata inside worktree: "${candidateFilePath}"`
    );
  }

  const realWorktreeRoot = fs.realpathSync(worktreePath);
  const resolvedTarget = path.resolve(realWorktreeRoot, ...cleanSegments);
  const relativeFromRoot = path.relative(realWorktreeRoot, resolvedTarget);

  if (
    !relativeFromRoot ||
    relativeFromRoot.startsWith("..") ||
    path.isAbsolute(relativeFromRoot)
  ) {
    throw new Error(
      `Resolved path escapes worktree boundary: "${candidateFilePath}"`
    );
  }

  let probePath = resolvedTarget;
  while (!fs.existsSync(probePath)) {
    const parent = path.dirname(probePath);
    if (parent === probePath) {
      break;
    }
    probePath = parent;
  }

  if (fs.existsSync(probePath)) {
    const realAncestor = fs.realpathSync(probePath);
    const ancestorRel = path.relative(realWorktreeRoot, realAncestor);
    if (ancestorRel.startsWith("..") || path.isAbsolute(ancestorRel)) {
      throw new Error(
        `Symlink escape outside worktree rejected: "${candidateFilePath}"`
      );
    }
  }

  try {
    const stat = fs.lstatSync(resolvedTarget);
    if (stat.isSymbolicLink()) {
      const realLinkTarget = fs.realpathSync(resolvedTarget);
      const linkRel = path.relative(realWorktreeRoot, realLinkTarget);
      if (linkRel.startsWith("..") || path.isAbsolute(linkRel)) {
        throw new Error(
          `Target symlink points outside worktree: "${candidateFilePath}"`
        );
      }
    }
  } catch (err) {
    if (
      err instanceof Error &&
      "code" in err &&
      (err as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      // Target does not exist yet (e.g. create operation).
    } else {
      throw err;
    }
  }

  return resolvedTarget;
}

export function parseStructuredEditPlan(rawOutput: string): StructuredEditPlan {
  const trimmed = rawOutput.trim();
  const candidates: string[] = [trimmed];

  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenceMatch?.[1]) {
    candidates.push(fenceMatch[1].trim());
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  let parsed: unknown;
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

  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.edits)) {
    throw new Error("Structured edit plan JSON is missing an 'edits' array.");
  }

  const summary =
    typeof record.summary === "string" && record.summary.trim().length > 0
      ? record.summary.trim()
      : `Applied ${record.edits.length} file edit(s).`;

  const edits: StructuredFileEdit[] = record.edits.map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new Error(`Edit #${idx} is not an object.`);
    }
    const rawEdit = item as Record<string, unknown>;
    if (typeof rawEdit.filePath !== "string") {
      throw new Error(`Edit #${idx} is missing a string 'filePath'.`);
    }
    if (
      rawEdit.operation !== "modify" &&
      rawEdit.operation !== "create" &&
      rawEdit.operation !== "delete"
    ) {
      throw new Error(
        `Edit #${idx} has unsupported operation "${String(rawEdit.operation)}".`
      );
    }

    return {
      filePath: rawEdit.filePath,
      operation: rawEdit.operation,
      ...(typeof rawEdit.search === "string" ? { search: rawEdit.search } : {}),
      ...(typeof rawEdit.replace === "string"
        ? { replace: rawEdit.replace }
        : {}),
      ...(typeof rawEdit.fullContent === "string"
        ? { fullContent: rawEdit.fullContent }
        : {}),
    };
  });

  return { summary, edits };
}

function replaceSubstringLiterally(
  content: string,
  search: string,
  replacement: string
): string {
  if (search.length === 0) {
    throw new Error("Modify edit 'search' string cannot be empty.");
  }

  const directIdx = content.indexOf(search);
  if (directIdx !== -1) {
    return (
      content.slice(0, directIdx) +
      replacement +
      content.slice(directIdx + search.length)
    );
  }

  const usesCrlf = content.includes("\r\n");
  if (usesCrlf && !search.includes("\r\n") && search.includes("\n")) {
    const crlfSearch = search.replace(/\n/g, "\r\n");
    const crlfIdx = content.indexOf(crlfSearch);
    if (crlfIdx !== -1) {
      const crlfReplacement = replacement.includes("\r\n")
        ? replacement
        : replacement.replace(/\n/g, "\r\n");
      return (
        content.slice(0, crlfIdx) +
        crlfReplacement +
        content.slice(crlfIdx + crlfSearch.length)
      );
    }
  }

  throw new Error(
    `Could not find 'search' snippet in target file (${JSON.stringify(search.slice(0, 80))}).`
  );
}

export function applyStructuredEditPlan(
  worktreePath: string,
  plan: StructuredEditPlan,
  onLog?: (line: string) => void
): void {
  type StagedAction =
    | { kind: "write"; resolvedPath: string; relPath: string; op: "create" | "modify"; content: string }
    | { kind: "delete"; resolvedPath: string; relPath: string };

  const virtualFiles = new Map<string, string | null>();
  const stagedActions: StagedAction[] = [];

  for (const edit of plan.edits) {
    const resolvedPath = resolveSafeWorktreePath(worktreePath, edit.filePath);

    const readCurrent = (): string | undefined => {
      if (virtualFiles.has(resolvedPath)) {
        const cached = virtualFiles.get(resolvedPath);
        return cached === null ? undefined : cached;
      }
      if (!fs.existsSync(resolvedPath)) {
        return undefined;
      }
      return fs.readFileSync(resolvedPath, "utf8");
    };

    if (edit.operation === "create") {
      const content = edit.fullContent ?? edit.replace ?? "";
      virtualFiles.set(resolvedPath, content);
      stagedActions.push({
        kind: "write",
        resolvedPath,
        relPath: edit.filePath,
        op: "create",
        content,
      });
    } else if (edit.operation === "modify") {
      const existing = readCurrent();
      if (existing === undefined) {
        throw new Error(
          `Cannot modify non-existent file "${edit.filePath}" inside worktree.`
        );
      }

      let updated: string;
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
        content: updated,
      });
    } else if (edit.operation === "delete") {
      virtualFiles.set(resolvedPath, null);
      stagedActions.push({
        kind: "delete",
        resolvedPath,
        relPath: edit.filePath,
      });
    }
  }

  for (const action of stagedActions) {
    if (action.kind === "write") {
      fs.mkdirSync(path.dirname(action.resolvedPath), { recursive: true });
      fs.writeFileSync(action.resolvedPath, action.content, "utf8");
      onLog?.(`[${action.op}] ${action.relPath}`);
    } else if (fs.existsSync(action.resolvedPath)) {
      fs.unlinkSync(action.resolvedPath);
      onLog?.(`[delete] ${action.relPath}`);
    }
  }
}

function collectWorktreeContext(worktreePath: string, prompt: string): string {
  const realRoot = fs.realpathSync(worktreePath);
  const allRelativeFiles: string[] = [];

  const walk = (dir: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (IGNORED_WORKTREE_DIRS.has(entry.name)) {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        continue;
      }
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (BINARY_EXTENSIONS.has(ext)) {
          continue;
        }
        const rel = path.relative(realRoot, fullPath).replace(/\\/g, "/");
        allRelativeFiles.push(rel);
      }
    }
  };

  walk(realRoot);
  allRelativeFiles.sort();

  const lowerPrompt = prompt.toLowerCase();
  const promptTokens = Array.from(
    new Set(
      lowerPrompt
        .split(/[^a-z0-9_./-]+/)
        .filter((tok) => tok.length >= 3)
    )
  );

  const scoredFiles = allRelativeFiles
    .map((relPath) => {
      const lowerPath = relPath.toLowerCase();
      const baseName = path.posix.basename(lowerPath);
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
    })
    .sort((a, b) => b.score - a.score || a.relPath.localeCompare(b.relPath));

  let totalBytes = 0;
  const fileSections: string[] = [];

  for (const { relPath } of scoredFiles) {
    if (totalBytes >= MAX_WORKTREE_CONTEXT_BYTES) {
      break;
    }
    const absPath = path.join(realRoot, ...relPath.split("/"));
    let buf: Buffer;
    try {
      buf = fs.readFileSync(absPath);
    } catch {
      continue;
    }
    if (buf.subarray(0, 512).includes(0)) {
      continue;
    }
    const truncated =
      buf.byteLength > MAX_SINGLE_FILE_BYTES
        ? `${buf.subarray(0, MAX_SINGLE_FILE_BYTES).toString("utf8")}\n/* ... truncated ... */`
        : buf.toString("utf8");

    const section = `--- FILE: ${relPath} ---\n${truncated}`;
    const sectionBytes = Buffer.byteLength(section, "utf8");
    if (
      totalBytes + sectionBytes > MAX_WORKTREE_CONTEXT_BYTES &&
      fileSections.length > 0
    ) {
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
    fileSections.join("\n\n") || "(no existing text files)",
  ].join("\n");
}

async function executeWithSingleAgentProvider(
  provider: Exclude<AiProviderKind, "auto">,
  params: ExecuteCodeChangesParams,
  settings: MoleCodeSettings
): Promise<ExecuteCodeChangesResult> {
  const { worktreePath, prompt, onLog } = params;
  const timeoutMs = params.timeoutMs ?? DEFAULT_AGENT_TIMEOUT_MS;

  if (!fs.existsSync(worktreePath) || !fs.statSync(worktreePath).isDirectory()) {
    throw new Error(`Worktree path does not exist or is not a directory: ${worktreePath}`);
  }

  if (provider === "copilot") {
    const args = buildCopilotWorktreeArgs({
      prompt,
      settings,
      azureDevOpsOrg: params.azureDevOpsOrg,
    });
    const extraEnv: NodeJS.ProcessEnv = { ...params.env };
    if (settings.forges.azureDevOpsPat) {
      extraEnv.AZURE_DEVOPS_EXT_PAT = settings.forges.azureDevOpsPat;
    }
    onLog?.(`Running GitHub Copilot CLI agent in ${worktreePath}...`);
    const res = await runSafeSubprocess("copilot", args, {
      cwd: worktreePath,
      timeoutMs,
      onLine: onLog,
      env: extraEnv,
    });
    if (res.exitCode !== 0) {
      throw new Error(
        `copilot agent exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
      );
    }
    return {
      providerUsed: "copilot",
      summary: res.stdout.trim() || "Completed changes via GitHub Copilot CLI.",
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
      env: params.env,
    });
    if (res.exitCode !== 0) {
      throw new Error(
        `claude agent exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
      );
    }
    return {
      providerUsed: "claude",
      summary: res.stdout.trim() || "Completed changes via Claude Code CLI.",
    };
  }

  if (isAgentCliKind(provider)) {
    const label = AGENT_CLI_SPECS[provider].label;
    onLog?.(`Running ${label} agent in ${worktreePath}...`);
    const output = await runAgentCli(provider, "agent", prompt, {
      cwd: worktreePath,
      timeoutMs,
      onLine: onLog,
      env: params.env,
    });
    return {
      providerUsed: provider,
      summary: output || `Completed changes via ${label}.`,
    };
  }

  if (provider === "custom-cli") {
    const cmdTemplate =
      settings.ai.customCli.agentCommand.trim() ||
      settings.ai.customCli.promptCommand.trim();
    onLog?.(
      `Running custom CLI agent (${settings.ai.customCli.name || "custom-cli"}) in ${worktreePath}...`
    );
    const output = await executeCustomCliTemplate(cmdTemplate, prompt, {
      cwd: worktreePath,
      timeoutMs,
      onLine: onLog,
      env: params.env,
    });
    return {
      providerUsed: "custom-cli",
      summary: output || "Completed changes via custom CLI agent.",
    };
  }

  onLog?.(`Gathering worktree context for ${provider} structured file editor...`);
  const contextText = collectWorktreeContext(worktreePath, prompt);

  const systemPrompt = [
    "You are MoleCode's deterministic coding agent.",
    "Inspect the provided workspace files and produce a precise file edit plan as a strict JSON object with the exact schema:",
    '{ "summary": "concise summary of changes", "edits": [ { "filePath": "relative/path/inside/worktree.ts", "operation": "modify" | "create" | "delete", "search": "exact substring to replace (for modify)", "replace": "replacement substring (for modify)", "fullContent": "complete file contents (for create, or full-file modify)" } ] }',
    "Rules:",
    "1. Every filePath MUST be a relative path inside the workspace. Never use '..' or absolute paths.",
    "2. For 'modify', prefer exact 'search' and 'replace' snippets copied verbatim from the current file.",
    "3. Output ONLY valid JSON.",
  ].join("\n");

  const fullUserPrompt = `${contextText}\n\n--- TASK ---\n${prompt}`;

  onLog?.(`Requesting structured edit plan from ${provider}...`);
  const completion = await completePrompt(fullUserPrompt, {
    systemPrompt,
    cwd: worktreePath,
    jsonMode: true,
    timeoutMs,
    settings,
    providerOverride: provider,
    env: params.env,
  });

  const plan = parseStructuredEditPlan(completion.text);
  applyStructuredEditPlan(worktreePath, plan, onLog);

  return {
    providerUsed: provider,
    summary: plan.summary,
  };
}

export async function executeCodeChangesInWorktree(
  params: ExecuteCodeChangesParams
): Promise<ExecuteCodeChangesResult> {
  const settings = params.settings ?? loadSettings();
  const configured =
    params.providerOverride ?? settings.ai.agentProvider ?? "auto";

  if (configured !== "auto") {
    return executeWithSingleAgentProvider(configured, params, settings);
  }

  const candidates = buildAutoCandidates(settings, "agent", params.env);
  const errors: string[] = [];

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

/** A CLI that only makes changes can't answer "OK", so its test checks that it is installed. */
async function probeChangeOnlyCli(kind: AgentCliKind): Promise<string> {
  const spec = AGENT_CLI_SPECS[kind];
  const res = await runSafeSubprocess(spec.binary, ["--version"], {
    timeoutMs: CONNECTION_TEST_TIMEOUT_MS,
  });
  if (res.exitCode !== 0) {
    throw new Error(`${spec.label} --version exited with code ${res.exitCode}.`);
  }
  const version = (res.stdout || res.stderr).trim().split(/\r?\n/)[0] ?? "";
  return `${spec.label} is installed (${version}). It makes changes only; questions use your main provider.`;
}

export async function testAiConnection(
  overrideSettings?: DeepPartial<MoleCodeSettings>,
  options?: { target?: "understanding" | "agent" }
): Promise<AiConnectionTestResult> {
  const baseSettings = loadSettings();
  const effectiveSettings = mergeSettings(baseSettings, overrideSettings);
  const configuredProvider =
    options?.target === "agent"
      ? effectiveSettings.ai.agentProvider
      : effectiveSettings.ai.understandingProvider;
  const start = performance.now();
  const elapsed = (): number => Math.max(1, Math.round(performance.now() - start));

  try {
    if (isAgentCliKind(configuredProvider)) {
      const spec = AGENT_CLI_SPECS[configuredProvider];
      if (!isAgentCliInstalled(configuredProvider)) {
        throw new Error(`${spec.label} isn't installed: '${spec.binary}' was not found on PATH.`);
      }
      if (!spec.canAnswer) {
        const message = await probeChangeOnlyCli(configuredProvider);
        return { ok: true, provider: configuredProvider, latencyMs: elapsed(), message };
      }
    }
    const result = await completePrompt("Reply with the single word OK.", {
      settings: effectiveSettings,
      timeoutMs: CONNECTION_TEST_TIMEOUT_MS,
      providerOverride: configuredProvider,
    });
    return {
      ok: true,
      provider: result.providerUsed,
      latencyMs: elapsed(),
      message: `Connected to ${result.providerUsed} (${result.text.slice(0, 80)})`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      provider: configuredProvider,
      latencyMs: elapsed(),
      message,
    };
  }
}

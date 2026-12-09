import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { invalidateCapabilitiesCache, knowsQuestionElement } from "../core/agent-bridge.js";
import { ASK_STREAM_TYPE, type AskStreamLine } from "../core/ask-stream.js";
import { MoleCodeEngine, type MoleCodeEngineOptions } from "../core/engine.js";
import { buildArchitectureLayerDetail, trimArchitecture } from "../core/architecture-model.js";
import {
  produceArchitectureLayerOverlays,
  produceScopedFlowLayers,
  produceScopedLayers,
  SYSTEM_SCOPE_ID
} from "../core/map-layers.js";
import type { DesignDelta, DraftSeen, MoleCodeSnapshot, LayerDepthLevel, TargetLoadProgress } from "../core/types.js";
import { parseDraftScope } from "../core/design-draft.js";
import {
  invalidateConnectedAccountsCache,
  mergeForgePullRequest,
  normalizeAzdoOrgUrl,
  normalizeGitHubHost,
  resolveConnectedAccounts,
  saveStoredTokens,
  startForgeWebLogin
} from "../core/forge.js";
import {
  buildPreferencesSettingsResponse,
  buildSettingsResponse,
  invalidateSettingsProbes,
  type MoleCodeSettings,
  testAiProviderConnection,
  testForgeProviderConnection,
  updateSettings
} from "../core/settings.js";
import type {
  ApplyChangesRequest,
  DeepQuestionRequest,
  PinnedChangeItem,
  RunSimulationRequest,
  TargetKind
} from "../core/types.js";
import {
  loadSettings as loadStoreSettings,
  saveSettings as saveStoreSettings
} from "../providers/settings-store.js";
import { listIntegrationTools } from "../integrations/agent-tools.js";
import { installIntegrations, uninstallIntegrations } from "./integrations.js";
import { listDirectory } from "./directory-browser.js";
import { loadRecentTargets } from "../core/recent-targets.js";
import { TargetResolutionError } from "../core/target-errors.js";
import { BUILD_ID } from "../build-id.js";
import { isLanguageCode } from "../i18n/index.js";

export interface MoleCodeServerOptions extends MoleCodeEngineOptions {
  port?: number;
  host?: string;
  staticDir?: string;
}

export interface RunningMoleCodeServer {
  engine: MoleCodeEngine;
  server: http.Server;
  port: number;
  url: string;
  close: () => Promise<void>;
}

const MIME_TYPES: Record<string, string> = {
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

function resolveDefaultStaticDir(): string | undefined {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(here, "public"),
    path.join(here, "..", "dist", "public"),
    path.join(here, "..", "..", "dist", "public"),
    path.join(process.cwd(), "dist", "public")
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "index.html"))) {
      return dir;
    }
  }
  return undefined;
}

/** A draft refused because it changed meanwhile is a conflict; a missing draft or edit is not found. */
function draftErrorStatus(errors: ReadonlyArray<{ code: string }>): number {
  if (errors.some((e) => e.code === "draftChanged" || e.code === "mapChanged" || e.code === "draftElsewhere")) return 409;
  if (errors.some((e) => e.code === "noDraft" || e.code === "unknownEdit")) return 404;
  return 400;
}

/** The draft a request says it was made on; anything malformed is no draft (refused as changed). */
function draftSeenOf(body: unknown): DraftSeen | undefined {
  const seen = body && typeof body === "object" ? (body as { seen?: unknown }).seen : undefined;
  if (!seen || typeof seen !== "object") return undefined;
  const { revision, target } = seen as { revision?: unknown; target?: unknown };
  return typeof revision === "string" && typeof target === "string" ? { revision, target } : undefined;
}

function readJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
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
        resolve((raw ? JSON.parse(raw) : {}) as T);
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

/**
 * Fields the server reads but no client uses, left out of every answer: each call between two parts,
 * method by method (`calledMethods` on edges), which journeys are worked out from.
 */
function withoutServerOnlyFields(key: string, value: unknown): unknown {
  return key === "calledMethods" ? undefined : value;
}

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  payload: unknown,
  options: { cors?: boolean; headers?: Record<string, string> } = {}
): void {
  const body = JSON.stringify(payload, withoutServerOnlyFields);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...options.headers,
    ...(options.cors === false
      ? {}
      : {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Expose-Headers": `${SNAPSHOT_ID_HEADER}, ${ANALYSIS_ID_HEADER}`
        })
  });
  res.end(body);
}

/** Levels of the architecture tree sent with every snapshot; deeper levels load from `/api/layer/:id`. */
const SNAPSHOT_ARCHITECTURE_LEVELS = 2;

/** The snapshot as clients receive it: the architecture carries only its top two levels. */
function toClientSnapshot(snap: MoleCodeSnapshot): MoleCodeSnapshot {
  return snap.architecture
    ? { ...snap, architecture: trimArchitecture(snap.architecture, SNAPSHOT_ARCHITECTURE_LEVELS) }
    : snap;
}

/** Above this many nodes the map is sent lean; smaller maps are cheap enough to send whole. */
const LEAN_SNAPSHOT_MIN_NODES = 120;

/**
 * The snapshot a map is drawn from: every node with its fields and methods (names, signatures and
 * lines, so search, previews and cards work), but without code, diffs or decisions, which the
 * browser loads for one element when it is opened (`/api/node/:id/detail`, `/api/flow/:id/detail`).
 * For a 600-file repository this is under half of the whole snapshot, and the browser parses it once.
 */
function toLeanClientSnapshot(snap: MoleCodeSnapshot): MoleCodeSnapshot {
  const client = toClientSnapshot(snap);
  if (client.nodes.length <= LEAN_SNAPSHOT_MIN_NODES) return client;
  return {
    ...client,
    nodes: client.nodes.map((n) => ({
      ...n,
      codeSnippet: undefined,
      diffHunk: undefined,
      decisions: undefined,
      methods: n.methods.map((m) => ({
        ...m,
        codeSnippet: undefined,
        diffHunk: undefined,
        decisions: undefined
      }))
    })),
    scenarios: (client.scenarios ?? []).map((sc) => ({
      ...sc,
      steps: sc.steps.map((st) => ({
        ...st,
        codeSnippet: undefined,
        diffHunk: undefined,
        decisions: [],
        contracts: []
      }))
    }))
  };
}

/** Header that carries the id of the snapshot a switch answered with (see `snapshotSseFrame`). */
export const SNAPSHOT_ID_HEADER = "X-MoleCode-Snapshot-Id";
/** Header naming the reading of the code a snapshot or a detail comes from (see `registerSnapshot`). */
export const ANALYSIS_ID_HEADER = "X-MoleCode-Analysis";

/** Two stored settings that differ at most in the explanation language. */
function sameApartFromLanguage(
  a: ReturnType<typeof loadStoreSettings>,
  b: ReturnType<typeof loadStoreSettings>
): boolean {
  const withoutLanguage = (s: ReturnType<typeof loadStoreSettings>): string =>
    JSON.stringify({ ...s, preferences: { ...s.preferences, language: undefined } });
  return withoutLanguage(a) === withoutLanguage(b);
}

function fallbackHtml(repoName: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>MoleCode — ${repoName}</title>
  <style>
    :root { --status-bar-color: var(--background-color-default, #0f172a); }
    body { margin: 0; padding: 2rem; font-family: var(--font-sans, system-ui, sans-serif); background: var(--background-color-default, #0f172a); color: var(--text-color-default, #f8fafc); }
  </style>
</head>
<body>
  <h1>MoleCode</h1>
  <p>API active for <strong>${repoName}</strong>. Build static UI via <code>npm run build</code>.</p>
</body>
</html>`;
}

export async function startMoleCodeServer(
  options: MoleCodeServerOptions = {}
): Promise<RunningMoleCodeServer> {
  const host = options.host ?? "127.0.0.1";
  const requestedPort = options.port ?? 0;
  const engine = new MoleCodeEngine(options);
  await engine.initialize();

  const sseClients = new Set<http.ServerResponse>();
  /** Questions being answered: closing the server stops their model calls. */
  const activeAsks = new Set<AbortController>();

  const broadcastFrame = (frame: string): void => {
    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        sseClients.delete(client);
      }
    }
  };
  // Every snapshot the engine publishes gets one id. Live events carry only that id (a snapshot is
  // megabytes); a map fetches `/api/snapshot?lod=0` when the id is not the one it shows, so the
  // browser that asked for a switch, which got the snapshot in the answer, transfers it once.
  const snapshotIds = new WeakMap<MoleCodeSnapshot, string>();
  // `<server start>.<sequence>`: ordered within one server, and told apart from a restarted one.
  const serverStart = Date.now().toString(36);
  let snapshotSeq = 0;
  const snapshotIdOf = (snap: MoleCodeSnapshot): string => {
    let id = snapshotIds.get(snap);
    if (!id) {
      id = `${serverStart}.${(++snapshotSeq).toString(36)}`;
      snapshotIds.set(snap, id);
    }
    return id;
  };
  // Every reading of the code (a switch, a refresh) is one analysis; the AI's explanations re-publish
  // the same analysis. Details (code, lines, members) belong to one analysis: a detail asked for from
  // a map of another one is refused (409), so old lines never meet new code, nor one repository
  // another's.
  let analysisSeq = 0;
  engine.on("analysis", () => {
    analysisSeq++;
  });
  const latestAnalysisId = (): string => `${serverStart}.${analysisSeq.toString(36)}`;
  // A snapshot is tied to the reading of the code it shows (the engine knows), not to the latest
  // one: a re-read that changed nothing keeps the snapshot on screen, and one composed from it later
  // (a draft, a build's progress) belongs to the same reading.
  const readingIds = new WeakMap<object, string>();
  let readingSeq = 0;
  const analysisIdOf = (snap: MoleCodeSnapshot): string => {
    const reading = engine.analysisOf(snap);
    if (!reading) return latestAnalysisId();
    let id = readingIds.get(reading);
    if (!id) {
      id = `${serverStart}.r${(++readingSeq).toString(36)}`;
      readingIds.set(reading, id);
    }
    return id;
  };
  /** The analysis each recent snapshot id came from. */
  const snapshotAnalyses = new Map<string, string>();
  const SNAPSHOT_IDS_KEPT = 256;
  const registerSnapshot = (snap: MoleCodeSnapshot): string => {
    const id = snapshotIdOf(snap);
    if (!snapshotAnalyses.has(id)) {
      snapshotAnalyses.set(id, analysisIdOf(snap));
      if (snapshotAnalyses.size > SNAPSHOT_IDS_KEPT) {
        snapshotAnalyses.delete(snapshotAnalyses.keys().next().value!);
      }
    }
    return id;
  };
  const snapshotHeaders = (snap: MoleCodeSnapshot): Record<string, string> => {
    const id = registerSnapshot(snap);
    return { [SNAPSHOT_ID_HEADER]: id, [ANALYSIS_ID_HEADER]: snapshotAnalyses.get(id)! };
  };
  /**
   * The snapshot a detail is read from, checked against the one the asking map shows: the same
   * analysis, or 409 (null). The answer is built from this very snapshot, never a later one.
   */
  const detailSnapshot = async (
    reqUrl: URL,
    res: http.ServerResponse
  ): Promise<{ snap: MoleCodeSnapshot; analysis: string } | null> => {
    const snap = await engine.getSnapshot();
    const analysis = snapshotAnalyses.get(registerSnapshot(snap))!;
    const asked = reqUrl.searchParams.get("snapshot");
    if (asked && snapshotAnalyses.get(asked) !== analysis) {
      sendJson(res, 409, { error: "The map changed while this was asked.", code: "stale_snapshot" });
      return null;
    }
    return { snap, analysis };
  };

  const snapshotSseFrame = (snap: MoleCodeSnapshot): string => {
    const id = registerSnapshot(snap);
    return `event: snapshot\nid: ${id}\ndata: ${JSON.stringify({ type: "snapshot", id })}\n\n`;
  };

  const broadcastSse = (eventName: string, data: unknown): void => {
    broadcastFrame(`event: ${eventName}\ndata: ${JSON.stringify(data, withoutServerOnlyFields)}\n\n`);
  };

  engine.on("snapshot", (snap: MoleCodeSnapshot) => {
    if (sseClients.size > 0) broadcastFrame(snapshotSseFrame(snap));
  });

  engine.on("load-progress", (progress: TargetLoadProgress) => {
    // The end of a switch names the snapshot it left on screen: a window undims once it shows it.
    const current = progress.phase === "finished" ? engine.currentSnapshot : null;
    broadcastSse("progress", current ? { ...progress, snapshotId: registerSnapshot(current) } : progress);
  });

  engine.on("draft", (draft) => {
    broadcastSse("draft", { draft });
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

      // 1. Server-Sent Events live stream
      if (req.method === "GET" && pathname === "/api/events") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": "*"
        });
        const currentSnap = await engine.getSnapshot();
        res.write(`event: status\ndata: ${JSON.stringify({ connected: true })}\n\n`);
        // Always the id of the snapshot on screen (a few bytes): a map that reconnects after missing
        // an announcement fetches what changed meanwhile, and only then.
        res.write(snapshotSseFrame(currentSnap));
        sseClients.add(res);
        req.on("close", () => {
          sseClients.delete(res);
        });
        return;
      }

      // 2. Health & Snapshot
      if (req.method === "GET" && pathname === "/api/health") {
        const snap = await engine.getSnapshot();
        sendJson(res, 200, {
          ok: true,
          repoName: snap.target.repoName,
          target: snap.target.displayLabel,
          buildId: BUILD_ID
        });
        return;
      }

      if (req.method === "GET" && pathname === "/api/snapshot") {
        const snap = await engine.getSnapshot();
        const lean = reqUrl.searchParams.get("lod") === "0";
        sendJson(res, 200, lean ? toLeanClientSnapshot(snap) : toClientSnapshot(snap), {
          headers: snapshotHeaders(snap)
        });
        return;
      }

      if (req.method === "GET" && pathname === "/api/layers") {
        const read = await detailSnapshot(reqUrl, res);
        if (!read) return;
        const { snap, analysis } = read;
        const level = Number(reqUrl.searchParams.get("level") ?? "0");
        const scopeId = reqUrl.searchParams.get("scope") ?? SYSTEM_SCOPE_ID;
        if (![0, 1, 2, 3].includes(level)) {
          sendJson(res, 400, { error: "Query 'level' must be 0, 1, 2 or 3." });
          return;
        }
        const layers = produceScopedLayers(snap, level as LayerDepthLevel, scopeId);
        sendJson(res, 200, { level, scopeId, layers }, { headers: { [ANALYSIS_ID_HEADER]: analysis } });
        return;
      }

      if (
        req.method === "GET" &&
        pathname.startsWith("/api/flow/") &&
        pathname.endsWith("/detail")
      ) {
        const rawId = pathname.slice(
          "/api/flow/".length,
          pathname.length - "/detail".length
        );
        const flowId = decodeURIComponent(rawId);
        const read = await detailSnapshot(reqUrl, res);
        if (!read) return;
        const { snap, analysis } = read;
        const flow = (snap.scenarios ?? []).find((s) => s.id === flowId);
        if (!flow) {
          sendJson(res, 404, { error: `Flow '${flowId}' not found.` });
          return;
        }
        const refNodeIds = new Set<string>();
        for (const st of flow.steps) {
          refNodeIds.add(st.nodeId);
          for (const cid of st.collaboratorNodeIds) {
            refNodeIds.add(cid);
          }
        }
        const nodes = snap.nodes.filter((n) => refNodeIds.has(n.id));
        const layers = produceScopedFlowLayers(snap, flow.id);
        sendJson(res, 200, { flow, nodes, layers }, { headers: { [ANALYSIS_ID_HEADER]: analysis } });
        return;
      }

      // A layer explained in depth (`?wait=1` waits for the AI's), for the map that asked.
      if (req.method === "GET" && pathname.startsWith("/api/layer/") && pathname.endsWith("/explanation")) {
        const layerId = decodeURIComponent(pathname.slice("/api/layer/".length, pathname.length - "/explanation".length));
        const read = await detailSnapshot(reqUrl, res);
        if (!read) return;
        const { snap, analysis } = read;
        const language = reqUrl.searchParams.get("language");
        // A reader who goes away (another layer selected, the card closed) no longer waits for this one.
        const gone = new AbortController();
        res.on("close", () => {
          if (!res.writableFinished) gone.abort();
        });
        const answer = await engine.explainLayer(snap, {
          layerId,
          language: isLanguageCode(language) ? language : undefined,
          wait: reqUrl.searchParams.get("wait") === "1",
          retry: reqUrl.searchParams.get("retry") === "1",
          signal: gone.signal
        });
        if (gone.signal.aborted) return;
        if (!answer) {
          sendJson(res, 404, { error: `Layer '${layerId}' not found.` });
          return;
        }
        sendJson(res, 200, answer, { headers: { [ANALYSIS_ID_HEADER]: analysis } });
        return;
      }

      // Architecture layer, lazily: its sub-layers, calls, flows, modules and scoped overlays.
      if (req.method === "GET" && pathname.startsWith("/api/layer/")) {
        const layerId = decodeURIComponent(pathname.slice("/api/layer/".length));
        const read = await detailSnapshot(reqUrl, res);
        if (!read) return;
        const { snap, analysis } = read;
        const detail = buildArchitectureLayerDetail(
          snap,
          layerId,
          produceArchitectureLayerOverlays(snap, layerId)
        );
        if (!detail) {
          sendJson(res, 404, { error: `Layer '${layerId}' not found.` });
          return;
        }
        sendJson(res, 200, detail, { headers: { [ANALYSIS_ID_HEADER]: analysis } });
        return;
      }

      if (
        req.method === "GET" &&
        pathname.startsWith("/api/node/") &&
        pathname.endsWith("/detail")
      ) {
        const rawId = pathname.slice(
          "/api/node/".length,
          pathname.length - "/detail".length
        );
        const nodeId = decodeURIComponent(rawId);
        const read = await detailSnapshot(reqUrl, res);
        if (!read) return;
        const { snap, analysis } = read;
        const node = snap.nodes.find((n) => n.id === nodeId);
        if (!node) {
          sendJson(res, 404, { error: `Node '${nodeId}' not found.` });
          return;
        }
        sendJson(res, 200, { node }, { headers: { [ANALYSIS_ID_HEADER]: analysis } });
        return;
      }

      // 3. Switch Target (Repo path, GitHub/ADO PR URL, #123, Branch, Compare)
      if (req.method === "POST" && pathname === "/api/target") {
        const body = await readJsonBody<{
          target?: string;
          input?: string;
          baseRef?: string;
          base?: string;
          branch?: string;
          pr?: number | string;
          kind?: TargetKind;
          repoPath?: string;
          requestId?: string;
        }>(req);
        try {
          const snap = await engine.loadTarget({
            input: body.target ?? body.input ?? "",
            base: body.baseRef ?? body.base,
            branch: body.branch,
            pr: body.pr,
            kind: body.kind,
            // Read in the loaded repository unless the request names one; never the server's folder.
            cwd: body.repoPath?.trim() ? body.repoPath : undefined
          }, { requestId: typeof body.requestId === "string" ? body.requestId.slice(0, 64) : undefined });
          sendJson(res, 200, toLeanClientSnapshot(snap), {
            headers: snapshotHeaders(snap)
          });
        } catch (err) {
          if (!(err instanceof TargetResolutionError)) throw err;
          sendJson(res, 422, { error: err.message, code: err.code, path: err.targetPath });
        }
        return;
      }

      if (req.method === "GET" && pathname === "/api/targets/recent") {
        sendJson(res, 200, { recentTargets: loadRecentTargets() });
        return;
      }

      // Folder picker: sub-folder names only, never file contents. Same-origin only (no CORS),
      // so another web page cannot list the user's folders through this server.
      if (req.method === "GET" && pathname === "/api/fs/list") {
        try {
          const listing = listDirectory(reqUrl.searchParams.get("path") ?? undefined);
          sendJson(res, 200, listing, { cors: false });
        } catch (err) {
          if (!(err instanceof TargetResolutionError)) throw err;
          sendJson(
            res,
            422,
            { error: err.message, code: err.code, path: err.targetPath },
            { cors: false }
          );
        }
        return;
      }

      if (req.method === "POST" && pathname === "/api/refresh") {
        const snap = await engine.refresh();
        sendJson(res, 200, toLeanClientSnapshot(snap), { headers: snapshotHeaders(snap) });
        return;
      }

      // Reads the architecture with AI again after it failed; the new state arrives over SSE.
      if (req.method === "POST" && pathname === "/api/architecture/retry") {
        sendJson(res, engine.retryArchitecture() ? 202 : 409, {});
        return;
      }

      // 4. Deep Contextual Q&A
      if (req.method === "POST" && pathname === "/api/ask") {
        const body = await readJsonBody<DeepQuestionRequest>(req);
        if (!body.question?.trim()) {
          sendJson(res, 400, { error: "Question is required." });
          return;
        }
        // The question is answered from the map that asked it, or refused (409) when this server now
        // shows another reading of the code (a switch from another window, a refresh).
        const read = await detailSnapshot(reqUrl, res);
        if (!read) return;
        // The same reading can carry another layer tree (the AI's in place of the rough one): a
        // question about a part this map no longer has is refused the same way.
        if (!knowsQuestionElement(read.snap, body)) {
          sendJson(res, 409, { error: "What this asks about is not on the map any more.", code: "unknown_element" });
          return;
        }
        // A language sent with the question wins over the settings; anything else falls back to them.
        const question = { ...body, language: isLanguageCode(body.language) ? body.language : undefined };
        // The canvas follows the answer as it is written: one JSON line per stage, then the answer.
        // Closing the request (Stop) stops the model call.
        // Closing the request (or the server shutting down) stops the model call.
        const stop = new AbortController();
        activeAsks.add(stop);
        res.on("close", () => {
          activeAsks.delete(stop);
          if (!res.writableEnded) stop.abort();
        });
        if ((req.headers.accept ?? "").includes(ASK_STREAM_TYPE)) {
          res.writeHead(200, {
            "Content-Type": `${ASK_STREAM_TYPE}; charset=utf-8`,
            "Cache-Control": "no-store, no-transform",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Expose-Headers": ANALYSIS_ID_HEADER,
            [ANALYSIS_ID_HEADER]: read.analysis
          });
          const line = (value: AskStreamLine): void => {
            if (!res.writableEnded && !stop.signal.aborted) res.write(`${JSON.stringify(value)}\n`);
          };
          try {
            const answer = await engine.askQuestion(question, {
              snapshot: read.snap,
              signal: stop.signal,
              onStage: (stage) => line({ type: "stage", ...stage })
            });
            line({ type: "answer", ...answer });
          } catch (err) {
            line({ type: "error", message: err instanceof Error ? err.message : String(err) });
          }
          res.end();
          return;
        }
        const answer = await engine.askQuestion(question, { snapshot: read.snap, signal: stop.signal });
        sendJson(res, 200, answer, { headers: { [ANALYSIS_ID_HEADER]: read.analysis } });
        return;
      }

      // 4b. Walkthrough: where the app starts, and a simulated run along one journey
      if (req.method === "POST" && pathname === "/api/walkthrough/starts") {
        const raw = await readJsonBody<unknown>(req);
        const body = (raw && typeof raw === "object" ? raw : {}) as {
          language?: unknown;
          wait?: unknown;
          flowId?: unknown;
        };
        sendJson(
          res,
          200,
          await engine.walkthroughStarts({
            language: isLanguageCode(body.language) ? body.language : undefined,
            wait: body.wait === true,
            flowId: typeof body.flowId === "string" ? body.flowId : undefined
          })
        );
        return;
      }

      if (req.method === "POST" && pathname === "/api/walkthrough/run") {
        const raw = await readJsonBody<unknown>(req);
        const body = (raw && typeof raw === "object" ? raw : {}) as { flowId?: unknown; answers?: unknown; language?: unknown; wait?: unknown };
        if (typeof body.flowId !== "string" || !body.flowId) {
          sendJson(res, 400, { error: "flowId is required." });
          return;
        }
        const answers = body.answers ?? [];
        const answerShaped = (a: unknown) =>
          Boolean(a) && typeof a === "object" && typeof (a as { answer?: unknown }).answer === "string";
        if (!Array.isArray(answers) || !answers.every(answerShaped)) {
          sendJson(res, 400, { error: "answers must be a list of { questionId, question, answer } strings." });
          return;
        }
        const result = await engine.simulateRun(
          {
            flowId: body.flowId,
            answers: answers as RunSimulationRequest["answers"],
            language: isLanguageCode(body.language) ? body.language : undefined
          },
          { wait: body.wait === true }
        );
        if (!result) {
          sendJson(res, 404, { error: `Unknown journey: ${body.flowId}` });
          return;
        }
        sendJson(res, 200, result);
        return;
      }

      // 5. Pinned Change Review Queue
      if (req.method === "GET" && pathname === "/api/changes") {
        sendJson(res, 200, engine.getPendingFeedback());
        return;
      }

      // 6. The design draft: a change described in words, drawn on the map, not yet code
      if (req.method === "GET" && pathname === "/api/draft") {
        sendJson(res, 200, { draft: engine.getDesignDraft() ?? null });
        return;
      }

      if (req.method === "POST" && pathname === "/api/draft") {
        const body = (await readJsonBody<unknown>(req)) as { levelId?: unknown; scope?: unknown; intent?: unknown } | null;
        const scope = body && typeof body === "object" ? parseDraftScope(body.scope) : null;
        if (!body || typeof body !== "object" || scope === null || (body.levelId !== undefined && typeof body.levelId !== "string")) {
          sendJson(res, 400, { error: "Send { intent, levelId?, scope? } as JSON.", errors: [{ code: "badRequest" }] });
          return;
        }
        const result = await engine.draftChange({ levelId: body.levelId as string | undefined, scope, intent: body.intent });
        if (!result.ok) {
          sendJson(res, draftErrorStatus(result.errors), { error: result.message, errors: result.errors });
          return;
        }
        sendJson(res, 200, { draft: result.draft });
        return;
      }

      if (req.method === "POST" && pathname === "/api/draft/cancel") {
        engine.cancelDraftChange();
        sendJson(res, 200, { draft: engine.getDesignDraft() ?? null });
        return;
      }

      if (req.method === "POST" && pathname === "/api/draft/redraw") {
        const result = await engine.redrawDraft();
        if (!result.ok) {
          sendJson(res, draftErrorStatus(result.errors), { error: result.message, errors: result.errors });
          return;
        }
        sendJson(res, 200, { draft: result.draft });
        return;
      }

      if (req.method === "DELETE" && pathname === "/api/draft") {
        const discarded = engine.discardDraftByUser();
        if (!discarded.ok) {
          sendJson(res, draftErrorStatus(discarded.errors), { error: discarded.message, errors: discarded.errors });
          return;
        }
        sendJson(res, 200, { draft: engine.getDesignDraft() ?? null });
        return;
      }

      // Undo and changes drawn by hand carry the draft they were made on: { seen: { revision, target } }.
      if (req.method === "POST" && pathname === "/api/draft/undo") {
        const result = engine.undoDraft(draftSeenOf(await readJsonBody<unknown>(req)));
        if (!result.ok) {
          sendJson(res, draftErrorStatus(result.errors), { error: result.message, errors: result.errors });
          return;
        }
        sendJson(res, 200, { draft: result.draft });
        return;
      }

      // A change drawn on the map itself: { delta, replaceEditId? }, checked like the AI's.
      if (req.method === "POST" && pathname === "/api/draft/edits") {
        const raw = await readJsonBody<unknown>(req);
        const body = raw as { delta?: unknown; replaceEditId?: unknown } | null;
        if (!body || typeof body !== "object" || !body.delta || typeof body.delta !== "object" ||
            (body.replaceEditId !== undefined && typeof body.replaceEditId !== "string")) {
          sendJson(res, 400, { error: "Send { delta, replaceEditId?, seen } as JSON.", errors: [{ code: "badRequest" }] });
          return;
        }
        const result = engine.tweakDraft({
          delta: body.delta as DesignDelta,
          replaceEditId: body.replaceEditId as string | undefined,
          seen: draftSeenOf(raw)
        });
        if (!result.ok) {
          sendJson(res, draftErrorStatus(result.errors), { error: result.message, errors: result.errors });
          return;
        }
        sendJson(res, 200, { draft: result.draft ?? null });
        return;
      }

      // A part elsewhere on the map the draft needs: { include, seen } lets the build reach into it, or not.
      const alsoAction = req.method === "POST" ? /^\/api\/draft\/also\/([^/]+)$/.exec(pathname) : null;
      if (alsoAction) {
        let layerId: string;
        try {
          layerId = decodeURIComponent(alsoAction[1]!);
        } catch {
          sendJson(res, 400, { error: "The layer id is not valid.", errors: [{ code: "badRequest" }] });
          return;
        }
        const raw = await readJsonBody<unknown>(req);
        const include = raw && typeof raw === "object" ? (raw as { include?: unknown }).include : undefined;
        if (typeof include !== "boolean") {
          sendJson(res, 400, { error: "Send { include, seen } as JSON.", errors: [{ code: "badRequest" }] });
          return;
        }
        const result = engine.includeAlsoAffected({ layerId, include, seen: draftSeenOf(raw) });
        if (!result.ok) {
          sendJson(res, draftErrorStatus(result.errors), { error: result.message, errors: result.errors });
          return;
        }
        sendJson(res, 200, { draft: result.draft });
        return;
      }
      const editAction = req.method === "POST" ? /^\/api\/draft\/edits\/([^/]+)\/(keep|drop)$/.exec(pathname) : null;
      if (editAction) {
        let editId: string;
        try {
          editId = decodeURIComponent(editAction[1]!);
        } catch {
          sendJson(res, 400, { error: "The edit id is not valid.", errors: [{ code: "badRequest" }] });
          return;
        }
        const result = editAction[2] === "keep" ? engine.keepDraftEdit(editId) : engine.dropDraftEdit(editId);
        if (!result.ok) {
          sendJson(res, draftErrorStatus(result.errors), { error: result.message, errors: result.errors });
          return;
        }
        sendJson(res, 200, { draft: result.draft ?? null });
        return;
      }

      // 7. Autonomous Agent Execution (Worktree -> PR or Local Working Tree)
      if (
        req.method === "POST" &&
        (pathname === "/api/apply" || pathname === "/api/apply-changes")
      ) {
        const body = await readJsonBody<ApplyChangesRequest>(req);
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

      if (req.method === "POST" && pathname === "/api/pr/merge") {
        const body = await readJsonBody<{
          prNumber?: number;
          mergeMethod?: "squash" | "merge" | "rebase";
        }>(req);
        const currentSnap = await engine.getSnapshot();
        const prNum = body.prNumber ?? currentSnap.target.prMetadata?.number;
        if (!prNum) {
          sendJson(res, 400, { error: "No active Pull Request number to merge." });
          return;
        }
        const merged = await mergeForgePullRequest({
          repoPath: currentSnap.target.repoPath,
          forge: currentSnap.target.forge,
          prNumber: prNum,
          mergeMethod: body.mergeMethod ?? "squash"
        });
        const refreshedSnap = await engine.refresh();
        sendJson(res, 200, {
          ...merged,
          snapshot: refreshedSnap
        });
        return;
      }

      // 7. Connected User Profile Identity & Sign-In / Sign-Out API
      if (req.method === "GET" && pathname === "/api/auth/status") {
        const snap = await engine.getSnapshot();
        const refreshParam = reqUrl.searchParams.get("refresh");
        const forceRefresh = refreshParam === "1" || refreshParam === "true";
        const status = await resolveConnectedAccounts({
          cwd: snap.target.repoPath,
          forge: snap.target.forge,
          forceRefresh
        });
        sendJson(res, 200, status);
        return;
      }

      if (req.method === "POST" && pathname === "/api/auth/disconnect") {
        const body = await readJsonBody<{ provider?: string }>(req);
        if (body.provider !== "github" && body.provider !== "azdo") {
          sendJson(res, 400, { error: 'provider must be "github" or "azdo".' });
          return;
        }

        if (body.provider === "github") {
          saveStoreSettings({
            forges: {
              githubToken: null,
              disconnectedProviders: { github: true }
            }
          });
          saveStoredTokens({ githubToken: undefined });
        } else {
          saveStoreSettings({
            forges: {
              azureDevOpsPat: null,
              disconnectedProviders: { azdo: true }
            }
          });
          saveStoredTokens({ azdoToken: undefined });
        }

        invalidateConnectedAccountsCache();
        invalidateCapabilitiesCache();

        const snap = await engine.getSnapshot();
        const status = await resolveConnectedAccounts({
          cwd: snap.target.repoPath,
          forge: snap.target.forge,
          forceRefresh: true
        });
        broadcastSse("auth_status", status);
        sendJson(res, 200, status);
        return;
      }

      if (req.method === "POST" && pathname === "/api/auth/connect") {
        const body = await readJsonBody<{
          provider?: string;
          mode?: "ambient" | "token" | "web";
          token?: string;
          hostOrOrg?: string;
        }>(req);
        if (body.provider !== "github" && body.provider !== "azdo") {
          sendJson(res, 400, { error: 'provider must be "github" or "azdo".' });
          return;
        }

        const mode = body.mode ?? "ambient";
        const trimmedToken = body.token?.trim();
        const trimmedHostOrOrg = body.hostOrOrg?.trim();
        const shouldSaveToken = mode === "token" && Boolean(trimmedToken);

        if (body.provider === "github") {
          const normalizedHost = trimmedHostOrOrg
            ? normalizeGitHubHost(trimmedHostOrOrg)
            : undefined;
          saveStoreSettings({
            forges: {
              disconnectedProviders: { github: false },
              ...(shouldSaveToken ? { githubToken: trimmedToken } : {}),
              ...(normalizedHost ? { githubEnterpriseHost: normalizedHost } : {})
            }
          });
          if (shouldSaveToken && trimmedToken) {
            saveStoredTokens({ githubToken: trimmedToken });
          }
        } else {
          const normalizedOrg = trimmedHostOrOrg
            ? normalizeAzdoOrgUrl(trimmedHostOrOrg)
            : undefined;
          saveStoreSettings({
            forges: {
              disconnectedProviders: { azdo: false },
              ...(shouldSaveToken ? { azureDevOpsPat: trimmedToken } : {}),
              ...(normalizedOrg ? { azureDevOpsDefaultOrgUrl: normalizedOrg } : {})
            }
          });
          if (shouldSaveToken && trimmedToken) {
            saveStoredTokens({ azdoToken: trimmedToken });
          }
        }

        invalidateConnectedAccountsCache();
        invalidateCapabilitiesCache();

        const snap = await engine.getSnapshot();

        if (mode === "web") {
          const currentSettings = loadStoreSettings();
          const effectiveHostOrOrg =
            body.provider === "github"
              ? trimmedHostOrOrg ||
                currentSettings.forges.githubEnterpriseHost ||
                (snap.target.forge.provider === "github"
                  ? snap.target.forge.host
                  : "github.com")
              : trimmedHostOrOrg ||
                currentSettings.forges.azureDevOpsDefaultOrgUrl ||
                (snap.target.forge.provider === "azdo"
                  ? snap.target.forge.orgUrl
                  : undefined);
          const webResult = startForgeWebLogin({
            provider: body.provider,
            hostOrOrg: effectiveHostOrOrg,
            cwd: snap.target.repoPath
          });
          const status = await resolveConnectedAccounts({
            cwd: snap.target.repoPath,
            forge: snap.target.forge,
            forceRefresh: true
          });
          sendJson(res, 200, {
            ...status,
            webFlowStarted: webResult.webFlowStarted,
            message: webResult.message
          });
          return;
        }

        const status = await resolveConnectedAccounts({
          cwd: snap.target.repoPath,
          forge: snap.target.forge,
          forceRefresh: true
        });
        broadcastSse("auth_status", status);
        sendJson(res, 200, status);
        return;
      }

      // 8. Settings, BYO-AI & Forge Connection Testing, and 1-Click Host Installation
      if (req.method === "GET" && pathname === "/api/settings") {
        const snap = await engine.getSnapshot();
        const resp = await buildSettingsResponse(snap.target.repoPath);
        sendJson(res, 200, resp);
        return;
      }

      if (req.method === "PUT" && pathname === "/api/settings") {
        const patch = await readJsonBody<Record<string, unknown>>(req);
        // The recent-targets list is kept by the engine as targets open, never by a settings save.
        delete patch.recentTargets;
        const before = loadStoreSettings();
        updateSettings(patch);
        // Preferences (language, theme, watcher) change neither the analysis nor the detected
        // tools and accounts, so saving them is instant and never re-runs either.
        const preferencesOnly = Object.keys(patch).every((key) => key === "preferences");
        if (!preferencesOnly) invalidateConnectedAccountsCache();
        const languageOnly = sameApartFromLanguage(before, loadStoreSettings());
        // Saving never waits for analysis: answer from the current snapshot and refresh behind it.
        const snap = await engine.getSnapshot();
        const resp = preferencesOnly
          ? await buildPreferencesSettingsResponse(snap.target.repoPath)
          : await buildSettingsResponse(snap.target.repoPath);
        sendJson(res, 200, resp);
        if (languageOnly) {
          // Only the prose depends on the language: after answering, it is re-derived from the
          // current analysis (cached or fallback text at once, AI text streamed in over SSE later),
          // and the code is never analysed again for it.
          setImmediate(() => void engine.switchLanguage().catch(() => undefined));
        } else if (!preferencesOnly) {
          void engine.refresh().catch(() => {
            // A failed background refresh keeps the previous snapshot; the next refresh retries.
          });
        }
        return;
      }

      if (req.method === "POST" && pathname === "/api/settings/test-ai") {
        const body = await readJsonBody<Record<string, unknown>>(req);
        const snap = await engine.getSnapshot();
        const result = await testAiProviderConnection(snap.target.repoPath, body);
        sendJson(res, 200, result);
        return;
      }

      if (req.method === "POST" && pathname === "/api/settings/test-forge") {
        const body = await readJsonBody<Record<string, unknown>>(req);
        const snap = await engine.getSnapshot();
        const requested = (body.provider ?? body.forge) as string | undefined;
        const targetProvider: "github" | "azdo" =
          requested === "azdo"
            ? "azdo"
            : requested === "github"
              ? "github"
              : snap.target.forge.provider === "azdo"
                ? "azdo"
                : "github";
        const forgesOverride =
          typeof body.forges === "object" && body.forges !== null
            ? (body.forges as Record<string, unknown>)
            : body;
        const result = await testForgeProviderConnection(
          snap.target.repoPath,
          targetProvider,
          forgesOverride
        );
        sendJson(res, 200, result);
        return;
      }

      if (req.method === "GET" && pathname === "/api/integrations") {
        sendJson(res, 200, { tools: listIntegrationTools() });
        return;
      }

      if (
        req.method === "POST" &&
        (pathname === "/api/integrations/install" || pathname === "/api/integrations/uninstall")
      ) {
        const body = await readJsonBody<{
          tool?: string | string[];
          target?: string;
          integration?: string;
        }>(req);
        const requested = body.tool ?? body.target ?? body.integration;
        const removing = pathname.endsWith("/uninstall");
        let result;
        try {
          result = removing
            ? uninstallIntegrations(requested)
            : installIntegrations(requested ?? "both");
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          sendJson(res, 400, { ok: false, message, error: message });
          return;
        } finally {
          invalidateSettingsProbes();
        }
        sendJson(res, 200, {
          ok: result.ok,
          target: requested,
          installedPath: result.paths[0],
          results: result.results,
          details: result.details,
          message: result.details,
          tools: listIntegrationTools()
        });
        return;
      }

      // 8. Static Built UI Assets
      const staticDir = options.staticDir ?? resolveDefaultStaticDir();
      if (staticDir) {
        const relReq = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
        const resolvedAsset = path.resolve(staticDir, relReq);
        if (
          resolvedAsset.startsWith(path.resolve(staticDir)) &&
          fs.existsSync(resolvedAsset) &&
          fs.statSync(resolvedAsset).isFile()
        ) {
          const ext = path.extname(resolvedAsset).toLowerCase();
          res.writeHead(200, {
            "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream",
            "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
          });
          fs.createReadStream(resolvedAsset).pipe(res);
          return;
        }

        // SPA fallback to index.html for non-API routes
        if (!pathname.startsWith("/api/")) {
          const indexFile = path.join(staticDir, "index.html");
          if (fs.existsSync(indexFile)) {
            res.writeHead(200, {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-cache"
            });
            fs.createReadStream(indexFile).pipe(res);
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
    } catch (err: unknown) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : String(err)
      });
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(requestedPort, host, () => resolve());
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
      // Answers being written would hold the server open until their model's time limit.
      for (const ask of activeAsks) ask.abort();
      activeAsks.clear();
      for (const client of sseClients) {
        try {
          client.end();
        } catch {
          // Ignore close error
        }
      }
      sseClients.clear();
      engine.dispose();
      const closed = new Promise<void>((resolve) => server.close(() => resolve()));
      // Requests still open (an answer stream ending, a keep-alive socket) never hold shutdown up.
      server.closeAllConnections();
      await closed;
    }
  };
}

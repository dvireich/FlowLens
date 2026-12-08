import { startMoleCodeServer, type RunningMoleCodeServer } from "../server/http-server.js";
import type { DeepQuestionRequest, MoleCodeSnapshot } from "../core/types.js";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const MCP_TOOLS = [
  {
    name: "molecode_open",
    description:
      "Start or update the interactive MoleCode visual server for a repository path, branch, branch comparison, GitHub PR URL, or Azure DevOps PR URL, returning the live loopback URL and a summary of its architecture layers.",
    inputSchema: {
      type: "object",
      properties: {
        target: {
          type: "string",
          description:
            "Optional repo path, #123, owner/repo#123, GitHub PR/branch/compare URL, or Azure DevOps PR/repo URL."
        },
        baseRef: {
          type: "string",
          description: "Optional base branch/ref when comparing a branch."
        }
      }
    }
  },
  {
    name: "molecode_summary",
    description:
      "Analyze a repository, branch, or Pull Request (GitHub or Azure DevOps) and return its top-level architecture layers with why each calls the other, the diff stats (+added / ~modified / -removed), and improvement recommendations.",
    inputSchema: {
      type: "object",
      properties: {
        target: {
          type: "string",
          description:
            "Optional repo path, #123, GitHub PR/branch/compare URL, or Azure DevOps PR URL."
        },
        baseRef: {
          type: "string",
          description: "Optional base branch/ref."
        }
      }
    }
  },
  {
    name: "molecode_pending_feedback",
    description:
      "Retrieve user-pinned change instructions and Improvement Hotspot recommendations from the active MoleCode visual graph so the coding agent can implement them.",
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
    name: "molecode_ask",
    description:
      "Ask a grounded deep architectural question about a specific stage, class/module node, method, dependency arrow, or improvement hotspot in MoleCode.",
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
    name: "molecode_refresh",
    description:
      "Refresh the live MoleCode architectural graph and broadcast the updated diff over SSE to all connected browser/Canvas viewers.",
    inputSchema: {
      type: "object",
      properties: {}
    }
  }
];

function formatSnapshotSummaryMarkdown(snap: MoleCodeSnapshot, url?: string): string {
  const lines: string[] = [
    `# MoleCode: ${snap.target.displayLabel}`,
    url ? `Live Interactive Graph: ${url}` : "",
    `Forge: ${snap.target.forge.provider.toUpperCase()} (${snap.target.forge.fullName})`,
    `Stats: ${snap.stats.totalNodes} components, ${snap.stats.totalEdges} edges | Diff: +${snap.stats.addedNodes} added, ~${snap.stats.modifiedNodes} modified, -${snap.stats.removedNodes} removed | ✨ ${snap.stats.improvementsCount} improvements`,
    "",
    snap.mainFlow.narrative,
    ...(snap.architecture?.layers.length ? ["", "## Layers"] : []),
    ...(snap.architecture?.layers ?? []).map((layer) => {
      const nameOf = (id: string) => snap.architecture!.layers.find((l) => l.id === id)?.name ?? id;
      const calls = layer.calls.map((c) => `\n  - → ${nameOf(c.toLayerId)}${c.why ? `: ${c.why}` : ""}`).join("");
      return `- **${layer.name}** (\`${layer.id}\`, ${layer.moduleCount} modules) — ${layer.purpose}${calls}`;
    })
  ];

  if (snap.improvements.length > 0) {
    lines.push("", "## Improvements");
    for (const imp of snap.improvements) {
      lines.push(
        `- **[${imp.severity.toUpperCase()}] ${imp.title}** (\`${imp.id}\`)\n  - What to change: ${imp.whatToChange}\n  - Why it matters: ${imp.whyItMatters}`
      );
    }
  }

  return lines.filter(Boolean).join("\n");
}

export async function runMcpStdioServer(initialCwd = process.cwd()): Promise<void> {
  let activeServer: RunningMoleCodeServer | null = null;
  let framingMode: "line" | "content-length" | null = null;

  const ensureServer = async (
    target?: string,
    baseRef?: string
  ): Promise<RunningMoleCodeServer> => {
    if (!activeServer) {
      activeServer = await startMoleCodeServer({
        initialTarget: {
          cwd: initialCwd,
          input: target,
          base: baseRef
        }
      });
    } else if (target !== undefined || baseRef !== undefined) {
      await activeServer.engine.loadTarget({
        cwd: initialCwd,
        input: target ?? "",
        base: baseRef
      });
    }
    return activeServer;
  };

  const writeResponse = (msg: Record<string, unknown>): void => {
    const json = JSON.stringify(msg);
    if (framingMode === "content-length") {
      const byteLen = Buffer.byteLength(json, "utf8");
      process.stdout.write(`Content-Length: ${byteLen}\r\n\r\n${json}`);
    } else {
      process.stdout.write(`${json}\n`);
    }
  };

  const handleRequest = async (req: JsonRpcRequest): Promise<void> => {
    if (req.id === undefined || req.id === null) {
      // Notification (e.g. notifications/initialized) — no response required
      return;
    }

    try {
      if (req.method === "initialize") {
        const clientVersion =
          (req.params?.protocolVersion as string | undefined) ?? "2024-11-05";
        writeResponse({
          jsonrpc: "2.0",
          id: req.id,
          result: {
            protocolVersion: clientVersion,
            capabilities: {
              tools: {}
            },
            serverInfo: {
              name: "molecode",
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
        const args = (req.params?.arguments ?? {}) as Record<string, unknown>;

        if (toolName === "molecode_open") {
          const srv = await ensureServer(
            args.target as string | undefined,
            args.baseRef as string | undefined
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

        if (toolName === "molecode_summary") {
          const srv = await ensureServer(
            args.target as string | undefined,
            args.baseRef as string | undefined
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

        if (toolName === "molecode_pending_feedback") {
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

        if (toolName === "molecode_ask") {
          const srv = await ensureServer();
          const answer = await srv.engine.askQuestion({
            elementType: args.elementType as DeepQuestionRequest["elementType"],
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

        if (toolName === "molecode_refresh") {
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
    } catch (err: unknown) {
      writeResponse({
        jsonrpc: "2.0",
        id: req.id,
        error: {
          code: -32000,
          message: err instanceof Error ? err.message : String(err)
        }
      });
    }
  };

  let buffer = Buffer.alloc(0);

  const drainBuffer = (): void => {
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
        const jsonBody = buffer
          .subarray(headerEnd + 4, totalNeeded)
          .toString("utf8");
        buffer = buffer.subarray(totalNeeded);
        try {
          void handleRequest(JSON.parse(jsonBody) as JsonRpcRequest);
        } catch {
          // Ignore malformed JSON frame
        }
      } else {
        const nlIdx = buffer.indexOf("\n");
        if (nlIdx === -1) return;
        const line = buffer.subarray(0, nlIdx).toString("utf8").trim();
        buffer = buffer.subarray(nlIdx + 1);
        if (!line) continue;
        framingMode = framingMode ?? "line";
        try {
          void handleRequest(JSON.parse(line) as JsonRpcRequest);
        } catch {
          // Ignore malformed line
        }
      }
    }
  };

  process.stdin.on("data", (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk]);
    drainBuffer();
  });

  const shutdown = async (): Promise<void> => {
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

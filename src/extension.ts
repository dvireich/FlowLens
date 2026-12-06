// FlowLens Native GitHub Copilot Extension & Canvas
// IMPORTANT: stdout is reserved for JSON-RPC. Never call console.log here!

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CanvasError, createCanvas, joinSession } from "@microsoft/copilot-sdk/extension";
import { startFlowLensServer, type RunningFlowLensServer } from "./server/http-server.js";

function isShadowedByProjectExtension(): boolean {
  try {
    const norm = (p: string) =>
      path.resolve(p.replace(/^\\\\\?\\/, "")).toLowerCase();
    const selfPath = norm(fileURLToPath(import.meta.url));
    const projectExtPath = norm(
      path.join(process.cwd(), ".github", "extensions", "flowlens", "extension.mjs")
    );
    return selfPath !== projectExtPath && fs.existsSync(projectExtPath);
  } catch {
    return false;
  }
}

interface InstanceEntry {
  server: RunningFlowLensServer;
  targetInput?: string;
}

const instances = new Map<string, InstanceEntry>();
let sharedWorkspaceServer: RunningFlowLensServer | null = null;

function resolveExtensionDefaultCwd(): string {
  return process.cwd();
}

async function getOrStartInstance(
  instanceId: string,
  input?: {
    target?: string;
    pr?: string | number;
    branch?: string;
    baseRef?: string;
  }
): Promise<InstanceEntry> {
  const cwd = resolveExtensionDefaultCwd();
  const resolvedInput =
    input?.target ?? (input?.pr !== undefined ? `#${String(input.pr).replace(/^#/, "")}` : undefined);

  let entry = instances.get(instanceId);
  if (!entry) {
    const server = await startFlowLensServer({
      port: 0,
      host: "127.0.0.1",
      initialTarget: {
        cwd,
        input: resolvedInput,
        branch: input?.branch,
        base: input?.baseRef
      }
    });
    entry = { server, targetInput: resolvedInput };
    instances.set(instanceId, entry);
  } else if (resolvedInput !== undefined || input?.branch !== undefined || input?.baseRef !== undefined) {
    await entry.server.engine.loadTarget({
      cwd,
      input: resolvedInput ?? "",
      branch: input?.branch,
      base: input?.baseRef
    });
    entry.targetInput = resolvedInput;
  }
  return entry;
}

async function getSharedServer(): Promise<RunningFlowLensServer> {
  const firstCanvas = instances.values().next().value as InstanceEntry | undefined;
  if (firstCanvas) {
    return firstCanvas.server;
  }
  if (!sharedWorkspaceServer) {
    sharedWorkspaceServer = await startFlowLensServer({
      port: 0,
      host: "127.0.0.1",
      initialTarget: { cwd: resolveExtensionDefaultCwd() }
    });
  }
  return sharedWorkspaceServer;
}

const flowlensCanvas = createCanvas({
  id: "flowlens",
  displayName: "FlowLens",
  description:
    "Interactive Main System Flow, Visual Architecture Diff, Violet Improvement Hotspots, Deep Q&A, and Click-to-Change PR Canvas for repositories, branches, and GitHub/Azure DevOps PRs.",
  inputSchema: {
    type: "object",
    properties: {
      target: {
        type: "string",
        description:
          "Optional repository path, #123, owner/repo#123, GitHub PR/branch/compare URL, or Azure DevOps PR/repo URL."
      },
      pr: {
        type: ["string", "number"],
        description: "Optional Pull Request number or URL."
      },
      branch: {
        type: "string",
        description: "Optional branch name to inspect without checking it out."
      },
      baseRef: {
        type: "string",
        description: "Optional base branch/ref for comparison."
      }
    },
    additionalProperties: false
  },
  actions: [
    {
      name: "load_target",
      description:
        "Switch the open FlowLens canvas to another repository path, branch, branch comparison, GitHub PR, or Azure DevOps PR.",
      inputSchema: {
        type: "object",
        properties: {
          target: { type: "string" },
          branch: { type: "string" },
          baseRef: { type: "string" }
        },
        additionalProperties: false
      },
      handler: async (ctx) => {
        const entry = instances.get(ctx.instanceId);
        if (!entry) {
          throw new CanvasError(
            "instance_not_found",
            `FlowLens canvas instance '${ctx.instanceId}' is not open.`
          );
        }
        const input = (ctx.input ?? {}) as {
          target?: string;
          branch?: string;
          baseRef?: string;
        };
        const snap = await entry.server.engine.loadTarget({
          cwd: resolveExtensionDefaultCwd(),
          input: input.target ?? "",
          branch: input.branch,
          base: input.baseRef
        });
        return {
          url: entry.server.url,
          target: snap.target.displayLabel,
          forge: snap.target.forge.provider,
          stats: snap.stats
        };
      }
    },
    {
      name: "get_snapshot",
      description:
        "Return the current Main System Flow, diff summary, and Violet Improvement Recommendations from this FlowLens canvas.",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false
      },
      handler: async (ctx) => {
        const entry = instances.get(ctx.instanceId);
        if (!entry) {
          throw new CanvasError(
            "instance_not_found",
            `FlowLens canvas instance '${ctx.instanceId}' is not open.`
          );
        }
        const snap = await entry.server.engine.getSnapshot();
        return {
          target: snap.target.displayLabel,
          forge: snap.target.forge,
          stats: snap.stats,
          mainFlow: snap.mainFlow,
          improvements: snap.improvements,
          pinnedChanges: snap.pinnedChanges
        };
      }
    },
    {
      name: "get_pending_feedback",
      description:
        "Read user-pinned change instructions and queued Improvement Cards from this FlowLens canvas.",
      inputSchema: {
        type: "object",
        properties: {
          clearAfterRead: { type: "boolean" }
        },
        additionalProperties: false
      },
      handler: async (ctx) => {
        const entry = instances.get(ctx.instanceId);
        if (!entry) {
          throw new CanvasError(
            "instance_not_found",
            `FlowLens canvas instance '${ctx.instanceId}' is not open.`
          );
        }
        const feedback = entry.server.engine.getPendingFeedback();
        const input = (ctx.input ?? {}) as { clearAfterRead?: boolean };
        if (input.clearAfterRead) {
          entry.server.engine.clearPinnedChanges();
        }
        return feedback;
      }
    },
    {
      name: "refresh",
      description: "Re-analyze the target repository/PR and refresh the live FlowLens canvas.",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false
      },
      handler: async (ctx) => {
        const entry = instances.get(ctx.instanceId);
        if (!entry) {
          throw new CanvasError(
            "instance_not_found",
            `FlowLens canvas instance '${ctx.instanceId}' is not open.`
          );
        }
        const snap = await entry.server.engine.refresh();
        return {
          refreshedAt: snap.generatedAt,
          target: snap.target.displayLabel,
          stats: snap.stats
        };
      }
    }
  ],
  open: async (ctx) => {
    const input = (ctx.input ?? undefined) as
      | {
          target?: string;
          pr?: string | number;
          branch?: string;
          baseRef?: string;
        }
      | undefined;
    const entry = await getOrStartInstance(ctx.instanceId, input);
    const snap = await entry.server.engine.getSnapshot();
    return {
      title: `FlowLens · ${snap.target.repoName}`,
      status: snap.target.displayLabel,
      url: entry.server.url
    };
  },
  onClose: async (ctx) => {
    const entry = instances.get(ctx.instanceId);
    if (entry) {
      instances.delete(ctx.instanceId);
      await entry.server.close();
    }
  }
});

if (isShadowedByProjectExtension()) {
  // Project-scoped .github/extensions/flowlens is active in this workspace;
  // avoid registering duplicate tool/canvas IDs from the global user copy.
  await joinSession({});
} else {
  await joinSession({
    canvases: {
      definitions: [flowlensCanvas]
    },
    tools: {
      definitions: [
        {
          name: "flowlens_open",
        description:
          "Start FlowLens for a repository path, branch, comparison, GitHub PR, or Azure DevOps PR and return its live loopback URL + Main System Flow overview. Also use open_canvas with canvasId 'flowlens' to embed directly in the Copilot side panel.",
        parameters: {
          type: "object",
          properties: {
            target: {
              type: "string",
              description:
                "Optional repo path, #123, owner/repo#123, GitHub PR/branch/compare URL, or Azure DevOps PR/repo URL."
            },
            branch: { type: "string" },
            baseRef: { type: "string" }
          },
          additionalProperties: false
        },
        handler: async (args: {
          target?: string;
          branch?: string;
          baseRef?: string;
        }) => {
          const srv = await getSharedServer();
          if (args.target || args.branch || args.baseRef) {
            await srv.engine.loadTarget({
              cwd: resolveExtensionDefaultCwd(),
              input: args.target ?? "",
              branch: args.branch,
              base: args.baseRef
            });
          }
          const snap = await srv.engine.getSnapshot();
          return JSON.stringify(
            {
              url: srv.url,
              target: snap.target.displayLabel,
              forge: snap.target.forge,
              stats: snap.stats,
              mainFlowNarrative: snap.mainFlow.narrative,
              stages: snap.mainFlow.stages.map((s) => ({
                id: s.id,
                title: s.title,
                diffCounts: s.diffCounts,
                improvements: s.improvementIds.length
              })),
              improvementsCount: snap.improvements.length
            },
            null,
            2
          );
        }
      },
      {
        name: "flowlens_summary",
        description:
          "Extract the grounded Main System Flow, architectural Git/PR diff blast radius, and Violet Improvement Recommendations for a repository, branch, or Pull Request.",
        parameters: {
          type: "object",
          properties: {
            target: { type: "string" },
            baseRef: { type: "string" }
          },
          additionalProperties: false
        },
        handler: async (args: { target?: string; baseRef?: string }) => {
          const srv = await getSharedServer();
          if (args.target || args.baseRef) {
            await srv.engine.loadTarget({
              cwd: resolveExtensionDefaultCwd(),
              input: args.target ?? "",
              base: args.baseRef
            });
          }
          const snap = await srv.engine.getSnapshot();
          return JSON.stringify(
            {
              target: snap.target.displayLabel,
              forge: snap.target.forge,
              stats: snap.stats,
              mainFlow: snap.mainFlow,
              improvements: snap.improvements
            },
            null,
            2
          );
        }
      },
      {
        name: "flowlens_pending_feedback",
        description:
          "Retrieve user-pinned change instructions and Improvement Hotspot cards queued in FlowLens so you can implement them.",
        parameters: {
          type: "object",
          properties: {
            clearAfterRead: { type: "boolean" }
          },
          additionalProperties: false
        },
        handler: async (args: { clearAfterRead?: boolean }) => {
          const srv = await getSharedServer();
          const feedback = srv.engine.getPendingFeedback();
          if (args.clearAfterRead) {
            srv.engine.clearPinnedChanges();
          }
          return JSON.stringify(feedback, null, 2);
        }
      }
    ]
  }
  });
}

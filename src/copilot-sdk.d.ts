declare module "@microsoft/copilot-sdk/extension" {
  export interface CanvasOpenContext {
    sessionId: string;
    extensionId: string;
    canvasId: string;
    instanceId: string;
    input?: unknown;
    host?: unknown;
  }

  export interface CanvasCloseContext {
    sessionId: string;
    extensionId: string;
    canvasId: string;
    instanceId: string;
    host?: unknown;
  }

  export interface CanvasActionContext {
    sessionId: string;
    extensionId: string;
    canvasId: string;
    instanceId: string;
    actionName: string;
    input?: unknown;
    host?: unknown;
  }

  export interface CanvasAction {
    name: string;
    description?: string;
    inputSchema?: Record<string, unknown>;
    handler: (ctx: CanvasActionContext) => Promise<unknown> | unknown;
  }

  export interface CanvasOptions {
    id: string;
    displayName: string;
    description: string;
    icon?: string;
    inputSchema?: Record<string, unknown>;
    actions?: CanvasAction[];
    open: (
      ctx: CanvasOpenContext
    ) =>
      | Promise<{ url?: string; title?: string; status?: string }>
      | { url?: string; title?: string; status?: string };
    onClose?: (ctx: CanvasCloseContext) => Promise<void> | void;
  }

  export class Canvas {
    readonly declaration: Record<string, unknown>;
  }

  export class CanvasError extends Error {
    readonly code: string;
    constructor(code: string, message: string);
  }

  export function createCanvas(options: CanvasOptions): Canvas;

  export interface ExtensionToolDefinition<TArgs = any> {
    name: string;
    description: string;
    parameters?: Record<string, unknown>;
    handler: (
      args: TArgs,
      invocation: { sessionId: string; toolCallId: string; toolName: string }
    ) => Promise<unknown> | unknown;
  }

  export interface JoinedSession {
    readonly sessionId: string;
    readonly workspacePath?: string;
    log: (
      message: string,
      options?: { level?: "info" | "warning" | "error"; ephemeral?: boolean }
    ) => Promise<void>;
  }

  export function joinSession(config?: {
    canvases?: { definitions?: readonly Canvas[] };
    tools?: { definitions?: readonly ExtensionToolDefinition[] };
    hooks?: { handlers?: Record<string, unknown> };
    requestedEnvironmentVariables?: string[];
  }): Promise<JoinedSession>;
}

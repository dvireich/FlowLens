// Stands in for `@microsoft/copilot-sdk/extension` so the built extension can run outside Copilot.
// It keeps what the extension registers, the way the Copilot host would.

export class CanvasError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function createCanvas(definition) {
  return definition;
}

export async function joinSession(config) {
  globalThis.__molecodeSession = config ?? {};
  return {};
}

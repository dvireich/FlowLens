// Runs an installed MoleCode extension the way Copilot does: its own process, started in a folder
// that is not the repository (Copilot uses the chat's scratch folder), and opens its canvas.
// Usage: node extension-host.mjs <extension.mjs> <canvas target>
// Prints one JSON line `{ "url": … }` once the canvas is open, then serves until it is killed.
import { register, registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

const [extensionPath, target] = process.argv.slice(2);
const fakeSdk = pathToFileURL(path.join(import.meta.dirname, "fake-copilot-sdk.mjs")).href;
const SDK = "@microsoft/copilot-sdk/extension";

if (typeof registerHooks === "function") {
  registerHooks({
    resolve: (specifier, context, next) =>
      specifier === SDK ? { url: fakeSdk, shortCircuit: true } : next(specifier, context)
  });
} else {
  const hooks = `
export async function resolve(specifier, context, next) {
  if (specifier === ${JSON.stringify(SDK)}) {
    return { url: ${JSON.stringify(fakeSdk)}, shortCircuit: true };
  }
  return next(specifier, context);
}`;
  register(`data:text/javascript,${encodeURIComponent(hooks)}`);
}

await import(pathToFileURL(extensionPath).href);

const canvas = globalThis.__molecodeSession?.canvases?.definitions?.find((c) => c.id === "molecode");
if (!canvas) {
  console.error("The extension registered no molecode canvas.");
  process.exit(2);
}
const opened = await canvas.open({ instanceId: "e2e", input: target ? { target } : undefined });
process.stdout.write(`${JSON.stringify({ url: opened.url, status: opened.status })}\n`);

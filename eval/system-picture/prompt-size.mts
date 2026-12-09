// Prints the size of the architecture prompt MoleCode would send for a repository (no model call).
//   node scratch/run.mjs eval/system-picture/prompt-size.mts <repoPath>
import { MoleCodeEngine } from "../../src/core/engine.ts";
import { buildArchitectureOperationInput } from "../../src/core/architecture-operation.ts";
import { buildDeterministicArchitectureDraft } from "../../src/core/architecture-clustering.ts";

const repo = process.argv[2]!;
process.env.MOLECODE_DISABLE_BG_AI = "1";
const engine = new MoleCodeEngine({ initialTarget: { cwd: repo }, watch: false, language: "en", prefetchLanguages: false });
await engine.initialize();
const evidence = (engine as unknown as { latestArchitectureEvidence: Parameters<typeof buildArchitectureOperationInput>[0] }).latestArchitectureEvidence;
const { input } = buildArchitectureOperationInput(evidence, buildDeterministicArchitectureDraft(evidence));
const json = JSON.stringify(input);
const part = (k: keyof typeof input) => JSON.stringify(input[k] ?? "").length;
console.log(`modules ${evidence.modules.length}, units ${input.units.length}, input ${json.length} chars`);
console.log(`units ${part("units")}, draft ${part("draft")}, flows ${part("flows")}, runtime ${part("runtime")}`);
console.log(`unit runtime total ${input.units.reduce((n, u) => n + JSON.stringify(u.runtime ?? "").length, 0)}`);
engine.dispose();
process.exit(0);

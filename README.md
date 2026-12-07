<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/molecode-logo.svg">
    <img alt="MoleCode" src="assets/brand/molecode-logo-light.svg" width="360">
  </picture>
</p>

<h3 align="center">The tool for Layer-Driven Design</h3>

<p align="center"><sub>Layer-Driven Design, created by <a href="https://github.com/dvireich">Dvir Reich</a></sub></p>

<p align="center">
  <a href="./LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-violet.svg"></a>
</p>

Engineers explain software in layers: this layer calls that one, and you go deeper only where it matters. **MoleCode** turns any repository into that map, from the big picture down to the code, and draws every pull request, plan and improvement as a layer over it. Dig to any depth, ask about anything you see, and change the design with a click: an agent writes the code and opens a pull request that arrives as a new layer.

<p align="center"><b><a href="docs/layer-driven-design.md">Read the Layer-Driven Design manifesto →</a></b></p>

<p align="center">
  <img alt="A base map of layers with a change, a plan and a proposal floating over it as glass layers, and a dig into one layer that opens its own map." src="docs/layer-driven-design.svg" width="880">
</p>

<p align="center"><b>Works with</b></p>

| <img src="assets/brand/tools/copilot.svg" width="36" alt=""><br>GitHub Copilot | <img src="assets/brand/tools/claude-code.svg" width="36" alt=""><br>Claude Code | <img src="assets/brand/tools/codex.svg" width="36" alt=""><br>OpenAI Codex | <img src="assets/brand/tools/cursor.svg" width="36" alt=""><br>Cursor | <img src="assets/brand/tools/windsurf.svg" width="36" alt=""><br>Windsurf | <img src="assets/brand/tools/vscode.svg" width="36" alt=""><br>VS Code | <img src="assets/brand/tools/gemini.svg" width="36" alt=""><br>Gemini CLI | <img src="assets/brand/tools/claude-desktop.svg" width="36" alt=""><br>Claude Desktop | <img src="assets/brand/tools/aider.svg" width="36" alt=""><br>Aider |
|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|

Pull requests on **GitHub** and **Azure DevOps**. One command adds MoleCode to every tool on your machine: `npx github:dvireich/MoleCode install` ([details](docs/integrations.md)).

---

## ✨ Key Capabilities

1. **Main System Flow (Default Landing View)**
   - Opens directly on the **end-to-end Main System Flow** of the repository, strictly grounded in real extracted modules, files, and call edges (zero hallucinated symbols).
   - Click any flow stage to drill straight into its underlying classes, services, interfaces, fields/DTOs, and call paths.
2. **Visual Diff Review at a Glance (`Working Tree`, `Branch vs Base`, `GitHub PR`, `Azure DevOps PR`)**
   - **Solid Emerald Green** = `+ Added` components, methods, fields, and newly wired call arrows.
   - **Glowing Amber** = `~ Modified` components with semantic member change summaries and inline unified diff hunks.
   - **Dashed Rose Red** = `- Removed` classes, deleted methods, and severed call paths reconstructed from the baseline ref.
   - Resolves **Interface → Concrete Implementation (DI)** links across C#, TypeScript/JavaScript, and Python so call flows never stop at interfaces.
   - Inspects branches and PRs directly from Git refs (`git ls-tree` / `git show` / `git diff`) **without checking out or touching your working tree**.
3. **Proactive Violet Improvement Hotspots (`✨ Improvement Cards`)**
   - Highlights architectural improvement opportunities (layer bypasses, circular dependencies, unguarded external I/O boundaries, high-coupling hotspots, untested diff flows) in a distinct **Vivid Violet** aura.
   - Each card explains **What to change** and **Why it matters**, with **1-Click Apply & Create PR** or **Add to Review Queue**.
4. **Deep Contextual Q&A Anywhere on the Graph**
   - Click any Flow Stage, Class/Service, Method, Arrow, or Improvement Hotspot and ask deep architectural questions in English or Hebrew, grounded in exact source code, inbound callers, outbound callees, and diff hunks.
5. **Click-to-Change → Isolated Worktree Agent → Pull Request → Live Graph Refresh**
   - Pin change instructions across multiple nodes/edges, click **Run Agent & Create PR**, and MoleCode runs your coding agent inside an isolated `git worktree`, creates a Pull Request on **GitHub** or **Azure DevOps**, and **live-switches the graph via SSE** to display the newly created PR's architectural diff!
6. **Universal Cross-Platform & Bring-Your-Own-AI**
   - Runs identically on **macOS, Linux, and Windows** with **zero mandatory CLI prerequisites**.
   - Authenticates to **GitHub** and **Azure DevOps** (`dev.azure.com` & `*.visualstudio.com`) automatically via environment tokens, `git credential fill` (reusing your existing Git Credential Manager / macOS Keychain login), or `gh`/`az` fallbacks, plus optional `@azure-devops/mcp` integration.
   - Works with **GitHub Copilot CLI**, **Claude Code**, **OpenAI Codex CLI**, **Gemini CLI**, **Cursor agent CLI**, **Aider**, **OpenAI / Ollama / Compatible endpoints**, **Anthropic**, **Gemini**, **Custom CLI**, or **MCP Host mode** ([how each agent is run](docs/integrations.md#your-tool-as-molecodes-agent)).

---

## 🚀 Quick Start

### 1. Run Directly via CLI (`npx`)

```bash
# Visualize current repository (Working Tree vs HEAD)
npx github:dvireich/MoleCode

# Visualize any branch vs main without checking it out
npx github:dvireich/MoleCode --branch feature/payments --base main

# Visualize any GitHub Pull Request (local or remote — auto-cached!)
npx github:dvireich/MoleCode https://github.com/owner/repo/pull/123

# Visualize any Azure DevOps Pull Request
npx github:dvireich/MoleCode https://dev.azure.com/org/project/_git/repo/pullrequest/42
```

### 2. GitHub Copilot App & CLI (Native Canvas + Extension)

Install globally into `~/.copilot/extensions/molecode`:

```bash
npx github:dvireich/MoleCode install --tool copilot
```

Or install as a Copilot plugin:

```bash
copilot plugin install dvireich/MoleCode
```

Inside **GitHub Copilot**, ask:
> *"Open MoleCode on this repo"* or *"Open MoleCode for PR #42"*

Copilot opens the interactive **MoleCode Canvas** directly in the side panel and exposes `molecode_open`, `molecode_summary`, and `molecode_pending_feedback`.

### 3. Claude Code, Codex, Cursor, Windsurf, VS Code, Gemini CLI & Claude Desktop (MCP)

Register the stdio MCP server in every tool found on your machine, or in one:

```bash
npx github:dvireich/MoleCode install
npx github:dvireich/MoleCode install --tool codex     # claude-code, codex, cursor, windsurf, vscode, gemini, claude-desktop
npx github:dvireich/MoleCode uninstall --tool codex
```

Install merges into the tool's existing config and is safe to run again. Config locations, the exact entries, and how Codex, Gemini, Cursor and Aider run as MoleCode's coding agent are in [docs/integrations.md](docs/integrations.md).

---

## 🗺️ Spatial Architecture, Pluggable Layers & Motion Spec

MoleCode separates **Zoom Depth (LOD)** from **Thematic Map Layers** over a single GPU-accelerated coordinate space:

- **Architecture layer model (`snapshot.architecture`):** the codebase cut into its real layers the way an engineer explains a design: a few top-level layers (3–7) for the big picture, each split into sub-layers until small cohesive groups of modules. Depth varies per branch and is decided by the code.
  - Each layer node has an `id`, a short `name` grounded in what its modules do (e.g. "Integrations (MCP, CLI, HTTP)", "Git & GitHub access"), a one-sentence `purpose`, `children`, `modules` (the files a leaf owns; every module sits in exactly one leaf), `flows` (journeys that run through it) and `calls: [{ toLayerId, why, weight }]` to its siblings, derived from the real import and call graph aggregated to that level. Shared type modules (type-only files that depend only on other such files) are folded into the layer that uses them most, listed in the leaf's `sharedKernel`, and are never the target of a call. Tooling (top-level folders outside the main source that no other module depends on and no journey from outside reaches, e.g. scripts and assets) is kept beside the layers in `architecture.tooling` (`kind: "tooling"`, `hiddenByDefault: true`), never among them. `overlayCounts` gives the `change`, `planned`, `improvements` and `coverage` (possibly dead code) items in the layer and its descendants.
  - **Built in two steps.** A deterministic tree comes first (folders and subsystems as seeds, greedy modularity clustering over the dependency graph, merges that keep dependencies pointing one way); layers are named by responsibility from the code's own evidence, and each purpose is one short sentence (at most about 140 characters) built only from evidence that describes behaviour, never from strung-together function names: the author's doc comment, the ways in a layer offers, the screens it draws, the project's own description for the layer that runs its main work, the outside systems it talks to, otherwise the things its exported API is about (its functions' nouns without their verbs). When the evidence is thin the sentence says less. Purposes say what the layer does, never how it relates to its siblings. It is what you get without AI and it is published immediately. Then an agentic operation (`src/core/architecture-operation.ts`, principles in `skills/molecode-architecture/SKILL.md`) reads that evidence and submits a refined tree; mechanical slips are repaired in code rather than costing an attempt: missing or repeated modules, invalid ids, calls that are not between siblings or not backed by the graph, layers of only shared types or re-exports, and leaves that are too large (split from folders and the graph). The check then rejects only what the model must decide: a top level outside 3–7 layers, more than 7 children, and names or purposes that share no word with what the layer's own modules do (so textbook names the code never uses are rejected). A rejection comes back with the reasons and the previous tree to edit. The operation starts before the semantic enrichment and is told to answer with the JSON directly (the host does the checking), which roughly halves its time. The accepted tree is cached per module set, so it survives commits that add or remove no files and a reload shows it at once; it replaces the deterministic one over SSE.
  - **API:** `GET /api/snapshot` (and the SSE `snapshot` event) carries the top two levels; nodes keep `childCount` so deeper levels load with `GET /api/layer/:id` (or `root`), which returns the layer, its children with their calls, its flows, its modules and its overlays.
  - **Per-layer overlays:** `change`, `planned`, `improvements` and `coverage` can be scoped to a layer, keyed `kind:layer:<layerId>`; they annotate the layer's sub-layers (or a leaf's files) and count the layer plus its descendants.
- **The map is the layer tree (`src/ui/components/ArchitectureMap.tsx`, layout in `src/ui/architectureLayout.ts`):**
  - **Big picture first:** the first view is the top-level layers as cards (name, one-line purpose, module/flow/sub-layer counts and overlay counts), with an arrow for every call between siblings; hovering an arrow shows its `why`. Callers sit above the layers they call, rows hold a few cards each, and an arrow that skips rows passes through reserved gaps, so no arrow ever crosses a card.
  - **Dive where you want:** double-click a layer, use its dive button or the context card's *Dive in*, or zoom into it past the level (zooming out past the floor, or Esc, goes back up). The layer opens in place with its sub-layers and their calls (left to right when that fits the screen better), and the flows that run through it; a leaf lists its modules, each opening the existing code sheet. Every other layer stays on the map around it, and the camera fits the layer you are in inside the chrome safe zones.
  - **Where you are:** the navigator shows the real layer path as nested glass strata, names only: the system, then each layer you dived through, each listing its sub-layers. Any row flies there and centers it.
  - Without an architecture (older servers), the flow map below is shown instead.
- **Progressive Depth Strata (`L0` → `L1` → `L2` → `L3`) of the flow map:**
  - `L0` **System Map**: Landmark and standard flow containers (title + one-line purpose + 2.5D sub-flow depth stack).
  - `L1` **Flow Steps**: Staggered causal step cards inside the parent container shell, routed via obstacle-avoiding orthogonal paths.
  - `L2` **Design**: Guard rules, data contracts, and DI collaborator bindings.
  - `L3` **Code**: Syntax-highlighted source & unified diff (`GET /api/flow/:id/detail` loaded on demand and cached client-side).
- **Extensible Thematic `MapLayer` Stack (`snapshot.layers`):**
  - Built-in layers: `change` (PR/branch diff tracing-paper sheet with opacity & base-map peek), `planned` (pending proposals & live agent runs anchored to target nodes), `improvements` (violet hotspot insights), `journeys` (bundled cross-flow routes), `external-services`, and `coverage` (`Possibly dead code` with structural reachability evidence).
  - **Per-level, region-scoped overlays:** `change`, `planned` and `improvements` exist once per depth and scope, keyed `kind:L<level>:<scopeId>` (`key`) with an `extent` (the card ids they annotate, plus the file span at `L3`). `L0` (`scopeId: "system"`) annotates flows only and ships in `snapshot.layers`; `L1` (a flow id) annotates steps; `L2` (a step id) annotates rules and contracts; `L3` (a step id) annotates changed methods with line spans. `L1`–`L3` load lazily with `GET /api/flow/:id/detail`, or one scope at a time with `GET /api/layers?level=<0-3>&scope=<id>`. A region with nothing to show has no overlay, and `count` is the number of distinct items the overlay shows at that level.
  - **Custom & Pattern Layers (Planned Extension Point):** `MapLayer` is a plain serializable JSON spec (`kind`, `style`, `nodeAnnotations`, `edgeOverlays`, `regionOverlays`, `proposedNodes` with `fit`/`conflict`/`proposed` status). Custom layers can be registered via `registerMapLayerProducer` (`src/core/map-layers.ts`) or dropped into `.molecode/layers/*.json` and render automatically without UI changes.
- **Unified Motion System:**
  - **Camera:** Critically damped 2nd-order spring (`ω₀ = 15.5 rad/s`, `ζ = 1.0`) carrying live wheel/trackpad velocity across pan, focal-point `Ctrl/⌘`+scroll zoom, and `flyTo` transitions (`0` React state re-renders per frame).
  - **Transitions:** Container dive morph (`340ms cubic-bezier(0.22, 1, 0.36, 1)`), inner step rise stagger (`24ms` per step), orthogonal edge path draw-in (`320ms`), micro-interactions (`140ms`), and full `prefers-reduced-motion: reduce` support.

---

## 🛠️ Development & Testing

```bash
npm install
npm run build
npm test
npm run test:e2e
```

## 📄 License

[MIT](./LICENSE)



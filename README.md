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

Engineers explain software in layers: this layer calls that one, and you go deeper only where it matters. **MoleCode** turns any repository into that map, from the big picture down to the code, and draws every pull request, plan and improvement as a layer over it.

Dig to any depth, ask about anything you see, and change the design with a click: an agent writes the code and opens a pull request that arrives as a new layer.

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

| | Capability | What it does for you |
|:---:|---|---|
| 🗺️ | **Architecture layers** | See your system as an engineer would draw it: the big picture first, and which layer calls which. |
| 🔍 | **Dive anywhere** | Zoom into any layer to see its sub-layers, the flows that run through it, and finally the code. |
| 🧊 | **Changes as a layer** | A pull request, branch or working tree floats over the map as glass, showing what changed and why. Works with GitHub and Azure DevOps. |
| ✨ | **Improvement suggestions** | Another glass layer marks where the design could be better, and says what to change and why it matters. |
| 💬 | **Ask anything in context** | Select a layer, flow or file and ask about it. Answers are grounded in the real code. |
| 🌐 | **In your language** | Every explanation on the map, and every answer, comes in the language you choose (English or Hebrew today); code names and paths stay as written. |
| 🛠️ | **Change by click** | Describe a change on the map. An agent makes it in an isolated copy of the repo and opens a pull request, which comes back as a layer. |
| 🔌 | **Works with your tools** | GitHub Copilot, Claude Code, Codex, Cursor, Windsurf, VS Code, Gemini CLI, Claude Desktop and Aider ([how](docs/integrations.md)). |
| 💻 | **Cross-platform, bring your own AI** | Runs on macOS, Linux and Windows with the AI you already use. The map itself needs no AI at all. |

---

## 🚀 Quick Start

**Open a map** of a repository, branch or pull request:

```bash
npx github:dvireich/MoleCode                                        # this repo: working tree vs HEAD
npx github:dvireich/MoleCode --branch feature/payments --base main  # any branch, without checking it out
npx github:dvireich/MoleCode https://github.com/owner/repo/pull/123
npx github:dvireich/MoleCode https://dev.azure.com/org/project/_git/repo/pullrequest/42
```

**Add it to your AI tools** (safe to run again; `uninstall` removes it):

```bash
npx github:dvireich/MoleCode install                # every tool found on this machine
npx github:dvireich/MoleCode install --tool codex   # or just one tool (see below)
copilot plugin install dvireich/MoleCode            # or as a GitHub Copilot plugin
```

`--tool` takes `copilot`, `claude-code`, `codex`, `cursor`, `windsurf`, `vscode`, `gemini` or `claude-desktop`. Then ask your agent: *"Open MoleCode on this repo"* or *"Open MoleCode for PR #42"*.

In GitHub Copilot the map opens as a canvas beside the chat (tools `molecode_open`, `molecode_summary`, `molecode_pending_feedback`).
Config locations, and how each tool can run as MoleCode's coding agent: [docs/integrations.md](docs/integrations.md).

---

## 🗺️ How the map works

```mermaid
flowchart TB
  subgraph glass["Glass layers: turn them on at any depth"]
    direction LR
    CH["Changes"] ~~~ PL["Planned"] ~~~ IM["Improvements"] ~~~ DC["Dead code"]
  end
  subgraph depth["The map: dive deeper"]
    direction LR
    L0["Big picture"] --> L1["Layer"] --> L2["Sub-layer"] --> FL["Flows"] --> CD["Code"]
  end
  glass -. float over .-> depth
```

| Concept | What it means for you |
|---|---|
| **Layer** | A part of the system with one job, named from what its code does. |
| **Call arrow** | This layer calls that one. Hover it to see why. |
| **Dive** | Zoom, double-click or press *Dive in* to open a layer in place. Esc goes back up. |
| **Where you are** | The path you dived through, and the glass layers you can turn on here. |
| **Glass layer** | A sheet over the map: changes, plans, improvements or possibly dead code. |
| **Card** | Select anything to see what it does and calls, then ask about it or change it. |

Under the hood: [architecture](docs/architecture.md) (layer model, API, overlays, custom layers) and [motion](docs/motion.md) (camera and transitions).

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



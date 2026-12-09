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

<p align="center">
  <img alt="MoleCode in action, with a short caption on every step: the system drawn the way its authors would (who starts work, the parts, where data lives, labelled arrows), pointing at an arrow, following the main flow step by step, pinching into a layer as the rest of the system blurs, turning on the Changes glass layer, selecting a layer and asking about it, pinching back out to the big picture, then a walkthrough that follows a run step by step over the map." src="docs/media/molecode-demo.gif" width="840">
  <br>
  <sub><a href="docs/media/molecode-demo.mp4">Watch it smooth, in full quality (MP4)</a></sub>
</p>

Engineers explain software in layers: this layer calls that one, and you go deeper only where it matters. **MoleCode** turns any repository into that map, from the big picture down to the code, and draws every pull request, plan and improvement as a layer over it.

Dig to any depth, ask about anything you see, and change the design by describing it: you see it drawn as a draft first, then an agent writes the code and opens a pull request that arrives as a new layer.

<p align="center"><b><a href="docs/layer-driven-design.md">Read the Layer-Driven Design manifesto →</a></b></p>

<p align="center">
  <img alt="A base map of layers with a change, a plan and a proposal floating over it as glass layers, and a dig into one layer that opens its own map." src="docs/layer-driven-design.svg" width="880">
</p>

<p align="center"><b>Works with</b></p>

| <img src="assets/brand/tools/copilot.svg" width="36" alt=""><br>GitHub Copilot | <img src="assets/brand/tools/claude-code.svg" width="36" alt=""><br>Claude Code | <img src="assets/brand/tools/codex.svg" width="36" alt=""><br>OpenAI Codex | <img src="assets/brand/tools/cursor.svg" width="36" alt=""><br>Cursor | <img src="assets/brand/tools/windsurf.svg" width="36" alt=""><br>Windsurf | <img src="assets/brand/tools/vscode.svg" width="36" alt=""><br>VS Code | <img src="assets/brand/tools/gemini.svg" width="36" alt=""><br>Gemini CLI | <img src="assets/brand/tools/claude-desktop.svg" width="36" alt=""><br>Claude Desktop | <img src="assets/brand/tools/aider.svg" width="36" alt=""><br>Aider |
|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|

Pull requests on **GitHub** and **Azure DevOps**. One command adds MoleCode to every tool on your machine: `npx github:dvireich/MoleCode install` ([details](docs/integrations.md)).

## 👀 See it

<table>
  <tr>
    <td width="50%" valign="top">
      <img alt="MoleCode drawn from its own code: the developer, the map in the browser, the local server and engine, where maps and settings are kept and the outside AI and Git services, grouped by where they run, with a short label on every arrow." src="docs/media/molecode-overview.png">
      <br><sub><b>The big picture.</b> Your running system, drawn the way its authors would, with what flows on every arrow.</sub>
    </td>
    <td width="50%" valign="top">
      <img alt="One layer opened in place with its sub-layers, and the compact Where you are navigator showing the path and the glass layers you can turn on." src="docs/media/molecode-where-you-are.png">
      <br><sub><b>Dive in, never get lost.</b> A layer opens in place; <i>Where you are</i> keeps your path and glass layers at hand.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img alt="The Changes glass layer floating beside the layer a branch changed, saying what was added." src="docs/media/molecode-glass-changes.png">
      <br><sub><b>Changes as glass.</b> What a branch or pull request changed, right on the layers it touched.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img alt="A selected layer with its card: what it does, what it calls, what changed, and buttons to dive in, view code, ask about it or change it." src="docs/media/molecode-context-card.png">
      <br><sub><b>Select anything.</b> Its card explains it in depth: what it is for, how it works and what it uses. Ask about it, or change it with a click.</sub>
    </td>
    <td width="50%" valign="top">
      <img alt="The same map in Hebrew: the interface mirrored right to left, with the layer names, purposes and card written in Hebrew." src="docs/media/molecode-hebrew-rtl.png">
      <br><sub><b>In your language.</b> The whole map in Hebrew, right to left. Code and paths stay as written.</sub>
    </td>
  </tr>
</table>

---

## ✨ Key Capabilities

| | Capability | What it does for you |
|:---:|---|---|
| 🗺️ | **Your system, drawn like its authors do** | The first picture is the running system: who starts work, the main parts, where data lives and labelled arrows for what flows, read from the code. Follow a request step by step ([how](docs/features.md#the-system-at-a-glance)). |
| 🔍 | **Dive anywhere** | Zoom into any layer to see its sub-layers, the flows that run through it, and finally the code. |
| 🧊 | **Changes as a layer** | A pull request, branch or working tree floats over the map as glass, showing what changed and why. Works with GitHub and Azure DevOps. |
| ✨ | **Improvement suggestions** | Another glass layer marks where the design could be better, and says what to change and why it matters. |
| 💬 | **Ask anything in context** | Select a layer, flow or file and ask about it. Answers are grounded in the real code. |
| 👣 | **Walk me through it** | Pick where the app starts and give an example: the mole walks the run step by step over the map ([how](docs/features.md#walk-me-through-it)). |
| ✏️ | **Change the design in words** | Describe the change; see it as a draft layer on the map; one click builds the PR. |
| 🛠️ | **Change by click** | Describe a change on the map. An agent makes it in an isolated copy of the repo and opens a pull request, which comes back as a layer. |
| 🌐 | **In your language** | Explanations and the whole UI in your language, Hebrew included, right-to-left. Code names and paths stay as written. |
| 💻 | **Your tools, your AI, any OS** | Runs on macOS, Linux and Windows inside the tools above, with the AI you already use. The map itself needs no AI at all. |

---

## 🚀 Quick Start

**Open a map** of a repository, folder, branch or pull request:

```bash
npx github:dvireich/MoleCode                                        # this repo: working tree vs HEAD
npx github:dvireich/MoleCode ~/code/any-folder                      # any folder, git or not
npx github:dvireich/MoleCode --branch feature/payments --base main  # any branch, without checking it out
npx github:dvireich/MoleCode https://github.com/owner/repo/pull/123
npx github:dvireich/MoleCode https://dev.azure.com/org/project/_git/repo/pullrequest/42
```

On the map, the switcher in the top bar opens another one: a PR, a branch, a folder on this computer (type a path or browse), or anything you opened recently ([how](docs/features.md#switch-what-the-map-shows)).

**Add it to your AI tools** (safe to run again; `uninstall` removes it):

```bash
npx github:dvireich/MoleCode install                # every tool found on this machine
npx github:dvireich/MoleCode install --tool codex   # or just one tool (see below)
copilot plugin install dvireich/MoleCode            # or as a GitHub Copilot plugin
```

`--tool` takes `copilot`, `claude-code`, `codex`, `cursor`, `windsurf`, `vscode`, `gemini` or `claude-desktop`. Then ask your agent: *"Open MoleCode on this repo"* or *"Open MoleCode for PR #42"*.

In GitHub Copilot the map opens as a canvas beside the chat. Config locations: [docs/integrations.md](docs/integrations.md).

**Languages:** English and Hebrew (עברית). Pick one in **Settings → Explanation language**; the map switches at once, without re-analysis.

## 🗺️ How the map works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/how-the-map-works.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/media/how-the-map-works-light.svg">
    <img alt="The map in 3D: a floor of architecture layers with arrows for their calls; four glass layers floating above it (Changes, Draft, Improvements, Dead code), each marking one layer with what and why; and glass stairs going down from one layer into its sub-layers, then its flows, then its code." src="docs/media/how-the-map-works.png" width="880">
  </picture>
</p>

- **The floor** is the big picture: your system's layers, and an arrow for every call between them.
- **Glass layers** float over it at any depth, each marking the layers it is about with what and why.
- **Diving** opens a layer beneath you: its sub-layers, then the flows through it, then the code.

**Learn more:** [features](docs/features.md) (map concepts, navigator, right-click menu, glass layers, languages, settings) · [integrations](docs/integrations.md) · [architecture](docs/architecture.md) · [motion](docs/motion.md)

---

## 🛠️ Development & Testing

```bash
npm install
npm run build
npm test
npm run test:e2e
```

The README's GIF, MP4 and screenshots (the Hebrew one included) come from `node scripts/capture-readme-media.mjs` (after `npm run build`; `--only stills` or `--only gif`). It films this repository with a small demo branch on top, using your AI provider for the layer names (`--no-ai` skips it). The *How the map works* illustration is drawn by `node scripts/draw-how-the-map-works.mjs`. User-facing changes update docs and media: see [CONTRIBUTING](CONTRIBUTING.md).

Building MoleCode with an AI agent? It starts from [AGENTS.md](AGENTS.md).

## 📄 License

[MIT](./LICENSE)



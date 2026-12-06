---
name: flowlens
description: Open and drive FlowLens to visualize a repository's Main System Flow, architectural Git/branch/PR diffs, Violet Improvement Hotspots, Deep Q&A, and Click-to-Change Agent PR workflows. Use whenever the user asks to visualize architecture, review a PR or branch visually, see system flow, inspect blast radius, or apply graph-pinned review changes.
---

# FlowLens Skill

FlowLens turns any repository, branch comparison, or GitHub Pull Request into an interactive **Main System Flow**, **Visual Architecture Diff**, **Improvement Hotspot Map**, and **Agent Control Plane**.

## Capabilities & Entrypoints

1. **GitHub Copilot Canvas (`open_canvas` with `canvasId: "flowlens"`)**:
   - Open directly inside the Copilot side panel:
     ```json
     {
       "canvasId": "flowlens",
       "instanceId": "flowlens-main",
       "input": {
         "target": "https://github.com/owner/repo/pull/123"
       }
     }
     ```
   - `target` accepts any local path, `#123`, `owner/repo#123`, `https://github.com/owner/repo/pull/123`, `https://github.com/owner/repo/tree/<branch>`, or `https://github.com/owner/repo/compare/<base>...<head>`.
   - Canvas actions (`invoke_canvas_action`): `load_target`, `get_snapshot`, `get_pending_feedback`, `refresh`.

2. **Agent / MCP Tools**:
   - `flowlens_open`: Start or focus FlowLens for a repo path, branch, compare spec, or PR URL and return the live URL + architectural summary.
   - `flowlens_summary`: Extract deterministic Main System Flow, diff blast radius (`added` / `modified` / `removed`), and Violet Improvement Hotspots as structured JSON/Markdown.
   - `flowlens_pending_feedback`: Retrieve user-pinned change requests and selected Improvement Cards queued on the graph.

3. **CLI**:
   - `npx flowlens` — analyze current repo (`Working Tree vs HEAD`)
   - `npx flowlens --branch feature/auth --base main` — compare any branch without checking it out
   - `npx flowlens https://github.com/owner/repo/pull/123` — visualize any local or remote GitHub PR
   - `npx flowlens install` — install the FlowLens Copilot Canvas extension globally to `~/.copilot/extensions/flowlens`

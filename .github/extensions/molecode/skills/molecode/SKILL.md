---
name: molecode
description: Open and drive MoleCode to visualize a repository's Main System Flow, architectural Git/branch/PR diffs, Violet Improvement Hotspots, Deep Q&A, and Click-to-Change Agent PR workflows. Use whenever the user asks to visualize architecture, review a PR or branch visually, see system flow, inspect blast radius, or apply graph-pinned review changes.
---

# MoleCode Skill

MoleCode turns any repository, branch comparison, or GitHub Pull Request into an interactive **Main System Flow**, **Visual Architecture Diff**, **Improvement Hotspot Map**, and **Agent Control Plane**.

## Capabilities & Entrypoints

1. **GitHub Copilot Canvas (`open_canvas` with `canvasId: "molecode"`)**:
   - Open directly inside the Copilot side panel:
     ```json
     {
       "canvasId": "molecode",
       "instanceId": "molecode-main",
       "input": {
         "target": "https://github.com/owner/repo/pull/123"
       }
     }
     ```
   - `target` accepts any local path, `#123`, `owner/repo#123`, `https://github.com/owner/repo/pull/123`, `https://github.com/owner/repo/tree/<branch>`, or `https://github.com/owner/repo/compare/<base>...<head>`.
   - Canvas actions (`invoke_canvas_action`): `load_target`, `get_snapshot`, `get_pending_feedback`, `refresh`.

2. **Agent / MCP Tools**:
   - `molecode_open`: Start or focus MoleCode for a repo path, branch, compare spec, or PR URL and return the live URL + architectural summary.
   - `molecode_summary`: Extract deterministic Main System Flow, diff blast radius (`added` / `modified` / `removed`), and Violet Improvement Hotspots as structured JSON/Markdown.
   - `molecode_pending_feedback`: Retrieve user-pinned change requests and selected Improvement Cards queued on the graph.

3. **CLI**:
   - `npx molecode` — analyze current repo (`Working Tree vs HEAD`)
   - `npx molecode --branch feature/auth --base main` — compare any branch without checking it out
   - `npx molecode https://github.com/owner/repo/pull/123` — visualize any local or remote GitHub PR
   - `npx molecode install` — install the MoleCode Copilot Canvas extension globally to `~/.copilot/extensions/molecode`

## Language

Every explanation MoleCode shows (layer names and purposes, flow stories, change summaries and reasons, improvement cards and Deep Q&A answers) is written in the language chosen in Settings (`preferences.language`; "auto" follows the system locale). When you write or relay those explanations, follow the same rule: natural, native-quality prose in that language, the way a native senior engineer would write it rather than a translation; code identifiers, file paths, API names and quoted code stay exactly as written (left to right); technical terms engineers normally say in English (PR, API, cache) stay in English; apart from those terms, never mix languages within a sentence.

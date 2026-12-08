---
name: molecode
description: Open and drive MoleCode, the tool for Layer-Driven Design, to show a repository, branch or pull request as a map of architecture layers you can dive into, with changes, plans, improvements and dead code as glass layers over it. Use whenever the user asks to see or explain the architecture, review a PR or branch visually, see what a change touches, ask about a layer, or apply a change they pinned on the map.
---

# MoleCode Skill

MoleCode is the tool for **Layer-Driven Design**. It turns any repository, branch comparison or pull request (GitHub or Azure DevOps) into a **map of layers**: 3 to 7 top-level layers first, each one opening into its own sub-layers down to the code, with arrows that say why one layer calls another. Everything that touches the design is a **glass layer** over that map, sized to the depth you are looking at: **Changes** (what a branch or PR changed), **Draft** (a design change described in words and drawn on the map before it is built), **Improvements** and **Dead code**.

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
   - Canvas actions (`invoke_canvas_action`): `load_target`, `get_snapshot` (the overview, the top two levels of layers with their calls, diff stats and improvements), `get_pending_feedback`, `refresh`.

2. **Agent / MCP Tools**:
   - `molecode_open`: Start or focus MoleCode for a repo path, branch, compare spec, or PR URL and return the live URL and the top-level layers.
   - `molecode_summary`: The top-level layers with what each does and why it calls the others, the diff stats (`added` / `modified` / `removed`), and improvement recommendations.
   - `molecode_ask`: Ask a grounded question about a layer, a journey, a part of the code, a call or an improvement.
   - `molecode_pending_feedback`: Retrieve the changes the user pinned on the map and the improvements they queued, so you can implement them.

3. **CLI**:
   - `npx molecode` — map the current repo (`Working Tree vs HEAD`)
   - `npx molecode --branch feature/auth --base main` — compare any branch without checking it out
   - `npx molecode https://github.com/owner/repo/pull/123` — map any local or remote GitHub PR
   - `npx molecode install` — add MoleCode to every supported AI tool on this machine

## Reading the map

Start from the top-level layers and go one level deeper only where the user's question lives. When you explain the map, say what each layer does for someone and why one layer needs another, in plain words; the file and function names are in the layer's module list for whoever wants them.

## Language

Every explanation MoleCode shows (layer names and purposes, call reasons, journey stories, change summaries and reasons, improvement cards and answers) is written in the language chosen in Settings (`preferences.language`; "auto" follows the system locale). When you write or relay those explanations, follow the same rule: natural, native-quality prose in that language, the way a native senior engineer would write it rather than a translation; code identifiers, file paths, API names and quoted code stay exactly as written (left to right); technical terms engineers normally say in English (PR, API, cache) stay in English; apart from those terms, never mix languages within a sentence.

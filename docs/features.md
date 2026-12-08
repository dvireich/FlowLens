# MoleCode features

The README shows the headline features. This page covers the rest of what you can do on the map.

## How the map works

The [README](../README.md) draws it in 3D. In words:

| Concept | What it means for you |
|---|---|
| **Layer** | A part of the system with one job, named from what its code does. |
| **Call arrow** | This layer calls that one. Hover it to see why. |
| **Dive** | Zoom (or pinch), double-click or press *Dive in* to open a layer in place. Esc goes back up. A short caption says where each dive or zoom out takes you, and a one-time tip beside a layer shows a newcomer how to zoom in (or, from the keyboard, Enter and Esc). |
| **Flow** | A journey that runs through a layer, told as a short story, step by step down to the code. |
| **Glass layer** | A sheet over the map: changes, plans, improvements or possibly dead code. |
| **Card** | Select anything to see what it does and calls, then ask about it or change it. |

## Where you are

The compact navigator in the top corner shows the path you dived through as glass stairs, one slab per level.

| You see | What it does |
|---|---|
| **Your path** | Levels above you fold to one row. The count chevron lists their other layers. |
| **Next layers** | The lowest slab lists where you can go next (up to 6, then *All N*). Any row flies there. |
| **Glass pills** | The glass layers that exist at this level, with their counts. A click turns one on. |

When there is nothing to map (a folder with no source files MoleCode reads), the navigator opens by itself, says why and lists what you opened recently.

## Switch what the map shows

Click the repository name in the top bar.

| Tab | What it does |
|---|---|
| **PRs** and **Branches** | Open a pull request, a branch, or a branch compared with another. |
| **Local** | *Working tree of …* reloads the repository on screen. Type any folder path (`C:\code\app`, `~/code/app`, or a pasted "Copy as path"), or **Browse…** your folders; git repositories are marked. |
| **Recent** | Everything you opened lately (repositories, folders, branches and PRs), one click to reopen. |

- **Any folder works**, git or not. A plain folder has no branches, PRs or Changes, so those are hidden.
- The paste box at the top takes a PR link, a branch, `base...head` or a folder path.
- **Nothing is lost on a mistake.** A path that doesn't exist, a file, or a folder with no code keeps the current map and says why, right in the switcher.
- After a switch, **Back to …** under the top bar returns to where you were.
- *Browse…* only lists folder names, never file contents, and only to the MoleCode page itself.

## Right-click menu

Right-click a layer, module, call arrow or empty space (or press Shift+F10 on a focused card) for a small glass menu:

| Group | Items |
|---|---|
| **Navigate** | Dive in or go up, View code, Ask about this. On a call: ask about it, or go to either end. |
| **Design** | Add a sub-layer, Split, Merge with, Rename, Move a module, Remove the layer, Add a call. On a call: Remove it. On empty space: Add a layer here. See [Change the design](#change-the-design). |
| **Layers** | Show or hide Changes, Improvements and Dead code here, with their counts. |
| **Copy** | The name, the path, or a link that opens the map at this place. |
| **Empty space** | Fit to view, Settings. |

The menu works from the keyboard (arrows, first letter, Enter, Esc). In a short window, Layers and Copy start folded to one row each (click or press the arrow to open them); if the menu is still taller than the window, the mouse wheel scrolls it, and only a wheel on the map closes it.

## Change the design

Design changes from the menu are **proposals**: nothing in the code changes until an agent implements them. Each one opens a small form, then shows at once on the map as the amber **Planned** glass layer.

| Change | How it shows |
|---|---|
| **Add a layer** (or a sub-layer) | A ghost card with its name and purpose, and dashed arrows for the layers it calls and is called by. |
| **Split a layer** | Two ghost halves on the card. The form suggests the halves from the calls and imports between its parts; drag a part, or use its arrow, to move it across. |
| **Merge layers** | A dashed outline around them, named after the merged layer. |
| **Rename** | The new name on the card. |
| **Move a module** | The module leaves one card and joins another. |
| **Remove a layer** | Its name struck through. |
| **Add or remove a call** | A dashed amber arrow, or an existing arrow crossed out. |

- **Kept with the repository.** Proposals are saved in `.molecode/plans/` and come back next time. Right-click a card or ghost to edit or discard one.
- **Checked against the real layers.** A change that no longer fits the map (a call that already exists, a split that leaves a module out) says why in the form.
- **Implement with agent → PR.** Offered right after you add a proposal, on a ghost's menu, and on the planned layer's *Run → PR* chip. The agent gets the exact change and the modules it touches, works in an isolated copy of the repository and opens a pull request that lists each change in plain words. The pull request comes back as the Changes layer, and the implemented proposals leave the plan.

## Glass layers

| Glass layer | What it shows |
|---|---|
| **Changes** | What a branch, pull request or working tree changed, and why, on the layers it touched. |
| **Planned** | Design changes you proposed, pinned changes and running agent work, anchored where they will land. |
| **Improvements** | Where the design could be better, what to change and why it matters. |
| **Possibly dead code** | Modules no flow reaches, with the evidence. |

A glass layer that is on gets a small chip beside its label on the map: an opacity slider, *Compare* with the base, and *Run planned → PR*. Hold the chip to peek under the glass.

## Ask and change

- **Ask** from the bottom bar or a card's *Ask about this*. The answer is grounded in the flow or layer you are looking at and cites the code.
- **Build** (or a card's change button) describes a change. An agent makes it in an isolated copy of the repository and opens a pull request, which comes back as a Planned, then Changes, glass layer.

## Languages

MoleCode speaks **English** and **Hebrew (עברית)**. Pick one in **Settings → Explanation language**; *Match my system* follows your OS.

| | |
|---|---|
| **The whole interface** | Switches at once, with no re-analysis. |
| **Right to left** | In Hebrew the chrome is mirrored. Code, diffs, file paths and identifiers stay left to right. |
| **Every explanation** | Layer names and purposes, call reasons, flow stories, what changed and why, improvements and answers, from the AI or from the built-in text when no AI is set up. |
| **Ready in advance** | Once your language is explained, the others are prepared in the background, so a later switch is instant. Set `MOLECODE_DISABLE_LANGUAGE_PREFETCH=1` to turn this off. |

Code names and paths always stay as written. Adding a language takes its code in `src/i18n/types.ts`, one `LANGUAGES` entry in `src/i18n/languages.ts` and a strings file in `src/i18n/locales/`; the compiler checks all three.

## Settings

Open **Settings** (the gear) for the AI engine (*Auto* uses the first signed-in coding agent or API key on the machine), Git accounts for GitHub and Azure DevOps, editor plugins, theme and language. The map itself needs no AI.

## More

- [Integrations](integrations.md): each AI tool, its config, and how it can run as MoleCode's coding agent.
- [Architecture](architecture.md): the layer model, API, overlays and custom layers.
- [Motion](motion.md): the camera and transitions.
- [Layer-Driven Design](layer-driven-design.md): the idea behind MoleCode.

# Architecture

How MoleCode models a codebase and draws it. For what it looks like in use, see the [README](../README.md); for the camera and transitions, see [motion.md](motion.md).

MoleCode separates **Zoom Depth (LOD)** from **Thematic Map Layers** over a single GPU-accelerated coordinate space:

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

## Architecture layer model (`snapshot.architecture`)

The codebase cut into its real layers the way an engineer explains a design: a few top-level layers (3–7) for the big picture, each split into sub-layers until small cohesive groups of modules. Depth varies per branch and is decided by the code.

- Each layer node has an `id`, a short `name` grounded in what its modules do (e.g. "Integrations (MCP, CLI, HTTP)", "Git & GitHub access"), a one-sentence `purpose`, `children`, `modules` (the files a leaf owns; every module sits in exactly one leaf), `flows` (journeys that run through it) and `calls: [{ toLayerId, why, weight }]` to its siblings, derived from the real import and call graph aggregated to that level. Shared type modules (type-only files that depend only on other such files) are folded into the layer that uses them most, listed in the leaf's `sharedKernel`, and are never the target of a call. Tooling (top-level folders outside the main source that no other module depends on and no journey from outside reaches, e.g. scripts and assets) is kept beside the layers in `architecture.tooling` (`kind: "tooling"`, `hiddenByDefault: true`), never among them. `overlayCounts` gives the `change`, `planned`, `improvements` and `coverage` (possibly dead code) items in the layer and its descendants.
- **Built in two steps.** A deterministic tree comes first (folders and subsystems as seeds, greedy modularity clustering over the dependency graph, merges that keep dependencies pointing one way); layers are named by responsibility from the code's own evidence, and each purpose is one short sentence (at most about 140 characters) built only from evidence that describes behaviour, never from strung-together function names: the author's doc comment, the ways in a layer offers, the screens it draws, the project's own description for the layer that runs its main work, the outside systems it talks to, otherwise the things its exported API is about (its functions' nouns without their verbs). When the evidence is thin the sentence says less. Purposes say what the layer does, never how it relates to its siblings. It is what you get without AI and it is published immediately. Then an agentic operation (`src/core/architecture-operation.ts`, principles in `skills/molecode-architecture/SKILL.md`) reads that evidence and submits a refined tree; mechanical slips are repaired in code rather than costing an attempt: missing or repeated modules, invalid ids, calls that are not between siblings or not backed by the graph, layers of only shared types or re-exports, and leaves that are too large (split from folders and the graph). The check then rejects only what the model must decide: a top level outside 3–7 layers, more than 7 children, and names or purposes that share no word with what the layer's own modules do (so textbook names the code never uses are rejected). A rejection comes back with the reasons and the previous tree to edit. The operation starts before the semantic enrichment and is told to answer with the JSON directly (the host does the checking), which roughly halves its time. The accepted tree is cached per module set and language, so it survives commits that add or remove no files and a reload shows it at once; it replaces the deterministic one over SSE.
- **In the chosen language.** Names, purposes and call reasons (and every other explanation: flow stories, what changed and why, improvement cards, answers) are written in the language chosen in Settings (`preferences.language`), by the AI operations and by the deterministic fallback alike. Each AI operation gets the language as a typed input field and its skill asks for native-quality prose that keeps code names and paths as written; the deterministic text comes from the `fallback` catalog. Caches keep one result per language. Changing the language never analyses the code again: the prose is re-derived from the current analysis, from the cache when that language was explained before, else as the localized fallback at once with the AI text streaming in; once the current language is done, the other languages are explained in the background so a later switch is a cache swap.
- **API:** `GET /api/snapshot` (and the SSE `snapshot` event) carries the top two levels; nodes keep `childCount` so deeper levels load with `GET /api/layer/:id` (or `root`), which returns the layer, its children with their calls, its flows, its modules and its overlays.
- **Per-layer overlays:** `change`, `planned`, `improvements` and `coverage` can be scoped to a layer, keyed `kind:layer:<layerId>`; they annotate the layer's sub-layers (or a leaf's files) and count the layer plus its descendants.

## The map is the layer tree

In `src/ui/components/ArchitectureMap.tsx`, with the layout in `src/ui/architectureLayout.ts`.

- **Big picture first:** the first view is the top-level layers as cards (name, one-line purpose, module/flow/sub-layer counts and overlay counts), with an arrow for every call between siblings; hovering an arrow shows its `why`. Callers sit above the layers they call, rows hold a few cards each, and an arrow that skips rows passes through reserved gaps, so no arrow ever crosses a card.
- **Dive where you want:** double-click a layer, use its dive button or the context card's *Dive in*, or zoom into it past the level (zooming out past the floor, or Esc, goes back up). The first few times a zoom gesture crosses a level, a short glass caption at the top says where it went ("Inside Engine", "Back to the whole system"); buttons, Esc and the navigator name their destination themselves, so they get none (`LevelCaption`). The first-run coach says how to zoom (pinch, or Ctrl/⌘ + scroll). The layer opens in place with its sub-layers and their calls (left to right when that fits the screen better), and the flows that run through it; a leaf lists its modules, each opening the existing code sheet. Every other layer stays on the map around it, and the camera fits the layer you are in inside the chrome safe zones.
- **Where you are:** a compact top-corner navigator (`StrataNavigator`) shows the real layer path as glass stairs: one thin slab per level, offset under its parent. Levels above you fold to their path row (the count chevron lists their siblings); the lowest slab lists the layers you can go to next (up to 6, then *All N*). Any row flies there and centers it. Levels you have not reached are not drawn, and a target with nothing to map (no source files MoleCode reads) opens the navigator to say so and lists the recently opened targets instead. The glass layers that exist at this level are count pills on the current slab; help and close stay in the corner while a long outline scrolls.
- **Glass layer controls on the map:** a turned-on sheet's own controls (opacity slider, *Compare* vs base, *Run planned → PR*) sit in a small chip beside the sheet's label on the map (`SheetControlChips`); it hides while the camera moves and docks above the bottom bar when there is no room by the label.
- **Right to left:** in Hebrew the chrome is mirrored (navigator on the right, card docked on the left, safe zones swapped) while the map world, code, diffs and paths stay left to right.
- **Right-click menu:** a layer, module, call or empty space opens a glass menu (`MapContextMenu`, items built in `src/ui/mapContextMenu.ts`) with Navigate, Design, Layers and Copy groups. Its open state lives in a small store (`mapMenuStore`), so opening it re-renders only the menu; the target is marked by a ring outside the map plane. A copied link (`#focus=<ids>&select=<id>`) opens the map at that place.
- Without an architecture (older servers), the flow map (next section) is shown instead.

## Design proposals (`snapshot.designPlans`)

A design change drawn on the map is a proposal, not a code edit (`src/core/design-plans.ts`).

- **Delta:** `add-layer` (`parentId`, `name`, `purpose`, `calls`, `calledBy`), `split-layer` (`layerId`, `parts: [{ name, members }]`, members being sub-layer ids or a leaf's module paths), `merge-layers`, `rename-layer`, `move-module`, `remove-layer`, `add-call`, `remove-call`. `validateDesignDelta` checks it against the full layer tree and returns error codes the UI translates (`design.errors.*`).
- **Stored with the repository:** one file per proposal in `.molecode/plans/<id>.json`, with a plain one-line `summary` in the chosen language and the `affectedFiles`. `GET /api/plans`, `POST /api/plans` and `PUT /api/plans/:id` (`{ delta, note }`), `DELETE /api/plans/:id`. A change sends only an SSE `plans` event, never the whole snapshot; the client refetches the overlays of the level on screen.
- **Drawn as the planned layer:** ghost layers and proposed calls join the layout (`projectDesignPlans` in `src/ui/designProposals.ts`); splits, merges, renames, moves and removals mark the cards they name. The `planned` overlay carries each proposal's summary on those cards at the level it is drawn, and on the card that contains it at the levels above.
- **Implemented by an agent:** `POST /api/apply` takes `designPlanIds`. Each proposal is checked again, then handed over as a precise brief (`designPlanInstruction`: the change, the layers with their modules, the note and the delta as JSON). The pull request body lists the changes in plain words with their briefs; implemented proposals are removed from the plan.

## Switching what the map shows

The target switcher in the top bar (`src/ui/components/MapOmnibar.tsx`) opens a pull request, a branch, a comparison, a folder on this computer, or a recent target. The paste box takes any of them, including a path.

- **Read in the loaded repository.** `POST /api/target` (`{ input, kind, branch, base, pr, repoPath }`) resolves relative paths, branches and `#123` in the repository the map shows (`repoPath` when given), never in the server's own folder. The Copilot extension runs in the chat's scratch folder, so only its first load uses that folder.
- **Local tab:** *Working tree of &lt;repo&gt;* reloads the loaded repository; a path box takes any absolute path (Windows, macOS, Linux, `~`, quoted "Copy as path"); *Browse…* walks folders with `GET /api/fs/list?path=` (sub-folder names only, git repositories marked, hidden folders and files never listed, same-origin only). It starts at the home folder, with the drives and recent folders as starting points.
- **Plain folders** (no git) are analysed as they are: no branches, PRs or Changes glass layer, so those tabs and toggles are hidden. Asking for a branch or PR in one is refused with `not_git_repository`.
- **A failed switch keeps the map.** A path that does not exist, a file, an unreadable folder, or a target with no code where the current map has some answers `422 { code, path }` (`path_not_found`, `not_a_directory`, `not_readable`, `not_git_repository`, `empty_target`); the switcher stays open with the reason in the user's language, and the engine keeps its previous target.
- **Recent targets** (`GET /api/targets/recent`) are kept newest first in the settings file (`recentTargets`, up to 12), each reopening exactly what was loaded: repository or folder, branch, comparison or PR. After a switch a *Back to &lt;previous&gt;* pill returns in one click.

## Progressive Depth Strata (`L0` → `L1` → `L2` → `L3`) of the flow map

- `L0` **System Map**: Landmark and standard flow containers (title + one-line purpose + 2.5D sub-flow depth stack).
- `L1` **Flow Steps**: Staggered causal step cards inside the parent container shell, routed via obstacle-avoiding orthogonal paths.
- `L2` **Design**: Guard rules, data contracts, and DI collaborator bindings.
- `L3` **Code**: Syntax-highlighted source & unified diff (`GET /api/flow/:id/detail` loaded on demand and cached client-side).

## Extensible Thematic `MapLayer` Stack (`snapshot.layers`)

- Built-in layers: `change` (PR/branch diff tracing-paper sheet with opacity & base-map peek), `planned` (pending proposals & live agent runs anchored to target nodes), `improvements` (violet hotspot insights), `journeys` (bundled cross-flow routes), `external-services`, and `coverage` (`Possibly dead code` with structural reachability evidence).
- **Per-level, region-scoped overlays:** `change`, `planned` and `improvements` exist once per depth and scope, keyed `kind:L<level>:<scopeId>` (`key`) with an `extent` (the card ids they annotate, plus the file span at `L3`). `L0` (`scopeId: "system"`) annotates flows only and ships in `snapshot.layers`; `L1` (a flow id) annotates steps; `L2` (a step id) annotates rules and contracts; `L3` (a step id) annotates changed methods with line spans. `L1`–`L3` load lazily with `GET /api/flow/:id/detail`, or one scope at a time with `GET /api/layers?level=<0-3>&scope=<id>`. A region with nothing to show has no overlay, and `count` is the number of distinct items the overlay shows at that level.
- **Custom & Pattern Layers (Planned Extension Point):** `MapLayer` is a plain serializable JSON spec (`kind`, `style`, `nodeAnnotations`, `edgeOverlays`, `regionOverlays`, `proposedNodes` with `fit`/`conflict`/`proposed` status). Custom layers can be registered via `registerMapLayerProducer` (`src/core/map-layers.ts`) or dropped into `.molecode/layers/*.json` and render automatically without UI changes.

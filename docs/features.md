# MoleCode features

The README shows the headline features. This page covers the rest of what you can do on the map.

## How the map works

The [README](../README.md) draws it in 3D. In words:

| Concept | What it means for you |
|---|---|
| **Layer** | A part of the system with one job, named from what its code does. |
| **Starts here** | Where each level begins: a chip at the leading edge (an API request, a person on screen, a timer, a layer outside) with arrows into the layers it enters. The layers then follow in the order they are reached. |
| **Call arrow** | One layer uses another. Hover it to read which uses which, and why. A head at both ends means they use each other; a faint arrow is a weak call or one that closes a cycle. |
| **Dive** | Zoom (or pinch), double-click or press *Dive in* to open a layer in place. Esc goes back up. The first few times a pinch or Ctrl/⌘ + scroll crosses a level, a short caption says where it took you (*Inside Engine*, *Back to the whole system*). |
| **Flow** | A journey that runs through a layer, told as a short story, step by step down to the code. Pick one to see every layer it visits numbered 1, 2, 3, in order. |
| **Glass layer** | A sheet over the map: changes, a draft, improvements or possibly dead code. |
| **Card** | Select anything to see what it does, what it **uses** and what it is **used by** (each a click away, lighting its arrow), then ask about it or change it. A layer's card explains it in depth, written by your AI from its code and the repository's design docs: what it is for, how it works step by step, what it takes care of and what it leaves to others, its parts (each opens on the map or as code) and what is worth knowing. A line in the card says while it is being written; without an AI the card says it shows a short version. |

## The system at a glance

When the AI has read the code, the top level is drawn the way the system's own authors draw it on the first page of their design doc:

| You see | What it means |
|---|---|
| **Parts** | The system's main running parts: what a request passes through and what runs on its own, each a box with its name (select it for what it does). Dive into any of them, down to the files. Parts no arrow reaches (tests, docs, tooling) wait on a shelf beneath. |
| **Who starts work** | People and other systems that call in (a customer, a payment provider's webhook, an operator), drawn from the routes nothing inside calls, the screens and the commands. |
| **Stores and outside services** | Where data is kept (databases, containers, blobs, queues) and what the system calls outside itself (models, cloud APIs), named in plain words with the product they are ("Orders database (PostgreSQL)"). Select one to see the code that uses it. |
| **Zones** | Frames for the boundaries the parts run in: a process, a region, a cluster, a trust boundary. |
| **Labelled arrows** | What flows at run time ("place order", "save order"), not every import. Point at a part to light its arrows. Every arrow is backed by something in the code: a call to a route, a generated client, a message, the app host's wiring, an entry point or a store client, in the direction it goes. |
| **Follow a request** | The chip above the picture tells the central flow step by step: each part is numbered with its steps, the step you are on is lit, and the card lists every step and the files that do it. *Next* and *Previous* walk it, and a file opens its code. |

The picture is drawn after the map: when the AI already knows the layers, the map shows at once with *Drawing the system picture*, and the picture joins it when it is ready. If it can't be drawn, the line says so with *Try again*.

It is read from the code alone: routes and who calls them, generated clients, message topics, background workers, where identity is checked, and the processes, databases and templates an app host (Aspire, Docker Compose, Bicep) declares. When the repository has its own design docs, they only sharpen the names, and the AI says where the doc and the code disagree. Without AI the map stays the rough map of layers and calls: the picture is the AI's reading, never a guess.

## A map you can trust

The map you see is the one the AI drew after reading the code, never a guess shown as fact.

| You see | What it means |
|---|---|
| **Reading … with AI** | The first time MoleCode opens a repository, the AI reads it. Faint boxes stand where the map will be, and a line under the top bar shows the time so far and about how long is left (from earlier reads on this machine), and says so when it is taking longer than usual. The map appears when it is ready, and a short note says so. |
| **Updating the map with AI** | Files were added or removed. The current map stays while the AI reads them, then updates in place. If the AI can't read them, the rough map of the code as it is shows instead, with *Try again*. |
| **Rough map without AI** | No AI tool is set up (the tag beside *Where you are* says so; hover it for why), or the AI couldn't read the code this time (a line under the top bar says so, with *Try again*). The map is drawn from the folders and calls alone, and its names are guesses. |

Once read, a repository opens instantly: the map is kept per set of files and language.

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
- To go back to where you were, open it from **Recent**.
- *Browse…* only lists folder names, never file contents, and only to the MoleCode page itself.

## Right-click menu

Right-click a layer, module, call arrow or empty space (or press Shift+F10 on a focused card) for a small glass menu:

| Group | Items |
|---|---|
| **Navigate** | Dive in or go up, View code, Ask about this. On a call: ask about it (on a two-way arrow, about each direction), or go to either end. |
| **Layers** | Show or hide Changes, Improvements and Dead code here, with their counts. |
| **Copy** | The name, the path, or a link that opens the map at this place. |
| **Empty space** | Fit to view, Settings. |

The menu works from the keyboard (arrows, first letter, Enter, Esc). In a short window, Layers and Copy start folded to one row each (click or press the arrow to open them); if the menu is still taller than the window, the mouse wheel scrolls it, and only a wheel on the map closes it.

## Change the design

Describe the change; see it drawn as a draft layer; one click builds the pull request. Nothing in the code changes until you build.

1. **Point.** Select a layer card or a call arrow, or nothing for the whole level you are on. In the bottom bar, **Change** (or a card's *Change this*) shows what the change is about: *@Auth*, or *This level*.
2. **Say.** Type the change in plain words, for example *Split Auth into Session and Tokens, keep the API unchanged*, and press **Draft change**.
3. **See.** The change appears as one amber **draft** glass layer over the level, with *I understood: …* above the bottom bar. The other glass layers step back while the draft is open.
4. **Build.** **Build PR** (or Ctrl+Enter) sends exactly the draft you reviewed to an agent. It works in an isolated copy of exactly the commit the draft was drawn on (your working copy's commit, the branch, or the pull request) and opens a pull request into that branch, or into the branch it would merge into when yours is not on the repository yet (the build line says so). The pull request lists each change in plain words and comes back as the Changes layer. While it builds, the draft is frozen and a second Build waits its turn; if the code moved since the draft was drawn, the draft bar offers *Draw again* first. A pull request that got new commits after you reviewed the draft is not built on: open it again to see them.

| Change | How it shows on the draft |
|---|---|
| **New layer** | A dashed ghost card with *+ New layer*, its name and one line of purpose. |
| **Split or merge** | The original card faded, with the dashed results beside it. |
| **Rename** | *Old → New* on the card. |
| **Remove a layer** | The card faded and its name struck through. |
| **New or removed call** | A dashed amber arrow, or the real arrow struck through. |
| **Change what a layer does** | A small tag on the card with one line. |

- **Keep or drop.** Click any mark to see why it is there, then *Keep* or *Drop* it. From the keyboard, Tab through the marks, Enter opens one, Delete drops it. A dropped change stays out: refining the draft never brings it back, and the agent is told not to make it.
- **Refine.** Type again in the bottom bar and the same draft is revised in place; marks you did not touch stay as they were. The draft lives on one level: from another level, *Show on …* takes you to it. *Stop* ends a draft that takes too long.
- **Change it by hand.** On a new layer's mark, *Rename* gives it another name. On the draft, the small scissors on an arrow take that call away, and the small arrow on a card's outgoing side draws a new call: drag it to the other card, or press it and then choose the card (Tab and Enter work too; Esc stops). They stay quiet until you point at them. Your own changes are checked like the AI's, say *You drew this on the map*, and stay through later requests unless a request is about them; when a new draft leaves one out, MoleCode says so and Undo brings it back.
- **Undo.** *Undo* on the draft bar, or Ctrl+Z, steps back one change at a time: a request, a drop, a rename or a call you drew. Dropping every change leaves an empty draft that Undo can still bring back; *×* discards it.
- **Also affects.** A change drawn on one level sometimes needs code in a part that lives elsewhere on the map. The draft bar then says *Also affects …*; *Review* says why for each part, *Show* takes you to it, and the build changes it only if you tick *Let the build change it*: MoleCode checks that the build leaves the other parts alone: an agent that changes one anyway stops the build before anything is published (MoleCode checks what it publishes; it does not fence the agent in). If the reason or the part's files change later, MoleCode asks you again; a part a later answer stops naming stays listed as *kept out earlier*, still left alone until you let it in. Those parts carry an amber count on their card and on the levels on the way in *Where you are*.
- **Now | Draft.** Compare the draft with the map as it is now (or press `\`). The cards and the camera stay where they are.
- **One draft per repository.** It is saved in MoleCode's own folder (`~/.molecode/drafts`), never in the repository, and comes back next time; *×* on the draft bar discards it.
- **Without AI.** The draft keeps your words as one change on what you pointed at, and the agent still gets it when you build. When the AI answers with something that does not fit the level, nothing changes and MoleCode asks you to say it another way.
- **Split and merge** list exactly what goes into each new layer in the mark's reason, the same list the agent gets.
- **When the map changes under it** (the AI's layer names arrive, or you open another branch) and the draft no longer fits, the draft bar says so and *Draw again* draws it from what you asked for.
- **While it builds**, one calm line under the top bar shows where the build is (preparing a copy, the agent changing the code, checking, PR ready), or one plain sentence and *Try again* if it stopped. The agent's own log is behind *Details*.

## Walk me through it

Watch one run of the app, step by step, with the MoleCode mole as your guide. Open it from **Walk me through it** in the bottom bar, or from a journey's card (click a journey under a layer's *Flows*).

| Step | What happens |
|---|---|
| **Pick a start** | The mole offers 2 to 4 real places where the app starts, in plain words ("A request arrives over the local API", "A command runs in the terminal"). |
| **Give an example** | It asks for one or two inputs that matter, with a realistic example ready. Press Enter to use it, or type your own. |
| **Walk** | The camera follows the journey over the map, diving into a layer when the journey goes inside. Each layer it passes shows its step numbers, and the step you are on is outlined. The bubble says what this step does with your example, what the data gains (*Data now*), and where the run could take another turn. |
| **The end** | Three lines on what happened end to end, and *Try another starting point*. |

- **Keys:** ← → move along the walk (mirrored in Hebrew), Esc leaves it and puts the map back where it was. *Auto-play* moves on by itself once a step has had time to be read.
- **Ask about this step** opens Ask scoped to the step you are on. At a decision, **Take this turn** shows how the run ends if it goes the other way; the back arrow returns to that step.
- **With or without AI.** The walk starts at once from what the map already knows. With an AI set up, the mole then writes a closer look told with your example, checked so it names no files or classes, and keeps it for next time.
- On a wide window the bubble sits beside the map, level with the layer it talks about; on a narrow one (the Copilot canvas) it sits above the bottom bar, so the map keeps its full width.

## Glass layers

| Glass layer | What it shows |
|---|---|
| **Changes** | What a branch, pull request or working tree changed, and why, on the layers it touched. |
| **Draft** | The design change you are shaping, before it is built (see [Change the design](#change-the-design)). |
| **Improvements** | Where the design could be better, what to change and why it matters. |
| **Possibly dead code** | Modules no flow reaches, with the evidence. |

The Changes layer, when on, gets a small chip beside its label on the map: an opacity slider and *Compare* with the base. Hold the chip to peek under the glass.

## Ask and change

- **Ask** from the bottom bar or a card's *Ask about this*. Your question shows at once, with what MoleCode is doing (reading the map, asking your AI by name) and **Stop**. The answer rises from the bar in short plain words, grounded in the flow or layer you are looking at, including where control comes into it; a layer or module it names is a link that shows it on the map. **Esc** or × closes it. Without an AI, the answer is written from the map, and it says so.
- **Change** from the bottom bar or a card's *Change this* draws a draft of the design change first; see [Change the design](#change-the-design).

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

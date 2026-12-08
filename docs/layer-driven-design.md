# Layer-Driven Design

*Created by [Dvir Reich](https://github.com/dvireich)*

Layer-Driven Design (LDD) is a way to design, review and change software as layers.

When engineers explain a system to each other, they don't read files aloud. They draw a few boxes, say "this layer calls that layer", and go deeper only where the conversation needs it. LDD makes that drawing the place where the work happens. The design is a map of layers. Everything that touches the design, a pull request, a plan, an improvement, a different architecture you are weighing, is another layer laid over that map. You read, review and change the software by moving through those layers.

![A base map of three layers, API, Domain and Data, with a change, a plan and a proposal floating over it as glass layers. Digging into Domain opens its own map with its own change layer.](layer-driven-design.svg)

## Principles

1. **Start with the big picture, read from where it starts.** Every map shows where control comes in (a person, a request, a timer, another layer) and runs from there.\
   *Why:* you can't judge a detail until you know where it sits and what depends on it, and a picture of parts makes sense only once you know where the story begins.

2. **Every layer has one responsibility and explicit calls to the layers it depends on.**\
   *Why:* if you can't say in one line what a layer does and what it calls, the design isn't clear yet, to you or to anyone after you.

3. **Go deeper only where you need to.** Each layer opens into its own map, with the same rules one level down.\
   *Why:* every question needs a different depth, and a map stays readable only when it shows one level at a time.

4. **Changes are layers over the map.** So are plans, improvements and proposed architectures. Each one is sized to the depth you are looking at.\
   *Why:* a change is a shape on the design, not a list of lines. Seen in place, it shows what it touches and what it leaves alone: a map over a map.

5. **Change the design, and let an agent write the code.** You change a layer; an agent turns that into code and opens a pull request, which comes back as a new change layer.\
   *Why:* engineers should spend their time on structure and intent, and the review then happens at the same level as the decision.

## How MoleCode supports each principle

| Principle | In MoleCode |
|---|---|
| 1. Big picture first | Opens on the system map: the top-level layers of your repository and the calls between them, named after what their code actually does. Each level reads in flow order: the ways in (an API request, a person on screen, a timer, a layer outside that calls in) sit at the leading edge with arrows into the layers marked *Starts here*, and picking a journey numbers every layer it visits, 1, 2, 3. |
| 2. One responsibility, explicit calls | Every layer and every call comes from real modules and the real call graph; nothing is invented. Each layer carries a one-line purpose. Calls that skip a layer, cycles and heavy coupling show up as improvement suggestions on the map. |
| 3. Depth on demand | Click a layer to dig in, one level at a time, down to the source and its diff. A trail shows where you are. Ask a question about any layer, call or change and get an answer grounded in the code. |
| 4. Changes as layers | Your working tree, a branch or a GitHub or Azure DevOps pull request is drawn as a change layer, with added, modified and removed parts in place. A design draft, improvements and possibly dead code are layers too, each scoped to the depth you're viewing. Proposed architectures are next. The layer system is already open: drop a layer file in `.molecode/layers/` and it appears on the map. |
| 5. Change the design | Point at a layer, a call or the whole level and describe the change in plain words. MoleCode draws it as an amber draft layer: new layers, splits, renames, removed calls, each with its reason to keep or drop. *Build PR* hands the agent exactly that draft; it works in an isolated git worktree, opens the pull request, and MoleCode switches the map to show that pull request as a new change layer. |

## A short example

You open a repository and see three layers: API calls Domain, Domain calls Data. A teammate's pull request lights up Domain on the change layer: "+ Refunds". You dig into Domain and see the same pull request at that depth: a new Refunds part that Pricing now calls. You ask what happens if a refund fails halfway, and the answer points at the exact code. You decide refunds should go through Orders instead: select the call and type *route refunds through Orders*, and the map shows the new design as a draft: the old call struck through, a new one dashed in amber. You press *Build PR*. Its pull request arrives as a new layer on the same map, ready to review the same way.

## What LDD is not

- **Not a new notation.** Boxes and arrows, the way you would draw them on a whiteboard.
- **Not a replacement for the code.** The map is drawn from the code and stays in step with it. The code is still the truth.
- **Not one architecture style.** A layer is a part of the design at a given depth, not a tier. LDD works the same for a layered app, a hexagonal one, an event-driven one or a monolith that grew without a plan.

## Origin

Layer-Driven Design was conceived by [Dvir Reich](https://github.com/dvireich) in 2026 as a way for engineers to design, review and change software as layers. MoleCode is its reference tool. To cite LDD or MoleCode, use [`CITATION.cff`](../CITATION.cff).

---

**MoleCode** is the tool for Layer-Driven Design. See the [README](../README.md) to try it on your own repository.

---
name: molecode-product-spirit
description: The product's mental model and taste. Use when deciding what to build in MoleCode, or how a feature should look, read, feel or be named, before writing code.
---

# MoleCode product spirit

MoleCode is the tool for Layer-Driven Design ([docs/layer-driven-design.md](../../../docs/layer-driven-design.md)). Judge every product decision against the principles below. Each comes with its reason, so you can apply it to cases nobody listed.

## 1. Everything is a layer on one map

The base map is the repository's real architecture: a tree of layers built from the real modules and call graph (`src/core/architecture-model.ts`, [docs/architecture.md](../../../docs/architecture.md)). Changes, planned changes, improvements, dead code and, later, proposed designs are **glass layers** over it, each scoped and sized to the level you are looking at (`src/core/map-layers.ts`, keyed `kind:layer:<id>`; drawn by `src/ui/components/LayerSheets.tsx`).

*Why:* a change is a shape on the design, not a list of lines. One mental model means every new feature already has a place: ask "which layer is this, and at which depth?" before inventing a panel, a tab or a mode. A feature that needs its own screen is usually a layer you haven't found yet.

## 2. Big picture first, depth on demand

Open on 3 to 7 top-level layers and let the user dive, Google Maps style, one level at a time down to the code. The map is `src/ui/components/ArchitectureMap.tsx`; `src/ui/components/WorldMapCanvas.tsx` is the older flow map, shown only when a snapshot has no architecture (`src/ui/App.tsx`). The "Where you are" navigator (`src/ui/components/StrataNavigator.tsx`) shows structure only: the path and the layer names, one line each, with no explanatory text and no markers.

*Why:* you can't judge a detail until you know where it sits, and a map stays readable only when it shows one level at a time. Explanations belong on the card of the thing you selected, not on the way there.

## 3. Radical simplicity

One selected item, one card (`src/ui/components/ContextCard.tsx` replaced a tabbed drawer). One top row and one bottom bar (`src/ui/chromeSafeZone.tsx`). Controls that act on a glass layer sit next to that layer on the map (`src/ui/components/SheetControlChips.tsx`), not in a distant panel. When something new arrives, look for what it lets you delete.

*Why:* every extra surface is something the user must find, read and dismiss, and something that can cover the map. Duplicated or scattered UI is a defect even when each piece works.

## 4. Premium and calm

Refined glass, compact rows, soft shadows, thin hairlines, one accent. Depth comes from offset and light, never from thick extrusions, gaudy 3D, cartoon markers or mascots on the map (the user removed the mole marker from the navigator in #32).

*Why:* MoleCode sits beside the user's real work for hours. Calm design keeps attention on their code; decoration competes with it and ages the product.

## 5. Explain like a friendly expert in a shop

Every sentence a user reads (layer purposes, call reasons, change summaries, answers, fallbacks, UI copy) says what something does **for someone**, in everyday words, as you would explain it to a curious customer in a shop. No buzzwords, no textbook pattern names the code doesn't use, no lists of function or file names.

The product enforces this in two places: the principles live in the product skills (`skills/molecode-architecture/SKILL.md`, `skills/molecode-comprehension/SKILL.md`), and validators check prose **against the evidence itself** (for example `findUngroundedProse` in `src/core/architecture-operation.ts`). Never add a list of banned or required words.

The same goes for names on screen. The UI says *layer*, *Dive in*, *Where you are*, *Changes*, *Draft*, *Improvements*, *Dead code*; internal names (strata, scenario, hotspot, L0, overlay, shard) stay in code, and `expectNoOldDepthLabels` in `tests/e2e/archMapHelpers.ts` guards retired labels. Name a new control by what it does for the user, reusing a word the catalog already has before coining one.

*Why:* a word list catches only the phrasings someone already thought of, breaks in other languages, and teaches the model to dodge the list instead of writing well. A principle with its reason generalises. And every internal word on screen is a word the user must decode before they can act.

## 6. Every language, with real right-to-left

Every visible string comes from the catalog (`src/i18n/locales/en.ts`, `src/i18n/locales/he.ts`), and AI prose is written natively in the chosen language (`renderLanguageInstruction` in `src/core/language.ts`). Hebrew mirrors the chrome and the map's reading order (each level starts at the right edge), not what is written on it; code, paths and identifiers stay left-to-right inside isolates. Adding a language is one code in `src/i18n/types.ts`, one `LANGUAGES` entry in `src/i18n/languages.ts` and one strings file.

*Why:* the user should read MoleCode in the language they think in. Text that reads like a translation, or English leaking into Hebrew, breaks trust as fast as a wrong fact.

## 7. Works with every AI tool, assumes nothing about the machine

MoleCode runs on Windows, macOS and Linux, inside Copilot, Claude Code, Codex, Cursor, Windsurf, VS Code, Gemini CLI, Claude Desktop and Aider ([docs/integrations.md](../../../docs/integrations.md), `src/integrations/agent-tools.ts`, `src/providers/agent-clis.ts`). The map itself needs no AI at all.

*Why:* users bring their own tools. A feature that works with only one provider, one OS, a long command line (Windows rejects those) or the developer's own settings breaks for someone else.

## Decision question

> "Is this one more layer on the same map, explained in plain words, in the user's language, with nothing new to find or dismiss?"

If the answer needs "and also", simplify before building. When the user explicitly asks for something that seems to strain these principles, build it in its simplest form that fits them (a layer, or a control beside what it acts on), and say in one line what you chose and why. Don't refuse, and don't silently build the heavier version.

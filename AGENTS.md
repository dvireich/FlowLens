# MoleCode: guide for AI agents

This is the one place that says how to build on MoleCode. `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md` and `.cursor/rules/molecode.mdc` only point here.

## What MoleCode is

MoleCode is the tool for **Layer-Driven Design** (LDD), created by Dvir Reich ([manifesto](docs/layer-driven-design.md)).
A repository is a **map of layers**: the big picture first, and you dive into any layer on demand, like Google Maps.
Everything that touches the design (a pull request, a plan, an improvement, a proposed design) is a **glass layer** over that map, sized to the depth you are looking at.

It ships as a Copilot Canvas extension (`.github/extensions/molecode`), an MCP server and a CLI, all built from `src/`. TypeScript and React, Node 22, esbuild, Vite, Vitest, Playwright.

## Golden rules

1. **One idea, one place.** No duplicated or scattered UI, docs or code paths. Improve by deleting.
2. **Plain words.** Every visible sentence reads like a friendly expert explaining to a customer in a shop. No jargon, no lists of code names. Prose rules live in skills, never in hardcoded word lists.
3. **Every UI string comes from the catalog** (`src/i18n/locales/en.ts`, `he.ts`) and works right-to-left. Code stays left-to-right.
4. **Nothing overlaps or clips**, at 1520×920 and at the 820×900 Copilot canvas, in English and Hebrew.
5. **Responsiveness is a hard gate**: no main-thread task over 50ms, p95 frame at most 16.7ms (`tests/e2e/perf.spec.ts`).
6. **Fix the cause, not the symptom.** When a defect comes back, trace where it starts.
7. **Assume nothing about the user's machine or AI tool.** Windows, macOS and Linux; any supported agent, or no AI at all.
8. **The product is MoleCode.** Never introduce FlowLens or CodeMole names.

## Build, test, verify

```bash
npm ci
npm run typecheck
npm run build        # rewrites dist/ and .github/extensions/molecode/ (both committed)
npm test             # Vitest: unit, i18n, UI-string catalog, guidance check
npm run test:e2e     # Playwright UI, i18n and perf specs (after build; not run in CI)
npm run test:perf    # the perf gate CI runs
```

CI (`.github/workflows/ci.yml`) runs typecheck, build and test on ubuntu, macOS and Windows, plus the perf gate, the built-extension end-to-end spec (`tests/e2e/extension-canvas.spec.ts`) and every feature's end-to-end spec (the "Run feature end-to-end specs" step; add yours there) on ubuntu.

## Definition of done

- Typecheck, build and `npm test` pass; the e2e specs you touched pass locally; the perf gate passes for map changes.
- Behaviour you added or fixed has a focused test that fails without your change.
- UI changes: screenshots at both sizes, LTR and RTL, reviewed as a newcomer and as a native speaker.
- Verified live on a real repository (the Copilot canvas, or the built CLI when Copilot isn't available), not only in tests.
- Docs and media updated for anything a user can see; the README stays short.
- `dist/` and `.github/extensions/molecode/` rebuilt when `src/` or `skills/` changed.
- A small PR with what, why (the root cause), tests and a change-confidence assessment.

## Skills (read the ones that match your task)

| Skill | Use it when |
|---|---|
| [molecode-product-spirit](.github/skills/molecode-product-spirit/SKILL.md) | Deciding what to build or how it should look, read or feel |
| [molecode-ui-quality](.github/skills/molecode-ui-quality/SKILL.md) | Changing anything on screen: layout, motion, the map, the chrome |
| [molecode-ai-operations](.github/skills/molecode-ai-operations/SKILL.md) | Adding or changing anything that asks a model for an answer |
| [molecode-delivery](.github/skills/molecode-delivery/SKILL.md) | Planning, splitting, verifying and shipping any change |
| [molecode-release-and-readme](.github/skills/molecode-release-and-readme/SKILL.md) | Updating the README, docs or screenshots and the demo GIF |

Two kinds of skills live here. `.github/skills/` teaches agents how to **build** MoleCode. `skills/molecode*` is **product** content: MoleCode loads it at runtime to write its own explanations (`src/core/skill-loader.ts`) and ships it to users. Change product skills only when you mean to change what MoleCode says.

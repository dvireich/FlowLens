---
name: molecode-delivery
description: How changes to MoleCode are planned, split, verified and shipped. Use when starting any change, running work in parallel, fixing a bug, or opening, updating or merging a pull request.
---

# MoleCode delivery

## 1. Small PRs, merged on green

One PR, one outcome the user can name. Verify it live (section 4), then merge it yourself once the CI `Verify` jobs (ubuntu, macOS, Windows: typecheck, build, test) and the `Performance budget` job are green (`.github/workflows/ci.yml`). Title it with the user-visible outcome in plain words ("Navigator: keep close and help visible while a long outline scrolls"), not the mechanism. The body says **what** changed, **why** (the root cause, for fixes), the **tests** that prove it (including which local e2e specs you ran), before and after numbers or screenshots when it's visual or perf work, and an **assessment**: change confidence from 0 to 10 with the evidence for and against it, plus diagnosis confidence and evidence fit for bug fixes. Name anything you could not verify instead of scoring around it. Clearly dead code in the files you touch (unused styles, an unreferenced helper) may go in the same PR; anything bigger gets its own.

*Why:* small PRs keep CI meaningful and make a regression easy to find and revert. The PR description is the project's memory: later agents mine it for decisions, so write the decision and its reason, not a diff summary.

## 2. Parallel work needs disjoint files

Split parallel work by file ownership, and say in each brief which files that session owns. When one session needs a change in a file another owns, it sends a short contract (what it needs and why) instead of editing it (#3, #20). Rebase on `main` often. `dist/` and `.github/extensions/molecode/` are committed build outputs: on a conflict, take `main`'s copies and rerun `npm run build`, never hand-merge them.

*Why:* two agents editing the same file produce conflicts that silently drop each other's fixes. Hot files such as `src/ui/components/ArchitectureMap.tsx`, `src/ui/App.tsx` and `src/ui/styles.css` are where this happens first.

## 3. Fix the root cause

Before fixing, find out with data why it happens: logs (`[molecode:ai]` lines), perf traces, the real snapshot, the git history. Name the cause in the PR. When a defect family comes back after two fixes, stop patching locally, trace where it starts, and fix the structure (one safe-zone source instead of per-surface offsets; validators measured against the evidence instead of word lists; build outputs rebuilt instead of merged).

*Why:* local patches move a defect to the next screen, language or repository. Most of MoleCode's durable fixes (#4, #10, #18) started from a written root cause.

## 4. Verify live before reporting

Tests are necessary but not sufficient. After `npm run build`:

1. `npm run install:copilot` copies `.github/extensions/molecode` into `~/.copilot/extensions/molecode`.
2. Reload extensions in Copilot and open the MoleCode canvas on a **real** repository (MoleCode itself is a good one).
3. Read the live snapshot (canvas action `get_snapshot`, or `GET /api/snapshot`) and take screenshots at both sizes and both languages ([molecode-ui-quality](../molecode-ui-quality/SKILL.md)).

Inside a checkout of MoleCode, the checkout's own `.github/extensions/molecode` shadows the installed one (`isShadowedByProjectExtension` in `src/extension.ts`), so make sure the checkout you test is the build you mean (#18 checked stale code this way). If you can't run Copilot where you are, run the built CLI on a real repository instead (`node dist/cli.mjs <repo>`), and say in the PR and your report exactly which live check is still missing.

*Why:* the user tests the real product right after you report. Reporting a fix you only saw in a unit test costs their trust when the live product disagrees.

## 5. Tests prove behaviour, in isolation

Add a few focused tests that fail without your change and pass with it, in the existing file for that area (`tests/*.test.ts` for Vitest, `tests/e2e/*.spec.ts` for Playwright). Assert what the user sees or what a contract guarantees, not the implementation. Tests never read the developer's own settings or caches: `tests/setup.ts` sets `MOLECODE_HOME` and `playwright.config.ts` sets `MOLECODE_SETTINGS_PATH` to temp folders; keep it that way. Every feature's e2e spec runs in CI: add it to the "Run feature end-to-end specs" step in `.github/workflows/ci.yml`. The broad UI specs (`molecode-ui`, `i18n`) run only locally, so run the ones you touched (`npm run test:e2e -- tests/e2e/<spec>`) and say so in the PR.

*Why:* a test that passes on the author's machine because of their saved language or AI provider fails for everyone else, and a test that mirrors the implementation breaks on every refactor without catching bugs.

## 6. Every user-facing change ships its docs

Anything a user can see or do updates its docs in the same PR: the README for headline features, `docs/*.md` for details, and the media when visuals change ([molecode-release-and-readme](../molecode-release-and-readme/SKILL.md)). Changes to `src/` or `skills/` ship a rebuilt `dist/` and `.github/extensions/molecode/`.

*Why:* the README and its screenshots are how people decide to try MoleCode. Docs that lag the product describe a product that no longer exists (#29 rewrote a capability list that still described the old flow map).

## 7. One name: MoleCode

Never introduce FlowLens or CodeMole in code, ids, env vars, paths, docs or UI; the rename (#22) left no aliases. The `fl-` CSS class prefix predates the rename; renaming it is its own PR, never part of feature work.

*Why:* two names for one product make users and agents wonder whether they are two things, and every alias is a migration someone has to finish later.

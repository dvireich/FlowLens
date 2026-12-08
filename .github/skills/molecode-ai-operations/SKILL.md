---
name: molecode-ai-operations
description: How MoleCode asks a model for anything (layer trees, explanations, change reasons, answers). Use when adding or changing an AI call, its prompt, validator, cache, fallback or product skill.
---

# MoleCode AI operations

Every model call in MoleCode is an **operation**: a function with typed evidence in and a validated, typed result out. The reference implementations are `runArchitectureOperation` in `src/core/architecture-operation.ts` and `runSemanticComprehensionOperation` in `src/core/comprehension-operation.ts`. Copy their shape; don't invent a new one.

## 1. Typed input, typed output, injected runner

The input is an interface of real evidence (`ArchitectureOperationInput`, `ComprehensionOperationInput`): modules, the author's doc comment, a code excerpt, callers and callees, outside systems, the diff and commit notes, and the `language`. The output is an interface too, and the model is asked for that JSON directly. The model runner is a parameter, so tests pass a fake.

*Why:* the model can only be as grounded as its evidence. Early prose was mechanical because the model got names and drafts but no code (#4). Asking for JSON directly also cut the layer tree from 330s to 150s, because the agent stopped writing its own validation scripts (#24).

## 2. Prose principles live in a product skill

How to write (tone, depth, what each field is for) lives in `skills/molecode-<name>/SKILL.md`, loaded at runtime by `src/core/skill-loader.ts` with a short fallback. Write it as principles with their reason, the way `skills/molecode-architecture/SKILL.md` does. Product skills ship to users, so rebuild after changing one.

*Why:* a principle with its reason generalises to repositories and languages nobody tested; a rule buried in a prompt string can't be reviewed or reused.

## 3. Validators judge only what can be checked objectively

The submit check (`validateArchitectureSubmission`, `validateComprehensionSubmission`) rejects only what it can measure **against the input itself**: every module placed exactly once, calls backed by the real graph, sizes within bounds, names that share no word with what their modules do (`findUngroundedProse`), prose that lists code identifiers or copies the machine draft. No word lists, no taste judgments in code. On rejection the model gets the reasons and its previous answer to edit (`MAX_ATTEMPTS`).

*Why:* a word list breaks in Hebrew and teaches the model to dodge it. Checks measured against the evidence hold in every language and every repository.

## 4. Repair mechanical slips in code, don't spend retries on them

Missing or repeated units, bad ids, calls between non-siblings, empty, single-child or too-deep layers and oversized leaves are fixed in code (`repairSubmittedTree`, `splitOversizedLeaves`). So is the shape of text, and only the shape (`src/core/text-fit.ts`): whitespace, direction marks, wrapping quotes and trailing punctuation trimmed; a name written as its own id spelled out; an over-long name cut to its head before a separator or to the model's own id; over-long prose kept to its whole leading sentences; ids the input doesn't have dropped. Code never picks which words to keep, never cuts inside a sentence, and never renames to satisfy a check: anything more is the model's. When only some fields are still wrong, ask the model for just those fields with their evidence (`renderFieldFixPrompt`), never the whole answer again. A full retry is only for the model's structural decisions. Every call counts toward the attempt budget. Fields already accepted are kept across retries, so a later bad answer can't erase a good one.

Each attempt logs its scope, duration, verdict and the *kinds* of issues and repairs (`name-length×3`), never the content, so a slow read can be diagnosed from the log alone.

*Why:* each retry costs minutes on a real repository. Most rejections used to be slips code could fix in microseconds (#18); on a large repository three names a few characters too long once cost a 394-second whole-tree retry.

## 5. A humane deterministic fallback always exists

Without AI, or until it answers, the map is fully usable: `src/core/architecture-clustering.ts` and `src/core/architecture-model.ts` build the layer tree and its sentences, and fallback prose comes from catalog templates (`fallback*` keys in `src/i18n/locales/en.ts` and `he.ts`) built from behaviour evidence. Fallback text follows the same principles as the product skills that guide the model (`skills/molecode-architecture/SKILL.md`, `skills/molecode-comprehension/SKILL.md`): when the evidence is thin it says less; it never strings function or file names together or uses a "serves X and builds on Y" template, and it never makes a claim that is true of any part of its kind ("draws what you see on screen" says nothing about which screen).

*Why:* the README promises the map needs no AI at all, and the fallback is what every user sees first.

## 6. Cache by content and language

Results are cached under `~/.molecode/cache` (`getCacheDir` in `src/core/ai-enricher.ts`, written with `writeJsonCacheAtomic`) by a signature of the evidence and the `language`, never by time. The parse cache stays language-free (`src/core/parse-cache.ts`). Only approved results are cached. Signatures carry a version (`architecture-v2` in `src/core/architecture-model.ts`, `PARSE_CACHE_VERSION`): bump it when a prompt, skill, validator or fallback change alters what a cached result would contain, or users keep seeing the old text.

*Why:* reopening a repository or switching language must be instant and must never re-run the model for work it already did. A signature of the module set survives commits that don't change the structure.

## 7. Publish progressively

Publish the deterministic result immediately, then stream AI results over SSE (`/api/events` in `src/server/http-server.ts`) as each operation finishes: small, high-value calls first (journeys before the full enrichment, #5). After the active language is done, other languages are prepared in the background (`MOLECODE_DISABLE_LANGUAGE_PREFETCH=1` turns this off). Each call logs one `[molecode:ai]` line with size, result, duration and rejection reasons (`MOLECODE_AI_LOG=0` silences it). One exception: the layer tree. While the AI reads it, the deterministic tree is not shown as the map; the UI shows an honest wait with real progress (`architecture.refinement`), and the deterministic tree appears only when no AI can read it, labelled as a rough map.

*Why:* the user should see useful things in about a second and watch them get better, never stare at a spinner while a 10-minute pass finishes. But the map is what everything else is read against: a confident guess there, silently replaced minutes later, cost the user's trust more than an honest wait (the user asked for "loading" over "inaccurate").

## 8. Work with every agent CLI

Operations go through `src/providers/ai-provider.ts`, which runs whichever provider the user chose (Copilot CLI, Claude Code, Codex, Gemini CLI, Cursor agent, Aider, or an API key). Long prompts go through a temp file (Windows rejects long command lines), and timeouts allow for a cold start.

*Why:* MoleCode is bring-your-own-AI. An operation that assumes one CLI's flags or a short prompt silently falls back to templates for everyone else (#4: AI enrichment never ran on Windows).

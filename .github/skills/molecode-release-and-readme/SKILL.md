---
name: molecode-release-and-readme
description: How to keep MoleCode's README, docs and media current and scannable. Use when a change is user-visible, when the UI looks different, or when editing README.md, docs/ or docs/media/.
---

# MoleCode README, docs and media

## 1. The README is a storefront, not a manual

`README.md` answers "what is this, and why would I want it?" in under a minute. Keep its current sections and order; each has one job. Everything deeper lives in `docs/` and is linked from the README's one *Learn more* line: the user guide (map concepts, navigator, glass layers, languages, settings) in [docs/features.md](../../../docs/features.md), the model and API in [docs/architecture.md](../../../docs/architecture.md), camera and transitions in [docs/motion.md](../../../docs/motion.md), tool setup in [docs/integrations.md](../../../docs/integrations.md), the concept in [docs/layer-driven-design.md](../../../docs/layer-driven-design.md). When no page fits, add a short section to the closest one rather than a new page.

*Why:* people decide whether to try a tool from its first screen. Short and intriguing beats long and complete; walls of text were rewritten into tables twice (#29, #30).

## 2. Scannable by construction

Use tables, not bullet walls: *Key Capabilities* is `emoji | Capability | What it does for you`, one plain line per row; *How the map works* is the 3D illustration (drawn by `scripts/draw-how-the-map-works.mjs`) plus three one-line bullets; the `Concept | What it means for you` table lives in `docs/features.md`. The *See it* gallery is a two-column table of at most 4 or 5 screenshots, each with a one-sentence caption that starts with a bold lead ("**Select anything.** …"); one still shows the map in Hebrew, right to left and alt text that describes what the image shows. Write in the plain-words voice of [molecode-product-spirit](../molecode-product-spirit/SKILL.md): what it does for the reader, no jargon.

*Why:* readers skim. A table row or a captioned image is read; a paragraph is skipped.

## 3. A feature earns a headline only if a newcomer would choose MoleCode for it

Add a *Key Capabilities* row or a gallery image only when the feature changes what a newcomer would try MoleCode for or sees first. Each capability appears once: extend or replace an existing row instead of adding a near-duplicate, and drop a weaker image rather than growing the gallery. Everything else goes into the matching `docs/` page, and at most a row in its concept table. A user-facing change always updates `docs/` and the media it shows up in; it touches the README only when a headline changes. CI's non-blocking *Docs and media reminder* warns when `src/ui/`, `src/i18n/locales/`, `src/server/`, `src/mcp/` or `src/cli.ts` change with nothing under `README.md` or `docs/`.

*Why:* every headline added dilutes the others. The README stays short by deleting, not by resisting additions.

## 4. Media comes from the capture script, and is reviewed before it's committed

All README media is produced by `scripts/capture-readme-media.mjs` into `docs/media/` (run `npm run build` first; `--only gif|stills` for one kind, `--no-ai` for the deterministic map). It films MoleCode on its own repository with a small demo branch so the Changes layer has real reasons, in English (plus one Hebrew still, captured last), at 1600×1000 and device scale 2, and keeps the GIF under 8 MiB with a full-quality MP4 beside it. Never edit images by hand. Recapture the stills when a change is visible in them; recapture the GIF too when the demo's story would now show something different or wrong. Keep the README's captions and alt text in step with what was captured.

Watch every still and the whole GIF before committing, as a newcomer would. If you see an overlap, a clipped label or a pop, fix the product first and capture again (#35 found three such bugs, fixed upstream in #28 and #32).

*Why:* the media is the product's first impression. Stale or flawed media sells a product that doesn't exist, and a reproducible script is the only way media stays current after the next change.

## 5. Keep the credit

Layer-Driven Design is credited to Dvir Reich in the README, the manifesto and `CITATION.cff`; keep all three. Brand assets live in `assets/brand/`.

*Why:* the concept and the tool are one identity, and the credit was a deliberate decision (#19, #21).

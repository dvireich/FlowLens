---
name: molecode-ui-quality
description: The quality bar for anything on screen in MoleCode (layout, chrome, map, glass layers, motion, camera). Use before and after changing UI code or CSS, and before calling a UI change done.
---

# MoleCode UI quality

The user judges MoleCode in its first seconds on screen. These principles are hard requirements, and most of them already have a test that will fail if you break them.

## 1. Nothing overlaps or clips, ever

All chrome positions come from one source, `src/ui/chromeSafeZone.tsx`: its CSS variables place the chrome and `useChromeSafeInsets()` gives every map fit the space it must respect. A panel that takes space reserves it there (the navigator widens the left inset, the context card calls `setRightPanelWidth`); a new surface does the same, extending `chromeSafeZone.tsx` when its shape isn't supported yet rather than measuring around others itself, so fits, reveals and free-space placement keep content out of it. Controls that act on the whole map join the zoom group in the bottom bar (`useChromeZoomSlot()`). Labels, callouts and pills are placed only in measured free space (`findSpotAroundAnchor` in `src/ui/sheetPlacement.ts`); when there is no room they collapse to a count badge or hide, they never cover a card. Text fits its box: navigator rows are one line with an ellipsis and a full-name tooltip, controls never wrap (narrow bars switch to icons with labels as tooltips), and placeholders pick the longest variant that fits (`src/ui/useFittingPlaceholder.ts`). The map viewport never scrolls (`overflow: clip`).

*Why:* a single overlapped label makes the whole map look broken, and the overlaps the user reported came from surfaces that ignored the safe zone or used fixed offsets (#6, #15). Placing by measured free space works for any repository, language and screen; hand-tuned offsets work for the screenshot you tuned them on.

Guards: `collectChromeSafeZoneReport`, `collectMultiLineNavigatorRows`, `collectNavigatorLayoutIssues`, `expectSheetTextClearOfCards` and `expectArchInvariants` in `tests/e2e/archMapHelpers.ts`. Extend them when you add a surface.

## 2. Responsiveness first: the perf budget is a hard gate

No main-thread task over 50ms and p95 frame time at most 16.7ms during every gated interaction (pan, pinch, dive, hover, layer toggle, navigator jump), on a 210-flow synthetic repo and on MoleCode itself (`tests/e2e/perf.spec.ts`, the CI `perf` job). Inside the moving world plane and on full-screen surfaces:

- no `backdrop-filter` anywhere, in the plane or on chrome over the map: a live blur is redone on every frame anything under it changes (a sheet fading, a draft edit), which software compositing cannot keep up with; glass is a pre-tinted fill, opaque enough that the map under it doesn't read sharply;
- animate only `transform` (and `opacity` on HTML); fade SVG with `stroke-opacity`, never SVG `opacity`;
- no `will-change`, CSS `filter`, running animations or large gradients in the plane; no background image on a surface that fades: Chrome draws it again on every frame of the fade, bitmap or SVG;
- no React render per camera frame (`src/ui/springCamera.ts` writes transforms directly); defer layout reads and placement to when the camera settles, and read all sizes before writing any position;
- send the layout worker deltas, never the whole map (`src/ui/useWorkerLayout.ts`).

*Why:* headless Chromium and CI composite in software, where each of these splits the plane into extra layers or repeats work every frame; the user feels the same cost as a stutter on a trackpad. A new interaction gets a new gated phase in the perf spec, and a new surface is measured while it is showing (add a phase that turns it on if it starts off); otherwise nothing protects it.

Profile locally after `npm run build`: `PERF_ONLY=<phases> PERF_TARGETS=<large-synthetic-repo|molecode-self> PERF_TRACE=always PERF_RUNS=1 npm run test:perf`.

## 3. Motion is continuous

The camera is a critically damped spring and dives are morphs ([docs/motion.md](../../../docs/motion.md)). Nothing pops: layout and camera change together, content does not jump before the spring starts, and `prefers-reduced-motion` is honoured.

*Why:* continuous motion is how the user keeps their place when the map changes depth. A pop, even 100ms, breaks that and reads as a glitch (it was the one flaw left when filming the README demo, #35).

## 4. Transient panels leave the camera as they found it

Opening a card makes the smallest pan or zoom-out that keeps the selection and its neighbours clear of it (`revealWorldRect` in `src/ui/components/ArchitectureMap.tsx`), never a full re-fit. Closing it restores a full-width fit only if a fit ran while the card narrowed the map; otherwise the camera stays where the user left it.

*Why:* the user was looking at something. A panel that moves the map and doesn't put it back makes them hunt for it again.

## 5. Check both sizes, both directions

Every UI change is checked at **1520×920** and at **820×900** (the Copilot canvas), in **English and Hebrew (RTL)**. RTL mirrors the chrome with logical CSS properties (`inset-inline-*`, `margin-inline-*`); on the map only the reading order mirrors (each level starts at the right edge, the `rtl` input of `computeArchitectureLayout`), never card contents; code and paths stay LTR. Follow the existing pattern of looping one test over both viewports (`tests/e2e/molecode-ui.spec.ts`, `tests/e2e/i18n.spec.ts`).

*Why:* the narrow canvas is where most users first meet MoleCode, and RTL is where hardcoded `left`/`right` hide. Both are where overlaps appear first.

## 6. Remember a choice where it belongs

A choice the server or another tool needs (language, theme, AI provider) is a setting (`src/core/settings.ts`, the Settings modal); `localStorage` only caches it for an instant first paint (`src/ui/i18n/active.ts`) or holds view state that matters to this browser alone, like a dismissed tip (`src/ui/chromeSafeZone.tsx`).

*Why:* a preference that lives in two places drifts, and a setting the server can't see won't reach the AI prose or the other tools.

## 7. Look at it as a newcomer and as a native speaker

Before calling a UI change done, take screenshots (both sizes, both languages) and review them twice: once as a newcomer who has never seen MoleCode ("do I know what this is and what to do?"), once as a native Hebrew speaker ("does this read naturally, with no stray English or broken direction?"). Fix what you find, then look again.

*Why:* tests prove the absence of known defects; only looking finds the ones nobody wrote a test for. Several shipped fixes (#28, #32, #34) came from exactly this review.

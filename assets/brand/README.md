# MoleCode brand assets

MoleCode is the tool for [Layer-Driven Design](../../docs/layer-driven-design.md): it turns a
codebase into a map of layers you dig into. The mark is that idea in one picture. A mole dives
head-first through four strata, **System → Flow → Design → Code**, from the big picture at the
top to the code at the bottom. The layers float apart slightly, like the sheets of tracing paper
that carry the change, plan and proposal layers over the map.

The wordmark reads **MoleCode**, with a capital M and C and no space.

![Preview sheet](preview.png)

## Files

| File | Use it for |
|---|---|
| `molecode-mark.svg` | App icon, avatars, social cards, anywhere the symbol appears at 48px or larger. |
| `favicon.svg` | Browser tab icon and anything shown at 32px or smaller. |
| `molecode-logo.svg` | Mark plus wordmark on dark backgrounds (headers, README banners in dark mode). |
| `molecode-logo-light.svg` | Mark plus wordmark on light backgrounds. |
| `png/molecode-mark-{16,32,128,256,512}.png` | Raster exports of the mark. 16 and 32 come from `favicon.svg`. |
| `png/molecode-logo.png`, `png/molecode-logo-light.png` | Raster logos, 960px wide. |
| `preview.png` | Every size on dark and on light, plus a 16px zoom and a browser-tab mock. |
| `render.mjs` | Regenerates the PNGs and the preview sheet from the SVGs. |

### Why there are two icons

`favicon.svg` is a small-size optical variant, not a different logo. It keeps the same mole and
burrow but uses three thicker strata with wider gaps, a lighter coat and no eye, rim light or
edge highlight. Those details turn to mush below 32px, while the simpler version stays crisp at
16px. Use `molecode-mark.svg` everywhere else.

## Usage

- Keep the mark inside its rounded navy tile. The tile is part of the symbol and works on both
  dark and light backgrounds, so there is no separate light variant of the mark.
- Give the mark clear space of at least a quarter of its width on every side.
- Don't recolor, rotate, stretch or add effects. Don't re-type the wordmark: it's already
  outlined, so the logo renders the same everywhere with no font loading.
- Minimum sizes: 16px for `favicon.svg`, 48px for `molecode-mark.svg`, 120px wide for the logos.

## Palette

| Role | Hex |
|---|---|
| Tile (top → bottom) | `#171C2E` → `#0A0D16` |
| Stratum 1, System (cyan) | `#67E8F9` → `#06B6D4` |
| Stratum 2, Flow (blue) | `#5B9BF8` → `#2F6FE0` |
| Stratum 3, Design (indigo) | `#6E72F0` → `#4F46E5` |
| Stratum 4, Code (violet) | `#8B5CF6` → `#6227D3` |
| Mole coat | `#A3ABD6` → `#5D6692` |
| Snout and paw | `#F0ABFC` |
| Wordmark on dark / light | `#F1F5F9` / `#0B1020` |

The strata reuse the app's existing accents (`--fl-cyan`, `--fl-accent-primary`, `--fl-violet`)
and darken with depth, so the top layer and the mole carry the most contrast.

## Typography

The wordmark is set in **Geist SemiBold** at -0.02em tracking and converted to outlines.
Geist is © Vercel and licensed under the SIL Open Font License 1.1, which allows this use.
For UI text next to the logo, Geist or Inter both pair well.

## Regenerating the PNGs

The SVGs are the source of truth. After editing one, rebuild the rasters from the repo root:

```sh
npm install --no-save @resvg/resvg-js
node assets/brand/render.mjs
```

`--no-save` keeps `package.json` and `package-lock.json` unchanged.

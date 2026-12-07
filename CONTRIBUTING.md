# Contributing to MoleCode

## Build and test

```bash
npm install
npm run build      # also rewrites dist/ and .github/extensions/molecode/, which are committed
npm run typecheck
npm test
npm run test:e2e   # UI end-to-end tests (local only)
```

All UI text lives in `src/i18n/locales/en.ts` and `he.ts`; `tests/ui-strings.test.ts` fails on hardcoded JSX text.

## User-facing changes

**A user-facing change updates the docs and the media.**

| If your change… | Then update… |
|---|---|
| Changes what users see or do (UI, CLI, server answers, MCP tools) | The page in [`docs/`](docs/) that describes it ([features](docs/features.md) is the user guide). |
| Changes how a gallery still or the GIF looks | Re-capture the media: `npm run build`, then `node scripts/capture-readme-media.mjs` (`--only stills` or `--only gif`). |
| Adds or changes a **headline capability** | The README too. Otherwise leave the README alone. |

Keep the README short: a hero GIF, at most five gallery stills, six to eight Key Capabilities rows and a short Quick Start. Details go in `docs/`, linked from the README's *Learn more* line. Swap a still rather than add one.

The full guidance, for people and AI agents alike, is in [AGENTS.md](AGENTS.md) and the [README and media skill](.github/skills/molecode-release-and-readme/SKILL.md).

CI posts a non-blocking warning when `src/ui/`, `src/i18n/locales/`, `src/server/`, `src/mcp/` or `src/cli.ts` change without any change under `README.md` or `docs/`. If nothing users notice changed, say so in the pull request and ignore it.

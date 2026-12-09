# The reads shown in the pull request

These are the exact system pictures behind the judge images and the results table in PR #82, one per public repository, with their scores and the model's own answers. Anyone can re-score them, or render them again.

| Read | Repository | Repository commit | Score | Report |
|---|---|---|---|---|
| [`eshop.json`](eshop.json) | dotnet/eShop | `f75cb1d7f56b6a65dbe0eb578a3e8317a542d6bd` | [`eshop.score.json`](eshop.score.json) | [`eshop.report.txt`](eshop.report.txt) |
| [`otel-demo.json`](otel-demo.json) | open-telemetry/opentelemetry-demo | `449b6a4a4761e71848a6e70230a30022c48c7d09` | [`otel-demo.score.json`](otel-demo.score.json) | [`otel-demo.report.txt`](otel-demo.report.txt) |
| [`immich.json`](immich.json) | immich-app/immich | `f8a4457d98fd7cc27c50426183367e766e2e6ae2` | [`immich.score.json`](immich.score.json) | [`immich.report.txt`](immich.report.txt) |
| [`file-flow.json`](file-flow.json) | o1-spec/File-flow (held out, frozen before its first read) | `5febffa910da374bc17465c04153261949fa5033` | [`file-flow.score.json`](file-flow.score.json) | [`file-flow.report.txt`](file-flow.report.txt) |

## How they were read

- MoleCode: the final code of PR #82 after its second review round (the reads were made from the working tree just before the commit that adds them).
- `<repo>.answers.jsonl`: the model's own answers to the system-picture prompt, one per attempt, so any claim the validator dropped can be traced to what the model said.
- Model: `claude-sonnet-5.5` through Copilot, tool-free, from an empty folder, with a fresh cache.
- Docs hidden: each read ran on a copy of the repository at the commit above with the key's `hiddenDocs` and every README deleted and committed away. That is why each read's own `commit` field is a local "hide docs" commit on top of the repository commit, and `docsHidden` counts the files removed.
- Read on 2026-12-09 (`readAt` in each file). The files are copied unchanged; they hold only repository-relative paths.

## A lower bound

This evaluation reads tool-free on purpose, so the model sees only the evidence MoleCode hands it and cannot open the hidden docs. The product itself may open files when the user's AI tool allows it, so these scores are a lower bound for what MoleCode draws in use, not its ceiling.

## Reproduce

Score a committed read. The committed scores used `--judge`, where a model matches the names left over after the deterministic matching; without it the score is fully deterministic and may match fewer names:

```bash
node eval/system-picture/run.mjs eval/system-picture/score.mts eval/system-picture/keys/eshop.json eval/system-picture/reads/eshop.json --report
node eval/system-picture/run.mjs eval/system-picture/score.mts eval/system-picture/keys/eshop.json eval/system-picture/reads/eshop.json --judge --json > eval/system-picture/reads/eshop.score.json
```

Render the image the judge saw:

```bash
node eval/system-picture/run.mjs eval/system-picture/neutral.mts prediction eval/system-picture/reads/eshop.json eshop.png
```

Read again from code (a new read; the model is not deterministic, so it will differ):

```bash
git clone https://github.com/dotnet/eShop && git -C eShop checkout f75cb1d7f56b6a65dbe0eb578a3e8317a542d6bd
node eval/system-picture/run.mjs eval/system-picture/run-read.mts eShop out.json --hide eval/system-picture/keys/eshop.json
```

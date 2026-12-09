# System picture answer keys

Each key is what a repository's own authors drew in their design docs: the "system at a glance" picture. We use them to score the system picture MoleCode draws from code alone.

## Shape

One JSON file per repository:

- `name`, `url`, `commit`, `split`: what was read, and whether we tune on it or hold it out.
- `sources`: the authored docs and diagrams the key was taken from.
- `hiddenDocs`: globs MoleCode must not read during evaluation, so it sees code only.
- `actors`, `components`, `stores`, `externals`: the boxes, each with the authors' name and accepted `aliases`. Components and stores carry `codePaths`, repo-relative prefixes that implement them (score by longest matching prefix).
- `zones`: frames (trust or deployment boundaries). `members` lists direct members; nested frames use `parentId`.
- `edges`: directed arrows with the authors' label, or a short phrase from the same doc. `async` marks dashed or dotted event arrows.
- `centralFlow`: the main sequence (life of a request).
- `questions`: ten newcomer questions the doc answers, with `docRef`.
- `notes`: every place the key departs from the diagram, and why.

## Keys

| Key | Repository | Split | Commit |
|---|---|---|---|
| `eshop.json` | dotnet/eShop | tune | `f75cb1d7f56b6a65dbe0eb578a3e8317a542d6bd` |
| `otel-demo.json` | open-telemetry/opentelemetry-demo | heldout | `449b6a4a4761e71848a6e70230a30022c48c7d09` |
| `immich.json` | immich-app/immich | heldout | `f8a4457d98fd7cc27c50426183367e766e2e6ae2` |
| `file-flow.json` | o1-spec/File-flow | heldout | `5febffa910da374bc17465c04153261949fa5033` |

`immich` replaces outline/outline: outline's `docs/ARCHITECTURE.md` is a folder listing with no component diagram, arrows or request flow.

The central flows are derived from each doc's own diagram and prose, and say so in their `notes`. A private repository can be scored the same way with a key kept outside this repository (`score.mts` takes any key path); such keys and results are never committed here.

To reproduce, clone each repository at the recorded commit, then:

```bash
node eval/system-picture/run.mjs eval/system-picture/run-read.mts <checkout> out.json --hide eval/system-picture/keys/<name>.json   # code only: the key's docs and every README are deleted from a copy
node eval/system-picture/run.mjs eval/system-picture/score.mts eval/system-picture/keys/<name>.json out.json
node eval/system-picture/run.mjs eval/system-picture/score.mts eval/system-picture/keys/<name>.json out.json --report   # every authors' arrow: found, reversed, only through a merged box, or missing, and why; and what backs each drawn arrow
node eval/system-picture/run.mjs eval/system-picture/score.mts eval/system-picture/keys/<name>.json out.json --judge    # a model matches leftover names and rates labels
node eval/system-picture/run.mjs eval/system-picture/usefulness.mts eval/system-picture/keys/<name>.json out.json      # a fresh model answers the key's ten questions from the map alone
node eval/system-picture/run.mjs eval/system-picture/selftest.mts   # the grounding check flags each invented fixture in fixtures/ and passes the true one
```

Boxes are matched one to one. When one predicted box stands for several of the authors' boxes (one "PostgreSQL" for four per-service databases, one layer holding two apps), arrows found only through it count as "merged" matches, reported beside the main arrow numbers and never inside them.

Grounding is checked arrow by arrow against the runtime facts the read exported, not MoleCode's own evidence: an arrow to a store needs the source to use that kind of store; an arrow in from a person needs a web route, screen or command on its target, and one from an outside system a webhook or callback route; an arrow out to an outside system needs a call to that vendor; a label's action must fit the HTTP verbs it lands on, and a queue label must fit whether the source publishes or consumes; a zone needs a deployed unit of that name, one process its parts share, or a manifest that deploys every part.

The reads shown in the pull request, with their scores, are in [`../reads`](../reads/README.md). Reads differ from run to run (the model is not deterministic), so compare several reads before calling a change a gain or a loss.


# Study manifests

A study manifest is one JSON file that holds a study's design: the run grid a batch reviews and the analysis that turns its results into numbers. The fields and the commands that read them are in [Study manifest](../README.md#study-manifest).

| File | Holds |
|---|---|
| `manifest.ts` | Finds a manifest by study ID (`osf/<id>/study.json`) or path, checks every field and refuses with one `StudyError` listing every problem. It hands the `analysis` section to [`../analysis/schema.ts`](../analysis/README.md), so `run-batch.ts`, `launch.ts` and `vm-run.ts` refuse a bad analysis before any review runs |
| `grid.ts` | Expands the `run` section into the ordered, named runs of a batch, one per patch, arm, model, effort and repeat |

Manifests live in three places:

- `osf/<id>/study.json`, a filed study's manifest, found by its ID. `cr-effort-claude-opus-5.5` and `cr-authornote-claude-opus-5.5` reproduce their papers' results.
- `harness/probes/`, small manifests that check a live setup; see [Probes](../probes/README.md).
- `harness/test/fixtures/studies/` and `harness/test/fixtures/analysis/`, the manifests the tests pin.

To start a study, copy the published manifest closest to it, change `id`, `run` and the `analysis` cells, check it with a `--fake` batch, and file it before the batch runs.

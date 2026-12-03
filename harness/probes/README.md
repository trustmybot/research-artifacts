# Probes

A probe is a small [study manifest](../README.md#study-manifest) that checks a live setup against a published study before a large batch is spent on it.

## cr-effort Opus probe

`cr-effort-opus-probe.json` reviews 4 of cr-effort-claude-opus-5.5's 90 main patches with Opus (`claude-opus-5-5`) at `high` effort, once each, under the cr-effort condition and seed, with a $15 batch cap. Its patches, in `cr-effort-opus-probe-patches.json`, are copied unchanged from `harness/checks/main-patches.json`: two patches labelled wrong and two labelled correct, whose labels `LABELS.md` left unchanged and whose cr-effort verdicts agreed with their label at all three efforts. A verdict that differs from cr-effort's therefore points at a change in the setup, the model or the CLI. The manifest declares no analysis (`"analysis": {}`).

Try it locally first, at $0:

```sh
node harness/smoke/run-batch.ts --study harness/probes/cr-effort-opus-probe.json --fake --run-id local --vm-type stub --out "$(mktemp -d)"
```

Launch it on GCP from a commit that holds both files, since the VM runs the code archive of `HEAD`. The first command is a dry run; the second starts the VM:

```sh
node harness/gcp/launch.ts start --study harness/probes/cr-effort-opus-probe.json
node harness/gcp/launch.ts start --study harness/probes/cr-effort-opus-probe.json --yes
```

When the batch's `DONE.json` appears, copy its `results.csv` from the run directory named in [Results](../gcp/README.md#results) and compare its verdicts with cr-effort's `papers/cr-effort/claude/5.5/data/results.csv`:

```sh
node harness/probes/compare-verdicts.ts <run dir>/results.csv
```

It prints each review's verdict beside cr-effort's main-run verdict for the same patch and effort, marks each difference with `DIFFERS`, and ends with the count of differing verdicts.

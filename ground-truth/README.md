# Ground truth: re-run script and evidence

This folder backs the labels in [`GROUND-TRUTH.md`](../GROUND-TRUTH.md). It holds two things:

| Folder | What it is |
|---|---|
| [`rerun/`](rerun/) | A script that re-runs any of the 90 patches from public inputs and compares the result with the recorded label |
| [`evidence-2026-12-03/`](evidence-2026-12-03/) | The scripts, logs and findings of the authors' own re-run of all 90 patches, finished on 2026-12-03 |

The two are separate on purpose. The evidence is the record the labels rest on. The script is a cleaner way to repeat the work; it has not produced the evidence, and its own status is stated in [`rerun/README.md`](rerun/README.md).

This folder is maintained here and is not listed in `MANIFEST.json`.

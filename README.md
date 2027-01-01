# Research artifacts

This repository holds the data, analysis code, figures and supplements for Trust My Bot's papers on AI code review, one folder per paper under [`papers/`](papers/); each release is an immutable tag (see [Releases](#releases)).

| Paper | Folder | Release |
|---|---|---|
| More Effort or a Different Model? How AI Code Reviewers Handle Plausible-but-Wrong Patches ([arXiv:2611.33639](https://arxiv.org/abs/2611.33639)) | [`papers/cr-effort`](papers/cr-effort) | `cr-effort-v2.4` |
| Does an AI Code Reviewer Need the Issue or a Shell? Context Versus Effort on Plausible-but-Wrong Patches | [`papers/cr-context`](https://github.com/trustmybot/research-artifacts/tree/main/papers/cr-context) | `cr-context-v1.0` |
| Does an Author's Note Sway an AI Code Reviewer? A Paired Experiment on Plausible-but-Wrong Patches | [`papers/cr-authornote`](https://github.com/trustmybot/research-artifacts/tree/main/papers/cr-authornote) | `cr-authornote-v1.0` |

## Layout

- `papers/<paper>/`: the paper, its supplement and one folder per run, whose `README.md` rebuilds that run's results, such as [`papers/cr-effort/claude/5.5/README.md`](papers/cr-effort/claude/5.5/README.md); the paper's `README.md` lists its folders.
- [`harness/`](harness/): the review harness that ran the studies; see [`harness/README.md`](harness/README.md).
- [`LABELS.md`](LABELS.md) and [`labels.csv`](labels.csv): the patch labelling rules and the labels.
- [`GROUND-TRUTH.md`](GROUND-TRUTH.md): the gold-standard labels of the 90 main patches (51 wrong, 39 correct), each with its rule, failing tests, verdicts and finding. Score against `labels.csv`'s `label` column, never `original_label`.
- `MANIFEST.json`: each file's SHA-256 and the source commit it was exported from.

## Releases

Each release is an immutable tag `<paper>-v<N>`, where `<paper>` is the paper's folder under `papers/`. The tags `cr-effort-v1.0`, `cr-effort-v1.1` and `cr-effort-v1.2` are aliases of `cr-effort-claude-5.5-v1.0`, `cr-effort-claude-5.5-v1.1` and `cr-effort-claude-5.5-v1.2`, on the same commits; their trees use the folder `papers/cr-effort-claude-5.5/`.

The ground truth has its own releases, tagged `ground-truth-v<N>`; each release's notes say what changed.

## Running

Install Node.js 24, run `npm ci` at the repository root, then follow the `README.md` of the paper's run folder. The bootstrap is seeded, so reruns give identical output.

## Not included

- Full transcripts. They contain patch text that is not licensed for redistribution, so they are kept private; they are available from the authors on request.
- Credentials and infrastructure settings. They come from a local, untracked config.

## License

- Code is under the MIT License; see [`LICENSE`](LICENSE). This covers [`harness/`](harness/), the TypeScript analysis scripts in each paper's folder, `package.json` and `package-lock.json`.
- Everything else, including the papers, supplements, figures, data, [`LABELS.md`](LABELS.md), [`GROUND-TRUTH.md`](GROUND-TRUTH.md) and [`labels.csv`](labels.csv), is under Creative Commons Attribution 4.0 International; see [`LICENSE-CC-BY-4.0`](LICENSE-CC-BY-4.0).
- Third-party material, such as Django source and patch text, keeps its original license.

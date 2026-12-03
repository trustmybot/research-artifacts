# cr-effort: How Much Effort Does an AI Code Reviewer Need?

**Status:** published as [arXiv:2611.33639](https://arxiv.org/abs/2611.33639); its public releases are the `cr-effort-v<N>` tags listed in the [research-artifacts README](https://github.com/trustmybot/research-artifacts#releases).

- Paper: [`paper.md`](paper.md), LaTeX in [`latex/`](latex/)
- Supplement: [`supplement.md`](supplement.md)
- Artifact: [`artifact/README.md`](artifact/README.md)
- Sub-analyses: [`haiku-vs-opus/analysis.md`](haiku-vs-opus/analysis.md) with its [artifact](haiku-vs-opus/artifact/README.md); the findings coding (RQ6), [`findings/artifact/README.md`](findings/artifact/README.md); the cross-family extension, [`cross-family/artifact/README.md`](cross-family/artifact/README.md)

## Experiments

| Study ID | What it adds | Vault branch and folder | Preregistration |
|---|---|---|---|
| `cr-effort-claude-opus-5.5` | Opus 5.5 at low, medium and high effort, the confirmatory part | `cr-effort`, `claude/5.5/` | [osf.io/r8q2m](https://osf.io/r8q2m/) |
| `cr-effort-claude-sonnet-5.5` | Sonnet 5.5 on the same grid, exploratory | `cr-effort`, `claude/5.5/` | not preregistered |
| `cr-effort-claude-haiku-5.5` | Haiku 5.5 on the same grid, exploratory | `cr-effort`, `claude/5.5/` | not preregistered |
| `cr-family` | Eleven reviewer settings from six model families, one review of each main patch, run as Cursor subagents | `cr-effort`, `gpt/`, `gemini/`, `kimi/`, `muse/`, `composer/` and `claude/5.5/` | not preregistered |

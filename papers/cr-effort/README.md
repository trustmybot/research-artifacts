# cr-effort: How Much Effort Does an AI Code Reviewer Need?

**Status:** published as [arXiv:2611.33639](https://arxiv.org/abs/2611.33639); its public releases are the `cr-effort-v<N>` tags listed in the [research-artifacts README](https://github.com/trustmybot/research-artifacts#releases).

- Paper: [`paper.md`](paper.md), LaTeX in [`latex/`](latex/)
- Supplement: [`supplement.md`](supplement.md)
- Artifact: [`claude/5.5/README.md`](claude/5.5/README.md)
- Sub-analyses: [`claude/5.5/haiku-vs-opus/analysis.md`](claude/5.5/haiku-vs-opus/analysis.md) with its [artifact](claude/5.5/haiku-vs-opus/README.md); the findings coding (RQ6), [`claude/5.5/findings/README.md`](claude/5.5/findings/README.md); the Cursor reviews, [`cross-family/README.md`](cross-family/README.md)
- The v2 paper, which reports the Claude Code and Cursor reviews as one study under three research questions: LaTeX in [`cross-family/latex/`](cross-family/latex/), compiled as [`cross-family/paper.pdf`](cross-family/paper.pdf); its releases are the `cr-effort-v2.<N>` tags

## Layout

Each folder holds one run's data, analysis code and outputs, named after the private vault folder its reviews come from.

| Folder | What it holds | Vault branch and folders |
|---|---|---|
| `claude/5.5/` | The Opus, Sonnet and Haiku 5.5 effort studies: data, analysis, outputs and figures | `cr-effort`, `claude/5.5/` |
| `claude/5.5/haiku-vs-opus/` | The exploratory Haiku high against Opus medium comparison | `cr-effort`, `claude/5.5/` |
| `claude/5.5/findings/` | The findings coding (RQ6): codebook, prompts, data, analysis and Figure 7 | `cr-effort`, `claude/5.5/` |
| `cross-family/` | The Cursor reviews of eleven settings from six model families, study `cr-family`, with the v2 paper | `cr-effort`, `claude/5.5/`, `gpt/`, `gemini/4/`, `kimi/k3/`, `muse/1.0/` and `composer/2.5/` |

## Experiments

| Study ID | What it adds | Vault branch and folder | Preregistration |
|---|---|---|---|
| `cr-effort-claude-opus-5.5` | Opus 5.5 at low, medium and high effort, the confirmatory part | `cr-effort`, `claude/5.5/` | [osf.io/r8q2m](https://osf.io/r8q2m/) |
| `cr-effort-claude-sonnet-5.5` | Sonnet 5.5 on the same grid, exploratory | `cr-effort`, `claude/5.5/` | not preregistered |
| `cr-effort-claude-haiku-5.5` | Haiku 5.5 on the same grid, exploratory | `cr-effort`, `claude/5.5/` | not preregistered |
| `cr-family` | Eleven reviewer settings from six model families, one review of each main patch, run as Cursor subagents | `cr-effort`, `gpt/`, `gemini/`, `kimi/`, `muse/`, `composer/` and `claude/5.5/` | not preregistered |

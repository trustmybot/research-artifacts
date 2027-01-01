# S4. Analyses Not Done

Filed or planned analyses this artifact does not report, with the reason.

| Analysis | Filed in | Reason |
|---|---|---|
| memory coding of the upstream fix on read_only and tests, and on the Sonnet and Haiku tests_spec cells | osf/cr-tests-claude-5.5/filing.md (Exploratory analysis) | no coding exists for these reviews; they were not coded. The Opus tests_spec reviews are reported under memory from cr-effort's coding |
| files read per review | osf/cr-repo-claude-5.5/filing.md (Exploratory, tool calls and files read) | results.csv has no files-read column; counting it needs transcript-level parsing beyond results.csv |
| Tango CI on the Haiku minus Opus difference in J | osf/cr-tests-claude-5.5/filing.md (Exploratory, paired McNemar and Tango CI on false success, false alarm and J) | J is a difference of two proportions on different patch strata, which the Tango score interval does not cover; cross_model reports its paired difference with Newcombe intervals per stratum combined by MOVER instead |
| flip rate of the Haiku tests_spec cell | not filed (a planned repeat study of Haiku 5.5 high against Opus 5.5 medium) | the planned Haiku repeat study cr-effort-claude-haiku-5.5-equiv never ran, so no Haiku tests_spec review has a repeat; the only tests_spec repeats are cr-effort's Opus high reviews, reported as the reference cell of new_runs.flip_rate |

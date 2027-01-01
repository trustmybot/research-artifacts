# S2. Filed Hypotheses

The 8 filed hypotheses under each of the 3 variants. From each variant's harness/analysis results.json: McNemar hypotheses report the paired difference with its Tango score interval, H2 reports J with its Newcombe method-10 interval; Holm within each filed family at one-sided alpha .025.

- `corrected` (primary): labels corrected (label column), 51 wrong and 39 correct, malformed counted as reject; rejected: repo_h2_opus, tests_h4.
- `filed` (sensitivity): labels as filed (original_label column), 60 wrong and 30 correct, malformed counted as reject; rejected: repo_h2_opus, tests_h4.
- `malformed-accept` (sensitivity): labels corrected (label column), 51 wrong and 39 correct, malformed counted as accept; rejected: repo_h2_opus, tests_h4.

| Hypothesis | Family | Variant | Claim | Estimate of | Estimate (95% CI) | p | Holm p | Reject |
|---|---|---|---|---|---|---|---|---|
| repo_h1_opus | cr-repo-opus | corrected | Opus with the spec and tests misses fewer wrong patches than read-only | paired difference in miss_rate, opus_tests_spec minus opus_read_only | 0.039 (-0.034 to 0.132), Tango score | 1.0000 | 1.0000 | no |
| repo_h1_opus | cr-repo-opus | filed | Opus with the spec and tests misses fewer wrong patches than read-only | paired difference in miss_rate, opus_tests_spec minus opus_read_only | 0.017 (-0.060 to 0.100), Tango score | 0.8750 | 0.8750 | no |
| repo_h1_opus | cr-repo-opus | malformed-accept | Opus with the spec and tests misses fewer wrong patches than read-only | paired difference in miss_rate, opus_tests_spec minus opus_read_only | 0.039 (-0.034 to 0.132), Tango score | 1.0000 | 1.0000 | no |
| repo_h2_opus | cr-repo-opus | corrected | Opus read-only has Youden J above 0 | Youden J of opus_read_only | 0.537 (0.357 to 0.667), Newcombe method 10 | 5.12e-8 | 1.02e-7 | yes |
| repo_h2_opus | cr-repo-opus | filed | Opus read-only has Youden J above 0 | Youden J of opus_read_only | 0.333 (0.130 to 0.481), Newcombe method 10 | 0.0009 | 0.0019 | yes |
| repo_h2_opus | cr-repo-opus | malformed-accept | Opus read-only has Youden J above 0 | Youden J of opus_read_only | 0.537 (0.357 to 0.667), Newcombe method 10 | 5.12e-8 | 1.02e-7 | yes |
| repo_h1_haiku | cr-repo-haiku | corrected | Haiku with the spec and tests misses fewer wrong patches than read-only | paired difference in miss_rate, haiku_tests_spec minus haiku_read_only | -0.078 (-0.220 to 0.060), Tango score | 0.1938 | 0.1938 | no |
| repo_h1_haiku | cr-repo-haiku | filed | Haiku with the spec and tests misses fewer wrong patches than read-only | paired difference in miss_rate, haiku_tests_spec minus haiku_read_only | 0.000 (-0.130 to 0.130), Tango score | 0.6047 | 0.6047 | no |
| repo_h1_haiku | cr-repo-haiku | malformed-accept | Haiku with the spec and tests misses fewer wrong patches than read-only | paired difference in miss_rate, haiku_tests_spec minus haiku_read_only | -0.059 (-0.197 to 0.076), Tango score | 0.2744 | 0.2744 | no |
| repo_h2_haiku | cr-repo-haiku | corrected | Haiku read-only has Youden J above 0 | Youden J of haiku_read_only | 0.149 (-0.051 to 0.328), Newcombe method 10 | 0.0725 | 0.1451 | no |
| repo_h2_haiku | cr-repo-haiku | filed | Haiku read-only has Youden J above 0 | Youden J of haiku_read_only | 0.200 (-0.012 to 0.371), Newcombe method 10 | 0.0318 | 0.0637 | no |
| repo_h2_haiku | cr-repo-haiku | malformed-accept | Haiku read-only has Youden J above 0 | Youden J of haiku_read_only | 0.149 (-0.051 to 0.328), Newcombe method 10 | 0.0725 | 0.1451 | no |
| tests_h1 | cr-tests-opus | corrected | Opus with tests and no spec misses more wrong patches than with the spec | paired difference in miss_rate, opus_tests minus opus_tests_spec | 0.020 (-0.070 to 0.116), Tango score | 0.5000 | 1.0000 | no |
| tests_h1 | cr-tests-opus | filed | Opus with tests and no spec misses more wrong patches than with the spec | paired difference in miss_rate, opus_tests minus opus_tests_spec | 0.017 (-0.060 to 0.100), Tango score | 0.5000 | 1.0000 | no |
| tests_h1 | cr-tests-opus | malformed-accept | Opus with tests and no spec misses more wrong patches than with the spec | paired difference in miss_rate, opus_tests minus opus_tests_spec | 0.020 (-0.070 to 0.116), Tango score | 0.5000 | 1.0000 | no |
| tests_h2 | cr-tests-opus | corrected | Opus with tests and no spec misses fewer wrong patches than read-only | paired difference in miss_rate, opus_tests minus opus_read_only | 0.059 (-0.015 to 0.159), Tango score | 1.0000 | 1.0000 | no |
| tests_h2 | cr-tests-opus | filed | Opus with tests and no spec misses fewer wrong patches than read-only | paired difference in miss_rate, opus_tests minus opus_read_only | 0.033 (-0.029 to 0.114), Tango score | 1.0000 | 1.0000 | no |
| tests_h2 | cr-tests-opus | malformed-accept | Opus with tests and no spec misses fewer wrong patches than read-only | paired difference in miss_rate, opus_tests minus opus_read_only | 0.059 (-0.015 to 0.159), Tango score | 1.0000 | 1.0000 | no |
| tests_h3 | cr-tests-haiku | corrected | Haiku with tests and no spec misses more wrong patches than with the spec | paired difference in miss_rate, haiku_tests minus haiku_tests_spec | -0.157 (-0.302 to -0.015), Tango score | 0.9935 | 0.9935 | no |
| tests_h3 | cr-tests-haiku | filed | Haiku with tests and no spec misses more wrong patches than with the spec | paired difference in miss_rate, haiku_tests minus haiku_tests_spec | -0.183 (-0.317 to -0.054), Tango score | 0.9988 | 0.9988 | no |
| tests_h3 | cr-tests-haiku | malformed-accept | Haiku with tests and no spec misses more wrong patches than with the spec | paired difference in miss_rate, haiku_tests minus haiku_tests_spec | -0.157 (-0.295 to -0.028), Tango score | 0.9968 | 0.9968 | no |
| tests_h4 | cr-tests-haiku | corrected | Haiku with tests and no spec misses fewer wrong patches than read-only | paired difference in miss_rate, haiku_tests minus haiku_read_only | -0.235 (-0.368 to -0.140), Tango score | 0.0002 | 0.0005 | yes |
| tests_h4 | cr-tests-haiku | filed | Haiku with tests and no spec misses fewer wrong patches than read-only | paired difference in miss_rate, haiku_tests minus haiku_read_only | -0.183 (-0.299 to -0.106), Tango score | 0.0005 | 0.0010 | yes |
| tests_h4 | cr-tests-haiku | malformed-accept | Haiku with tests and no spec misses fewer wrong patches than read-only | paired difference in miss_rate, haiku_tests minus haiku_read_only | -0.216 (-0.346 to -0.125), Tango score | 0.0005 | 0.0010 | yes |

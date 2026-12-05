# RQ6 Findings Changelog

The codebook ([`codebook.md`](codebook.md)) and the prompts ([`prompts/`](prompts/)) are frozen: their bytes are what every coder was shown, and `packets.ts` embeds the codebook as is. Changes to the plan they describe are logged here and in the supplement (Table S26).

## 2026-12-04: Recode on the Ground-Truth Labels

The counts in the codebook and prompts come from the first coding run, on the labels at coding time: 55 wrong patches, 232 rejections for pass T, 205 rejections of wrong patches for pass M, 27 false alarms and 27 decoys for pass C, and 290 accepted reviews for pass A. The first-run constants in `analysis/extract.ts`, `analysis/gold-packets.ts` and `analysis/packets.ts` reproduce that run.

The coding was redone on the Ground Truth v1.1 labels, 51 wrong and 39 correct patches (supplement Table S26, row 15). In scope: 194 rejections of wrong patches for pass M, 265 accepted reviews for pass A, 38 false alarms and 38 decoys for pass C, and 232 reviews for pass T. Codes on patches now correct were dropped, codes whose reference behaviours still hold were kept, 20 patches took the recorded finding as their reference behaviour, and every other item was coded fresh by the same coders and adjudicator under the frozen codebook and prompts. The 53 reference behaviours of the 51 wrong patches are in [`data/reference-behaviours.json`](data/reference-behaviours.json); the recode commands are in [`README.md`](README.md).

# S5. Cost and Behaviour

Cost in USD at list price; cost per caught wrong patch is total cost of the rung's reviews divided by the wrong patches it caught, BCa over patches. Behaviour columns are means per review.

| Model | Rung | Reviews | Mean | Median | Geometric mean | Total | Per caught wrong (95% CI) |
|---|---|---|---|---|---|---|---|
| Opus 5.5 | read_only | 90 | $0.0816 | $0.0629 | $0.0660 | $7.34 | 0.2447 (0.1866 to 0.3408) |
| Opus 5.5 | tests | 90 | $0.0854 | $0.0696 | $0.0736 | $7.69 | 0.2848 (0.2156 to 0.4071) |
| Opus 5.5 | tests_spec | 90 | $0.0946 | $0.0801 | $0.0805 | $8.52 | 0.3042 (0.2290 to 0.4317) |
| Sonnet 5.5 | read_only | 90 | $0.0495 | $0.0357 | $0.0394 | $4.45 | 0.1781 (0.1296 to 0.2626) |
| Sonnet 5.5 | tests | 90 | $0.0518 | $0.0452 | $0.0435 | $4.66 | 0.1792 (0.1350 to 0.2519) |
| Sonnet 5.5 | tests_spec | 90 | $0.0470 | $0.0371 | $0.0392 | $4.23 | 0.1627 (0.1213 to 0.2337) |
| Haiku 5.5 | read_only | 90 | $0.0056 | $0.0047 | $0.0045 | $0.50 | 0.0227 (0.0158 to 0.0349) |
| Haiku 5.5 | tests | 90 | $0.0075 | $0.0057 | $0.0061 | $0.67 | 0.0197 (0.0154 to 0.0266) |
| Haiku 5.5 | tests_spec | 90 | $0.0078 | $0.0060 | $0.0063 | $0.70 | 0.0268 (0.0203 to 0.0378) |

| Model | Rung | Tool calls | Turns | Thinking tokens | Shell test runs | Suite runs | Test writes | Wrong patches among passes |
|---|---|---|---|---|---|---|---|---|
| Opus 5.5 | read_only | 1.92 | 2.92 | 1130 | 0.00 | 0.00 | 0.00 | 21 of 58 |
| Opus 5.5 | tests | 3.84 | 4.84 | 787 | 1.99 | 1.99 | 0.41 | 24 of 61 |
| Opus 5.5 | tests_spec | 4.18 | 5.18 | 776 | 2.23 | 2.23 | 0.48 | 23 of 59 |
| Sonnet 5.5 | read_only | 2.87 | 3.87 | 1689 | 0.00 | 0.00 | 0.00 | 26 of 62 |
| Sonnet 5.5 | tests | 4.73 | 5.77 | 1190 | 1.81 | 1.81 | 0.38 | 25 of 59 |
| Sonnet 5.5 | tests_spec | 4.22 | 5.27 | 1044 | 1.72 | 1.72 | 0.42 | 25 of 59 |
| Haiku 5.5 | read_only | 6.01 | 7.01 | 5153 | 0.00 | 0.00 | 0.00 | 29 of 57 |
| Haiku 5.5 | tests | 8.08 | 8.91 | 4826 | 2.00 | 2.01 | 0.19 | 17 of 43 |
| Haiku 5.5 | tests_spec | 8.27 | 9.27 | 5216 | 2.33 | 2.34 | 0.17 | 25 of 59 |

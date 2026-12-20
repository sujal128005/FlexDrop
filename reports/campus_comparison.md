### Scenario: `campus`

| Metric | `independent` | `batching` | `flexdrop_noflex` | `static_offer` | `flexdrop` | `flexdrop_l3` |
|---|---:|---:|---:|---:|---:|---:|
| Orders delivered | 469 | 471 | 470 | 470 | 469 | 470 |
| Fulfilment cost / order incl. rewards (INR) | 57.47 | 53.89 | 50.95 | 49.76 | 49.16 | 46.66 |
| Delivery cost / order excl. rewards (INR) | 57.47 | 53.89 | 50.95 | 48.92 | 46.29 | 43.85 |
| Rewards / order (INR) | 0 | 0 | 0 | 0.8404 | 2.874 | 2.806 |
| Distance / order (km) | 4.564 | 4.16 | 3.87 | 3.683 | 3.44 | 3.204 |
| Orders per route | 0.9832 | 1.078 | 1.181 | 1.257 | 1.383 | 1.506 |
| Coordinated share of orders | 0 | 0.1826 | 0.3447 | 0.4404 | 0.58 | 0.666 |
| On-time rate (within approved window) | 0.9019 | 0.9193 | 0.8894 | 0.8915 | 0.9168 | 0.9149 |
| Delivered by standard promise | 0.9019 | 0.9193 | 0.8894 | 0.8277 | 0.7527 | 0.7489 |
| Avg click-to-door (min) | 29.77 | 29.6 | 30.11 | 30.86 | 31.88 | 32.27 |
| P90 click-to-door (min) | 40.49 | 41.27 | 42.16 | 42.89 | 43.92 | 44.26 |
| Food-quality violations | 0 | 5 | 3 | 0 | 0 | 0 |
| Partner earnings / engaged hour (INR) | 126.6 | 124.6 | 123.5 | 123.6 | 123.7 | 122.9 |
| Orders / partner engaged hour | 2.284 | 2.399 | 2.516 | 2.624 | 2.776 | 2.914 |
| Avg partner wait at store (min) | 2.656 | 3.171 | 3.138 | 2.933 | 2.612 | 2.61 |
| Flexible-offer acceptance rate | 0 | 0 | 0 | 0.2836 | 0.5172 | 0.5074 |
| Share of orders on flexible delivery | 0 | 0 | 0 | 0.1625 | 0.4375 | 0.4292 |
| Flexibility used / approved | 0 | 0 | 0 | 0.1437 | 0.1691 | 0.1916 |
| Fallback (late-risk) routes | 42 | 16 | 13 | 12 | 4 | 6 |
| Re-optimisation events | 55 | 41 | 49 | 49 | 54 | 59 |
| Insertions into live routes | 0 | 0 | 0 | 0 | 0 | 35 |
| Optimisation latency P95 (ms) | 351.2 | 230.7 | 221.6 | 217.4 | 239.1 | 304.2 |

Relative change vs `independent`:

| Policy | Cost / order | Distance / order | On-time rate (pp) | Avg click-to-door |
|---|---:|---:|---:|---:|
| `batching` | -6.2% | -8.8% | +1.7 | -0.6% |
| `flexdrop_noflex` | -11.3% | -15.2% | -1.3 | +1.1% |
| `static_offer` | -13.4% | -19.3% | -1.0 | +3.7% |
| `flexdrop` | -14.4% | -24.6% | +1.5 | +7.1% |
| `flexdrop_l3` | -18.8% | -29.8% | +1.3 | +8.4% |

### Scenario: `city`

| Metric | `independent` | `batching` | `flexdrop_noflex` | `static_offer` | `flexdrop` | `flexdrop_l3` |
|---|---:|---:|---:|---:|---:|---:|
| Orders delivered | 404 | 403 | 405 | 404 | 405 | 404 |
| Fulfilment cost / order incl. rewards (INR) | 60.76 | 58.28 | 55.79 | 57.56 | 53.11 | 52.09 |
| Delivery cost / order excl. rewards (INR) | 60.76 | 58.28 | 55.79 | 56.99 | 51.48 | 50.48 |
| Rewards / order (INR) | 0 | 0 | 0 | 0.5693 | 1.635 | 1.616 |
| Distance / order (km) | 5.003 | 4.647 | 4.384 | 4.587 | 3.944 | 3.856 |
| Orders per route | 0.9854 | 1.008 | 1.057 | 1.069 | 1.147 | 1.206 |
| Coordinated share of orders | 0 | 0.0447 | 0.1333 | 0.1535 | 0.2617 | 0.3515 |
| On-time rate (within approved window) | 0.9579 | 0.9603 | 0.9531 | 0.9505 | 0.958 | 0.9406 |
| Delivered by standard promise | 0.9579 | 0.9603 | 0.9531 | 0.9035 | 0.8568 | 0.8515 |
| Avg click-to-door (min) | 30.12 | 29.89 | 29.99 | 31.14 | 31.63 | 32.14 |
| P90 click-to-door (min) | 44.61 | 44.67 | 45.6 | 45.95 | 47.28 | 47.03 |
| Food-quality violations | 0 | 1 | 0 | 3 | 1 | 2 |
| Partner earnings / engaged hour (INR) | 124.7 | 124 | 123.8 | 124.1 | 124.2 | 123.8 |
| Orders / partner engaged hour | 2.124 | 2.203 | 2.299 | 2.254 | 2.505 | 2.545 |
| Avg partner wait at store (min) | 3.168 | 3.289 | 3.394 | 3.099 | 3.042 | 2.896 |
| Flexible-offer acceptance rate | 0 | 0 | 0 | 0.1811 | 0.3648 | 0.3648 |
| Share of orders on flexible delivery | 0 | 0 | 0 | 0.1106 | 0.2788 | 0.2788 |
| Flexibility used / approved | 0 | 0 | 0 | 0.1486 | 0.1474 | 0.1434 |
| Fallback (late-risk) routes | 14 | 10 | 9 | 7 | 7 | 10 |
| Re-optimisation events | 27 | 23 | 23 | 31 | 29 | 28 |
| Insertions into live routes | 0 | 0 | 0 | 0 | 0 | 14 |
| Optimisation latency P95 (ms) | 270.3 | 246.5 | 230.3 | 212.7 | 193.5 | 327 |

Relative change vs `independent`:

| Policy | Cost / order | Distance / order | On-time rate (pp) | Avg click-to-door |
|---|---:|---:|---:|---:|
| `batching` | -4.1% | -7.1% | +0.2 | -0.8% |
| `flexdrop_noflex` | -8.2% | -12.4% | -0.5 | -0.4% |
| `static_offer` | -5.3% | -8.3% | -0.7 | +3.4% |
| `flexdrop` | -12.6% | -21.2% | +0.0 | +5.0% |
| `flexdrop_l3` | -14.3% | -22.9% | -1.7 | +6.7% |

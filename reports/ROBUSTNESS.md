# Seed robustness

Scenario seeds: [7, 8, 9, 10, 11]; duration 240 min.

## `campus`

| Policy | Cost / order (INR) | Cost vs independent | On-time rate | On-time vs independent (pp) | Coordinated share |
|---|---:|---:|---:|---:|---:|
| `independent` | 55.39 ± 1.54 | +0.0% ± 0.0 | 0.944 ± 0.027 | +0.0 ± 0.0 | 0.000 |
| `batching` | 50.89 ± 1.73 | -8.1% ± 1.1 | 0.939 ± 0.012 | -0.5 ± 1.9 | 0.207 |
| `flexdrop` | 46.62 ± 1.44 | -15.8% ± 1.7 | 0.934 ± 0.016 | -1.0 ± 2.7 | 0.602 |

## `city`

| Policy | Cost / order (INR) | Cost vs independent | On-time rate | On-time vs independent (pp) | Coordinated share |
|---|---:|---:|---:|---:|---:|
| `independent` | 58.73 ± 1.61 | +0.0% ± 0.0 | 0.956 ± 0.024 | +0.0 ± 0.0 | 0.000 |
| `batching` | 57.41 ± 1.42 | -2.2% ± 1.0 | 0.963 ± 0.013 | +0.7 ± 1.4 | 0.027 |
| `flexdrop` | 52.53 ± 1.60 | -10.6% ± 1.0 | 0.960 ± 0.013 | +0.3 ± 2.0 | 0.222 |


# Simulation and results

## 1. Purpose

The proposal (Phase 2) asks for FlexDrop to be compared against independent dispatch and
conventional batching on realistic synthetic data. The simulator in `src/flexdrop/simulation/`
runs the **same engine code as the API** against a ground-truth world that the engines never see
directly.

## 2. Synthetic world

| | Campus | City |
|---|---|---|
| Stores | 35 restaurants + 2 Instamart, 0.6-3 km around the campus | 60 restaurants + 4 Instamart in a 3.5 km area |
| Drops | 10 hostel gates (88%) + 40 off-campus points | 400 dispersed residential points |
| Customers | 2 500, 90% students | 4 000, 15% students |
| Partners | 70 (10% with small, single-compartment bags) | 76 |
| Window | 19:00-23:00 IST; 1.3 → 2.6 → 0.9 orders/min | 19:00-23:00 IST; 1.3 → 2.2 → 0.8 orders/min |
| Mix | 80% food / 20% grocery | 75% / 25% |

Ground truth (`scenario.py::GroundTruth`):
* noisy preparation times (store base time, items, load, evening peak);
* congestion-dependent noisy travel times;
* customer utility for offers (reward, wait × urgency, price sensitivity, student);
* 2% cancellations;
* restaurant delay signals;
* partner drop-outs.

Idle partners reposition to demand hubs. The scenario is identical across policies: same orders,
same preparation times, same cancellations.

## 3. Events

`ORDER` (predict → promise → quote → customer choice), `EPOCH` (DCO every minute), `ARRIVE`
(stop execution against the true ready time), `PREP_DELAY` / `CANCEL` / `DROPOUT` (CRE).

## 4. Policies

| Policy | Description |
|---|---|
| `independent` | One order per route, FIFO, nearest feasible partner, just-in-time dispatch |
| `batching` | Conventional batching: same-store pairs (≤ 300 m), only within standard promises, greedy; no flexibility |
| `flexdrop_noflex` | FlexDrop optimiser (groups ≤ 3, CP-SAT) without flexible offers: the ablation |
| `static_offer` | Same optimiser, one fixed offer (10 min, ₹5) to everyone: our stand-in for a wait-and-save toggle |
| `flexdrop` | Full FlexDrop, Level 1 |
| `flexdrop_l3` | Level 3: cross-category, groups ≤ 4, insertion into live routes |

## 5. KPI definitions

| KPI | Definition |
|---|---|
| Fulfilment cost / order | (Σ actual route cost incl. earnings top-ups + Σ rewards paid) / delivered orders |
| On-time rate | Delivered at or before the **approved** commitment (standard promise + approved flexibility) |
| Delivered by standard promise | Delivered at or before the standard promise (flexible orders legitimately miss it) |
| Coordinated share | Delivered orders that shared a route with at least one other order |
| Food-quality violations | Handover later than the age limit after the **true** ready time |
| Flexibility used / approved | Σ s_i / Σ w_i over flexible orders |
| Partner earnings / engaged hour | Σ partner pay / Σ engaged hours |
| Latency | Wall-clock time of each optimisation epoch (P50, P95, max) |

## 6. Results

Current figures are generated files, so they are not copied here: `reports/SUMMARY.md` (seed 42),
`reports/ROBUSTNESS.md` (5 other seeds) and `reports/SENSITIVITY.md` (lower uptake, gate handover).
Reproduce with `flexdrop pipeline`, `flexdrop robustness` and `python scripts/sensitivity.py`.

## 7. What to read from them

1. Customer flexibility adds to what the optimiser achieves alone, after rewards are paid.
2. A fixed offer captures much of the campus cost saving. Pricing each offer does better on on-time
   delivery and pooled share there, and clearly better on cost in the dispersed city scenario.
3. Partner earnings per engaged hour are slightly lower than with independent dispatch. The earnings floor
   is respected, but per-drop pay should be reviewed before scaling.
4. These are results of a model we wrote. Only a pilot with a holdout group can confirm them.

## 8. Sensitivity

**Hold safety margin `h`** (FlexDrop L1, seed 42, models from an earlier training run):

| h (min) | City cost | City on-time | Campus cost | Campus on-time |
|---:|---:|---:|---:|---:|
| 3 | ₹72.81 | 94.3% | ₹66.61 | 92.1% |
| 4 | ₹72.28 | 92.8% | ₹66.20 | 91.3% |
| **5** (default) | ₹73.64 | 95.3% | ₹66.07 | 92.6% |
| 6 | ₹74.45 | 96.0% | ₹66.48 | 91.3% |

A larger `h` dispatches held orders earlier: on-time improves in dispersed areas, at a small cost.
`h` is a per-zone tuning lever. The risk penalty ρ (25 → 60) changed results very little.

## 9. Limitations

* Synthetic world: magnitudes depend on the assumed cost structure, density and customer
  utilities ([assumptions.md](assumptions.md)).
* Single-seed differences of about ±2 pp in on-time rate are within noise; use the robustness run
  for claims.
* A road factor replaces a road network.
* Partner supply is fixed per scenario. A real fleet would adjust, and the reduced total partner
  pay must be addressed through fleet sizing or by sharing part of the savings with partners.

## 10. Prediction model quality

From `models/metadata.json` (held-out 20%):

| Model | Metric | Learned | Analytic prior |
|---|---|---:|---:|
| Prep time | MAE (min) | 2.38 | 2.52 |
| Prep time | P90 coverage | 0.89 | n/a |
| Travel time | MAE (min) | 2.61 | 2.91 |
| Acceptance | AUC | 0.895 | 0.895 |
| Acceptance | coefficient signs | reward +0.218, wait -0.157 | n/a |
| Coordination | AUC | 0.798 | 0.775 |

"""What batching does to delivery partners, and what a higher extra-drop fee would change.

Usage: python scripts/partner_pay.py   (writes reports/PARTNER_PAY.md and partner_pay.json)
"""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

from flexdrop.config import TravelParams
from flexdrop.ml.registry import load_bundle
from flexdrop.simulation.policies import get_policy
from flexdrop.simulation.scenario import build_scenario, campus_spec
from flexdrop.simulation.simulator import Simulator

SEEDS = (42, 7, 8, 9)
FEES = (8.0, 10.0, 12.0, 14.0)
KEYS = (
    "fulfilment_cost_per_order",
    "partner_pay_total",
    "partner_earnings_per_engaged_hour",
    "orders_per_partner_engaged_hour",
)


def run(policy: str, fee: float | None = None) -> dict[str, float]:
    models = load_bundle("models", TravelParams())
    rows = []
    for seed in SEEDS:
        pol = get_policy(policy)
        if fee is not None:
            costs = replace(pol.engine.cost, extra_drop_fee=fee)
            pol = replace(pol, engine=replace(pol.engine, cost=costs))
        spec = campus_spec(seed=seed, duration_min=240)
        rows.append(Simulator(build_scenario(spec), pol, models, seed=1).run().metrics)
    out = {k: sum(r[k] for r in rows) / len(rows) for k in KEYS}
    out["engaged_hours"] = out["partner_pay_total"] / out["partner_earnings_per_engaged_hour"]
    return out


def main() -> None:
    result = {"one order per partner": run("independent")}
    for fee in FEES:
        result[f"FlexDrop, extra drop fee {fee:.0f}"] = run("flexdrop", fee)
    Path("reports/partner_pay.json").write_text(json.dumps(result, indent=2))
    lines = [
        "# Delivery partner impact (campus dinner, mean of 4 scenario seeds, simulation)",
        "",
        "| Case | Cost per order | Total partner pay | Partner hours | Pay per engaged hour | Orders per hour |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    lines += [
        f"| {name} | ₹{r['fulfilment_cost_per_order']:.1f} | ₹{r['partner_pay_total']:,.0f} "
        f"| {r['engaged_hours']:.0f} | ₹{r['partner_earnings_per_engaged_hour']:.0f} "
        f"| {r['orders_per_partner_engaged_hour']:.2f} |"
        for name, r in result.items()
    ]
    text = "\n".join(lines) + "\n"
    Path("reports/PARTNER_PAY.md").write_text(text, encoding="utf-8")
    print(text.encode("ascii", "replace").decode())


if __name__ == "__main__":
    main()

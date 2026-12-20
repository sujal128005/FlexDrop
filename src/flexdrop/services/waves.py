"""Campus Waves: what is already heading to this hostel block, and how long one can still join.

Only real orders are counted (waiting to be combined, or on a planned trip that has not picked
up yet). The countdown is the optimiser's own dispatch deadline for the waiting orders, so the
number a student sees is the same one that decides when a delivery partner is sent.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from flexdrop.clock import to_minutes
from flexdrop.config import EngineConfig
from flexdrop.db.models import OrderRow
from flexdrop.domain.models import GeoPoint
from flexdrop.engines.flexibility import FlexibilityBudget
from flexdrop.engines.travel import TravelOracle
from flexdrop.geo import haversine_km
from flexdrop.ml.registry import ModelBundle
from flexdrop.services.common import order_to_domain

BLOCK_RADIUS_KM = 0.25  # hostel wings of one block are within this walking distance


def wave_status(
    session: Session,
    cfg: EngineConfig,
    models: ModelBundle,
    drop: GeoPoint,
    as_of: datetime,
    zone: str | None = None,
) -> dict[str, Any]:
    query = select(OrderRow).where(
        OrderRow.status.in_(("PENDING", "PLANNED")), OrderRow.placed_at >= as_of - timedelta(minutes=45)
    )
    if zone:
        query = query.where(OrderRow.zone == zone)
    now = to_minutes(as_of)
    budget = FlexibilityBudget(cfg, TravelOracle(models.travel, cfg.travel, now))
    waiting, assigned, deadlines = 0, 0, []
    for row in session.scalars(query):
        if haversine_km(GeoPoint(row.drop_lat, row.drop_lng), drop) > BLOCK_RADIUS_KM:
            continue
        if row.status == "PLANNED":
            assigned += 1
        elif row.mode == "FLEX":
            waiting += 1
            left = budget.dispatch_deadline(order_to_domain(row)) - now
            if left > 0:
                deadlines.append(left)
    return {
        "waiting_orders": waiting,
        "assigned_orders": assigned,
        "join_within_min": round(min(deadlines), 1) if deadlines else None,
    }

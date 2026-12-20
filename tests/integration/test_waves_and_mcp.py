"""Campus Waves read model, the Wait Guarantee, and the sandbox MCP journey."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from flexdrop.db.models import OrderRow
from flexdrop.swiggy.client import read_tool_data
from tests.conftest import CENTER, headers
from tests.integration.test_api import create_orders, now, setup_world


def waves(client: Any, lat: float, lng: float, as_of: Any) -> dict[str, Any]:
    r = client.get(
        "/v1/waves", headers=headers("checkout"), params={"lat": lat, "lng": lng, "as_of": as_of.isoformat()}
    )
    assert r.status_code == 200, r.text
    return r.json()


def accept_flex(client: Any, placed: Any) -> tuple[str, dict[str, Any]]:
    """Fill the hostel with orders (offers need density) and accept the first offer."""
    order = next(o for o in create_orders(client, 6, placed) if o["offers"])
    offer = order["offers"][0]
    client.post(
        "/v1/preferences",
        headers=headers("checkout"),
        json={"order_id": order["id"], "decision": "ACCEPT_FLEX", "offer_id": offer["offer_id"]},
    ).raise_for_status()
    return order["id"], offer


def test_wave_counts_only_orders_waiting_near_the_block(client) -> None:  # noqa: ANN001
    setup_world(client)
    placed = now()
    oid, _ = accept_flex(client, placed)
    with client.app.state.ctx.db.session() as s:
        row = s.get(OrderRow, oid)
        lat, lng = row.drop_lat, row.drop_lng
    here = waves(client, lat, lng, placed)
    assert here["waiting_orders"] == 1
    assert here["join_within_min"] is not None and here["join_within_min"] > 0
    far = waves(client, CENTER.lat + 0.05, CENTER.lng, placed)
    assert far == {"waiting_orders": 0, "assigned_orders": 0, "join_within_min": None}
    later = waves(client, lat, lng, placed + timedelta(hours=2))
    assert later["waiting_orders"] == 0


def test_wait_guarantee_doubles_reward_when_later_than_approved(client) -> None:  # noqa: ANN001
    setup_world(client)
    placed = now()
    oid, offer = accept_flex(client, placed)
    plans = client.post(
        "/v1/optimize",
        headers=headers("dispatch"),
        json={"zone": "campus", "as_of": (placed + timedelta(minutes=40)).isoformat()},
    ).json()["plans"]
    plan = next(p for p in plans if oid in p["order_ids"])
    events = f"/v1/plans/{plan['plan_id']}/events"
    h = headers("dispatch")
    client.post(events, headers=h, json={"type": "DISPATCH_ACCEPTED"}).raise_for_status()
    for stop in plan["stops"]:
        late = (placed + timedelta(hours=3)).isoformat()
        picked = stop["type"] == "PICKUP"
        client.post(
            events,
            headers=h,
            json={
                "type": "PICKED_UP" if picked else "DELIVERED",
                "order_id": stop["order_id"],
                "at": stop["eta"] if picked else late,
            },
        ).raise_for_status()
    with client.app.state.ctx.db.session() as s:
        assert s.get(OrderRow, oid).reward == offer["reward"] * 2


def test_sandbox_mcp_journey(tmp_path) -> None:  # noqa: ANN001
    from fastapi.testclient import TestClient

    from flexdrop.studio import build_studio_app

    app, world, cleanup = build_studio_app()
    try:
        with TestClient(app) as client:

            def call(server: str, tool: str, args: dict[str, Any]) -> Any:
                r = client.post(
                    f"/sandbox/mcp/{server}",
                    headers={"Mcp-Session-Id": "t"},
                    json={
                        "jsonrpc": "2.0",
                        "id": 1,
                        "method": "tools/call",
                        "params": {"name": tool, "arguments": args},
                    },
                )
                return read_tool_data(r.json()["result"])

            address = call("food", "get_addresses", {})["addresses"][0]["id"]
            found = call("food", "search_restaurants", {"query": "food", "addressId": address})
            rid = found["restaurants"][0]["id"]
            menu = call("food", "search_menu", {"query": "*", "restaurantIdOfAddedItem": rid, "addressId": address})
            line = {"menu_item_id": menu["items"][0]["menu_item_id"], "quantity": 2}
            call("food", "update_food_cart", {"restaurantId": rid, "cartItems": [line], "addressId": address})
            cart = call("food", "get_food_cart", {"addressId": address})
            assert cart["data"]["pricing"]["to_pay"] == menu["items"][0]["price"] * 2
            placed = call("food", "place_food_order", {"addressId": address, "paymentMethod": "COD"})
            assert placed["status"] == "CONFIRMED"
            assert call("im", "search_products", {"query": "*", "addressId": address})["products"]
    finally:
        cleanup()


def test_production_app_has_no_sandbox_routes(client) -> None:  # noqa: ANN001
    assert client.post("/sandbox/mcp/food", json={}).status_code in (404, 405)

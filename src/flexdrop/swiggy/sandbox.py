"""Sandbox MCP servers for the Studio demo (never mounted in production).

They expose the Food and Instamart tools used by the Campus Waves journey, with the same tool
names, argument names and result fields as Swiggy's published MCP reference, but the data is
the Studio's simulated Kurnool world. Nothing here talks to Swiggy and no money moves.
"""

from __future__ import annotations

import json
import uuid
from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, Response

from flexdrop.db.models import OrderRow
from flexdrop.domain.models import GeoPoint
from flexdrop.geo import haversine_km

PROTOCOL_VERSION = "2025-06-18"

FOOD_TOOLS = [
    "get_addresses",
    "search_restaurants",
    "search_menu",
    "update_food_cart",
    "get_food_cart",
    "place_food_order",
    "track_food_order",
]
IM_TOOLS = ["get_addresses", "search_products", "update_cart", "get_cart", "checkout", "track_order"]

STATUS_TEXT = {
    "PENDING": "Preparing your order",
    "PLANNED": "Delivery partner assigned",
    "PICKED_UP": "Out for delivery",
    "DELIVERED": "Delivered",
    "CANCELLED": "Cancelled",
}


class ToolError(Exception):
    pass


class Sandbox:
    def __init__(self, world: Any):
        self.world = world
        self.carts: dict[str, dict[str, Any]] = {}

    # ---------------------------------------------------------------- helpers
    def address(self, address_id: str | None) -> dict[str, Any]:
        for g in self.world.gates:
            if g["id"] == address_id:
                return g
        raise ToolError("unknown addressId; call get_addresses first")

    def stores(self, category: str) -> list[dict[str, Any]]:
        return [s for s in self.world.stores if s["category"] == category]

    def menu(self, category: str) -> list[dict[str, Any]]:
        return self.world.menus["FOOD" if category == "FOOD" else "GROCERY"]

    @staticmethod
    def item_id(name: str) -> str:
        return "itm_" + "".join(c if c.isalnum() else "_" for c in name.lower())

    def price_cart(self, category: str, items: list[dict[str, Any]], key: str) -> tuple[list[dict[str, Any]], float]:
        by_id = {self.item_id(m["name"]): m for m in self.menu(category)}
        lines = []
        for line in items:
            item = by_id.get(str(line.get(key)))
            qty = int(line.get("quantity", 1))
            if item is None or not 1 <= qty <= 20:
                raise ToolError(f"invalid cart line: {line}")
            total = item["price"] * qty
            lines.append(
                {
                    key: line[key],
                    "name": item["name"],
                    "quantity": qty,
                    "subtotal": total,
                    "total": total,
                    "final_price": total,
                }
            )
        return lines, float(sum(x["total"] for x in lines))

    # ---------------------------------------------------------------- tools
    def get_addresses(self, args: dict[str, Any], session: str, request: Request) -> dict[str, Any]:
        page = max(1, int(args.get("page", 1)))
        rows = [
            {
                "id": g["id"],
                "addressLine": f"{g['name']}, IIITDM Kurnool" if g["on_campus"] else g["name"],
                "addressCategory": "Hostel" if g["on_campus"] else "PG",
            }
            for g in self.world.gates
        ]
        size = 10
        return {
            "addresses": rows[(page - 1) * size : page * size],
            "pagination": {"page": page, "pageSize": size, "total": len(rows), "hasMore": page * size < len(rows)},
        }

    def search_restaurants(self, args: dict[str, Any], session: str, request: Request) -> dict[str, Any]:
        query = str(args.get("query", "")).strip()
        if not query:
            raise ToolError("query is required")
        gate = self.address(args.get("addressId"))
        here = GeoPoint(gate["lat"], gate["lng"])
        rows = []
        for s in self.stores("FOOD"):
            km = haversine_km(here, GeoPoint(s["lat"], s["lng"])) * 1.35
            rows.append(
                {
                    "id": s["id"],
                    "name": s["name"],
                    "cuisines": [],
                    "areaName": s.get("locality", ""),
                    "distanceKm": round(km, 1),
                    "deliveryTimeMinutes": round(s["base_prep_min"] + km * 3 + 8),
                    "availabilityStatus": "OPEN",
                }
            )
        rows.sort(key=lambda r: r["distanceKm"])
        offset = int(args.get("offset", 0))
        return {
            "restaurants": rows[offset : offset + 15],
            "dishes": [],
            "query": query,
            "totalRestaurants": len(rows),
            "hasMore": offset + 15 < len(rows),
        }

    def search_menu(self, args: dict[str, Any], session: str, request: Request) -> dict[str, Any]:
        query = str(args.get("query", "")).strip()
        if not query:
            raise ToolError("query is required")
        rid = args.get("restaurantIdOfAddedItem")
        store = next((s for s in self.stores("FOOD") if s["id"] == rid), None)
        if store is None:
            raise ToolError("unknown restaurant")
        items = [
            {
                "name": m["name"],
                "price": m["price"],
                "menu_item_id": self.item_id(m["name"]),
                "inStock": 1,
                "restaurant_id": store["id"],
                "restaurant_name": store["name"],
            }
            for m in self.menu("FOOD")
            if query == "*" or query.lower() in m["name"].lower()
        ]
        return {
            "items": items,
            "query": query,
            "restaurantIdOfAddedItem": rid,
            "totalItems": len(items),
            "hasMore": False,
        }

    def update_food_cart(self, args: dict[str, Any], session: str, request: Request) -> dict[str, Any]:
        store = next((s for s in self.stores("FOOD") if s["id"] == args.get("restaurantId")), None)
        if store is None:
            raise ToolError("unknown restaurantId")
        lines, total = self.price_cart("FOOD", args.get("cartItems") or [], "menu_item_id")
        cart = {
            "cart_id": f"cart_{uuid.uuid4().hex[:8]}",
            "restaurant": {"id": store["id"], "name": store["name"], "area": store.get("locality", "")},
            "items": lines,
            "item_count": sum(x["quantity"] for x in lines),
            "pricing": {"to_pay": total},
        }
        self.carts[f"food:{session}"] = cart
        return {"data": cart, "statusCode": 0, "statusMessage": "Cart updated"}

    def get_food_cart(self, args: dict[str, Any], session: str, request: Request) -> dict[str, Any]:
        self.address(args.get("addressId"))
        cart = self.carts.get(f"food:{session}")
        if cart is None:
            raise ToolError("cart is empty")
        return {"data": cart, "addressId": args["addressId"], "availablePaymentMethods": ["COD"]}

    def place_food_order(self, args: dict[str, Any], session: str, request: Request) -> dict[str, Any]:
        gate = self.address(args.get("addressId"))
        cart = self.carts.pop(f"food:{session}", None)
        if cart is None:
            raise ToolError("cart is empty")
        order_id = request.headers.get("X-FlexDrop-Order") or f"SBX-{uuid.uuid4().hex[:8]}"
        return {
            "orderId": order_id,
            "status": "CONFIRMED",
            "normalizedStatus": "success",
            "items": cart["items"],
            "restaurantName": cart["restaurant"]["name"],
            "totalAmount": cart["pricing"]["to_pay"],
            "deliveryAddress": gate["name"],
            "estimatedDelivery": None,
        }

    def track(self, args: dict[str, Any], session: str, request: Request) -> dict[str, Any]:
        order_id = str(args.get("orderId", ""))
        with request.app.state.ctx.db.session() as s:
            row = s.get(OrderRow, order_id)
            if row is None:
                return {"orders": [], "statusMessage": "No active order found"}
            return {
                "orders": [
                    {
                        "orderId": row.id,
                        "title": STATUS_TEXT.get(row.status, row.status),
                        "subtitle": "Sandbox order",
                        "orderStatus": row.status,
                    }
                ]
            }

    track_food_order = track
    track_order = track

    def search_products(self, args: dict[str, Any], session: str, request: Request) -> dict[str, Any]:
        query = str(args.get("query", "")).strip().lower()
        if not query:
            raise ToolError("query is required")
        products = []
        for m in self.menu("GROCERY"):
            if query != "*" and query not in m["name"].lower():
                continue
            spin = self.item_id(m["name"])
            products.append(
                {
                    "displayName": m["name"],
                    "brand": "Sandbox",
                    "inStock": True,
                    "isAvail": True,
                    "productId": spin,
                    "parentProductId": spin,
                    "variations": [
                        {
                            "spinId": spin,
                            "skuId": spin,
                            "quantityDescription": "1 unit",
                            "displayName": m["name"],
                            "brandName": "Sandbox",
                            "price": {"mrp": m["price"], "offerPrice": m["price"]},
                        }
                    ],
                }
            )
        return {"nextOffset": "", "products": products}

    def update_cart(self, args: dict[str, Any], session: str, request: Request) -> dict[str, Any]:
        lines, total = self.price_cart("GROCERY", args.get("items") or [], "spinId")
        if not lines:
            raise ToolError("items must contain at least one item")
        cart = {"selectedAddress": args.get("selectedAddressId"), "items": lines, "billBreakdown": {"toPay": total}}
        self.carts[f"im:{session}"] = cart
        return cart

    def get_cart(self, args: dict[str, Any], session: str, request: Request) -> dict[str, Any]:
        cart = self.carts.get(f"im:{session}")
        if cart is None:
            raise ToolError("cart is empty")
        return {**cart, "availablePaymentMethods": ["COD"]}

    def checkout(self, args: dict[str, Any], session: str, request: Request) -> dict[str, Any]:
        gate = self.address(args.get("addressId"))
        cart = self.carts.pop(f"im:{session}", None)
        if cart is None:
            raise ToolError("cart is empty")
        order_id = request.headers.get("X-FlexDrop-Order") or f"SBX-{uuid.uuid4().hex[:8]}"
        return {
            "orderId": order_id,
            "status": "CONFIRMED",
            "paymentMethod": "COD",
            "cartTotal": cart["billBreakdown"]["toPay"],
            "deliveryAddress": gate["name"],
        }


def build_router(world: Any) -> APIRouter:
    sandbox = Sandbox(world)
    router = APIRouter(prefix="/sandbox/mcp", tags=["sandbox-mcp"])

    @router.post("/{server}", include_in_schema=False)
    async def rpc(server: str, request: Request) -> Response:
        tools = {"food": FOOD_TOOLS, "im": IM_TOOLS}.get(server)
        if tools is None:
            return JSONResponse(status_code=404, content={"error": "unknown server"})
        try:
            body = await request.json()
            method = body.get("method")
            params = body.get("params") or {}
        except (json.JSONDecodeError, AttributeError):
            return JSONResponse(status_code=400, content={"error": "invalid JSON-RPC"})
        if "id" not in body:  # notification
            return Response(status_code=202)
        session = request.headers.get("Mcp-Session-Id") or uuid.uuid4().hex
        headers = {"Mcp-Session-Id": session}

        def reply(**payload: Any) -> JSONResponse:
            return JSONResponse(content={"jsonrpc": "2.0", "id": body["id"], **payload}, headers=headers)

        if method == "initialize":
            return reply(
                result={
                    "protocolVersion": PROTOCOL_VERSION,
                    "capabilities": {"tools": {}},
                    "serverInfo": {"name": f"flexdrop-sandbox-{server}", "version": "1.1"},
                }
            )
        if method == "tools/list":
            return reply(result={"tools": [{"name": t, "inputSchema": {"type": "object"}} for t in tools]})
        if method != "tools/call":
            return reply(error={"code": -32601, "message": "method not found"})
        name = params.get("name")
        if name not in tools:
            return reply(error={"code": -32602, "message": f"unknown tool {name}"})
        try:
            data = getattr(sandbox, name)(params.get("arguments") or {}, session, request)
        except (ToolError, ValueError, TypeError) as exc:
            failure = {"success": False, "error": {"message": str(exc)}}
            return reply(
                result={"isError": True, "structuredContent": failure, "content": [{"type": "text", "text": str(exc)}]}
            )
        return reply(
            result={
                "structuredContent": {"success": True, "data": data},
                "content": [{"type": "text", "text": f"{name}: ok"}],
            }
        )

    return router

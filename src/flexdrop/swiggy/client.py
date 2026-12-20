"""Minimal Swiggy MCP client (JSON-RPC over Streamable HTTP).

The same client talks to Swiggy's servers (``https://mcp.swiggy.com/{food,im}``, OAuth 2.1
with PKCE) and to the sandbox in :mod:`flexdrop.swiggy.sandbox`. Only the base URL and the
access token differ. Reference: https://mcp.swiggy.com/builders/docs/
"""

from __future__ import annotations

import base64
import hashlib
import json
import secrets
import time
import webbrowser
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Any
from urllib.parse import parse_qs, urlencode, urlparse

import httpx

LIVE_BASE = "https://mcp.swiggy.com"
PROTOCOL_VERSION = "2025-06-18"


class SwiggyMCPError(RuntimeError):
    pass


@dataclass
class ToolCall:
    server: str
    tool: str
    arguments: dict[str, Any]
    ms: float
    ok: bool


@dataclass
class SwiggyMCPClient:
    base_url: str = LIVE_BASE
    token: str | None = None
    timeout: float = 20.0
    trace: list[ToolCall] = field(default_factory=list)
    _sessions: dict[str, str | None] = field(default_factory=dict)
    _id: int = 0

    def _rpc(self, server: str, method: str, params: dict[str, Any] | None, notify: bool = False) -> Any:
        self._id += 1
        body: dict[str, Any] = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            body["params"] = params
        if not notify:
            body["id"] = self._id
        headers = {"Accept": "application/json, text/event-stream"}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        if session := self._sessions.get(server):
            headers["Mcp-Session-Id"] = session
        res = httpx.post(f"{self.base_url.rstrip('/')}/{server}", json=body, headers=headers, timeout=self.timeout)
        if res.status_code == 401:
            raise SwiggyMCPError("Swiggy MCP needs a signed-in user (HTTP 401)")
        if res.status_code == 429:
            raise SwiggyMCPError(f"rate limited; retry after {res.headers.get('Retry-After', '?')} s")
        if res.status_code >= 400:
            raise SwiggyMCPError(f"Swiggy MCP returned HTTP {res.status_code}")
        if sid := res.headers.get("Mcp-Session-Id"):
            self._sessions[server] = sid
        if notify:
            return None
        payload = _decode(res)
        if "error" in payload:
            raise SwiggyMCPError(str(payload["error"].get("message", payload["error"])))
        return payload.get("result")

    def connect(self, server: str) -> None:
        if server in self._sessions:
            return
        self._sessions[server] = None
        self._rpc(
            server,
            "initialize",
            {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {},
                "clientInfo": {"name": "flexdrop", "version": "1.1"},
            },
        )
        self._rpc(server, "notifications/initialized", None, notify=True)

    def list_tools(self, server: str) -> list[str]:
        self.connect(server)
        return [t["name"] for t in self._rpc(server, "tools/list", {})["tools"]]

    def call(self, server: str, tool: str, arguments: dict[str, Any] | None = None) -> Any:
        """Call a tool and return its ``structuredContent`` (or the JSON envelope's data)."""
        self.connect(server)
        started = time.perf_counter()
        ok = False
        try:
            result = self._rpc(server, "tools/call", {"name": tool, "arguments": arguments or {}})
            data = read_tool_data(result)
            ok = True
            return data
        finally:
            self.trace.append(ToolCall(server, tool, arguments or {}, (time.perf_counter() - started) * 1000, ok))


def _decode(res: httpx.Response) -> dict[str, Any]:
    if res.headers.get("content-type", "").startswith("text/event-stream"):
        for line in res.text.splitlines():
            if line.startswith("data:"):
                data = json.loads(line[5:].strip())
                if "result" in data or "error" in data:
                    return data
        raise SwiggyMCPError("empty event stream")
    return res.json()


def read_tool_data(result: dict[str, Any]) -> Any:
    """Prefer ``structuredContent``; fall back to the JSON envelope in the first text block."""
    structured = result.get("structuredContent")
    text = next((b.get("text") for b in result.get("content", []) if b.get("type") == "text"), None)
    if result.get("isError") or (isinstance(structured, dict) and structured.get("success") is False):
        raise SwiggyMCPError(text or "tool call failed")
    if structured:
        return structured.get("data", structured)
    if text:
        try:
            envelope = json.loads(text)
        except json.JSONDecodeError as exc:
            raise SwiggyMCPError("tool result has no machine-readable payload") from exc
        return envelope.get("data", envelope)
    raise SwiggyMCPError("tool result has no payload")


def sign_in(port: int = 8765, base_url: str = LIVE_BASE, open_browser: bool = True) -> str:
    """OAuth 2.1 + PKCE on localhost. The user signs in to Swiggy in their own browser.

    Returns the access token. It is kept in memory only and never written to disk.
    """
    redirect_uri = f"http://127.0.0.1:{port}/callback"
    reg = httpx.post(
        f"{base_url}/auth/register",
        json={
            "client_name": "FlexDrop prototype",
            "redirect_uris": [redirect_uri],
            "grant_types": ["authorization_code", "refresh_token"],
            "response_types": ["code"],
            "token_endpoint_auth_method": "none",
        },
        timeout=20,
    )
    reg.raise_for_status()
    client_id = reg.json()["client_id"]
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    state = secrets.token_urlsafe(16)
    url = f"{base_url}/auth/authorize?" + urlencode(
        {
            "response_type": "code",
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "state": state,
            "scope": "mcp:tools",
        }
    )
    got: dict[str, str] = {}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:  # noqa: N802
            query = parse_qs(urlparse(self.path).query)
            got.update({k: v[0] for k, v in query.items()})
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"Signed in. You can close this tab.")

        def log_message(self, *args: Any) -> None:
            pass

    with HTTPServer(("127.0.0.1", port), Handler) as server:
        print(f"Sign in to Swiggy in your browser:\n{url}")
        if open_browser:
            webbrowser.open(url)
        server.timeout = 180
        server.handle_request()
    if got.get("state") != state or "code" not in got:
        raise SwiggyMCPError("sign-in was not completed")
    tok = httpx.post(
        f"{base_url}/auth/token",
        json={
            "grant_type": "authorization_code",
            "code": got["code"],
            "code_verifier": verifier,
            "redirect_uri": redirect_uri,
            "client_id": client_id,
        },
        timeout=20,
    )
    tok.raise_for_status()
    return tok.json()["access_token"]

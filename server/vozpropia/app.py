"""VozPropia server.

Serves the compiled web UI, keeps a local consent register and proxies
``/engine/*`` to the VoiceStudio backend so the browser never needs CORS.
"""

from __future__ import annotations

import json
import os
import threading
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask

ROOT = Path(__file__).resolve().parents[2]
ENGINE_URL = os.environ.get("VOZPROPIA_ENGINE_URL", "http://127.0.0.1:3900").rstrip("/")
DATA_DIR = Path(os.environ.get("VOZPROPIA_DATA_DIR", ROOT / "data"))
WEB_DIST = Path(os.environ.get("VOZPROPIA_WEB_DIST", ROOT / "web" / "dist"))
CONSENTS_FILE = DATA_DIR / "consents.json"

# Hop-by-hop headers must not be forwarded by a proxy (RFC 9110 §7.6.1).
HOP_BY_HOP = {
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
    "host",
    "content-length",
}

_lock = threading.Lock()
_client: httpx.AsyncClient | None = None


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    global _client
    yield
    if _client is not None:
        await _client.aclose()
        _client = None


app = FastAPI(title="VozPropia", version="0.1.0", lifespan=_lifespan)

# ── Same-origin protection ──────────────────────────────────────────────────
# The proxy strips the browser headers the engine uses to reject foreign
# pages, so VozPropia must enforce that itself:
#  * Host allow-list: defeats DNS rebinding (attacker.example -> 127.0.0.1).
#  * Origin / Sec-Fetch-Site check on /engine and /api: defeats CSRF from any
#    other site open in the same browser (no-cors POSTs, <img>/<audio> GETs).
ALLOWED_HOSTS = {"127.0.0.1", "localhost", "[::1]", "::1"} | {
    h.strip().lower() for h in os.environ.get("VOZPROPIA_ALLOWED_HOSTS", "").split(",") if h.strip()
}
PROTECTED_PREFIXES = ("/engine/", "/api/")


def _host_name(host_header: str) -> str:
    host = host_header.strip().lower()
    if host.startswith("["):  # [::1]:7860
        return host.split("]")[0] + "]"
    return host.rsplit(":", 1)[0] if host.count(":") == 1 else host


@app.middleware("http")
async def _same_origin_guard(request: Request, call_next):
    host = request.headers.get("host", "")
    if _host_name(host) not in ALLOWED_HOSTS:
        return JSONResponse({"detail": "Host no permitido."}, status_code=400)
    if request.url.path.startswith(PROTECTED_PREFIXES):
        origin = request.headers.get("origin")
        site = request.headers.get("sec-fetch-site", "")
        if origin is not None and origin.lower() != f"http://{host.lower()}":
            return JSONResponse({"detail": "Petición de otro origen rechazada."}, status_code=403)
        if site in ("cross-site", "same-site"):
            return JSONResponse({"detail": "Petición de otro sitio rechazada."}, status_code=403)
    return await call_next(request)


def _engine_client() -> httpx.AsyncClient:
    global _client
    if _client is None:
        # Generation of long texts can take minutes on CPU: no read timeout.
        _client = httpx.AsyncClient(
            base_url=ENGINE_URL, timeout=httpx.Timeout(10.0, read=None, write=None)
        )
    return _client


# ── Consent register ────────────────────────────────────────────────────────


class ConsentIn(BaseModel):
    profile_id: str = Field(min_length=1, max_length=200)
    voice_name: str = Field(min_length=1, max_length=200)
    owner_name: str = Field(min_length=1, max_length=200)
    relationship: Literal["self", "authorized"]
    authorization_note: str = Field(default="", max_length=2000)
    accepted_terms: bool


class Consent(ConsentIn):
    id: str
    created_at: str


def _read_consents() -> list[dict]:
    if not CONSENTS_FILE.exists():
        return []
    try:
        data = json.loads(CONSENTS_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    return data if isinstance(data, list) else []


def _write_consents(items: list[dict]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = CONSENTS_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(CONSENTS_FILE)


@app.get("/api/consents", response_model=list[Consent])
def list_consents() -> list[dict]:
    with _lock:
        return _read_consents()


@app.post("/api/consents", response_model=Consent, status_code=201)
def create_consent(body: ConsentIn) -> dict:
    if not body.accepted_terms:
        raise HTTPException(400, "Debes aceptar las condiciones de uso responsable.")
    if body.relationship == "authorized" and not body.authorization_note.strip():
        raise HTTPException(400, "Describe la autorización del titular de la voz.")
    record = {
        **body.model_dump(),
        "id": uuid.uuid4().hex,
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    with _lock:
        items = [c for c in _read_consents() if c.get("profile_id") != body.profile_id]
        items.append(record)
        _write_consents(items)
    return record


@app.delete("/api/consents/{profile_id}", status_code=204)
def delete_consent(profile_id: str) -> None:
    with _lock:
        items = _read_consents()
        kept = [c for c in items if c.get("profile_id") != profile_id]
        if len(kept) != len(items):
            _write_consents(kept)


@app.get("/api/info")
async def info() -> dict:
    reachable = False
    try:
        r = await _engine_client().get("/health", timeout=3.0)
        reachable = r.status_code < 500
    except httpx.HTTPError:
        pass
    return {"version": app.version, "engine_url": ENGINE_URL, "engine_reachable": reachable}


# ── Engine proxy ────────────────────────────────────────────────────────────


@app.api_route(
    "/engine/{path:path}", methods=["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]
)
async def engine_proxy(path: str, request: Request):
    # The engine's browser guard judges requests by Origin / Referer /
    # Sec-Fetch-*; a server-side caller sends none of them, so drop them and
    # present this as the trusted loopback client it is.
    headers = {
        k: v
        for k, v in request.headers.items()
        if k.lower() not in (HOP_BY_HOP - {"content-length"}) | {"origin", "referer", "cookie"}
        and not k.lower().startswith("sec-fetch-")
    }
    # Only stream a body when the client sent one: an empty chunked body on a
    # GET confuses some servers. With Content-Length kept, httpx streams the
    # upload without switching to chunked encoding.
    has_body = "content-length" in request.headers or "transfer-encoding" in request.headers
    client = _engine_client()
    req = client.build_request(
        request.method,
        "/" + path,
        params=request.query_params,
        headers=headers,
        content=request.stream() if has_body else None,
    )
    try:
        upstream = await client.send(req, stream=True)
    except httpx.ConnectError:
        return JSONResponse(
            {"detail": "El motor de voz no está en marcha. Ejecuta start.ps1."}, status_code=503
        )
    except httpx.HTTPError as exc:
        return JSONResponse({"detail": f"Error hablando con el motor: {exc}"}, status_code=502)
    # Raw bytes are relayed untouched, so Content-Encoding must travel with
    # them (the client's own Accept-Encoding was forwarded upstream).
    out_headers = {k: v for k, v in upstream.headers.items() if k.lower() not in HOP_BY_HOP}
    return StreamingResponse(
        upstream.aiter_raw(),
        status_code=upstream.status_code,
        headers=out_headers,
        background=BackgroundTask(upstream.aclose),
    )


# ── Web UI ──────────────────────────────────────────────────────────────────

if (WEB_DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=WEB_DIST / "assets"), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
def spa(full_path: str):
    candidate = (WEB_DIST / full_path).resolve()
    if full_path and candidate.is_file() and WEB_DIST.resolve() in candidate.parents:
        return FileResponse(candidate)
    index = WEB_DIST / "index.html"
    if index.is_file():
        return FileResponse(index)
    return JSONResponse(
        {"detail": "La interfaz no está compilada. Ejecuta install.ps1 (o `npm run build` en web/)."},
        status_code=503,
    )


def main() -> None:
    import uvicorn

    port = int(os.environ.get("VOZPROPIA_PORT", "7860"))
    uvicorn.run(app, host="127.0.0.1", port=port)


if __name__ == "__main__":
    main()

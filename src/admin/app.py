"""Admin console API, and the built React app.

Runs as its OWN service (port 8501, localhost only by default). It is never
mounted on the gateway, whose port has no client authentication.

    uvicorn src.admin.app:app --port 8501
"""

from __future__ import annotations

import asyncio
import logging
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Literal

from dotenv import load_dotenv

load_dotenv()

import httpx  # noqa: E402
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request, Response  # noqa: E402
from fastapi.responses import FileResponse, JSONResponse  # noqa: E402
from fastapi.staticfiles import StaticFiles  # noqa: E402
from pydantic import BaseModel, Field  # noqa: E402

from src.admin import auth  # noqa: E402
from src.admin import settings as cfg  # noqa: E402
from src.admin.export import rows_to_csv  # noqa: E402
from src.database import storage  # noqa: E402

logger = logging.getLogger("firewall.admin")

COOKIE = "fw_admin_session"
CSRF_HEADER = "x-firewall-console"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
STATIC_DIR = Path(
    os.getenv("ADMIN_STATIC_DIR") or Path(__file__).resolve().parents[2] / "frontend" / "dist"
)
CSP = (
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
    "frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
)

app = FastAPI(title="Firewall admin console", docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def security(request: Request, call_next):
    # A custom header cannot be set cross-site without a CORS preflight, which we never allow.
    if request.method not in SAFE_METHODS and not request.headers.get(CSRF_HEADER):
        return JSONResponse({"detail": "Missing console header."}, status_code=403)
    response = await call_next(request)
    response.headers["Content-Security-Policy"] = CSP
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(storage.RuleValidationError)
async def _rule_error(_: Request, exc: Exception):
    status = 409 if isinstance(exc, storage.DuplicateRuleError) else 422
    return JSONResponse({"detail": str(exc)}, status_code=status)


@app.exception_handler(storage.RuleNotFoundError)
async def _missing_rule(_: Request, exc: Exception):
    return JSONResponse({"detail": str(exc)}, status_code=404)


def require_user(request: Request) -> str:
    user = auth.session_user(request.cookies.get(COOKIE))
    if user is None:
        raise HTTPException(401, "Sign in required.")
    return user


public = APIRouter(prefix="/api")
api = APIRouter(prefix="/api", dependencies=[Depends(require_user)])


# --- Sign-in ------------------------------------------------------------------
class Login(BaseModel):
    name: str = Field(max_length=200)
    password: str = Field(max_length=500)


@public.get("/health")
async def health():
    return {"status": "ok"}


@public.post("/login")
async def login(body: Login, request: Request, response: Response):
    client = request.client.host if request.client else "unknown"
    try:
        token = auth.login(body.name, body.password, client)
    except auth.AuthError as exc:
        raise HTTPException(exc.status, exc.message) from None
    response.set_cookie(
        COOKIE, token, max_age=auth.SESSION_SECONDS, httponly=True, samesite="strict",
        secure=request.url.scheme == "https", path="/",
    )
    return {"name": auth.session_user(token)}


@public.get("/session")
async def session(user: str = Depends(require_user)):
    return {"name": user}


@public.post("/logout")
async def logout(request: Request, response: Response):
    auth.logout(request.cookies.get(COOKIE))
    response.delete_cookie(COOKIE, path="/")
    return {"status": "signed_out"}


# --- Status -------------------------------------------------------------------
async def _gateway_info() -> dict:
    url = os.getenv("FIREWALL_STATUS_URL", "http://127.0.0.1:8000/")
    try:
        async with httpx.AsyncClient(timeout=1.5, trust_env=False) as client:
            response = await client.get(url)
            response.raise_for_status()
            payload = response.json()
    except (httpx.HTTPError, ValueError):
        return {}
    return payload if isinstance(payload, dict) else {}


async def _database_ok() -> bool:
    try:
        return bool(await asyncio.wait_for(storage.ping_database(), 3))
    except Exception:
        return False


@api.get("/status")
async def status():
    gateway, database = await asyncio.gather(_gateway_info(), _database_ok())
    enabled = cfg.load_settings()["pipeline"].get("firewall_enabled", True)
    # The gateway reloads settings on a short delay, so warn from the saved value.
    warning = gateway.get("security_warning") if enabled else (
        "Firewall inspection is disabled; requests bypass input and output scanning."
    )
    return {
        "gateway": bool(gateway),
        "database": database,
        "active_layers": gateway.get("active_layers", []),
        "rules_loaded": gateway.get("layer1_rules_loaded"),
        "classifier": gateway.get("layer2"),
        "warning": warning,
        "judge_key_configured": bool(os.getenv("LAYER3_API_KEY") or os.getenv("LLM_API_KEY")),
        "fail_open": os.getenv("FIREWALL_FAIL_OPEN", "").strip().lower() == "true",
        "firewall_enabled": enabled,
    }


# --- Overview and analytics ---------------------------------------------------
Hours = Query(24, ge=1, le=24 * 90)


@api.get("/overview")
async def overview(hours: int = Hours):
    bucket = "hour" if hours <= 24 * 7 else "day"
    kpis, previous, series, layers, categories, latency, recent = await asyncio.gather(
        storage.get_kpi_summary(hours=hours),
        storage.get_kpi_summary(hours=hours, offset_hours=hours),
        storage.get_timeseries(hours=hours, bucket=bucket),
        storage.get_layer_distribution(hours=hours),
        storage.dashboard_threat_categories(hours),
        storage.dashboard_layer_latency(hours),
        storage.search_threat_logs(storage.LogFilters(is_blocked=True), page=1, page_size=10),
    )
    return {
        "kpis": kpis, "previous": previous, "series": series, "bucket": bucket,
        "layers": layers, "categories": categories, "layer_latency": latency,
        "alerts": recent.items,
    }


@api.get("/analytics")
async def analytics(hours: int = Hours):
    bucket = "hour" if hours <= 24 * 7 else "day"
    latency, risk, rules, clients, flags, meta = await asyncio.gather(
        storage.dashboard_latency_series(hours, bucket),
        storage.get_risk_score_histogram(hours=hours, bins=10),
        storage.get_top_patterns(hours=hours, limit=10),
        storage.get_top_client_ips(hours=hours, limit=10),
        storage.dashboard_output_categories(hours),
        storage.dashboard_rule_metadata(),
    )
    return {
        "bucket": bucket, "latency": latency, "risk": risk,
        "top_rules": [{**r, **meta.get(r["pattern"], {})} for r in rules],
        "top_clients": clients, "output_flags": flags,
    }


# --- Events -------------------------------------------------------------------
def event_filters(
    hours: int = Hours,
    action: Literal["PASSED", "BLOCKED", "REDACTED", "BYPASSED"] | None = None,
    layer: Literal["NONE", "LAYER_1", "LAYER_2", "LAYER_3", "OUTPUT_SCANNER"] | None = None,
    ip: str | None = Query(None, max_length=64),
    q: str | None = Query(None, max_length=200),
    min_risk: float | None = Query(None, ge=0, le=1),
) -> storage.LogFilters:
    bypassed = action == "BYPASSED"
    return storage.LogFilters(
        start=datetime.now(timezone.utc) - timedelta(hours=hours),
        action_taken=None if bypassed else action,
        bypassed_only=True if bypassed else None,
        triggered_layer=layer, client_ip=(ip or "").strip() or None,
        text=q or None, min_risk=min_risk or None,
    )


@api.get("/events")
async def events(
    filters: storage.LogFilters = Depends(event_filters),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
):
    result = await storage.search_threat_logs(filters, page=page, page_size=page_size)
    return {"items": result.items, "total": result.total, "page": result.page, "page_size": result.page_size}


@api.get("/events.csv")
async def export_events(filters: storage.LogFilters = Depends(event_filters)):
    rows = await storage.export_threat_logs(filters)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    return Response(
        rows_to_csv(rows), media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="firewall-events_{stamp}.csv"'},
    )


@api.get("/events/{request_id}")
async def event(request_id: str):
    detail = await storage.get_log_detail(request_id)
    if detail is None:
        raise HTTPException(404, "Event not found.")
    return detail


@api.delete("/events/{request_id}")
async def delete_event(request_id: str, user: str = Depends(require_user)):
    if not await storage.delete_threat_log(request_id, user):
        raise HTTPException(404, "Event not found.")
    return {"status": "deleted"}


# --- Rules --------------------------------------------------------------------
class NewRule(BaseModel):
    rule_id: str = Field(max_length=100)
    rule_type: str
    category: str
    severity: str
    pattern: str = Field(max_length=2000)
    description: str = Field("", max_length=1000)
    is_active: bool = True


class RuleChange(BaseModel):
    rule_type: str | None = None
    category: str | None = None
    severity: str | None = None
    pattern: str | None = Field(None, max_length=2000)
    description: str | None = Field(None, max_length=1000)
    is_active: bool | None = None


def _check_rule(rule: dict, is_new: bool) -> None:
    errors = cfg.validate_rule(rule, is_new=is_new)
    if errors:
        raise HTTPException(422, " ".join(errors))


@api.get("/rules")
async def rules():
    return await storage.list_rules()


@api.post("/rules", status_code=201)
async def create_rule(body: NewRule, user: str = Depends(require_user)):
    rule = body.model_dump()
    _check_rule(rule, is_new=True)
    return await storage.create_rule(rule, user)


@api.patch("/rules/{rule_id}")
async def change_rule(rule_id: str, body: RuleChange, user: str = Depends(require_user)):
    changes = body.model_dump(exclude_none=True)
    if set(changes) - {"is_active"}:
        current = next((r for r in await storage.list_rules() if r["rule_id"] == rule_id), None)
        if current is None:
            raise HTTPException(404, "Rule not found.")
        merged = {**current, **changes}
        merged["description"] = merged.get("description") or ""
        _check_rule(merged, is_new=False)
    return await storage.update_rule(rule_id, changes, user)


@api.delete("/rules/{rule_id}")
async def remove_rule(rule_id: str, user: str = Depends(require_user)):
    await storage.delete_rule(rule_id, user)
    return {"status": "deleted"}


# --- Blocklist ----------------------------------------------------------------
class Block(BaseModel):
    client_ip: str = Field(max_length=64)
    reason: str = Field("", max_length=200)


def _ip(value: str) -> str:
    try:
        return storage.normalize_client_ip(value)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


@api.get("/blocklist")
async def blocklist():
    return await storage.list_blocked_clients()


@api.post("/blocklist")
async def block(body: Block, user: str = Depends(require_user)):
    added = await storage.block_client_ip(_ip(body.client_ip), user, body.reason)
    return {"added": added}


@api.delete("/blocklist/{client_ip}")
async def unblock(client_ip: str, user: str = Depends(require_user)):
    if not await storage.unblock_client_ip(_ip(client_ip), user):
        raise HTTPException(404, "That address is not blocked.")
    return {"status": "unblocked"}


# --- Settings and audit -------------------------------------------------------
class SettingsBody(BaseModel):
    pipeline: dict[str, Any]
    layer_2: dict[str, Any]
    output_scanner: dict[str, Any]


class Master(BaseModel):
    enabled: bool
    reason: str = Field("", max_length=200)


async def _save(settings: dict, user: str, master: dict | None = None) -> dict:
    errors = cfg.validate_settings(settings)
    if errors:
        raise HTTPException(422, " ".join(errors))
    try:
        await cfg.save_settings(settings, user, master=master)
    except (RuntimeError, OSError) as exc:
        raise HTTPException(503, f"Settings could not be saved: {exc}") from None
    return cfg.load_settings()


@api.get("/settings")
async def get_settings():
    return {
        "settings": cfg.load_settings(),
        "writable": bool(cfg.runtime_config_path()),
        "last_master_change": await storage.last_master_change(),
    }


@api.put("/settings")
async def put_settings(body: SettingsBody, user: str = Depends(require_user)):
    current = cfg.load_settings()
    # The master switch has its own endpoint, so it always carries a reason.
    master = current["pipeline"].get("firewall_enabled", True)
    for section, values in body.model_dump().items():
        current[section].update(
            {k: v for k, v in values.items() if k in cfg.OVERLAY_KEYS[section]}
        )
    current["pipeline"]["firewall_enabled"] = master
    return await _save(current, user)


@api.post("/settings/master")
async def master_switch(body: Master, user: str = Depends(require_user)):
    if not body.enabled and not body.reason.strip():
        raise HTTPException(422, "Give a reason for disabling the firewall.")
    settings = cfg.load_settings()
    previous = settings["pipeline"].get("firewall_enabled", True)
    settings["pipeline"]["firewall_enabled"] = body.enabled
    record = {
        "master_control": {"previous": previous, "current": body.enabled},
        "reason": body.reason.strip(),
    }
    return await _save(settings, user, record)


@api.get("/audit")
async def audit(limit: int = Query(100, ge=1, le=500)):
    return await storage.fetch_audit_logs(limit=limit)


app.include_router(public)
app.include_router(api)


# --- React app ----------------------------------------------------------------
if (STATIC_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=STATIC_DIR / "assets"), name="assets")


@app.get("/{path:path}", include_in_schema=False)
async def spa(path: str):
    index = STATIC_DIR / "index.html"
    if path.startswith("api/") or not index.is_file():
        raise HTTPException(404, "Not found.")
    return FileResponse(index)

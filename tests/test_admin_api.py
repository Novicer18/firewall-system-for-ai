"""Admin console API: sign-in, request protection, validation and export.

Runs offline: storage calls are replaced by fakes.
"""
import importlib

import pytest
from fastapi.testclient import TestClient

from src.admin import auth
from src.admin import settings as cfg
from src.admin.app import CSRF_HEADER, app
from src.admin.export import neutralize_formula, rows_to_csv
from src.database import storage

admin_app = importlib.import_module("src.admin.app")
PASSWORD = "correct horse battery staple"
HEADERS = {CSRF_HEADER: "1"}


@pytest.fixture(autouse=True)
def _clean(monkeypatch, tmp_path):
    auth.reset()
    monkeypatch.setenv(auth.PASSWORD_ENV, PASSWORD)
    monkeypatch.setenv(cfg.RUNTIME_CONFIG_ENV, str(tmp_path / "firewall.yaml"))

    async def no_audit(**_):
        return None

    monkeypatch.setattr(cfg, "write_audit_log", no_audit)
    yield
    auth.reset()


@pytest.fixture
def client():
    return TestClient(app)


def _sign_in(client, password=PASSWORD):
    return client.post("/api/login", json={"name": "alice", "password": password}, headers=HEADERS)


@pytest.mark.parametrize("path", [
    "/api/status", "/api/overview", "/api/analytics", "/api/events", "/api/events.csv",
    "/api/events/x", "/api/rules", "/api/blocklist", "/api/settings", "/api/audit", "/api/session",
])
def test_every_read_needs_a_session(client, path):
    assert client.get(path).status_code == 401


def test_sign_in_sets_a_locked_down_cookie_and_sign_out_revokes_it(client):
    response = _sign_in(client)
    assert response.status_code == 200
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    assert client.get("/api/session").json() == {"name": "alice"}

    token = client.cookies.get("fw_admin_session")
    client.post("/api/logout", headers=HEADERS)
    assert auth.session_user(token) is None


def test_changes_without_the_console_header_are_refused(client):
    _sign_in(client)
    response = client.post("/api/settings/master", json={"enabled": False, "reason": "x"})
    assert response.status_code == 403


def test_no_password_configured_means_no_sign_in(client, monkeypatch):
    monkeypatch.setenv(auth.PASSWORD_ENV, "")
    assert _sign_in(client, "").status_code == 503


def test_repeated_wrong_passwords_lock_the_client_out(client):
    for _ in range(auth.MAX_ATTEMPTS):
        assert _sign_in(client, "wrong").status_code == 401
    assert _sign_in(client).status_code == 429


def test_sessions_expire():
    token = auth.login("alice", PASSWORD, "1.1.1.1", now=0)
    assert auth.session_user(token, now=auth.SESSION_SECONDS - 1) == "alice"
    assert auth.session_user(token, now=auth.SESSION_SECONDS + 1) is None


def test_disabling_the_firewall_needs_a_reason(client):
    _sign_in(client)
    refused = client.post("/api/settings/master", json={"enabled": False}, headers=HEADERS)
    assert refused.status_code == 422
    done = client.post("/api/settings/master", json={"enabled": False, "reason": "test"}, headers=HEADERS)
    assert done.status_code == 200
    assert done.json()["pipeline"]["firewall_enabled"] is False


def test_bypass_warning_does_not_wait_for_the_gateway_to_reload(client, monkeypatch):
    async def stale_gateway():
        return {"security_warning": None, "active_layers": ["LAYER_1"]}

    async def database_ok():
        return True

    monkeypatch.setattr(admin_app, "_gateway_info", stale_gateway)
    monkeypatch.setattr(admin_app, "_database_ok", database_ok)
    _sign_in(client)
    client.post("/api/settings/master", json={"enabled": False, "reason": "drill"}, headers=HEADERS)
    status = client.get("/api/status").json()
    assert status["firewall_enabled"] is False
    assert "disabled" in status["warning"]


def test_saving_settings_cannot_flip_the_master_switch(client):
    _sign_in(client)
    body = cfg.load_settings()
    body["pipeline"]["firewall_enabled"] = False
    body["layer_2"]["high_confidence_threshold"] = 0.9
    response = client.put("/api/settings", json=body, headers=HEADERS)
    assert response.status_code == 200
    assert response.json()["pipeline"]["firewall_enabled"] is True
    assert response.json()["layer_2"]["high_confidence_threshold"] == 0.9


def test_inverted_thresholds_are_rejected(client):
    _sign_in(client)
    body = cfg.load_settings()
    body["layer_2"] = {"low_confidence_threshold": 0.8, "high_confidence_threshold": 0.2}
    assert client.put("/api/settings", json=body, headers=HEADERS).status_code == 422


def test_a_rule_that_would_block_everything_is_rejected(client, monkeypatch):
    async def never(*_):
        raise AssertionError("invalid rule reached storage")

    monkeypatch.setattr(storage, "create_rule", never)
    _sign_in(client)
    rule = {"rule_id": "RULE_BAD", "rule_type": "REGEX", "category": "JAILBREAK",
            "severity": "HIGH", "pattern": "a*"}
    response = client.post("/api/rules", json=rule, headers=HEADERS)
    assert response.status_code == 422
    assert "every prompt" in response.json()["detail"]


def test_validate_rule():
    good = {"rule_id": "RULE_TEST_01", "rule_type": "REGEX", "category": "JAILBREAK",
            "severity": "HIGH", "pattern": r"\btest\b"}
    assert cfg.validate_rule(good) == []
    assert cfg.validate_rule({**good, "rule_id": "bad-id", "pattern": ""})


def test_csv_export_neutralizes_formulas():
    assert neutralize_formula("=SUM(A1)") == "'=SUM(A1)"
    assert neutralize_formula("normal prompt") == "normal prompt"
    assert b"'=cmd" in rows_to_csv([{"prompt": "=cmd|' /C calc'!A0", "risk": 0.9}])


def test_security_headers(client):
    headers = client.get("/api/health").headers
    assert headers["x-frame-options"] == "DENY"
    assert "default-src 'self'" in headers["content-security-policy"]
    assert headers["cache-control"] == "no-store"


def test_gateway_does_not_expose_the_admin_api():
    from src.main import app as gateway

    assert not [r.path for r in gateway.routes if getattr(r, "path", "").startswith("/api")]

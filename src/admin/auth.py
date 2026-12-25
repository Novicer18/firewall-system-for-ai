"""Shared-password sign-in for the admin console.

Sessions live in memory (one process): signing out revokes them immediately, and
restarting the dashboard signs everyone out. The admin name is self-declared and
is only used to label audit entries.
"""

from __future__ import annotations

import hmac
import os
import secrets
import time
from dataclasses import dataclass

PASSWORD_ENV = "DASHBOARD_ADMIN_PASSWORD"
SESSION_SECONDS = 8 * 3600
MAX_ATTEMPTS = 5
LOCKOUT_SECONDS = 30
MAX_NAME_LENGTH = 64
MAX_TRACKED_CLIENTS = 1000


class AuthError(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.message = message


@dataclass
class Session:
    name: str
    expires_at: float


_sessions: dict[str, Session] = {}
_failures: dict[str, tuple[int, float]] = {}  # client ip -> (count, locked_until)


def password_matches(entered: str, expected: str) -> bool:
    return hmac.compare_digest(entered.encode("utf-8"), expected.encode("utf-8"))


def clean_name(raw: str) -> str:
    name = " ".join(str(raw).split())
    if not name or len(name) > MAX_NAME_LENGTH or any(ord(c) < 32 for c in name):
        return ""
    return name


def login(name: str, password: str, client: str, now: float | None = None) -> str:
    """Return a new session token, or raise AuthError."""
    now = time.monotonic() if now is None else now
    count, locked_until = _failures.get(client, (0, 0.0))
    if locked_until > now:
        raise AuthError(429, f"Too many wrong attempts. Try again in {int(locked_until - now) + 1}s.")

    expected = os.getenv(PASSWORD_ENV, "")
    if not expected:
        raise AuthError(503, f"Sign-in is disabled: set {PASSWORD_ENV} and restart the dashboard.")
    user = clean_name(name)
    if not user:
        raise AuthError(422, "Enter a valid admin name.")
    if not password_matches(password, expected):
        if len(_failures) >= MAX_TRACKED_CLIENTS:
            _failures.clear()
        count += 1
        _failures[client] = (0, now + LOCKOUT_SECONDS) if count >= MAX_ATTEMPTS else (count, 0.0)
        raise AuthError(401, "Invalid name or password.")

    _failures.pop(client, None)
    for token in [t for t, s in _sessions.items() if s.expires_at <= now]:
        del _sessions[token]
    token = secrets.token_urlsafe(32)
    _sessions[token] = Session(user, now + SESSION_SECONDS)
    return token


def session_user(token: str | None, now: float | None = None) -> str | None:
    now = time.monotonic() if now is None else now
    session = _sessions.get(token or "")
    if session is None or session.expires_at <= now:
        return None
    return session.name


def logout(token: str | None) -> None:
    _sessions.pop(token or "", None)


def reset() -> None:
    """Forget every session and lockout (used by tests)."""
    _sessions.clear()
    _failures.clear()

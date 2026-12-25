"""Firewall settings and rule validation, and the runtime config file the gateway polls."""

from __future__ import annotations

import copy
import logging
import os
import re
import tempfile
from collections.abc import Iterable
from pathlib import Path
from typing import Any

import yaml

from src.database.storage import write_audit_log

logger = logging.getLogger("firewall.admin.settings")

_REPO_ROOT = Path(__file__).resolve().parents[2]

RULE_TYPES = ("REGEX", "KEYWORD", "EXCLUSION")
CATEGORIES = ("JAILBREAK", "PROMPT_LEAK", "SYSTEM_OVERRIDE", "PII")
SEVERITIES = ("LOW", "MEDIUM", "HIGH", "CRITICAL")
OUTPUT_ACTIONS = ("block", "redact", "warn")

MAX_PATTERN_LENGTH = 500
MAX_DESCRIPTION_LENGTH = 200
RULE_ID_RE = re.compile(r"^[A-Z][A-Z0-9_]{2,63}$")
EDITABLE_FIELDS = (
    "rule_type",
    "category",
    "pattern",
    "description",
    "severity",
    "is_active",
)

LAYER_FLAGS = (
    "layer_1_enabled",
    "layer_2_enabled",
    "layer_3_enabled",
    "output_scanner_enabled",
)

RUNTIME_CONFIG_ENV = "FIREWALL_RUNTIME_CONFIG_PATH"
PACKAGED_CONFIG_PATH = _REPO_ROOT / "config" / "firewall.yaml"
OVERLAY_KEYS: dict[str, tuple[str, ...]] = {
    "pipeline": ("firewall_enabled",) + LAYER_FLAGS,
    "layer_2": ("high_confidence_threshold", "low_confidence_threshold"),
    "output_scanner": ("on_detect",),
}

DEFAULT_SETTINGS: dict[str, dict[str, Any]] = {
    "pipeline": {
        "firewall_enabled": True,
        "layer_1_enabled": True,
        "layer_2_enabled": True,
        "layer_3_enabled": True,
        "output_scanner_enabled": True,
    },
    "layer_2": {"high_confidence_threshold": 0.85, "low_confidence_threshold": 0.35},
    "output_scanner": {"on_detect": "redact"},
}

def validate_rule(
    rule: dict, existing_ids: Iterable[str] = (), is_new: bool = True
) -> list[str]:
    errors: list[str] = []
    rule_id = str(rule.get("rule_id", "")).strip()
    rule_type = rule.get("rule_type")
    category = rule.get("category")
    severity = rule.get("severity")
    pattern = str(rule.get("pattern", ""))
    description = str(rule.get("description", ""))

    if not rule_id:
        errors.append("Rule ID is required.")
    elif not RULE_ID_RE.match(rule_id):
        errors.append(
            "Rule ID must start with a capital letter and use only capital letters, digits and underscores (3 to 64 characters)."
        )
    elif is_new and rule_id in set(existing_ids):
        errors.append(f"A rule with ID {rule_id} already exists.")

    if rule_type not in RULE_TYPES:
        errors.append(f"Type must be one of: {', '.join(RULE_TYPES)}.")
    if category not in CATEGORIES:
        errors.append(f"Category must be one of: {', '.join(CATEGORIES)}.")
    if severity not in SEVERITIES:
        errors.append(f"Severity must be one of: {', '.join(SEVERITIES)}.")

    if not pattern.strip():
        errors.append("Pattern is required.")
    elif len(pattern) > MAX_PATTERN_LENGTH:
        errors.append(
            f"Pattern is {len(pattern)} characters long. The limit is {MAX_PATTERN_LENGTH}."
        )
    elif rule_type == "REGEX":
        try:
            compiled = re.compile(pattern)
            if compiled.search(""):
                errors.append(
                    "Pattern matches empty text, so it would block every prompt."
                )
        except re.error as exc:
            errors.append(f"Pattern is not a valid regular expression: {exc}.")

    if len(description) > MAX_DESCRIPTION_LENGTH:
        errors.append(
            f"Description is {len(description)} characters long. The limit is {MAX_DESCRIPTION_LENGTH}."
        )
    return errors


def validate_settings(settings: dict) -> list[str]:
    errors: list[str] = []
    pipeline = settings.get("pipeline", {})
    if "firewall_enabled" in pipeline and not isinstance(
        pipeline.get("firewall_enabled"), bool
    ):
        errors.append("firewall_enabled must be on or off.")
    for flag in LAYER_FLAGS:
        if not isinstance(pipeline.get(flag), bool):
            errors.append(f"{flag} must be on or off.")
    layer_2 = settings.get("layer_2", {})
    low = layer_2.get("low_confidence_threshold")
    high = layer_2.get("high_confidence_threshold")
    numbers_ok = True
    for label, value in (("Low", low), ("High", high)):
        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not 0.0 <= value <= 1.0
        ):
            errors.append(f"{label} threshold must be a number from 0.00 to 1.00.")
            numbers_ok = False
    if numbers_ok and not low < high:
        errors.append("The low threshold must be smaller than the high threshold.")
    if settings.get("output_scanner", {}).get("on_detect") not in OUTPUT_ACTIONS:
        errors.append(
            f"Output scanner action must be one of: {', '.join(OUTPUT_ACTIONS)}."
        )
    return errors

def runtime_config_path() -> str:
    return os.environ.get(RUNTIME_CONFIG_ENV, "")


def _read_yaml(path: Any) -> dict:
    with open(path, "r", encoding="utf-8") as f:
        raw = yaml.safe_load(f) or {}
    return raw if isinstance(raw, dict) else {}


def _overlay_keys(raw: dict) -> dict:
    kept: dict[str, dict] = {}
    for section, keys in OVERLAY_KEYS.items():
        values = raw.get(section)
        if isinstance(values, dict):
            picked = {k: values[k] for k in keys if k in values}
            if picked:
                kept[section] = picked
    return kept


def load_settings() -> dict:
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    sources = [("packaged config", PACKAGED_CONFIG_PATH)]
    runtime = runtime_config_path()
    if runtime and os.path.exists(runtime):
        sources.append(("runtime config", runtime))
    for label, path in sources:
        try:
            overlay = _overlay_keys(_read_yaml(path))
        except Exception:
            continue
        candidate = copy.deepcopy(settings)
        for section, values in overlay.items():
            candidate[section].update(values)
        if not validate_settings(candidate):
            settings = candidate
    return settings


def _write_runtime_file(path: str, settings: dict) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    text = "# Written by the firewall dashboard.\n" + yaml.safe_dump(
        settings, sort_keys=True, default_flow_style=False
    )
    tmp_name = None
    try:
        with tempfile.NamedTemporaryFile(
            "w",
            encoding="utf-8",
            dir=target.parent,
            prefix=".firewall-",
            suffix=".tmp",
            delete=False,
        ) as tmp:
            tmp_name = tmp.name
            tmp.write(text)
            tmp.flush()
            os.fsync(tmp.fileno())
        os.chmod(tmp_name, 0o644)
        os.replace(tmp_name, target)
    except Exception:
        if tmp_name and os.path.exists(tmp_name):
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
        raise

async def save_settings(settings: dict, admin_user: str, *, master: dict | None = None) -> None:
    """Write the runtime overlay and audit the change. `master` records an on/off switch."""
    new = _overlay_keys(settings)
    path = runtime_config_path()
    if not path:
        raise RuntimeError(f"{RUNTIME_CONFIG_ENV} is not set, so settings cannot be saved.")
    old = _overlay_keys(load_settings())
    _write_runtime_file(path, new)
    try:
        await write_audit_log(
            admin_user=admin_user,
            action="THRESHOLD_CHANGED",
            before=old,
            after={**new, **(master or {})},
        )
    except Exception:
        logger.exception("Settings saved but the audit entry could not be written.")

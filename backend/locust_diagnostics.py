"""Safe, concise diagnostics for Locust response failures."""

import re


_SAFE_DETAIL_KEYS = ("detail", "message", "error", "non_field_errors")
_SENSITIVE_ASSIGNMENT = re.compile(
    r"(?i)\b(password|access|refresh|token|secret|authorization|cookie)\b"
    r"[\"']?\s*[:=]\s*[\"']?[^,\s\"']+"
)
_BEARER_TOKEN = re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._~+/-]+=*")
_EMAIL = re.compile(r"(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b")
_MAX_DETAIL_LENGTH = 240


def safe_response_detail(response, sensitive_values=()):
    """Return only short, allowlisted JSON error text with common secrets redacted."""
    if response.status_code >= 500:
        return "server error; response body omitted"

    try:
        payload = response.json()
    except (TypeError, ValueError):
        return "response body omitted (not safe JSON detail)"

    if not isinstance(payload, dict):
        return "response body omitted (not a JSON object)"

    parts = []
    for key in _SAFE_DETAIL_KEYS:
        value = payload.get(key)
        if isinstance(value, str):
            parts.append(value)
        elif isinstance(value, list):
            parts.extend(item for item in value if isinstance(item, str))

    detail = " ".join(parts)
    if not detail:
        return "no safe error detail supplied"

    for value in sorted(
        (str(value) for value in sensitive_values if value),
        key=len,
        reverse=True,
    ):
        detail = re.sub(re.escape(value), "[redacted]", detail, flags=re.IGNORECASE)

    detail = _BEARER_TOKEN.sub("Bearer [redacted]", detail)
    detail = _SENSITIVE_ASSIGNMENT.sub(lambda match: f"{match.group(1)}=[redacted]", detail)
    detail = _EMAIL.sub("[email redacted]", detail)
    detail = " ".join(detail.split())
    if len(detail) > _MAX_DETAIL_LENGTH:
        detail = detail[:_MAX_DETAIL_LENGTH].rstrip() + "…"
    return detail

import json
from datetime import timezone as dt_timezone
from urllib.error import URLError
from urllib.request import Request, urlopen

from django.utils import timezone

from predictions.inference_client import (
    INFERENCE_SERVICE_URL,
    InferenceError,
    _validate_service_url,
)


AI_HEALTH_TIMEOUT_SECONDS = 2


def inference_service_health():
    """Return a safe status snapshot from the configured FastAPI health route."""
    checked_at = timezone.now().astimezone(dt_timezone.utc).isoformat()
    try:
        prediction_url = _validate_service_url(INFERENCE_SERVICE_URL)
        service_root = prediction_url[: -len("/predict")]
        health_url = f"{service_root}/health"
        request = Request(health_url, headers={"Accept": "application/json"})
        # Derived from a validated deployment URL, never request-controlled.
        with urlopen(request, timeout=AI_HEALTH_TIMEOUT_SECONDS) as response:  # nosec B310
            if response.status != 200:
                raise URLError(f"Health endpoint returned {response.status}")
            payload = json.loads(response.read().decode("utf-8"))
    except (InferenceError, URLError, TimeoutError, OSError, ValueError):
        return {"status": "offline", "model_version": None, "checked_at": checked_at}

    if not isinstance(payload, dict) or payload.get("status") != "ok":
        return {"status": "offline", "model_version": None, "checked_at": checked_at}

    return {
        "status": "online",
        "model_version": payload.get("model_version"),
        "checked_at": checked_at,
    }

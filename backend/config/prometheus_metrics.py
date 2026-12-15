import os
from time import perf_counter

from django.http import HttpResponse
from prometheus_client import (
    CONTENT_TYPE_LATEST,
    CollectorRegistry,
    Counter,
    Histogram,
    REGISTRY,
    generate_latest,
    multiprocess,
)


_REQUEST_METHODS = frozenset(
    {"GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "TRACE"}
)
_REQUEST_COUNT = Counter(
    "http_requests",
    "Total HTTP requests handled by DeepPredict Django.",
    ("handler", "method", "status"),
)
_REQUEST_DURATION = Histogram(
    "http_request_duration_seconds",
    "HTTP request duration handled by DeepPredict Django.",
    ("handler", "method"),
    buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10),
)

if os.environ.get("PROMETHEUS_MULTIPROC_DIR"):
    _METRICS_REGISTRY = CollectorRegistry()
    multiprocess.MultiProcessCollector(_METRICS_REGISTRY)
else:
    _METRICS_REGISTRY = REGISTRY


class PrometheusMetricsMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        started_at = perf_counter()
        response = None

        try:
            response = self.get_response(request)
            return response
        finally:
            resolver_match = getattr(request, "resolver_match", None)
            handler = getattr(resolver_match, "route", None) or "unmatched"
            if handler != "metrics":
                method = request.method
                if method not in _REQUEST_METHODS:
                    method = "OTHER"
                status = str(response.status_code if response is not None else 500)
                _REQUEST_COUNT.labels(handler, method, status).inc()
                _REQUEST_DURATION.labels(handler, method).observe(
                    perf_counter() - started_at
                )


def metrics_view(request):
    return HttpResponse(
        generate_latest(_METRICS_REGISTRY),
        content_type=CONTENT_TYPE_LATEST,
    )

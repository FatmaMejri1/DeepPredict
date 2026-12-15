from django.http import HttpResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerSplitView
from config.prometheus_metrics import metrics_view

def robots_txt(request):
    content = "User-agent: *\nDisallow: /api/\n"
    return HttpResponse(content, content_type="text/plain; charset=utf-8")


urlpatterns = [
    path("metrics", metrics_view, name="metrics"),
    path("robots.txt", robots_txt, name="robots_txt"),
    path("api/", include("accounts.urls")),
    path("api/", include("audit.urls")),
    path("api/", include("alerts.urls")),
    path("api/", include("dashboard.api_urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerSplitView.as_view(url_name="schema"), name="docs"),
]
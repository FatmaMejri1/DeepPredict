import json
from types import SimpleNamespace
from unittest import TestCase, mock

from dashboard.api_views import TelemetryValidateAPIView
from dashboard.services import inference_service_health
from predictions.inference_client import InferenceError, _validate_service_url
from rest_framework.test import APIRequestFactory, force_authenticate


class InferenceServiceURLTests(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    def _telemetry_validation_request(self):
        request = self.factory.post(
            "/api/telemetry/validate/",
            {"readings": [{"date": "2026-11-01", "smart_5_raw": 10}]},
            format="json",
        )
        force_authenticate(
            request,
            user=SimpleNamespace(is_authenticated=True, role="IT_PRO"),
        )
        return TelemetryValidateAPIView.as_view()(request)

    def test_url_validator_accepts_http_and_https_configurations(self):
        for configured_url, expected_url in (
            ("http://ai.internal:8001/api", "http://ai.internal:8001/api/predict"),
            ("https://ai.example.test/inference/", "https://ai.example.test/inference/predict"),
        ):
            with self.subTest(scheme=configured_url.partition(":")[0]):
                self.assertEqual(_validate_service_url(configured_url), expected_url)

    def test_url_validator_rejects_unsupported_or_ambiguous_urls(self):
        for configured_url in (
            "ftp://ai.example.test/inference",
            "http:///inference",
            "http://ai.example.test/inference?mode=debug",
            "http://ai.example.test/inference#fragment",
        ):
            with self.subTest(configured_url=configured_url):
                with self.assertRaises(InferenceError):
                    _validate_service_url(configured_url)

    @mock.patch("urllib.request.urlopen")
    def test_telemetry_validation_preserves_http_and_https_endpoints(self, urlopen):
        response = mock.MagicMock()
        response.__enter__.return_value = response
        response.read.return_value = json.dumps({"ready_for_prediction": True}).encode()
        urlopen.return_value = response

        for configured_url, expected_url in (
            ("http://ai.internal:8001/api", "http://ai.internal:8001/api/validate"),
            ("https://ai.example.test/inference/", "https://ai.example.test/inference/validate"),
        ):
            with self.subTest(scheme=configured_url.partition(":")[0]):
                with mock.patch(
                    "predictions.inference_client.INFERENCE_SERVICE_URL",
                    configured_url,
                ):
                    response = self._telemetry_validation_request()

                self.assertEqual(response.status_code, 200)
                self.assertTrue(response.data["ready_for_prediction"])
                request = urlopen.call_args.args[0]
                self.assertEqual(request.full_url, expected_url)
                self.assertEqual(request.get_method(), "POST")
                self.assertEqual(
                    json.loads(request.data.decode("utf-8")),
                    {"readings": [{"date": "2026-11-01", "smart_5_raw": 10}]},
                )
                self.assertEqual(urlopen.call_args.kwargs["timeout"], 10)

    @mock.patch("predictions.inference_client.INFERENCE_SERVICE_URL", "ftp://ai.example.test")
    @mock.patch("urllib.request.urlopen")
    def test_telemetry_validation_falls_back_without_opening_rejected_url(self, urlopen):
        response = self._telemetry_validation_request()

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["ready_for_prediction"])
        urlopen.assert_not_called()

    @mock.patch("dashboard.services.urlopen")
    def test_health_check_preserves_http_and_https_endpoints(self, urlopen):
        response = mock.MagicMock()
        response.__enter__.return_value = response
        response.status = 200
        response.read.return_value = b'{"status":"ok","model_version":"test"}'
        urlopen.return_value = response

        for configured_url, expected_url in (
            ("http://ai.internal:8001/api", "http://ai.internal:8001/api/health"),
            ("https://ai.example.test/inference/", "https://ai.example.test/inference/health"),
        ):
            with self.subTest(scheme=configured_url.partition(":")[0]):
                with mock.patch("dashboard.services.INFERENCE_SERVICE_URL", configured_url):
                    result = inference_service_health()

                self.assertEqual(result["status"], "online")
                request = urlopen.call_args.args[0]
                self.assertEqual(request.full_url, expected_url)
                self.assertEqual(request.get_method(), "GET")
                self.assertEqual(
                    urlopen.call_args.kwargs["timeout"],
                    2,
                )

    @mock.patch("dashboard.services.INFERENCE_SERVICE_URL", "ftp://ai.example.test")
    @mock.patch("dashboard.services.urlopen")
    def test_health_check_rejects_invalid_url_without_opening_it(self, urlopen):
        result = inference_service_health()

        self.assertEqual(result["status"], "offline")
        self.assertIsNone(result["model_version"])
        urlopen.assert_not_called()

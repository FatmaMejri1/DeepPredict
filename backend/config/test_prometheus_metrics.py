from django.test import SimpleTestCase


class PrometheusMetricsTests(SimpleTestCase):
    def test_metrics_endpoint_exposes_request_metrics_without_path_data(self):
        self.client.get("/robots.txt")

        response = self.client.get("/metrics?marker=private-value")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response["Content-Type"].startswith("text/plain"))
        body = response.content.decode("utf-8")
        self.assertIn("http_requests_total", body)
        self.assertIn('handler="robots.txt"', body)
        self.assertNotIn("private-value", body)

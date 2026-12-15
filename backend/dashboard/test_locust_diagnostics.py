import unittest

from locust_diagnostics import safe_response_detail


class FakeResponse:
    def __init__(self, status_code, payload=None):
        self.status_code = status_code
        self.payload = payload

    def json(self):
        if isinstance(self.payload, Exception):
            raise self.payload
        return self.payload


class SafeResponseDetailTests(unittest.TestCase):
    def test_includes_safe_auth_detail_and_redacts_credentials(self):
        response = FakeResponse(
            401,
            {
                "detail": "Invalid login for Fatma; password=correct-horse",
                "access": "should-not-be-read",
            },
        )

        detail = safe_response_detail(
            response,
            sensitive_values=("Fatma", "correct-horse"),
        )

        self.assertEqual(
            detail,
            "Invalid login for [redacted]; password=[redacted]",
        )
        self.assertNotIn("correct-horse", detail)
        self.assertNotIn("should-not-be-read", detail)

    def test_omits_server_error_body(self):
        response = FakeResponse(500, {"detail": "internal path /private/secret"})

        self.assertEqual(
            safe_response_detail(response),
            "server error; response body omitted",
        )

    def test_omits_non_json_response_body(self):
        response = FakeResponse(502, ValueError("not JSON"))

        self.assertEqual(
            safe_response_detail(response),
            "server error; response body omitted",
        )

    def test_redacts_bearer_tokens_and_email_addresses(self):
        response = FakeResponse(
            401,
            {"detail": "Bearer abc.def.ghi for user fatma@example.test"},
        )

        detail = safe_response_detail(response)

        self.assertEqual(detail, "Bearer [redacted] for user [email redacted]")


if __name__ == "__main__":
    unittest.main()

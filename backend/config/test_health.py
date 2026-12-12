from unittest.mock import patch

from django.db import OperationalError
from django.test import TestCase


class HealthEndpointTests(TestCase):

    def test_it_answers_without_credentials(self):
        response = self.client.get("/api/health/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_it_is_never_cached(self):
        response = self.client.get("/api/health/")

        self.assertIn("no-cache", response["Cache-Control"])

    def test_it_only_accepts_safe_methods(self):
        self.assertEqual(self.client.post("/api/health/").status_code, 405)
        self.assertEqual(self.client.head("/api/health/").status_code, 200)

    def test_database_failure_gives_503_without_details(self):
        with patch("config.health.connection") as connection:
            connection.cursor.side_effect = OperationalError(
                "password=hunter2 host=10.0.0.5"
            )

            with self.assertLogs("config.health", level="ERROR"):
                response = self.client.get("/api/health/")

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"status": "unavailable"})
        self.assertNotIn("hunter2", response.content.decode())
        self.assertNotIn("10.0.0.5", response.content.decode())

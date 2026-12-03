from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from rest_framework import status
from rest_framework.test import APIClient

from api.models.analysis import Analysis
from api.models.repository import Repository
from api.throttles import AnalyzeRateThrottle

User = get_user_model()

ANALYZE = "api.views.repository_views.AnalyzerService.analyze_repository"


def make_repository(number):
    return Repository.objects.create(
        github_id=1000 + number,
        owner="owner",
        name=f"repo{number}",
        full_name=f"owner/repo{number}",
        description="",
        topics=[],
        html_url=f"https://github.com/owner/repo{number}",
        language="Python",
        license_name="MIT",
        default_branch="main",
        stars=1,
        forks=1,
        watchers=1,
        open_issues=0,
        github_created_at=timezone.now(),
        github_updated_at=timezone.now(),
    )


def make_analysis(repository, user, overall=50):
    return Analysis.objects.create(
        repository=repository,
        user=user,
        project_type="Backend",
        popularity_score=50,
        activity_score=50,
        documentation_score=50,
        maintainability_score=50,
        code_quality_score=50,
        community_score=50,
        overall_score=overall,
        ai_summary="",
        recommendations="",
    )


class PaginationEndpointTests(TestCase):

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

        self.client = APIClient()
        self.user = User.objects.create_user(
            username="pager",
            password="testpassword123",
        )
        self.client.force_authenticate(user=self.user)

        self.repositories = [make_repository(n) for n in range(5)]
        for repository in self.repositories:
            make_analysis(repository, self.user)

        # Several analyses of one repository, for history and detail.
        for score in range(60, 66):
            make_analysis(self.repositories[0], self.user, overall=score)

    def test_repository_list_is_paginated(self):
        response = self.client.get(
            reverse("repository-list"),
            {"limit": 2, "offset": 1},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 5)
        self.assertEqual(response.data["limit"], 2)
        self.assertEqual(response.data["offset"], 1)
        self.assertEqual(len(response.data["repositories"]), 2)

    def test_pages_do_not_overlap(self):
        ids = []

        for offset in (0, 2, 4):
            response = self.client.get(
                reverse("repository-list"),
                {"limit": 2, "offset": offset},
            )
            ids += [item["id"] for item in response.data["repositories"]]

        self.assertEqual(len(ids), 5)
        self.assertEqual(len(set(ids)), 5)

    def test_defaults_return_everything_for_small_collections(self):
        response = self.client.get(reverse("repository-list"))

        self.assertEqual(response.data["limit"], 50)
        self.assertEqual(response.data["offset"], 0)
        self.assertEqual(len(response.data["repositories"]), 5)

    def test_history_is_paginated_newest_first(self):
        url = reverse(
            "repository-history",
            kwargs={"repository_id": self.repositories[0].id},
        )

        response = self.client.get(url, {"limit": 3})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 7)
        self.assertEqual(len(response.data["history"]), 3)
        self.assertEqual(response.data["history"][0]["overall_score"], 65)

    def test_detail_is_paginated(self):
        url = reverse(
            "repository-detail",
            kwargs={"repository_id": self.repositories[0].id},
        )

        response = self.client.get(url, {"limit": 2, "offset": 6})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["analyses_count"], 7)
        self.assertEqual(len(response.data["analyses"]), 1)

    def test_invalid_parameters_return_400(self):
        urls = [
            reverse("repository-list"),
            reverse(
                "repository-history",
                kwargs={"repository_id": self.repositories[0].id},
            ),
            reverse(
                "repository-detail",
                kwargs={"repository_id": self.repositories[0].id},
            ),
        ]

        for url in urls:
            for params in ({"limit": 0}, {"limit": 1000}, {"offset": "x"}):
                with self.subTest(url=url, params=params):
                    response = self.client.get(url, params)

                    self.assertEqual(
                        response.status_code,
                        status.HTTP_400_BAD_REQUEST,
                    )

    def test_other_users_data_is_never_counted(self):
        other = User.objects.create_user(
            username="other",
            password="testpassword123",
        )
        make_analysis(make_repository(99), other)

        response = self.client.get(reverse("repository-list"))

        self.assertEqual(response.data["count"], 5)


class AnalyzeThrottleTests(TestCase):

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

        self.client = APIClient()
        self.user = User.objects.create_user(
            username="analyst",
            password="testpassword123",
        )
        self.client.force_authenticate(user=self.user)

    def test_the_analyze_endpoint_is_throttled(self):
        payload = {"repository_url": "https://github.com/facebook/react"}

        with patch.object(AnalyzeRateThrottle, "rate", "2/hour"):
            with patch(ANALYZE, return_value={"ok": True}):
                statuses = [
                    self.client.post(
                        reverse("repository-analyze"),
                        payload,
                        format="json",
                    ).status_code
                    for _ in range(3)
                ]

        self.assertEqual(statuses[:2], [200, 200])
        self.assertEqual(statuses[2], status.HTTP_429_TOO_MANY_REQUESTS)

    def test_the_default_limit_is_generous_enough_for_normal_use(self):
        self.assertEqual(AnalyzeRateThrottle.rate, "60/hour")

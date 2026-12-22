from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from api.exceptions.github_exceptions import (
    GitHubNotFoundError,
    GitHubRateLimitError,
)
from api.models.analysis_job import AnalysisJob
from api.services.job_service import (
    JobService,
    TooManyActiveJobs,
    error_payload,
)

ANALYZE = "api.services.job_service.AnalyzerService.analyze_repository"
COMPARE = (
    "api.services.job_service.RepositoryComparisonService.analyze_and_compare"
)
REACT = "https://github.com/facebook/react"
VUE = "https://github.com/vuejs/core"

User = get_user_model()


def make_user(name):
    return User.objects.create_user(username=name, password="testpassword123")


class JobEndpointTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = make_user("analyst")
        self.other = make_user("intruder")
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_requires_authentication(self):
        anonymous = APIClient()

        for name in ("job-analyze", "job-compare", "job-list"):
            method = anonymous.get if name == "job-list" else anonymous.post
            self.assertEqual(
                method(reverse(name)).status_code,
                status.HTTP_401_UNAUTHORIZED,
            )

    def test_analyze_creates_a_queued_job(self):
        response = self.client.post(
            reverse("job-analyze"),
            {"repository_url": REACT + "/"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_202_ACCEPTED)
        self.assertEqual(response["Cache-Control"], "no-store")
        body = response.json()
        self.assertEqual(body["status"], "queued")
        self.assertEqual(body["queue_position"], 1)
        self.assertNotIn("result", body)

        job = AnalysisJob.objects.get(pk=body["id"])
        self.assertEqual(job.user, self.user)
        self.assertEqual(job.kind, "analyze")
        # Stored canonical, like the synchronous endpoint.
        self.assertEqual(job.repository_urls, [REACT])

    def test_analyze_rejects_invalid_urls_without_creating_a_job(self):
        for url in (
            "http://github.com/a/b",
            "https://evil.com/a/b",
            "https://user:pw@github.com/a/b",
            "javascript:alert(1)",
            "",
        ):
            response = self.client.post(
                reverse("job-analyze"),
                {"repository_url": url},
                format="json",
            )
            self.assertEqual(
                response.status_code, status.HTTP_400_BAD_REQUEST, url
            )

        self.assertEqual(AnalysisJob.objects.count(), 0)

    def test_compare_creates_a_job_and_validates_the_count(self):
        bad = self.client.post(
            reverse("job-compare"),
            {"repository_urls": [REACT]},
            format="json",
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

        ok = self.client.post(
            reverse("job-compare"),
            {"repository_urls": [REACT, VUE]},
            format="json",
        )
        self.assertEqual(ok.status_code, status.HTTP_202_ACCEPTED)
        job = AnalysisJob.objects.get(pk=ok.json()["id"])
        self.assertEqual(job.kind, "compare")
        self.assertEqual(job.repository_urls, [REACT, VUE])

    def test_active_jobs_are_limited_per_user(self):
        for _ in range(JobService.MAX_ACTIVE_JOBS_PER_USER):
            JobService.create_job(self.user, "analyze", [REACT])

        response = self.client.post(
            reverse("job-analyze"),
            {"repository_url": VUE},
            format="json",
        )

        self.assertEqual(response.status_code, 429)
        self.assertEqual(
            response.json()["error"]["code"], "too_many_active_jobs"
        )

        # Another user is not affected.
        JobService.create_job(self.other, "analyze", [REACT])

    def test_finished_jobs_do_not_count_as_active(self):
        for _ in range(JobService.MAX_ACTIVE_JOBS_PER_USER):
            job = JobService.create_job(self.user, "analyze", [REACT])
            job.status = AnalysisJob.STATUS_SUCCEEDED
            job.save()

        JobService.create_job(self.user, "analyze", [REACT])

    def test_detail_returns_result_only_when_succeeded(self):
        job = JobService.create_job(self.user, "analyze", [REACT])
        url = reverse("job-detail", args=[job.id])

        queued = self.client.get(url).json()
        self.assertEqual(queued["status"], "queued")
        self.assertNotIn("result", queued)
        self.assertNotIn("error", queued)

        job.status = AnalysisJob.STATUS_SUCCEEDED
        job.result = {"scores": {"overall": 80}}
        job.save()

        done = self.client.get(url).json()
        self.assertEqual(done["result"], {"scores": {"overall": 80}})
        self.assertNotIn("queue_position", done)

    def test_detail_shows_the_error_of_a_failed_job(self):
        job = JobService.create_job(self.user, "analyze", [REACT])
        job.status = AnalysisJob.STATUS_FAILED
        job.error = {"code": "github_repository_not_found", "message": "x"}
        job.save()

        body = self.client.get(reverse("job-detail", args=[job.id])).json()

        self.assertEqual(body["error"]["code"], "github_repository_not_found")
        self.assertNotIn("result", body)

    def test_other_users_jobs_are_not_found(self):
        job = JobService.create_job(self.other, "analyze", [REACT])

        response = self.client.get(reverse("job-detail", args=[job.id]))

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_list_only_shows_own_jobs_without_results(self):
        mine = JobService.create_job(self.user, "analyze", [REACT])
        mine.status = AnalysisJob.STATUS_SUCCEEDED
        mine.result = {"big": "payload"}
        mine.save()
        JobService.create_job(self.other, "analyze", [VUE])

        body = self.client.get(reverse("job-list")).json()

        self.assertEqual([j["id"] for j in body["results"]], [str(mine.id)])
        self.assertNotIn("result", body["results"][0])

    def test_queue_position_counts_older_queued_jobs(self):
        first = JobService.create_job(self.other, "analyze", [REACT])
        second = JobService.create_job(self.user, "analyze", [VUE])

        self.assertEqual(JobService.queue_position(first), 1)
        self.assertEqual(JobService.queue_position(second), 2)


class JobWorkerTests(TestCase):
    def setUp(self):
        self.user = make_user("analyst")

    def test_claim_takes_the_oldest_queued_job_once(self):
        first = JobService.create_job(self.user, "analyze", [REACT])
        JobService.create_job(self.user, "analyze", [VUE])

        claimed = JobService.claim_next()

        self.assertEqual(claimed.pk, first.pk)
        self.assertEqual(claimed.status, AnalysisJob.STATUS_RUNNING)
        self.assertIsNotNone(claimed.started_at)
        self.assertNotEqual(JobService.claim_next().pk, first.pk)
        self.assertIsNone(JobService.claim_next())

    def test_successful_analysis_is_stored(self):
        job = JobService.create_job(self.user, "analyze", [REACT])
        job = JobService.claim_next()

        with patch(ANALYZE, return_value={"scores": {"overall": 70}}) as m:
            JobService.run(job)

        m.assert_called_once_with(REACT, user=self.user)
        job.refresh_from_db()
        self.assertEqual(job.status, AnalysisJob.STATUS_SUCCEEDED)
        self.assertEqual(job.result, {"scores": {"overall": 70}})
        self.assertIsNone(job.error)
        self.assertIsNotNone(job.finished_at)

    def test_comparison_runs_the_comparison_service(self):
        JobService.create_job(self.user, "compare", [REACT, VUE])
        job = JobService.claim_next()

        with patch(COMPARE, return_value={"repositories": []}) as m:
            JobService.run(job)

        m.assert_called_once_with([REACT, VUE], user=self.user)
        job.refresh_from_db()
        self.assertEqual(job.status, AnalysisJob.STATUS_SUCCEEDED)

    def test_non_json_values_in_the_result_are_converted(self):
        from decimal import Decimal

        JobService.create_job(self.user, "analyze", [REACT])
        job = JobService.claim_next()

        with patch(
            ANALYZE,
            return_value={"when": timezone.now(), "n": Decimal("1.5")},
        ):
            JobService.run(job)

        job.refresh_from_db()
        self.assertEqual(job.status, AnalysisJob.STATUS_SUCCEEDED)

    def test_github_errors_become_safe_error_payloads(self):
        JobService.create_job(self.user, "analyze", [REACT])
        job = JobService.claim_next()
        error = GitHubNotFoundError("secret internal detail")
        error.repository_url = REACT

        with patch(ANALYZE, side_effect=error):
            JobService.run(job)

        job.refresh_from_db()
        self.assertEqual(job.status, AnalysisJob.STATUS_FAILED)
        self.assertEqual(job.error["code"], "github_repository_not_found")
        self.assertEqual(job.error["status"], 404)
        self.assertEqual(job.error["repository_url"], REACT)
        self.assertNotIn("secret", str(job.error))

    def test_unexpected_errors_do_not_leak_details_or_stop_the_worker(self):
        JobService.create_job(self.user, "analyze", [REACT])
        job = JobService.claim_next()

        with patch(ANALYZE, side_effect=RuntimeError("token=abc123")):
            JobService.run(job)

        job.refresh_from_db()
        self.assertEqual(job.status, AnalysisJob.STATUS_FAILED)
        self.assertEqual(job.error["code"], "analysis_failed")
        self.assertNotIn("abc123", str(job.error))

    def test_rate_limit_keeps_the_retry_delay(self):
        payload = error_payload(GitHubRateLimitError("x", retry_after=45))

        self.assertEqual(payload["code"], "github_rate_limit_exceeded")
        self.assertEqual(payload["retry_after_seconds"], 45)

    def test_stale_running_jobs_are_failed(self):
        JobService.create_job(self.user, "analyze", [REACT])
        job = JobService.claim_next()
        AnalysisJob.objects.filter(pk=job.pk).update(
            started_at=timezone.now() - timedelta(hours=1)
        )

        self.assertEqual(JobService.fail_stale_jobs(), 1)

        job.refresh_from_db()
        self.assertEqual(job.status, AnalysisJob.STATUS_FAILED)
        self.assertEqual(job.error["code"], "job_timeout")

    def test_recent_running_jobs_are_not_touched(self):
        JobService.create_job(self.user, "analyze", [REACT])
        JobService.claim_next()

        self.assertEqual(JobService.fail_stale_jobs(), 0)

    def test_only_old_finished_jobs_are_purged(self):
        old = JobService.create_job(self.user, "analyze", [REACT])
        old.status = AnalysisJob.STATUS_SUCCEEDED
        old.finished_at = timezone.now() - timedelta(days=30)
        old.save()
        recent = JobService.create_job(self.user, "analyze", [VUE])
        recent.status = AnalysisJob.STATUS_FAILED
        recent.finished_at = timezone.now()
        recent.save()
        queued = JobService.create_job(self.user, "analyze", [REACT])

        self.assertEqual(JobService.purge_old_jobs(), 1)

        self.assertFalse(AnalysisJob.objects.filter(pk=old.pk).exists())
        self.assertTrue(AnalysisJob.objects.filter(pk=recent.pk).exists())
        self.assertTrue(AnalysisJob.objects.filter(pk=queued.pk).exists())

    def test_run_worker_once_processes_the_queue(self):
        JobService.create_job(self.user, "analyze", [REACT])

        with patch(ANALYZE, return_value={"ok": True}):
            call_command("run_worker", "--once", stdout=_Null())

        job = AnalysisJob.objects.get()
        self.assertEqual(job.status, AnalysisJob.STATUS_SUCCEEDED)

    def test_limit_error_is_raised_by_the_service(self):
        for _ in range(JobService.MAX_ACTIVE_JOBS_PER_USER):
            JobService.create_job(self.user, "analyze", [REACT])

        with self.assertRaises(TooManyActiveJobs):
            JobService.create_job(self.user, "analyze", [REACT])


class _Null:
    def write(self, *_):
        pass

    def flush(self):
        pass

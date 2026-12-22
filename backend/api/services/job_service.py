import json
import logging
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework.renderers import JSONRenderer

from api.exceptions.api_exception_handler import (
    GITHUB_ERROR_RESPONSES,
    SAFE_REPOSITORY_URL,
    _retry_after,
)
from api.exceptions.github_exceptions import (
    GitHubNotFoundError,
    GitHubRateLimitError,
    GitHubServiceError,
    InvalidRepositoryURLError,
)
from api.models.analysis_job import AnalysisJob
from api.services.analyzer_service import AnalyzerService
from api.services.repository_comparison_service import (
    RepositoryComparisonService,
)

logger = logging.getLogger(__name__)


class TooManyActiveJobs(Exception):
    """The user already has the maximum number of queued/running jobs."""


def error_payload(exc):
    """
    Safe description of a failed job, in the same shape the synchronous
    endpoints return, plus the HTTP status they would have used.

    The text of the original exception is never included: it is for logs.
    """
    if isinstance(exc, InvalidRepositoryURLError):
        return {
            "code": "invalid_repository_url",
            "message": (
                "The URL must be an HTTPS GitHub repository URL "
                "such as https://github.com/owner/repository."
            ),
            "status": 400,
        }

    if isinstance(exc, GitHubServiceError):
        http_status, code, message = 502, "github_service_error", (
            "An error occurred while communicating with GitHub."
        )

        for exception_type, data in GITHUB_ERROR_RESPONSES.items():
            if isinstance(exc, exception_type):
                http_status, code, message = data
                break

        payload = {"code": code, "message": message, "status": int(http_status)}

        if isinstance(exc, GitHubNotFoundError):
            url = getattr(exc, "repository_url", None)

            if isinstance(url, str) and SAFE_REPOSITORY_URL.fullmatch(url):
                payload["repository_url"] = url

        if isinstance(exc, GitHubRateLimitError):
            retry_after = _retry_after(exc)

            if retry_after is not None:
                payload["retry_after_seconds"] = retry_after

        return payload

    return {
        "code": "analysis_failed",
        "message": "The analysis could not be completed. Please try again.",
        "status": 500,
    }


def to_json_safe(value):
    """Round-trips through DRF's encoder so the JSONField can store it."""
    return json.loads(JSONRenderer().render(value))


class JobService:
    MAX_ACTIVE_JOBS_PER_USER = 3
    STALE_AFTER = timedelta(minutes=15)
    RETENTION = timedelta(days=7)

    @classmethod
    def create_job(cls, user, kind, repository_urls):
        """Creates a queued job, enforcing the per-user active limit."""
        User = get_user_model()

        with transaction.atomic():
            # Locking the user row makes "count, then create" safe when
            # two requests arrive at the same time.
            User.objects.select_for_update().get(pk=user.pk)

            active = AnalysisJob.objects.filter(
                user=user,
                status__in=AnalysisJob.ACTIVE_STATUSES,
            ).count()

            if active >= cls.MAX_ACTIVE_JOBS_PER_USER:
                raise TooManyActiveJobs()

            return AnalysisJob.objects.create(
                user=user,
                kind=kind,
                repository_urls=list(repository_urls),
            )

    @staticmethod
    def queue_position(job):
        """1 = next to run. None when the job is not queued."""
        if job.status != AnalysisJob.STATUS_QUEUED:
            return None

        ahead = AnalysisJob.objects.filter(
            status=AnalysisJob.STATUS_QUEUED,
            created_at__lt=job.created_at,
        ).count()

        return ahead + 1

    @staticmethod
    def claim_next():
        """Atomically takes the oldest queued job (safe with many workers)."""
        with transaction.atomic():
            job = (
                AnalysisJob.objects.select_for_update(
                    skip_locked=True,
                    of=("self",),
                )
                .select_related("user")
                .filter(status=AnalysisJob.STATUS_QUEUED)
                .order_by("created_at")
                .first()
            )

            if job is None:
                return None

            job.status = AnalysisJob.STATUS_RUNNING
            job.started_at = timezone.now()
            job.save(update_fields=["status", "started_at"])

            return job

    @classmethod
    def run(cls, job):
        """Runs a claimed job and stores its result or a safe error."""
        try:
            if job.kind == AnalysisJob.KIND_COMPARE:
                result = RepositoryComparisonService.analyze_and_compare(
                    job.repository_urls,
                    user=job.user,
                )
            else:
                result = AnalyzerService.analyze_repository(
                    job.repository_urls[0],
                    user=job.user,
                )

            job.result = to_json_safe(result)
            job.error = None
            job.status = AnalysisJob.STATUS_SUCCEEDED
        except Exception as exc:  # noqa: BLE001 - the worker must survive
            if isinstance(exc, (GitHubServiceError, InvalidRepositoryURLError)):
                logger.warning("Job %s failed: %s", job.id, type(exc).__name__)
            else:
                logger.exception("Job %s crashed.", job.id)

            job.result = None
            job.error = error_payload(exc)
            job.status = AnalysisJob.STATUS_FAILED

        job.finished_at = timezone.now()
        job.save(update_fields=["status", "result", "error", "finished_at"])

        return job

    @classmethod
    def fail_stale_jobs(cls):
        """Marks jobs stuck in "running" (worker crashed) as failed."""
        limit = timezone.now() - cls.STALE_AFTER

        return AnalysisJob.objects.filter(
            status=AnalysisJob.STATUS_RUNNING,
            started_at__lt=limit,
        ).update(
            status=AnalysisJob.STATUS_FAILED,
            finished_at=timezone.now(),
            error={
                "code": "job_timeout",
                "message": (
                    "The analysis took too long and was stopped. "
                    "Please try again."
                ),
                "status": 504,
            },
        )

    @classmethod
    def purge_old_jobs(cls):
        """Deletes finished jobs older than the retention period."""
        limit = timezone.now() - cls.RETENTION

        deleted, _ = AnalysisJob.objects.filter(
            status__in=(
                AnalysisJob.STATUS_SUCCEEDED,
                AnalysisJob.STATUS_FAILED,
            ),
            finished_at__lt=limit,
        ).delete()

        return deleted

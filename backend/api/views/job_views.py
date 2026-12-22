from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from api.models.analysis_job import AnalysisJob
from api.serializers.analyzer_serializer import RepositoryAnalyzerSerializer
from api.serializers.comparison_serializer import (
    RepositoryComparisonSerializer,
)
from api.services.job_service import JobService, TooManyActiveJobs
from api.throttles import (
    AnalyzeRateThrottle,
    CompareRateThrottle,
    JobReadThrottle,
)

RECENT_JOBS_LIMIT = 10


def serialize_job(job, include_result=False):
    """Public representation of a job. Never includes other users' data."""
    data = {
        "id": str(job.id),
        "kind": job.kind,
        "status": job.status,
        "repository_urls": job.repository_urls,
        "created_at": job.created_at,
        "started_at": job.started_at,
        "finished_at": job.finished_at,
    }

    if job.status == AnalysisJob.STATUS_QUEUED:
        data["queue_position"] = JobService.queue_position(job)

    if job.status == AnalysisJob.STATUS_FAILED:
        data["error"] = job.error

    if include_result and job.status == AnalysisJob.STATUS_SUCCEEDED:
        data["result"] = job.result

    return data


def no_store(response):
    # Job state changes: it must never be served from a cache.
    response["Cache-Control"] = "no-store"
    return response


class _BaseCreateView(APIView):
    permission_classes = [IsAuthenticated]
    kind = None

    def validated_urls(self, request):
        raise NotImplementedError

    def post(self, request):
        urls = self.validated_urls(request)

        try:
            job = JobService.create_job(request.user, self.kind, urls)
        except TooManyActiveJobs:
            return Response(
                {
                    "error": {
                        "code": "too_many_active_jobs",
                        "message": (
                            "You already have analyses in progress. "
                            "Wait for them to finish before starting more."
                        ),
                    }
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        return no_store(
            Response(serialize_job(job), status=status.HTTP_202_ACCEPTED)
        )


class AnalyzeJobCreateView(_BaseCreateView):
    """Queues the analysis of one repository."""

    throttle_classes = [AnalyzeRateThrottle]
    kind = AnalysisJob.KIND_ANALYZE

    def validated_urls(self, request):
        serializer = RepositoryAnalyzerSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        return [serializer.validated_data["repository_url"]]


class CompareJobCreateView(_BaseCreateView):
    """Queues the comparison of 2 to 4 repositories."""

    throttle_classes = [CompareRateThrottle]
    kind = AnalysisJob.KIND_COMPARE

    def validated_urls(self, request):
        serializer = RepositoryComparisonSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        return serializer.validated_data["repository_urls"]


class JobDetailView(APIView):
    """Status (and result or error) of one of the user's own jobs."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [JobReadThrottle]

    def get(self, request, job_id):
        # Filtering by user: someone else's job is a plain 404.
        job = get_object_or_404(AnalysisJob, pk=job_id, user=request.user)

        return no_store(
            Response(serialize_job(job, include_result=True))
        )


class JobListView(APIView):
    """The user's most recent jobs (without results)."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [JobReadThrottle]

    def get(self, request):
        jobs = AnalysisJob.objects.filter(user=request.user)[
            :RECENT_JOBS_LIMIT
        ]

        return no_store(
            Response({"results": [serialize_job(job) for job in jobs]})
        )

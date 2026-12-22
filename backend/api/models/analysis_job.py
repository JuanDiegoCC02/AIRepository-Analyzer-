import uuid

from django.conf import settings
from django.db import models


class AnalysisJob(models.Model):
    """
    A repository analysis or comparison that runs in the background.

    The HTTP request only creates the job (status "queued"); a separate
    worker process (``python manage.py run_worker``) runs it and stores the
    result, so a slow analysis never depends on one open connection.
    """

    KIND_ANALYZE = "analyze"
    KIND_COMPARE = "compare"
    KIND_CHOICES = [
        (KIND_ANALYZE, "Analyze"),
        (KIND_COMPARE, "Compare"),
    ]

    STATUS_QUEUED = "queued"
    STATUS_RUNNING = "running"
    STATUS_SUCCEEDED = "succeeded"
    STATUS_FAILED = "failed"
    STATUS_CHOICES = [
        (STATUS_QUEUED, "Queued"),
        (STATUS_RUNNING, "Running"),
        (STATUS_SUCCEEDED, "Succeeded"),
        (STATUS_FAILED, "Failed"),
    ]
    ACTIVE_STATUSES = (STATUS_QUEUED, STATUS_RUNNING)

    # Random ids: a job URL cannot be guessed by counting.
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="analysis_jobs",
    )
    kind = models.CharField(max_length=10, choices=KIND_CHOICES)
    repository_urls = models.JSONField(default=list)
    status = models.CharField(
        max_length=10,
        choices=STATUS_CHOICES,
        default=STATUS_QUEUED,
        db_index=True,
    )
    # Same JSON the synchronous endpoints return.
    result = models.JSONField(null=True, blank=True)
    # {"code", "message", "status", ["repository_url"], ["retry_after_seconds"]}
    error = models.JSONField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        app_label = "api"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"]),
            models.Index(fields=["status", "created_at"]),
        ]

    def __str__(self):
        return f"{self.kind} job {self.id} ({self.status})"

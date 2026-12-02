from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from django.shortcuts import get_object_or_404

from api.models.repository import Repository
from api.models.analysis import Analysis

from api.services.analyzer_service import AnalyzerService
from api.throttles import AnalyzeRateThrottle
from api.utils.pagination import paginate

from api.serializers.analyzer_serializer import (RepositoryAnalyzerSerializer,)
from api.serializers.repository_serializer import (RepositorySerializer,)
from api.serializers.analysis_serializer import (AnalysisSerializer,)


class RepositoryAnalyzerView(APIView):
    """Analyzes a GitHub repository for the authenticated user."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [AnalyzeRateThrottle]

    def post(self, request):
        serializer = RepositoryAnalyzerSerializer(
            data=request.data
        )
        serializer.is_valid(raise_exception=True)

        repository_url = serializer.validated_data[
            "repository_url"
        ]

        # Errors (invalid URL, GitHub failures) are turned into safe
        # responses by api.exceptions.api_exception_handler.
        result = AnalyzerService.analyze_repository(
            repository_url,
            user=request.user,
        )

        return Response(
            result,
            status=status.HTTP_200_OK,
        )


class RepositoryListView(APIView):
    """Returns repositories analyzed by the authenticated user."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        repositories = (
            Repository.objects.filter(
                analysis__user=request.user
            )
            .distinct()
            .order_by("-updated_at", "-id")
        )

        items, total, limit, offset = paginate(repositories, request)

        serializer = RepositorySerializer(
            items,
            many=True,
        )

        return Response(
            {
                "count": total,
                "limit": limit,
                "offset": offset,
                "repositories": serializer.data,
            },
            status=status.HTTP_200_OK,
        )


class RepositoryDetailView(APIView):
    """Returns repository metadata and the current user's analyses."""

    permission_classes = [IsAuthenticated]

    def get(self, request, repository_id):
        repository = get_object_or_404(
            Repository.objects.filter(
                analysis__user=request.user
            ).distinct(),
            id=repository_id,
        )

        analyses = Analysis.objects.filter(
            repository=repository,
            user=request.user,
        ).order_by("-created_at", "-id")

        items, total, limit, offset = paginate(analyses, request)

        repository_serializer = RepositorySerializer(
            repository,
        )

        analysis_serializer = AnalysisSerializer(
            items,
            many=True,
        )

        return Response(
            {
                "repository": repository_serializer.data,
                "analyses_count": total,
                "limit": limit,
                "offset": offset,
                "analyses": analysis_serializer.data,
            },
            status=status.HTTP_200_OK,
        )


class RepositoryHistoryView(APIView):
    """Returns only the authenticated user's analysis history."""

    permission_classes = [IsAuthenticated]

    def get(self, request, repository_id):
        repository = get_object_or_404(
            Repository.objects.filter(
                analysis__user=request.user
            ).distinct(),
            id=repository_id,
        )

        analyses = Analysis.objects.filter(
            repository=repository,
            user=request.user,
        ).order_by("-created_at", "-id")

        items, total, limit, offset = paginate(analyses, request)

        serializer = AnalysisSerializer(
            items,
            many=True,
        )

        return Response(
            {
                "repository": repository.full_name,
                "repository_id": repository.id,
                "count": total,
                "limit": limit,
                "offset": offset,
                "history": serializer.data,
            },
            status=status.HTTP_200_OK,
        )

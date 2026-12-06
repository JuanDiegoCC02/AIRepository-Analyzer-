from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from api.models.analysis import Analysis
from api.models.repository import Repository
from api.serializers.analysis_serializer import AnalysisSerializer
from api.services.analysis_evaluation_service import AnalysisEvaluationService
from api.services.analysis_history_service import AnalysisHistoryService
from api.services.analysis_persistence_service import AnalysisPersistenceService

User = get_user_model()

SCORES = {
    "popularity_score": 50,
    "activity_score": 50,
    "documentation_score": 50,
    "maintainability_score": 50,
    "code_quality_score": 50,
    "community_score": 50,
    "overall_score": 50,
}


class PartialAnalysesTests(TestCase):

    def setUp(self):
        now = timezone.now()

        self.repository = Repository.objects.create(
            github_id=555,
            owner="owner",
            name="repo",
            full_name="owner/repo",
            html_url="https://github.com/owner/repo",
            github_created_at=now,
            github_updated_at=now,
        )
        self.user = User.objects.create_user(
            username="partial",
            password="test-password-123",
        )

    def create(self, score, is_partial):
        return Analysis.objects.create(
            repository=self.repository,
            user=self.user,
            project_type="Backend",
            popularity_score=score,
            activity_score=score,
            documentation_score=score,
            maintainability_score=score,
            code_quality_score=score,
            community_score=score,
            overall_score=score,
            score_version=Analysis.CURRENT_SCORE_VERSION,
            is_partial=is_partial,
        )

    def test_the_current_score_version_is_6(self):
        self.assertEqual(Analysis.CURRENT_SCORE_VERSION, 6)

    def test_analyses_are_complete_by_default(self):
        analysis = Analysis.objects.create(
            repository=self.repository,
            project_type="Backend",
        )

        self.assertFalse(analysis.is_partial)

    def test_persistence_saves_the_flag(self):
        for flag in (True, False):
            with self.subTest(flag=flag):
                analysis = AnalysisPersistenceService.save_analysis(
                    repository=self.repository,
                    category="Backend",
                    scores=SCORES,
                    summary="",
                    recommendations=[],
                    user=self.user,
                    is_partial=flag,
                )

                self.assertIs(analysis.is_partial, flag)

    def test_persistence_defaults_to_complete(self):
        analysis = AnalysisPersistenceService.save_analysis(
            repository=self.repository,
            category="Backend",
            scores=SCORES,
            summary="",
            recommendations=[],
        )

        self.assertFalse(analysis.is_partial)

    def test_the_serializer_exposes_the_flag(self):
        data = AnalysisSerializer(self.create(60, True)).data

        self.assertIs(data["is_partial"], True)

    def test_history_can_filter_by_completeness(self):
        complete = self.create(60, False)
        partial = self.create(70, True)
        newest_complete = self.create(80, False)

        previous = AnalysisHistoryService.get_previous(
            self.repository,
            user=self.user,
            is_partial=False,
        )
        previous_partial = AnalysisHistoryService.get_previous(
            self.repository,
            user=self.user,
            is_partial=True,
        )

        self.assertEqual(previous, complete)
        # Only one partial analysis exists: nothing to compare with.
        self.assertIsNone(previous_partial)
        self.assertNotEqual(previous, partial)
        self.assertNotEqual(previous, newest_complete)

    def test_history_without_the_filter_keeps_working(self):
        first = self.create(60, False)
        self.create(70, True)

        previous = AnalysisHistoryService.get_previous(
            self.repository,
            user=self.user,
        )

        self.assertEqual(previous.overall_score, 60)
        self.assertEqual(previous, first)

    def test_a_partial_analysis_is_not_compared_with_a_complete_one(self):
        self.create(90, False)
        current = self.create(40, True)

        evaluation = AnalysisEvaluationService.generate(
            self.repository,
            current,
        )

        # A drop from 90 to 40 would look like a collapse, but the second
        # analysis only lacked data.
        self.assertFalse(evaluation["available"])

    def test_partial_analyses_are_compared_with_each_other(self):
        self.create(40, True)
        current = self.create(60, True)

        evaluation = AnalysisEvaluationService.generate(
            self.repository,
            current,
        )

        self.assertTrue(evaluation["available"])
        self.assertEqual(evaluation["overall_difference"], 20)

    def test_complete_analyses_are_still_compared_with_each_other(self):
        self.create(50, False)
        self.create(99, True)
        current = self.create(70, False)

        evaluation = AnalysisEvaluationService.generate(
            self.repository,
            current,
        )

        self.assertTrue(evaluation["available"])
        self.assertEqual(evaluation["overall_difference"], 20)

from django.test import SimpleTestCase

from api.services.recommendation_service import RecommendationService
from api.services.repository_health_service import RepositoryHealthService
from api.utils.score_bands import ScoreBands

DIMENSION_METHODS = (
    "popularity",
    "activity",
    "documentation",
    "maintainability",
    "code_quality",
    "community",
    "overall",
)


class ScoreBandsTests(SimpleTestCase):

    def test_health_and_recommendations_share_the_same_cut_off_points(self):
        self.assertEqual(
            RepositoryHealthService.STRENGTH_SCORE,
            ScoreBands.STRENGTH,
        )
        self.assertEqual(
            RepositoryHealthService.WEAKNESS_SCORE,
            ScoreBands.WEAKNESS,
        )
        self.assertEqual(RecommendationService.GOOD_SCORE, ScoreBands.STRENGTH)
        self.assertEqual(
            RecommendationService.MODERATE_SCORE,
            ScoreBands.WEAKNESS,
        )
        self.assertEqual(RecommendationService.LOW_SCORE, ScoreBands.CRITICAL)

    def test_the_bands_are_ordered(self):
        self.assertLess(ScoreBands.CRITICAL, ScoreBands.WEAKNESS)
        self.assertLess(ScoreBands.WEAKNESS, ScoreBands.STRENGTH)

    def test_a_strength_never_gets_a_recommendation(self):
        for name in DIMENSION_METHODS:
            with self.subTest(dimension=name):
                method = getattr(RecommendationService, name)

                self.assertIsNone(method(ScoreBands.STRENGTH))
                self.assertIsNone(method(100))

    def test_a_weakness_always_gets_a_recommendation(self):
        for name in DIMENSION_METHODS:
            with self.subTest(dimension=name):
                method = getattr(RecommendationService, name)

                self.assertTrue(method(ScoreBands.WEAKNESS - 1))
                self.assertTrue(method(ScoreBands.CRITICAL - 1))
                self.assertTrue(method(0))

    def test_serious_problems_get_stronger_advice_than_weaknesses(self):
        for name in DIMENSION_METHODS:
            with self.subTest(dimension=name):
                method = getattr(RecommendationService, name)

                self.assertNotEqual(
                    method(ScoreBands.CRITICAL - 1),
                    method(ScoreBands.WEAKNESS - 1),
                )

    def test_health_and_recommendations_agree_on_every_score(self):
        for score in range(0, 101):
            scores = {
                "documentation_score": score,
                "activity_score": score,
                "community_score": score,
                "code_quality_score": score,
                "overall_score": score,
            }
            health = RepositoryHealthService.generate(scores)

            if score >= ScoreBands.STRENGTH:
                self.assertEqual(health["weaknesses"], [], score)
                self.assertIsNone(RecommendationService.community(score))

            if score < ScoreBands.WEAKNESS:
                self.assertEqual(health["strengths"], [], score)
                self.assertTrue(RecommendationService.community(score))


class GenerateTests(SimpleTestCase):

    def test_good_scores_need_no_improvements(self):
        scores = {
            key: 90
            for key in (
                "popularity_score",
                "activity_score",
                "documentation_score",
                "maintainability_score",
                "code_quality_score",
                "community_score",
                "overall_score",
            )
        }

        result = RecommendationService.generate(scores)

        self.assertEqual(len(result), 1)
        self.assertIn("No major improvements", result[0])

    def test_invalid_input_is_handled(self):
        result = RecommendationService.generate(None)

        self.assertTrue(result)
        self.assertLessEqual(
            len(result),
            RecommendationService.MAX_RECOMMENDATIONS,
        )

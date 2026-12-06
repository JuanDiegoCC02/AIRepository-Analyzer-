from django.test import SimpleTestCase

from api.services.community_service import CommunityService


def activity(**changes):
    data = {
        "available": True,
        "sample_size": 50,
        "known_authors": 50,
        "external_share": 0.6,
        "closed_share": 0.8,
        "closed_count": 30,
        "median_days_to_close": 2,
        "average_comments": 3.5,
    }
    data.update(changes)
    return data


class CommunityServiceTests(SimpleTestCase):

    def test_a_very_active_community_scores_100(self):
        self.assertEqual(CommunityService.calculate({}, activity()), 100)

    def test_stars_forks_and_subscribers_are_ignored(self):
        small = {"stargazers_count": 1, "forks_count": 0}
        huge = {
            "stargazers_count": 10**7,
            "forks_count": 10**6,
            "subscribers_count": 10**6,
            "watchers_count": 10**6,
        }

        self.assertEqual(
            CommunityService.calculate(small, activity()),
            CommunityService.calculate(huge, activity()),
        )

    def test_without_activity_data_the_score_is_neutral(self):
        for data in (
            None,
            "text",
            {},
            {"available": False},
            activity(sample_size=4),
            activity(sample_size=None),
        ):
            with self.subTest(data=data):
                self.assertEqual(
                    CommunityService.calculate({}, data),
                    CommunityService.NEUTRAL_SCORE,
                )

    def test_external_participation_bands(self):
        cases = [(0.6, 35), (0.5, 35), (0.3, 28), (0.15, 20),
                 (0.05, 10), (0.0, 4)]

        for share, expected in cases:
            with self.subTest(share=share):
                signals = CommunityService.breakdown(
                    {}, activity(external_share=share)
                )

                self.assertEqual(
                    signals["external_participation"]["points"],
                    expected,
                )

    def test_closure_bands(self):
        cases = [(0.9, 25), (0.7, 25), (0.5, 19), (0.3, 12), (0.1, 5)]

        for share, expected in cases:
            with self.subTest(share=share):
                signals = CommunityService.breakdown(
                    {}, activity(closed_share=share)
                )

                self.assertEqual(signals["closure_rate"]["points"], expected)

    def test_response_time_bands(self):
        cases = [(0.5, 20), (3, 20), (10, 15), (14, 15), (30, 9),
                 (60, 9), (200, 3)]

        for days, expected in cases:
            with self.subTest(days=days):
                signals = CommunityService.breakdown(
                    {}, activity(median_days_to_close=days)
                )

                self.assertEqual(signals["response_time"]["points"], expected)

    def test_discussion_bands(self):
        cases = [(5, 20), (3, 20), (2, 15), (1.5, 15), (1, 9), (0.5, 9),
                 (0.1, 3)]

        for average, expected in cases:
            with self.subTest(average=average):
                signals = CommunityService.breakdown(
                    {}, activity(average_comments=average)
                )

                self.assertEqual(signals["discussion"]["points"], expected)

    def test_signals_without_data_are_left_out_and_the_rest_rescaled(self):
        # No median and no comments: only external (35) and closure (25)
        # can be checked. Both are at their maximum -> 100.
        data = activity(median_days_to_close=None, average_comments=None)
        signals = CommunityService.breakdown({}, data)

        self.assertIsNone(signals["response_time"]["points"])
        self.assertIsNone(signals["discussion"]["points"])
        self.assertEqual(CommunityService.calculate({}, data), 100)

    def test_too_few_known_authors_do_not_count(self):
        signals = CommunityService.breakdown(
            {}, activity(known_authors=4)
        )

        self.assertIsNone(signals["external_participation"]["points"])

    def test_a_weak_community_scores_low(self):
        data = activity(
            external_share=0.0,
            closed_share=0.1,
            median_days_to_close=300,
            average_comments=0.0,
        )

        # (4 + 5 + 3 + 3) / 100
        self.assertEqual(CommunityService.calculate({}, data), 15)

    def test_archived_repositories_score_zero(self):
        self.assertEqual(
            CommunityService.calculate({"archived": True}, activity()),
            0,
        )

        signals = CommunityService.breakdown({"archived": True}, activity())

        for signal in signals.values():
            self.assertEqual(signal["points"], 0)

    def test_invalid_values_are_treated_as_missing(self):
        data = activity(
            external_share="lots",
            closed_share=True,
            median_days_to_close=float("nan"),
            average_comments=-1,
        )
        signals = CommunityService.breakdown({}, data)

        for signal in signals.values():
            self.assertIsNone(signal["points"])

        self.assertEqual(
            CommunityService.calculate({}, data),
            CommunityService.NEUTRAL_SCORE,
        )

    def test_shares_above_one_are_invalid(self):
        signals = CommunityService.breakdown(
            {}, activity(external_share=1.5, closed_share=2)
        )

        self.assertIsNone(signals["external_participation"]["points"])
        self.assertIsNone(signals["closure_rate"]["points"])

    def test_invalid_repository_returns_zero(self):
        self.assertEqual(CommunityService.calculate(None), 0)
        self.assertEqual(CommunityService.calculate("text"), 0)

    def test_the_score_is_always_an_integer_between_0_and_100(self):
        score = CommunityService.calculate({}, activity(external_share=0.2))

        self.assertIsInstance(score, int)
        self.assertTrue(0 <= score <= 100)

    def test_evidence_only_contains_numbers_we_computed(self):
        signals = CommunityService.breakdown({}, activity())

        for signal in signals.values():
            self.assertEqual(len(signal["evidence"]), 1)
            self.assertIsInstance(signal["evidence"][0], str)

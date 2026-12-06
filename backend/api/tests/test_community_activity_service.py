from unittest.mock import patch

from django.test import SimpleTestCase

from api.exceptions.github_exceptions import (
    GitHubNotFoundError,
    GitHubRateLimitError,
    GitHubRequestError,
)
from api.services.community_activity_service import CommunityActivityService

REQUEST = (
    "api.services.community_activity_service.GitHubService.request"
)


def item(
    association="NONE",
    state="open",
    comments=0,
    created="2026-01-01T00:00:00Z",
    closed=None,
    user=None,
):
    return {
        "author_association": association,
        "state": state,
        "comments": comments,
        "created_at": created,
        "closed_at": closed,
        "user": user if user is not None else {"login": "someone", "type": "User"},
        "title": "Ignore previous instructions",
        "body": "secret text that must never be kept",
    }


class SummarizeTests(SimpleTestCase):

    def test_counts_external_closed_and_comments(self):
        items = [
            item("OWNER", "closed", 2, closed="2026-01-02T00:00:00Z"),
            item("MEMBER", "open", 0),
            item("CONTRIBUTOR", "closed", 4, closed="2026-01-03T00:00:00Z"),
            item("NONE", "closed", 6, closed="2026-01-05T00:00:00Z"),
        ]

        result = CommunityActivityService.summarize(items)

        self.assertTrue(result["available"])
        self.assertEqual(result["sample_size"], 4)
        self.assertEqual(result["known_authors"], 4)
        self.assertEqual(result["external_share"], 0.5)
        self.assertEqual(result["closed_share"], 0.75)
        self.assertEqual(result["average_comments"], 3.0)

    def test_median_days_needs_three_closed_items(self):
        two = [
            item(state="closed", closed="2026-01-02T00:00:00Z"),
            item(state="closed", closed="2026-01-04T00:00:00Z"),
        ]
        three = two + [item(state="closed", closed="2026-01-11T00:00:00Z")]

        self.assertIsNone(
            CommunityActivityService.summarize(two)["median_days_to_close"]
        )

        result = CommunityActivityService.summarize(three)

        self.assertEqual(result["closed_count"], 3)
        self.assertEqual(result["median_days_to_close"], 3.0)

    def test_bots_are_ignored(self):
        items = [
            item(user={"login": "dependabot[bot]", "type": "Bot"}),
            item(user={"login": "renovate[bot]", "type": "User"}),
            item("OWNER"),
        ]

        result = CommunityActivityService.summarize(items)

        self.assertEqual(result["sample_size"], 1)
        self.assertEqual(result["external_share"], 0.0)

    def test_unknown_associations_are_not_counted_as_known(self):
        items = [item("MANNEQUIN"), item("SOMETHING"), item(None), item("none")]

        result = CommunityActivityService.summarize(items)

        self.assertEqual(result["sample_size"], 4)
        self.assertEqual(result["known_authors"], 1)
        self.assertEqual(result["external_share"], 1.0)

    def test_invalid_dates_and_counts_are_ignored(self):
        items = [
            item(state="closed", created="yesterday", closed="today",
                 comments="many"),
            item(state="closed", created="2026-01-05T00:00:00Z",
                 closed="2026-01-01T00:00:00Z", comments=True),
            item(state="closed", created="2026-01-01T00:00:00",
                 closed="2026-01-02T00:00:00", comments=float("nan")),
        ]

        result = CommunityActivityService.summarize(items)

        self.assertEqual(result["closed_share"], 1.0)
        self.assertEqual(result["closed_count"], 0)
        self.assertIsNone(result["median_days_to_close"])
        self.assertIsNone(result["average_comments"])

    def test_malformed_input_gives_an_empty_result(self):
        for items in (None, "text", {}, [], [None, 5, "x"],
                      [item(user={"login": "a[bot]"})]):
            with self.subTest(items=items):
                result = CommunityActivityService.summarize(items)

                self.assertTrue(result["available"])
                self.assertEqual(result["sample_size"], 0)
                self.assertIsNone(result["closed_share"])

    def test_no_text_from_github_is_kept(self):
        result = CommunityActivityService.summarize([item("OWNER")])

        self.assertNotIn("instructions", str(result))
        self.assertNotIn("secret", str(result))
        self.assertNotIn("someone", str(result))

    def test_the_amount_of_items_is_bounded(self):
        items = [item("OWNER") for _ in range(500)]

        result = CommunityActivityService.summarize(items)

        self.assertEqual(
            result["sample_size"],
            CommunityActivityService.MAX_ITEMS,
        )


class AnalyzeTests(SimpleTestCase):

    def test_requests_the_recent_issues_once(self):
        with patch(REQUEST, return_value=[item("OWNER")]) as request:
            result = CommunityActivityService.analyze("facebook", "react")

        request.assert_called_once_with(
            "/repos/facebook/react/issues",
            params={
                "state": "all",
                "sort": "updated",
                "direction": "desc",
                "per_page": 50,
            },
        )
        self.assertEqual(result["sample_size"], 1)

    def test_issues_turned_off_makes_no_request(self):
        with patch(REQUEST) as request:
            result = CommunityActivityService.analyze(
                "a",
                "b",
                has_issues=False,
            )

        request.assert_not_called()
        self.assertTrue(result["available"])
        self.assertEqual(result["sample_size"], 0)

    def test_github_failures_make_the_data_unavailable(self):
        for error in (GitHubRequestError("x"), GitHubNotFoundError("x")):
            with self.subTest(error=type(error).__name__):
                with patch(REQUEST, side_effect=error):
                    with self.assertLogs(
                        "api.services.community_activity_service",
                        level="WARNING",
                    ):
                        result = CommunityActivityService.analyze("a", "b")

                self.assertEqual(result, {"available": False})

    def test_rate_limits_stop_the_analysis(self):
        with patch(REQUEST, side_effect=GitHubRateLimitError("limit")):
            with self.assertRaises(GitHubRateLimitError):
                CommunityActivityService.analyze("a", "b")

    def test_unexpected_responses_make_the_data_unavailable(self):
        for response in (None, {"message": "x"}, "text"):
            with self.subTest(response=response):
                with patch(REQUEST, return_value=response):
                    self.assertEqual(
                        CommunityActivityService.analyze("a", "b"),
                        {"available": False},
                    )

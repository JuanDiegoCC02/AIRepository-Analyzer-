import logging
import math
from datetime import datetime
from statistics import median

from api.exceptions.github_exceptions import (
    GitHubRateLimitError,
    GitHubServiceError,
)
from api.services.github_service import GitHubService

logger = logging.getLogger(__name__)


class CommunityActivityService:
    """
    Measures how the community uses the issue tracker.

    It makes ONE GitHub request: the 50 most recently updated issues and
    pull requests. From them it only keeps numbers (shares, days, counts);
    no title, body or user name is stored or shown, so nothing written on
    GitHub can reach the API response through here.

      - external_share:        part of the items opened by people outside
                               the team (contributors, first-timers, users)
      - closed_share:          part of the items that are closed
      - median_days_to_close:  how long closed items took to be closed
      - average_comments:      comments per item (is there discussion?)

    Bots (dependabot and similar) are ignored: they are not a community.
    """

    SAMPLE_SIZE = 50
    MAX_ITEMS = 100

    TEAM_ASSOCIATIONS = ("OWNER", "MEMBER", "COLLABORATOR")
    EXTERNAL_ASSOCIATIONS = (
        "CONTRIBUTOR",
        "FIRST_TIME_CONTRIBUTOR",
        "FIRST_TIMER",
        "NONE",
    )

    MIN_CLOSED_FOR_MEDIAN = 3

    @staticmethod
    def unavailable():
        """Result returned when GitHub could not provide the data."""
        return {"available": False}

    @staticmethod
    def empty():
        """Result for a repository without usable issue activity."""
        return {
            "available": True,
            "sample_size": 0,
            "known_authors": 0,
            "external_share": None,
            "closed_share": None,
            "closed_count": 0,
            "median_days_to_close": None,
            "average_comments": None,
        }

    @staticmethod
    def _parse_date(value):
        if not isinstance(value, str):
            return None

        try:
            parsed = datetime.fromisoformat(value)
        except ValueError:
            return None

        if parsed.tzinfo is None:
            return None

        return parsed

    @staticmethod
    def _is_bot(item):
        user = item.get("user")

        if not isinstance(user, dict):
            return False

        login = user.get("login")

        return user.get("type") == "Bot" or (
            isinstance(login, str) and login.lower().endswith("[bot]")
        )

    @staticmethod
    def _comments(value):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            return None

        if isinstance(value, float) and not math.isfinite(value):
            return None

        return max(0, int(value))

    @classmethod
    def summarize(cls, items):
        """Turn a GitHub issue listing into the numbers described above."""
        if not isinstance(items, list):
            return cls.empty()

        total = 0
        known = 0
        external = 0
        closed = 0
        durations = []
        comment_total = 0
        comment_items = 0

        for item in items[: cls.MAX_ITEMS]:
            if not isinstance(item, dict) or cls._is_bot(item):
                continue

            total += 1

            association = item.get("author_association")

            if isinstance(association, str):
                association = association.upper()

                if association in cls.TEAM_ASSOCIATIONS:
                    known += 1
                elif association in cls.EXTERNAL_ASSOCIATIONS:
                    known += 1
                    external += 1

            comments = cls._comments(item.get("comments"))

            if comments is not None:
                comment_total += comments
                comment_items += 1

            if item.get("state") == "closed":
                closed += 1

                created = cls._parse_date(item.get("created_at"))
                closed_at = cls._parse_date(item.get("closed_at"))

                if created and closed_at and closed_at >= created:
                    durations.append(
                        (closed_at - created).total_seconds() / 86400
                    )

        if total == 0:
            return cls.empty()

        return {
            "available": True,
            "sample_size": total,
            "known_authors": known,
            "external_share": (
                round(external / known, 3) if known else None
            ),
            "closed_share": round(closed / total, 3),
            "closed_count": len(durations),
            "median_days_to_close": (
                round(median(durations), 2)
                if len(durations) >= cls.MIN_CLOSED_FOR_MEDIAN
                else None
            ),
            "average_comments": (
                round(comment_total / comment_items, 2)
                if comment_items
                else None
            ),
        }

    @classmethod
    def analyze(cls, owner, repository, has_issues=True):
        # A repository with the issue tracker turned off has no activity
        # to measure (GitHub answers 410 for it): that is not a failure.
        if has_issues is False:
            return cls.empty()

        endpoint = f"/repos/{owner}/{repository}/issues"

        try:
            items = GitHubService.request(
                endpoint,
                params={
                    "state": "all",
                    "sort": "updated",
                    "direction": "desc",
                    "per_page": cls.SAMPLE_SIZE,
                },
            )

        except GitHubRateLimitError:
            # Partial data would be saved as a real analysis: stop instead.
            raise

        except GitHubServiceError:
            logger.warning("Issue activity could not be retrieved.")
            return cls.unavailable()

        if not isinstance(items, list):
            return cls.unavailable()

        return cls.summarize(items)

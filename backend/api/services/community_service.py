import math


class CommunityService:

    EXTERNAL_MAX = 35
    CLOSURE_MAX = 25
    RESPONSE_MAX = 20
    DISCUSSION_MAX = 20

    NEUTRAL_SCORE = 50

    # A sample this small says nothing about a community.
    MIN_SAMPLE = 5
    MIN_KNOWN_AUTHORS = 5

    # (minimum share of items from outside the team, points)
    EXTERNAL_BANDS = (
        (0.50, 35),
        (0.30, 28),
        (0.15, 20),
        (0.05, 10),
    )
    EXTERNAL_WORST_POINTS = 4

    # (minimum share of closed items, points)
    CLOSURE_BANDS = (
        (0.70, 25),
        (0.50, 19),
        (0.30, 12),
    )
    CLOSURE_WORST_POINTS = 5

    # (maximum median days to close, points)
    RESPONSE_BANDS = (
        (3, 20),
        (14, 15),
        (60, 9),
    )
    RESPONSE_WORST_POINTS = 3

    # (minimum average comments per item, points)
    DISCUSSION_BANDS = (
        (3.0, 20),
        (1.5, 15),
        (0.5, 9),
    )
    DISCUSSION_WORST_POINTS = 3

    @staticmethod
    def _number(value):
        """Return value as a finite number >= 0, or None."""
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            return None

        if not math.isfinite(value) or value < 0:
            return None

        return value

    @staticmethod
    def _signal(points, maximum, evidence=None):
        return {
            "points": points,
            "max": maximum,
            "evidence": evidence or [],
        }

    @classmethod
    def _points_for_minimum(cls, value, bands, worst):
        for minimum, points in bands:
            if value >= minimum:
                return points

        return worst

    @classmethod
    def _points_for_maximum(cls, value, bands, worst):
        for maximum, points in bands:
            if value <= maximum:
                return points

        return worst

    @classmethod
    def _usable(cls, activity):
        """Return the activity data when it can be used, otherwise None."""
        if not isinstance(activity, dict) or activity.get("available") is not True:
            return None

        sample = cls._number(activity.get("sample_size"))

        if sample is None or sample < cls.MIN_SAMPLE:
            return None

        return activity

    @classmethod
    def _external(cls, activity):
        if activity is None:
            return cls._signal(None, cls.EXTERNAL_MAX)

        share = cls._number(activity.get("external_share"))
        known = cls._number(activity.get("known_authors"))

        if share is None or share > 1 or known is None or known < cls.MIN_KNOWN_AUTHORS:
            return cls._signal(None, cls.EXTERNAL_MAX)

        return cls._signal(
            cls._points_for_minimum(
                share,
                cls.EXTERNAL_BANDS,
                cls.EXTERNAL_WORST_POINTS,
            ),
            cls.EXTERNAL_MAX,
            [f"{round(share * 100)}% of recent items come from outside the team"],
        )

    @classmethod
    def _closure(cls, activity):
        if activity is None:
            return cls._signal(None, cls.CLOSURE_MAX)

        share = cls._number(activity.get("closed_share"))

        if share is None or share > 1:
            return cls._signal(None, cls.CLOSURE_MAX)

        return cls._signal(
            cls._points_for_minimum(
                share,
                cls.CLOSURE_BANDS,
                cls.CLOSURE_WORST_POINTS,
            ),
            cls.CLOSURE_MAX,
            [f"{round(share * 100)}% of recent items are closed"],
        )

    @classmethod
    def _response(cls, activity):
        if activity is None:
            return cls._signal(None, cls.RESPONSE_MAX)

        days = cls._number(activity.get("median_days_to_close"))

        if days is None:
            return cls._signal(None, cls.RESPONSE_MAX)

        return cls._signal(
            cls._points_for_maximum(
                days,
                cls.RESPONSE_BANDS,
                cls.RESPONSE_WORST_POINTS,
            ),
            cls.RESPONSE_MAX,
            [f"median time to close is {round(days, 1)} days"],
        )

    @classmethod
    def _discussion(cls, activity):
        if activity is None:
            return cls._signal(None, cls.DISCUSSION_MAX)

        average = cls._number(activity.get("average_comments"))

        if average is None:
            return cls._signal(None, cls.DISCUSSION_MAX)

        return cls._signal(
            cls._points_for_minimum(
                average,
                cls.DISCUSSION_BANDS,
                cls.DISCUSSION_WORST_POINTS,
            ),
            cls.DISCUSSION_MAX,
            [f"{round(average, 1)} comments per item on average"],
        )

    @classmethod
    def breakdown(cls, repository, community_activity=None):
        """Return the points earned by each signal (None = no data)."""
        if not isinstance(repository, dict):
            repository = {}

        activity = cls._usable(community_activity)

        signals = {
            "external_participation": cls._external(activity),
            "closure_rate": cls._closure(activity),
            "response_time": cls._response(activity),
            "discussion": cls._discussion(activity),
        }

        if repository.get("archived") is True:
            for signal in signals.values():
                if signal["points"] is not None:
                    signal["points"] = 0

            signals["closure_rate"]["evidence"] = ["repository is archived"]

        return signals

    @classmethod
    def calculate(cls, repository, community_activity=None):
        """Return the community score as an integer from 0 to 100."""
        if not isinstance(repository, dict):
            return 0

        if repository.get("archived") is True:
            return 0

        signals = cls.breakdown(repository, community_activity)

        earned = 0
        possible = 0

        for signal in signals.values():
            if signal["points"] is None:
                continue

            earned += signal["points"]
            possible += signal["max"]

        if possible == 0:
            return cls.NEUTRAL_SCORE

        return max(0, min(100, round(earned / possible * 100)))

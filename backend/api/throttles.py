from rest_framework.throttling import UserRateThrottle


class CompareRateThrottle(UserRateThrottle):
    """
    Limits how often a user can compare repositories.

    A comparison analyzes several repositories and can use dozens of
    GitHub requests, so it has its own, lower limit. The rate is defined
    here (and not in settings) so the endpoint is protected out of the box.
    """

    scope = "compare"
    rate = "20/hour"


class AnalyzeRateThrottle(UserRateThrottle):
    """
    Limits how often a user can analyze repositories.

    Every analysis uses GitHub requests (a shared quota) and can call the
    AI provider, so it is limited per user.
    """

    scope = "analyze"
    rate = "60/hour"


class JobReadThrottle(UserRateThrottle):
    """
    Limits how often a user can read the status of background jobs.

    The frontend polls every few seconds while a job runs, so this limit
    is much higher than the one for starting jobs.
    """

    scope = "job_read"
    rate = "3000/hour"

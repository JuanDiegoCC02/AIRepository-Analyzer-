from rest_framework.throttling import AnonRateThrottle


class LoginRateThrottle(AnonRateThrottle):
    """Slows down password guessing: 10 login attempts per minute per IP."""

    scope = "login"
    rate = "10/minute"


class RegisterRateThrottle(AnonRateThrottle):
    """Limits account creation: 5 registrations per hour per IP."""

    scope = "register"
    rate = "5/hour"


class RefreshRateThrottle(AnonRateThrottle):
    """Token refreshes are rare (every 15 minutes): 30 per minute per IP."""

    scope = "refresh"
    rate = "30/minute"

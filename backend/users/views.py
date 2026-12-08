from django.conf import settings
from django.db import IntegrityError
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)

from users.serializers import RegisterSerializer, UserSerializer
from users.throttles import (
    LoginRateThrottle,
    RefreshRateThrottle,
    RegisterRateThrottle,
)


def error_response(code, message, http_status):
    return Response(
        {"error": {"code": code, "message": message}},
        status=http_status,
    )


class RegisterView(APIView):
    """Creates an account. Can be switched off with ALLOW_REGISTRATION."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [RegisterRateThrottle]

    def post(self, request):
        if not getattr(settings, "ALLOW_REGISTRATION", True):
            return error_response(
                "registration_disabled",
                "Account registration is disabled.",
                status.HTTP_403_FORBIDDEN,
            )

        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            user = serializer.save()
        except IntegrityError:
            # Two requests with the same username at the same time.
            return Response(
                {"username": ["A user with that username already exists."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            UserSerializer(user).data,
            status=status.HTTP_201_CREATED,
        )


class LoginView(TokenObtainPairView):
    """Returns an access token (15 min) and a refresh token (1 day)."""

    throttle_classes = [LoginRateThrottle]


class RefreshView(TokenRefreshView):
    """
    Exchanges a refresh token for a new access token. The refresh token
    is rotated: the answer has a new one and the old one stops working.
    """

    throttle_classes = [RefreshRateThrottle]


class LogoutView(APIView):
    """Invalidates a refresh token so it can no longer be used."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        raw_token = request.data.get("refresh")

        if not isinstance(raw_token, str) or not raw_token:
            return error_response(
                "invalid_token",
                "A refresh token is required.",
                status.HTTP_400_BAD_REQUEST,
            )

        try:
            token = RefreshToken(raw_token)

            # A user can only close their own sessions.
            owner = token.payload.get(api_settings.USER_ID_CLAIM)

            if str(owner) != str(request.user.pk):
                raise TokenError("The token belongs to another user.")

            token.blacklist()

        except TokenError:
            return error_response(
                "invalid_token",
                "The refresh token is invalid or has expired.",
                status.HTTP_400_BAD_REQUEST,
            )

        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    """Returns the logged-in user."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

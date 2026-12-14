from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse

from rest_framework import status
from rest_framework.test import APIClient

from users.throttles import (
    LoginRateThrottle,
    RefreshRateThrottle,
    RegisterRateThrottle,
)

User = get_user_model()

STRONG_PASSWORD = "Str0ng-Pass-9271!"


class AuthTestCase(TestCase):

    def setUp(self):
        # Throttle counters live in the cache, shared by every test.
        cache.clear()
        self.addCleanup(cache.clear)

        self.client = APIClient()

    def create_user(self, username="alice", password=STRONG_PASSWORD, **extra):
        return User.objects.create_user(
            username=username,
            password=password,
            **extra,
        )

    def login(self, username="alice", password=STRONG_PASSWORD):
        return self.client.post(
            reverse("auth-login"),
            {"username": username, "password": password},
            format="json",
        )

    def register(self, **overrides):
        payload = {
            "username": "newuser",
            "email": "new@example.com",
            "password": STRONG_PASSWORD,
        }
        payload.update(overrides)

        return self.client.post(
            reverse("auth-register"),
            payload,
            format="json",
        )


class RegisterTests(AuthTestCase):

    def test_registration_creates_the_user(self):
        response = self.register()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["username"], "newuser")
        self.assertEqual(response.data["email"], "new@example.com")

        user = User.objects.get(username="newuser")
        self.assertTrue(user.check_password(STRONG_PASSWORD))
        # The password is stored hashed, never as plain text.
        self.assertNotEqual(user.password, STRONG_PASSWORD)

    def test_the_password_is_never_returned(self):
        response = self.register()

        self.assertNotIn("password", response.data)
        self.assertNotIn(STRONG_PASSWORD, str(response.data))

    def test_email_is_optional_and_normalized(self):
        without = self.register(username="noemail", email="")
        upper = self.register(username="upper", email="  Mixed@Example.COM ")

        self.assertEqual(without.status_code, status.HTTP_201_CREATED)
        self.assertEqual(upper.status_code, status.HTTP_201_CREATED)
        self.assertEqual(upper.data["email"], "mixed@example.com")

    def test_invalid_email_is_rejected(self):
        response = self.register(email="not-an-email")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", response.data)

    def test_usernames_are_unique_ignoring_case(self):
        self.create_user("Alice")

        for username in ("Alice", "alice", "ALICE"):
            with self.subTest(username=username):
                response = self.register(username=username)

                self.assertEqual(
                    response.status_code,
                    status.HTTP_400_BAD_REQUEST,
                )
                self.assertIn("username", response.data)

    def test_invalid_usernames_are_rejected(self):
        for username in ("ab", "x" * 31, "bad name", "evil<script>", "a/b", ""):
            with self.subTest(username=username):
                cache.clear()  
                response = self.register(username=username)

                self.assertEqual(
                    response.status_code,
                    status.HTTP_400_BAD_REQUEST,
                )

    def test_weak_passwords_are_rejected(self):
        cases = {
            "short": "Ab1!",
            "common": "password123",
            "numeric": "83920174651",
            "similar to the username": "newuser2026",
        }

        for name, password in cases.items():
            with self.subTest(case=name):
                response = self.register(password=password)

                self.assertEqual(
                    response.status_code,
                    status.HTTP_400_BAD_REQUEST,
                )
                self.assertIn("password", response.data)

        self.assertFalse(User.objects.filter(username="newuser").exists())

    def test_missing_fields_are_rejected(self):
        for payload in ({}, {"username": "someone"}, {"password": "x"}):
            with self.subTest(payload=payload):
                response = self.client.post(
                    reverse("auth-register"),
                    payload,
                    format="json",
                )

                self.assertEqual(
                    response.status_code,
                    status.HTTP_400_BAD_REQUEST,
                )

    def test_registration_can_be_disabled(self):
        with override_settings(ALLOW_REGISTRATION=False):
            response = self.register()

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            response.data["error"]["code"],
            "registration_disabled",
        )
        self.assertFalse(User.objects.filter(username="newuser").exists())

    def test_registration_is_throttled(self):
        with patch.object(RegisterRateThrottle, "rate", "2/hour"):
            statuses = [
                self.register(username=f"user{n}").status_code
                for n in range(3)
            ]

        self.assertEqual(statuses[:2], [201, 201])
        self.assertEqual(statuses[2], status.HTTP_429_TOO_MANY_REQUESTS)


class LoginTests(AuthTestCase):

    def test_valid_credentials_return_both_tokens(self):
        self.create_user()

        response = self.login()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

    def test_wrong_credentials_return_401(self):
        self.create_user()

        for username, password in (
            ("alice", "wrong-password"),
            ("nobody", STRONG_PASSWORD),
        ):
            with self.subTest(username=username):
                response = self.login(username, password)

                self.assertEqual(
                    response.status_code,
                    status.HTTP_401_UNAUTHORIZED,
                )
                self.assertNotIn("access", response.data)

    def test_the_error_does_not_reveal_which_part_was_wrong(self):
        self.create_user()

        wrong_password = self.login("alice", "wrong-password")
        unknown_user = self.login("nobody", "wrong-password")

        self.assertEqual(wrong_password.data, unknown_user.data)

    def test_inactive_users_cannot_log_in(self):
        self.create_user(is_active=False)

        response = self.login()

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_is_throttled(self):
        self.create_user()

        with patch.object(LoginRateThrottle, "rate", "2/minute"):
            statuses = [
                self.login(password="wrong-password").status_code
                for _ in range(3)
            ]

        self.assertEqual(statuses[:2], [401, 401])
        self.assertEqual(statuses[2], status.HTTP_429_TOO_MANY_REQUESTS)

    def test_the_access_token_opens_protected_endpoints(self):
        self.create_user()
        token = self.login().data["access"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        response = self.client.get(reverse("repository-list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_protected_endpoints_reject_missing_and_fake_tokens(self):
        self.assertEqual(
            self.client.get(reverse("repository-list")).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        self.client.credentials(HTTP_AUTHORIZATION="Bearer not-a-token")

        self.assertEqual(
            self.client.get(reverse("repository-list")).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )


class RefreshTests(AuthTestCase):

    def refresh(self, token):
        return self.client.post(
            reverse("auth-refresh"),
            {"refresh": token},
            format="json",
        )

    def test_refresh_returns_a_new_access_and_a_new_refresh_token(self):
        self.create_user()
        tokens = self.login().data

        response = self.refresh(tokens["refresh"])

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertNotEqual(response.data["refresh"], tokens["refresh"])

    def test_a_used_refresh_token_cannot_be_used_again(self):
        self.create_user()
        tokens = self.login().data

        self.assertEqual(
            self.refresh(tokens["refresh"]).status_code,
            status.HTTP_200_OK,
        )

        reused = self.refresh(tokens["refresh"])

        self.assertEqual(reused.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_invalid_refresh_tokens_are_rejected(self):
        for token in ("garbage", "", None):
            with self.subTest(token=token):
                response = self.refresh(token)

                self.assertIn(
                    response.status_code,
                    (status.HTTP_400_BAD_REQUEST, status.HTTP_401_UNAUTHORIZED),
                )

    def test_an_access_token_is_not_accepted_as_a_refresh_token(self):
        self.create_user()
        access = self.login().data["access"]

        response = self.refresh(access)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_refresh_is_throttled(self):
        self.create_user()
        tokens = self.login().data

        with patch.object(RefreshRateThrottle, "rate", "1/minute"):
            first = self.refresh(tokens["refresh"])
            second = self.refresh(first.data["refresh"])

        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(
            second.status_code,
            status.HTTP_429_TOO_MANY_REQUESTS,
        )


class LogoutTests(AuthTestCase):

    def authenticate(self, username="alice"):
        self.create_user(username)
        tokens = self.login(username).data
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {tokens['access']}"
        )
        return tokens

    def logout(self, refresh):
        return self.client.post(
            reverse("auth-logout"),
            {"refresh": refresh},
            format="json",
        )

    def test_logout_invalidates_the_refresh_token(self):
        tokens = self.authenticate()

        response = self.logout(tokens["refresh"])

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

        self.client.credentials()
        refreshed = self.client.post(
            reverse("auth-refresh"),
            {"refresh": tokens["refresh"]},
            format="json",
        )

        self.assertEqual(refreshed.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_requires_authentication(self):
        response = self.logout("anything")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_needs_a_refresh_token(self):
        self.authenticate()

        for value in (None, "", 123, ["x"]):
            with self.subTest(value=value):
                response = self.logout(value)

                self.assertEqual(
                    response.status_code,
                    status.HTTP_400_BAD_REQUEST,
                )
                self.assertEqual(
                    response.data["error"]["code"],
                    "invalid_token",
                )

    def test_invalid_tokens_are_rejected(self):
        self.authenticate()

        response = self.logout("garbage")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_a_user_cannot_close_another_users_session(self):
        other_client = APIClient()
        self.create_user("bob")
        bob_tokens = other_client.post(
            reverse("auth-login"),
            {"username": "bob", "password": STRONG_PASSWORD},
            format="json",
        ).data

        self.authenticate("alice")

        response = self.logout(bob_tokens["refresh"])

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        # Bob's token still works.
        still_valid = other_client.post(
            reverse("auth-refresh"),
            {"refresh": bob_tokens["refresh"]},
            format="json",
        )
        self.assertEqual(still_valid.status_code, status.HTTP_200_OK)


class MeTests(AuthTestCase):

    def test_me_returns_the_logged_in_user_without_secrets(self):
        self.create_user(email="alice@example.com")
        token = self.login().data["access"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        response = self.client.get(reverse("auth-me"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["username"], "alice")
        self.assertEqual(response.data["email"], "alice@example.com")
        self.assertEqual(
            set(response.data),
            {"id", "username", "email"},
        )

    def test_me_requires_authentication(self):
        response = self.client.get(reverse("auth-me"))

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

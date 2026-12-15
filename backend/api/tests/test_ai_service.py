from unittest.mock import MagicMock, patch

import requests
from django.test import SimpleTestCase

from api.services.ai_service import AIClient, AIServiceError

SETTINGS = "api.services.ai_service.settings"
POST = "api.services.ai_service.requests.post"


def response(status=200, payload=None, json_error=False):
    mock = MagicMock()
    mock.status_code = status
    if json_error:
        mock.json.side_effect = ValueError("not json")
    else:
        mock.json.return_value = payload
    return mock


def gemini_payload(text="Hello world", finish="STOP", parts=None):
    return {
        "candidates": [
            {
                "content": {
                    "role": "model",
                    "parts": parts if parts is not None else [{"text": text}],
                },
                "finishReason": finish,
            }
        ]
    }


ANTHROPIC_OK = {
    "content": [
        {"type": "text", "text": "Hello "},
        {"type": "text", "text": "world"},
    ],
    "stop_reason": "end_turn",
}


def configure(**values):
    """A settings stand-in that only has the given attributes."""
    return patch(SETTINGS, spec=[], **values)


class ConfigurationTests(SimpleTestCase):

    def test_gemini_is_the_default_provider(self):
        with configure():
            self.assertEqual(AIClient.provider(), "gemini")

        with configure(AI_PROVIDER="nonsense"):
            self.assertEqual(AIClient.provider(), "gemini")

        with configure(AI_PROVIDER=" Anthropic "):
            self.assertEqual(AIClient.provider(), "anthropic")

    def test_each_provider_reads_its_own_key(self):
        values = dict(GEMINI_API_KEY="g-key", ANTHROPIC_API_KEY="a-key")

        with configure(AI_PROVIDER="gemini", **values):
            self.assertEqual(AIClient.api_key(), "g-key")

        with configure(AI_PROVIDER="anthropic", **values):
            self.assertEqual(AIClient.api_key(), "a-key")

        with configure(AI_PROVIDER="gemini", ANTHROPIC_API_KEY="a-key"):
            self.assertIsNone(AIClient.api_key())

    def test_enabled_needs_the_flag_and_a_key(self):
        cases = [
            (True, "key", True),
            ("true", "key", True),
            (True, "  ", False),
            (True, None, False),
            (False, "key", False),
            ("false", "key", False),
        ]

        for flag, key, expected in cases:
            with self.subTest(flag=flag, key=key):
                with configure(AI_SUMMARY_ENABLED=flag, GEMINI_API_KEY=key):
                    self.assertEqual(AIClient.is_enabled(), expected)

    def test_model_must_look_like_a_model_name(self):
        with configure(AI_MODEL="gemini-flash-latest"):
            self.assertEqual(AIClient.model(), "gemini-flash-latest")

        for bad in ("bad model\nname", "../../evil", "a/b", None, 5):
            with self.subTest(bad=bad):
                with configure(AI_MODEL=bad):
                    self.assertEqual(
                        AIClient.model(),
                        AIClient.DEFAULT_MODELS["gemini"],
                    )

        with configure(AI_PROVIDER="anthropic"):
            self.assertEqual(
                AIClient.model(),
                AIClient.DEFAULT_MODELS["anthropic"],
            )

    def test_numbers_are_limited(self):
        with configure(AI_TIMEOUT_SECONDS="999", AI_MAX_TOKENS="1"):
            self.assertEqual(AIClient.timeout(), 60)
            self.assertEqual(AIClient.max_tokens(), 50)

        with configure(AI_TIMEOUT_SECONDS="soon", AI_MAX_TOKENS=None):
            self.assertEqual(AIClient.timeout(), 20)
            self.assertEqual(AIClient.max_tokens(), 1024)


class GeminiTests(SimpleTestCase):

    def call(self):
        with configure(
            AI_PROVIDER="gemini",
            GEMINI_API_KEY="g-secret",
            AI_MODEL="gemini-test",
        ):
            return AIClient.complete("system text", "user text")

    def test_request_is_built_safely(self):
        with patch(POST, return_value=response(payload=gemini_payload())) as post:
            result = self.call()

        self.assertEqual(result, {"text": "Hello world", "truncated": False})

        args, kwargs = post.call_args
        self.assertEqual(
            args[0],
            "https://generativelanguage.googleapis.com/v1beta/models/"
            "gemini-test:generateContent",
        )
        # The key travels in a header, never in the URL.
        self.assertEqual(kwargs["headers"]["x-goog-api-key"], "g-secret")
        self.assertNotIn("g-secret", args[0])
        self.assertEqual(
            kwargs["json"]["systemInstruction"],
            {"parts": [{"text": "system text"}]},
        )
        self.assertEqual(
            kwargs["json"]["contents"],
            [{"role": "user", "parts": [{"text": "user text"}]}],
        )
        self.assertEqual(
            kwargs["json"]["generationConfig"]["maxOutputTokens"],
            1024,
        )
        self.assertFalse(kwargs["allow_redirects"])
        self.assertEqual(kwargs["timeout"], 20)

    def test_thinking_parts_are_not_part_of_the_answer(self):
        payload = gemini_payload(
            parts=[
                {"text": "internal reasoning", "thought": True},
                {"text": "Final "},
                {"text": "answer"},
            ]
        )

        with patch(POST, return_value=response(payload=payload)):
            self.assertEqual(self.call()["text"], "Final answer")

    def test_anything_but_a_normal_stop_is_flagged(self):
        for finish in ("MAX_TOKENS", "SAFETY", "RECITATION", None):
            with self.subTest(finish=finish):
                payload = gemini_payload(finish=finish)

                with patch(POST, return_value=response(payload=payload)):
                    self.assertTrue(self.call()["truncated"])

    def test_blocked_prompts_become_ai_errors(self):
        # Gemini answers without candidates when it blocks the prompt.
        blocked = {"promptFeedback": {"blockReason": "SAFETY"}}

        for payload in (
            blocked,
            {"candidates": []},
            {"candidates": [{}]},
            {"candidates": [{"content": {"parts": "text"}}]},
        ):
            with self.subTest(payload=payload):
                with patch(POST, return_value=response(payload=payload)):
                    with self.assertRaises(AIServiceError):
                        self.call()


class AnthropicTests(SimpleTestCase):

    def call(self):
        with configure(
            AI_PROVIDER="anthropic",
            ANTHROPIC_API_KEY="a-secret",
            AI_MODEL="claude-test",
        ):
            return AIClient.complete("system text", "user text")

    def test_request_is_built_safely(self):
        with patch(POST, return_value=response(payload=ANTHROPIC_OK)) as post:
            result = self.call()

        self.assertEqual(result, {"text": "Hello world", "truncated": False})

        args, kwargs = post.call_args
        self.assertEqual(args[0], "https://api.anthropic.com/v1/messages")
        self.assertEqual(kwargs["headers"]["x-api-key"], "a-secret")
        self.assertEqual(kwargs["json"]["model"], "claude-test")
        self.assertEqual(kwargs["json"]["system"], "system text")
        self.assertFalse(kwargs["allow_redirects"])

    def test_truncated_answers_are_flagged(self):
        payload = dict(ANTHROPIC_OK, stop_reason="max_tokens")

        with patch(POST, return_value=response(payload=payload)):
            self.assertTrue(self.call()["truncated"])

    def test_unexpected_bodies_become_ai_errors(self):
        for payload in ({}, {"content": "text"}, None, [1]):
            with self.subTest(payload=payload):
                with patch(POST, return_value=response(payload=payload)):
                    with self.assertRaises(AIServiceError):
                        self.call()


class CommonFailureTests(SimpleTestCase):

    def call(self, provider):
        with configure(
            AI_PROVIDER=provider,
            GEMINI_API_KEY="secret-g",
            ANTHROPIC_API_KEY="secret-a",
        ):
            return AIClient.complete("s", "u")

    def test_missing_key_fails_without_calling(self):
        with configure(AI_PROVIDER="gemini", GEMINI_API_KEY=""):
            with patch(POST) as post:
                with self.assertRaises(AIServiceError):
                    AIClient.complete("s", "u")

        post.assert_not_called()

    def test_network_errors_become_ai_errors(self):
        for provider in AIClient.PROVIDERS:
            for error in (requests.Timeout(), requests.ConnectionError()):
                with self.subTest(provider=provider, error=type(error).__name__):
                    with patch(POST, side_effect=error):
                        with self.assertRaises(AIServiceError):
                            self.call(provider)

    def test_error_statuses_become_ai_errors(self):
        for provider in AIClient.PROVIDERS:
            for status in (400, 401, 403, 429, 500, 503, 529):
                with self.subTest(provider=provider, status=status):
                    with patch(POST, return_value=response(status=status)):
                        with patch.object(AIClient, "_sleep"):
                            with self.assertRaises(AIServiceError) as context:
                                self.call(provider)

                    self.assertIn(str(status), str(context.exception))

    def test_non_json_bodies_become_ai_errors(self):
        for provider in AIClient.PROVIDERS:
            with self.subTest(provider=provider):
                with patch(POST, return_value=response(json_error=True)):
                    with self.assertRaises(AIServiceError):
                        self.call(provider)

    def test_keys_never_appear_in_errors(self):
        for provider in AIClient.PROVIDERS:
            with self.subTest(provider=provider):
                error = requests.ConnectionError("secret-g secret-a")

                with patch(POST, side_effect=error):
                    with self.assertRaises(AIServiceError) as context:
                        self.call(provider)

                self.assertNotIn("secret", str(context.exception))


def retry_settings(**extra):
    values = dict(
        AI_PROVIDER="gemini",
        GEMINI_API_KEY="g-secret",
        AI_MODEL="gemini-test",
    )
    values.update(extra)
    return configure(**values)


def answer(status, retry_after=None):
    mock = response(status=status, payload=gemini_payload("Recovered"))
    mock.headers = {"Retry-After": retry_after} if retry_after else {}
    return mock


class RetryTests(SimpleTestCase):

    def run_client(self, side_effect, **settings_values):
        with retry_settings(**settings_values):
            with patch(POST, side_effect=side_effect) as post:
                with patch.object(AIClient, "_sleep") as sleep:
                    try:
                        result = AIClient.complete("system", "user")
                        error = None
                    except AIServiceError as exc:
                        result, error = None, exc

        return result, error, post, sleep

    def test_a_temporary_failure_is_retried_once_and_can_recover(self):
        for status in (429, 500, 502, 503, 504, 529):
            with self.subTest(status=status):
                result, error, post, sleep = self.run_client(
                    [answer(status), answer(200)],
                )

                self.assertIsNone(error)
                self.assertEqual(result["text"], "Recovered")
                self.assertEqual(post.call_count, 2)
                sleep.assert_called_once_with(1.5)

    def test_it_gives_up_after_the_allowed_retries(self):
        result, error, post, sleep = self.run_client(
            [answer(503), answer(503)],
        )

        self.assertIsNone(result)
        self.assertIn("503", str(error))
        self.assertEqual(post.call_count, 2)
        self.assertEqual(sleep.call_count, 1)

    def test_other_errors_are_never_retried(self):
        for status in (400, 401, 403, 404):
            with self.subTest(status=status):
                result, error, post, sleep = self.run_client(
                    [answer(status), answer(200)],
                )

                self.assertIn(str(status), str(error))
                self.assertEqual(post.call_count, 1)
                sleep.assert_not_called()

    def test_retries_can_be_switched_off(self):
        result, error, post, sleep = self.run_client(
            [answer(503), answer(200)],
            AI_MAX_RETRIES="0",
        )

        self.assertIn("503", str(error))
        self.assertEqual(post.call_count, 1)
        sleep.assert_not_called()

    def test_retries_have_a_hard_limit_of_two(self):
        result, error, post, sleep = self.run_client(
            [answer(503)] * 5,
            AI_MAX_RETRIES="99",
            AI_RETRY_MAX_WAIT_SECONDS="15",
        )

        self.assertIn("503", str(error))
        self.assertEqual(post.call_count, 3)
        self.assertEqual(
            [call.args[0] for call in sleep.call_args_list],
            [1.5, 3.0],
        )

    def test_a_short_retry_after_is_respected(self):
        result, error, post, sleep = self.run_client(
            [answer(429, retry_after="2"), answer(200)],
        )

        self.assertIsNone(error)
        sleep.assert_called_once_with(2.0)

    def test_a_long_wait_is_not_worth_it(self):
        # Typical of an exhausted quota: do not delay the analysis.
        result, error, post, sleep = self.run_client(
            [answer(429, retry_after="3600"), answer(200)],
        )

        self.assertIn("429", str(error))
        self.assertEqual(post.call_count, 1)
        sleep.assert_not_called()

    def test_an_unreadable_retry_after_uses_the_normal_backoff(self):
        for value in ("soon", "-5", "1.5", ""):
            with self.subTest(value=value):
                result, error, post, sleep = self.run_client(
                    [answer(503, retry_after=value or None), answer(200)],
                )

                self.assertIsNone(error)
                sleep.assert_called_once_with(1.5)

    def test_timeouts_and_connection_errors_are_not_retried(self):
        for error_type in (requests.Timeout, requests.ConnectionError):
            with self.subTest(error=error_type.__name__):
                result, error, post, sleep = self.run_client(
                    [error_type(), answer(200)],
                )

                self.assertIsInstance(error, AIServiceError)
                self.assertEqual(post.call_count, 1)
                sleep.assert_not_called()

    def test_the_log_shows_the_status_but_never_the_key(self):
        with self.assertLogs("api.services.ai_service", level="WARNING") as logs:
            self.run_client([answer(503), answer(200)])

        output = " ".join(logs.output)

        self.assertIn("503", output)
        self.assertNotIn("g-secret", output)

    def test_every_attempt_keeps_the_safety_rules(self):
        result, error, post, sleep = self.run_client(
            [answer(503), answer(200)],
        )

        for call in post.call_args_list:
            self.assertIs(call.kwargs["allow_redirects"], False)
            self.assertEqual(call.kwargs["timeout"], 20)
            self.assertNotIn("g-secret", call.args[0])
            self.assertEqual(call.kwargs["headers"]["x-goog-api-key"], "g-secret")

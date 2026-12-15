import logging
import re
import time

import requests
from django.conf import settings

logger = logging.getLogger(__name__)


class AIServiceError(Exception):
    """
    The AI provider could not produce an answer.

    The message is safe to log: it never contains the API key, the prompt
    or the text returned by the provider.
    """


def read_bool_setting(name, default=False):
    """Read a boolean setting that may also come as text ("true", "1")."""
    value = getattr(settings, name, default)

    if isinstance(value, bool):
        return value

    if isinstance(value, str):
        return value.strip().lower() in ("true", "1", "yes", "on")

    return default


def read_int_setting(name, default, minimum, maximum):
    """Read an integer setting limited to [minimum, maximum]."""
    value = getattr(settings, name, default)

    if isinstance(value, bool):
        return default

    try:
        number = int(value)
    except (TypeError, ValueError):
        return default

    return max(minimum, min(number, maximum))


class AIClient:
    """
    Minimal client for the AI provider (Google Gemini or Anthropic).

    It uses `requests` (already a dependency), so no new package is needed.
    Safety rules, the same for both providers:
      - the URL is built from constants plus a model name that must match
        a strict pattern: nothing from GitHub or the user can change where
        the request goes;
      - the API key only comes from the environment (settings) and is
        sent only in a header (never in the URL); it is never logged or put
        in an exception;
      - there is a timeout and no redirects;
      - a temporary failure of the provider (429, 500, 502, 503, 504, 529)
        is retried at most AI_MAX_RETRIES times (default 1, never more
        than 2) after a short wait. Timeouts and connection errors are NOT
        retried, and neither is a wait longer than AI_RETRY_MAX_WAIT_SECONDS
        (for example an exhausted daily quota). The AI call can therefore
        take at most (1 + retries) x AI_TIMEOUT_SECONDS plus the waits.
    """

    PROVIDERS = ("gemini", "anthropic")
    DEFAULT_PROVIDER = "gemini"

    GEMINI_URL = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        "{model}:generateContent"
    )
    ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
    ANTHROPIC_VERSION = "2023-06-01"

    DEFAULT_MODELS = {
        "gemini": "gemini-flash-latest",
        "anthropic": "claude-haiku-5-5",
    }
    MODEL_PATTERN = re.compile(r"[A-Za-z0-9._-]{1,64}")

    RETRYABLE_STATUSES = frozenset({429, 500, 502, 503, 504, 529})
    BACKOFF_SECONDS = 1.5

    @classmethod
    def provider(cls):
        value = getattr(settings, "AI_PROVIDER", None)

        if isinstance(value, str) and value.strip().lower() in cls.PROVIDERS:
            return value.strip().lower()

        return cls.DEFAULT_PROVIDER

    @classmethod
    def api_key(cls):
        name = (
            "GEMINI_API_KEY"
            if cls.provider() == "gemini"
            else "ANTHROPIC_API_KEY"
        )
        value = getattr(settings, name, None)

        if isinstance(value, str) and value.strip():
            return value.strip()

        return None

    @classmethod
    def model(cls):
        value = getattr(settings, "AI_MODEL", None)

        if isinstance(value, str) and cls.MODEL_PATTERN.fullmatch(value):
            return value

        return cls.DEFAULT_MODELS[cls.provider()]

    @classmethod
    def timeout(cls):
        return read_int_setting("AI_TIMEOUT_SECONDS", 20, 1, 60)

    @classmethod
    def max_tokens(cls):
        return read_int_setting("AI_MAX_TOKENS", 1024, 50, 4000)

    @classmethod
    def max_retries(cls):
        return read_int_setting("AI_MAX_RETRIES", 1, 0, 2)

    @classmethod
    def retry_max_wait(cls):
        return read_int_setting("AI_RETRY_MAX_WAIT_SECONDS", 5, 0, 15)

    @classmethod
    def is_enabled(cls):
        return read_bool_setting("AI_SUMMARY_ENABLED") and bool(cls.api_key())

    @classmethod
    def complete(cls, system, user_message):
        key = cls.api_key()

        if not key:
            raise AIServiceError("No API key is configured.")

        if cls.provider() == "gemini":
            url, headers, payload = cls._gemini_request(
                key,
                system,
                user_message,
            )
            parse = cls._parse_gemini
        else:
            url, headers, payload = cls._anthropic_request(
                key,
                system,
                user_message,
            )
            parse = cls._parse_anthropic

        data = cls._post(url, headers, payload)

        try:
            return parse(data)
        except (KeyError, IndexError, TypeError, AttributeError):
            raise AIServiceError(
                "The AI provider returned an unexpected response."
            ) from None

    # Transport
    @staticmethod
    def _sleep(seconds):
        time.sleep(seconds)

    @classmethod
    def _retry_delay(cls, response, attempt):
        raw = None

        try:
            raw = response.headers.get("Retry-After")
        except AttributeError:
            pass

        if isinstance(raw, str) and raw.strip().isdigit():
            delay = float(raw.strip())
        else:
            delay = cls.BACKOFF_SECONDS * (2 ** attempt)

        if delay > cls.retry_max_wait():
            return None

        return delay

    @classmethod
    def _send(cls, url, headers, payload):
        try:
            return requests.post(
                url,
                json=payload,
                headers=headers,
                timeout=cls.timeout(),
                allow_redirects=False,
            )
        except requests.Timeout:
            raise AIServiceError("The AI provider timed out.") from None
        except requests.RequestException:
            raise AIServiceError("The AI provider is unreachable.") from None

    @classmethod
    def _post(cls, url, headers, payload):
        attempt = 0

        while True:
            response = cls._send(url, headers, payload)
            status = response.status_code

            if status == 200:
                break

            if status in cls.RETRYABLE_STATUSES and attempt < cls.max_retries():
                delay = cls._retry_delay(response, attempt)

                if delay is not None:
                    logger.warning(
                        "The AI provider answered with status %s; "
                        "retrying in %.1f s (retry %s of %s).",
                        status,
                        delay,
                        attempt + 1,
                        cls.max_retries(),
                    )
                    cls._sleep(delay)
                    attempt += 1
                    continue

            raise AIServiceError(
                f"The AI provider answered with status {status}."
            )

        try:
            return response.json()
        except ValueError:
            raise AIServiceError(
                "The AI provider returned an unexpected response."
            ) from None

    # Gemini
    @classmethod
    def _gemini_request(cls, key, system, user_message):
        url = cls.GEMINI_URL.format(model=cls.model())
        headers = {
            "x-goog-api-key": key,
            "content-type": "application/json",
        }
        payload = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [
                {"role": "user", "parts": [{"text": user_message}]},
            ],
            "generationConfig": {
                "maxOutputTokens": cls.max_tokens(),
                "temperature": 0.4,
            },
        }

        return url, headers, payload

    @staticmethod
    def _parse_gemini(data):
        candidate = data["candidates"][0]
        parts = candidate["content"]["parts"]

        if not isinstance(parts, list):
            raise TypeError("parts must be a list")

        text = "".join(
            part["text"]
            for part in parts
            if isinstance(part, dict)
            and isinstance(part.get("text"), str)
            and not part.get("thought")
        )

        return {
            "text": text,
            "truncated": candidate.get("finishReason") != "STOP",
        }

    # Anthropic
    @classmethod
    def _anthropic_request(cls, key, system, user_message):
        headers = {
            "x-api-key": key,
            "anthropic-version": cls.ANTHROPIC_VERSION,
            "content-type": "application/json",
        }
        payload = {
            "model": cls.model(),
            "max_tokens": cls.max_tokens(),
            "system": system,
            "messages": [{"role": "user", "content": user_message}],
        }

        return cls.ANTHROPIC_URL, headers, payload

    @staticmethod
    def _parse_anthropic(data):
        blocks = data["content"]

        if not isinstance(blocks, list):
            raise TypeError("content must be a list")

        text = "".join(
            block["text"]
            for block in blocks
            if isinstance(block, dict)
            and block.get("type") == "text"
            and isinstance(block.get("text"), str)
        )

        return {
            "text": text,
            "truncated": data.get("stop_reason") == "max_tokens",
        }

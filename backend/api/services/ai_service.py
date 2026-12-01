import logging
import re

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
      - there is a timeout, no redirects and no retries, so a slow
        provider can delay an analysis by at most AI_TIMEOUT_SECONDS.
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
        # Gemini "thinking" models count their reasoning inside this
        # limit, so the default leaves room for it.
        return read_int_setting("AI_MAX_TOKENS", 1024, 50, 4000)

    @classmethod
    def is_enabled(cls):
        """True only when AI is switched on AND an API key exists."""
        return read_bool_setting("AI_SUMMARY_ENABLED") and bool(cls.api_key())

    @classmethod
    def complete(cls, system, user_message):
        """
        Send one request and return {"text": str, "truncated": bool}.

        Raises AIServiceError for any failure.
        """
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

    # ------------------------------------------------------------------
    # Transport
    # ------------------------------------------------------------------

    @classmethod
    def _post(cls, url, headers, payload):
        try:
            response = requests.post(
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

        if response.status_code != 200:
            raise AIServiceError(
                f"The AI provider answered with status {response.status_code}."
            )

        try:
            return response.json()
        except ValueError:
            raise AIServiceError(
                "The AI provider returned an unexpected response."
            ) from None

    # ------------------------------------------------------------------
    # Gemini
    # ------------------------------------------------------------------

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
        # Without candidates Gemini blocked the prompt (promptFeedback).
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

    # ------------------------------------------------------------------
    # Anthropic
    # ------------------------------------------------------------------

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

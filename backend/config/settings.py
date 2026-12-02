from pathlib import Path
import os

from dotenv import load_dotenv

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

load_dotenv(BASE_DIR / ".env")


# Quick-start development settings - unsuitable for production
# See https://docs.djangoproject.com/en/6.0/howto/deployment/checklist/

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = os.getenv("SECRET_KEY")

# SECURITY WARNING: don't run with debug turned on in production!
if not SECRET_KEY:
    raise ValueError("SECRET_KEY is not configured in the .env file.")

DEBUG = os.getenv("DEBUG", "False").lower() in ("true", "1", "yes")

# Set PRODUCTION=true in the server's environment (never on your computer)
# to switch on the HTTPS and cookie protections at the end of this file.
PRODUCTION = os.getenv("PRODUCTION", "False").lower() in ("true", "1", "yes")

if PRODUCTION and DEBUG:
    raise ValueError("DEBUG must be False when PRODUCTION is true.")

ALLOWED_HOSTS = os.getenv(
    "ALLOWED_HOSTS",
    "localhost,127.0.0.1"
).split(",")

ALLOWED_HOSTS = [
    host.strip()
    for host in ALLOWED_HOSTS
    if host.strip()
]


# Application definition
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    "rest_framework",
    "rest_framework_simplejwt",
    "corsheaders",

    "api",
    "users"
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    "corsheaders.middleware.CorsMiddleware",
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'


# Database
# https://docs.djangoproject.com/en/6.0/ref/settings/#databases

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.getenv("DB_NAME"),
        "USER": os.getenv("DB_USER"),
        "PASSWORD": os.getenv("DB_PASSWORD"),
        "HOST": os.getenv("DB_HOST"),
        "PORT": os.getenv("DB_PORT"),
    }
}


# Password validation
# https://docs.djangoproject.com/en/6.0/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


# Internationalization
# https://docs.djangoproject.com/en/6.0/topics/i18n/

#lenguaje
LANGUAGE_CODE = "es-cr"

#zona horaria cr
TIME_ZONE = "America/Costa_Rica"

USE_I18N = True

USE_TZ = True


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/6.0/howto/static-files/

STATIC_URL = 'static/'

# Comma separated list in .env, for example:
# CORS_ALLOWED_ORIGINS=https://myapp.com,http://localhost:5173
CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:5173",
    ).split(",")
    if origin.strip()
]

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "EXCEPTION_HANDLER": (
        "api.exceptions.api_exception_handler.custom_exception_handler"
    ),
    # Global limits (per user when logged in, per IP otherwise). Some
    # endpoints add a stricter limit of their own (analyze, compare).
    "DEFAULT_THROTTLE_CLASSES": (
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ),
    "DEFAULT_THROTTLE_RATES": {
        "anon": "100/hour",
        "user": "1000/hour",
    },
}

# Seconds the data collected from GitHub is reused when the repository was
# not pushed to (0 disables the cache). It uses the default local-memory
# cache of Django, so each server process keeps its own copy.
GITHUB_RESOURCES_CACHE_SECONDS = os.getenv(
    "GITHUB_RESOURCES_CACHE_SECONDS",
    "900",
)


# --- AI summary (Phase 4) ---
# Off by default. Needs AI_SUMMARY_ENABLED=true and the key of the chosen
# provider in .env (GEMINI_API_KEY for gemini, ANTHROPIC_API_KEY for anthropic).
AI_SUMMARY_ENABLED = os.getenv("AI_SUMMARY_ENABLED", "False").lower() in ("true", "1", "yes")
AI_PROVIDER = os.getenv("AI_PROVIDER", "gemini")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
AI_MODEL = os.getenv("AI_MODEL", "")  # empty = default model of the provider
AI_SUMMARY_LANGUAGE = os.getenv("AI_SUMMARY_LANGUAGE", "English")
AI_TIMEOUT_SECONDS = os.getenv("AI_TIMEOUT_SECONDS", "20")
AI_MAX_TOKENS = os.getenv("AI_MAX_TOKENS", "1024")
AI_MAX_CALLS_PER_HOUR = os.getenv("AI_MAX_CALLS_PER_HOUR", "60")


# --- Production protections (Phase 5) ---
# Only active when PRODUCTION=true. Behind a proxy that terminates HTTPS
# (Render, Railway, Nginx...) the proxy must send X-Forwarded-Proto.
if PRODUCTION:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = "DENY"

"""Django settings. Everything that differs between machines comes from environment variables.

With no variables set, `uv run manage.py runserver` works on a fresh clone: DEBUG is on and the
database is a SQLite file next to this folder. Settings can also go in the repo's `.env`
(see `.env.example`).
"""

import os
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

from config.logging import json_logging

BASE_DIR = Path(__file__).resolve().parent.parent  # backend/
REPO_DIR = BASE_DIR.parent


def load_dotenv(path: Path) -> None:
    """Read KEY=value lines from the repo's .env. Real environment variables win."""
    if not path.is_file():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.split(" #")[0].strip().strip("\"'"))


load_dotenv(REPO_DIR / ".env")


def env_bool(name: str, default: bool) -> bool:
    value = os.environ.get(name)
    if value is None or value == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: str) -> list[str]:
    return [item.strip() for item in os.environ.get(name, default).split(",") if item.strip()]


DEBUG = env_bool("DEBUG", True)

SECRET_KEY = os.environ.get("SECRET_KEY", "")
if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured("Set SECRET_KEY when DEBUG is off.")
    SECRET_KEY = "dev-only-insecure-key-do-not-use-in-production"

ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "localhost,127.0.0.1")
# The Vite dev servers proxy /api to Django, so their origins have to be trusted for CSRF. The
# site is on 5173, and add-frontend.mjs gives each further frontend the next port, up to 5182.
DEV_ORIGINS = [
    f"http://{host}:{port}" for port in range(5173, 5183) for host in ("localhost", "127.0.0.1")
]
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS", ",".join(DEV_ORIGINS) if DEBUG else "")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "ninja",  # for the export_openapi_schema command (pnpm api:types)
    "apps.accounts",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

# The project's own user model (apps/accounts/models.py). It has to be set before the first
# migration, so it's here from the start.
AUTH_USER_MODEL = "accounts.User"

ROOT_URLCONF = "config.urls"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# SQLite by default. Set DATABASE_URL (for example postgres://user:pass@host:5432/name) to switch.
DATABASES = {
    "default": dj_database_url.config(default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}"),
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

# Admin assets, collected into STATIC_ROOT by `collectstatic` and served by WhiteNoise.
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"},
}

# The frontend's SPA build (`apps/web/build/client`). WhiteNoise serves its files from the site
# root, and config.views.spa returns its index.html for every other path that isn't /api, /admin
# or /static.
SPA_DIR = Path(os.environ.get("SPA_DIR", REPO_DIR / "apps" / "web" / "build" / "client"))
WHITENOISE_ROOT = SPA_DIR if SPA_DIR.is_dir() else None
WHITENOISE_INDEX_FILE = True

# Logs: readable in development, one JSON object per line in production (DEBUG off), where a
# platform collects stdout. LOG_FORMAT=json or LOG_FORMAT=text overrides that.
LOG_FORMAT = os.environ.get("LOG_FORMAT", "text" if DEBUG else "json")
if LOG_FORMAT == "json":
    LOGGING = json_logging(os.environ.get("LOG_LEVEL", "INFO").upper())

# Platform probes call /api/health and /api/ready over plain http inside the network, so the
# https redirect below leaves them alone.
SECURE_REDIRECT_EXEMPT = [r"^api/(health|ready)$"]

# Production: everything below is on whenever DEBUG is off. `manage.py check --deploy` checks it
# (`pnpm --filter ./backend check:deploy`, which CI runs too).
if not DEBUG:
    # Cookies only over https. SECURE_COOKIES=false is for trying the image on plain http.
    SESSION_COOKIE_SECURE = env_bool("SECURE_COOKIES", True)
    CSRF_COOKIE_SECURE = env_bool("SECURE_COOKIES", True)
    # The app runs behind a proxy or load balancer that ends https and says so in this header.
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = env_bool("SECURE_SSL_REDIRECT", True)
    # HSTS tells browsers to use https only, for this many seconds. It's off (0) by default,
    # because a browser that has seen it can't reach the site over http until it runs out. Once
    # https works, raise it step by step to a year: 31536000.
    SECURE_HSTS_SECONDS = int(os.environ.get("SECURE_HSTS_SECONDS", "0"))
    SECURE_HSTS_INCLUDE_SUBDOMAINS = env_bool("SECURE_HSTS_INCLUDE_SUBDOMAINS", False)
    SECURE_HSTS_PRELOAD = env_bool("SECURE_HSTS_PRELOAD", False)
    # Covering subdomains and joining browsers' preload list are choices about the whole domain,
    # not this app, so the deploy check doesn't warn about them. Set the two variables above.
    SILENCED_SYSTEM_CHECKS = ["security.W005", "security.W021"]
    SECURE_CONTENT_TYPE_NOSNIFF = True
    # Keep database connections open between requests, for this many seconds, and check them
    # before reuse.
    DATABASES["default"]["CONN_MAX_AGE"] = int(os.environ.get("CONN_MAX_AGE", "60"))
    DATABASES["default"]["CONN_HEALTH_CHECKS"] = True

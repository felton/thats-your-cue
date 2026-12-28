"""The project's one NinjaAPI. Each app adds its endpoints as a Router mounted here."""

from django.conf import settings
from django.db import connections
from ninja import NinjaAPI, Schema, Status

from apps.accounts.api import router as auth_router

api = NinjaAPI(
    title="API",
    version="0.1.0",
    urls_namespace="api",
    # Interactive docs at /api/docs while developing.
    docs_url="/docs" if settings.DEBUG else None,
)


class HealthOut(Schema):
    status: str


class ReadyOut(Schema):
    status: str
    error: str | None = None


@api.get("/health", response=HealthOut, tags=["health"])
def health(request):
    """Liveness: the process is up and answering. It doesn't touch the database, so a slow or
    restarting database doesn't get the app restarted too."""
    return HealthOut(status="ok")


@api.get("/ready", response={200: ReadyOut, 503: ReadyOut}, tags=["health"])
def ready(request):
    """Readiness: the app can serve requests, because the database answers a query. Send traffic
    only once this returns 200. A failure names the error's type, never its message, which can
    hold a host or user name."""
    try:
        with connections["default"].cursor() as cursor:
            cursor.execute("SELECT 1")
    except Exception as error:
        return Status(503, ReadyOut(status="unavailable", error=type(error).__name__))
    return Status(200, ReadyOut(status="ready"))


api.add_router("/auth", auth_router)

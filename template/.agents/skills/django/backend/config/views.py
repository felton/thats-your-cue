from django.conf import settings
from django.http import HttpRequest, HttpResponse, HttpResponseNotFound


def spa(request: HttpRequest) -> HttpResponse:
    """Serve the frontend's index.html, so client-side routes like /account work on reload."""
    index = settings.SPA_DIR / "index.html"
    if not index.is_file():
        return HttpResponseNotFound(
            "No frontend build found. In development, open the Vite dev server instead. "
            "For production, build the frontend so apps/web/build/client/index.html exists.",
            content_type="text/plain",
        )
    return HttpResponse(index.read_bytes(), content_type="text/html; charset=utf-8")

from django.contrib import admin
from django.urls import path, re_path

from config.api import api
from config.views import spa

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", api.urls),
    # Everything else is the frontend. WhiteNoise has already served real files from the build.
    # "/admin" without its slash isn't the frontend either: Django redirects it to "/admin/".
    re_path(r"^(?!(?:api|admin|static|assets)(?:/|$)).*$", spa, name="spa"),
]

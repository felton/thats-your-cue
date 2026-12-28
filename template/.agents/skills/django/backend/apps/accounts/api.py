"""Session login for the frontend: the same account logs into /admin.

The frontend calls GET /me first. That sets the CSRF cookie, which every POST, PATCH and DELETE
must echo back in the X-CSRFToken header.
"""

from django.contrib.auth import authenticate, login, logout
from django.middleware.csrf import get_token
from ninja import Router, Schema, Status
from ninja.errors import HttpError
from ninja.security import django_auth
from ninja.utils import check_csrf

router = Router(tags=["auth"])


class UserOut(Schema):
    id: int
    username: str


class MeOut(Schema):
    user: UserOut | None


class ErrorOut(Schema):
    detail: str


class LoginIn(Schema):
    username: str
    password: str


@router.get("/me", response=MeOut)
def me(request):
    """Return the logged-in user, or null. Also sets the CSRF cookie."""
    get_token(request)
    user = request.user if request.user.is_authenticated else None
    return {"user": user}


@router.post("/login", response={200: MeOut, 401: ErrorOut, 403: ErrorOut})
def login_view(request, payload: LoginIn):
    # This endpoint has no auth, so Ninja doesn't check CSRF for it. Check it here.
    if check_csrf(request) is not None:
        raise HttpError(403, "CSRF check failed. Call GET /api/auth/me first.")
    user = authenticate(request, username=payload.username, password=payload.password)
    if user is None:
        raise HttpError(401, "Wrong username or password.")
    login(request, user)
    return {"user": user}


@router.post("/logout", response={204: None}, auth=django_auth)
def logout_view(request):
    logout(request)
    return Status(204, None)

"""Endpoints for the admin app.

django_auth_is_staff lets in staff and superusers, and answers 401 to everyone else. It checks
CSRF on writes, like django_auth. Being staff only lets someone in: what they may do comes from
Django's model permissions, as in /admin/, so each endpoint checks one and answers 403 without
it. Superusers have every permission.
"""

from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from ninja import Router, Schema
from ninja.errors import HttpError
from ninja.security import django_auth_is_staff

router = Router(tags=["staff"], auth=django_auth_is_staff)


def require(request, *perms):
    """Answer 403 unless the user has one of these permissions."""
    if not any(request.user.has_perm(perm) for perm in perms):
        raise HttpError(403, "You don't have permission to do that.")


class StaffUserOut(Schema):
    id: int
    username: str
    is_active: bool
    is_staff: bool
    is_superuser: bool


class UserPatch(Schema):
    is_active: bool


# As in /admin/, change_user also lets someone view users.
VIEW = ("accounts.view_user", "accounts.change_user")


@router.get("/users", response=list[StaffUserOut])
def users(request):
    require(request, *VIEW)
    return get_user_model().objects.order_by("username")


@router.get("/users/{user_id}", response=StaffUserOut)
def user(request, user_id: int):
    require(request, *VIEW)
    return get_object_or_404(get_user_model(), id=user_id)


@router.patch("/users/{user_id}", response=StaffUserOut)
def update_user(request, user_id: int, payload: UserPatch):
    require(request, "accounts.change_user")
    target = get_object_or_404(get_user_model(), id=user_id)
    # Stricter than /admin/, where change_user can edit a superuser too.
    if target.is_superuser and not request.user.is_superuser:
        raise HttpError(403, "Only a superuser can change a superuser.")
    if target == request.user and not payload.is_active:
        raise HttpError(400, "You can't deactivate your own account.")
    target.is_active = payload.is_active
    target.save(update_fields=["is_active"])
    return target

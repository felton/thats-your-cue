"""Endpoints for the admin app. django_auth_is_staff lets in staff and superusers only, and
answers 401 to everyone else. It checks CSRF on writes, like django_auth."""

from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from ninja import Router, Schema
from ninja.errors import HttpError
from ninja.security import django_auth_is_staff

router = Router(tags=["staff"], auth=django_auth_is_staff)


class StaffUserOut(Schema):
    id: int
    username: str
    is_active: bool
    is_staff: bool


class UserPatch(Schema):
    is_active: bool


@router.get("/users", response=list[StaffUserOut])
def users(request):
    return get_user_model().objects.order_by("username")


@router.get("/users/{user_id}", response=StaffUserOut)
def user(request, user_id: int):
    return get_object_or_404(get_user_model(), id=user_id)


@router.patch("/users/{user_id}", response=StaffUserOut)
def update_user(request, user_id: int, payload: UserPatch):
    target = get_object_or_404(get_user_model(), id=user_id)
    if target == request.user and not payload.is_active:
        raise HttpError(400, "You can't deactivate your own account.")
    target.is_active = payload.is_active
    target.save(update_fields=["is_active"])
    return target

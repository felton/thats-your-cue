import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.test import Client


def make_staff(username, *perms):
    user = get_user_model().objects.create_user(
        username=username, password="s3cret-pass!", is_staff=True
    )
    user.user_permissions.set(Permission.objects.filter(codename__in=perms))
    return user


def logged_in(user, **kwargs):
    client = Client(**kwargs)
    client.force_login(user)
    return client


def deactivate(client, user):
    return client.patch(
        f"/api/staff/users/{user.id}", {"is_active": False}, content_type="application/json"
    )


@pytest.fixture
def boss(db):
    return get_user_model().objects.create_superuser(username="boss", password="s3cret-pass!")


def test_anonymous_gets_401(client, db):
    assert client.get("/api/staff/users").status_code == 401


def test_a_user_who_isnt_staff_gets_401(client_in):
    assert client_in.get("/api/staff/users").status_code == 401


def test_staff_without_permissions_gets_403(user):
    client = logged_in(make_staff("sam"))
    assert client.get("/api/staff/users").status_code == 403
    assert client.get(f"/api/staff/users/{user.id}").status_code == 403
    assert deactivate(client, user).status_code == 403


def test_view_permission_reads_but_cant_write(user):
    client = logged_in(make_staff("sam", "view_user"))
    response = client.get("/api/staff/users")
    assert response.status_code == 200
    assert [u["username"] for u in response.json()] == ["felix", "sam"]
    assert client.get(f"/api/staff/users/{user.id}").status_code == 200
    assert deactivate(client, user).status_code == 403
    user.refresh_from_db()
    assert user.is_active


def test_change_permission_reads_and_writes(user):
    client = logged_in(make_staff("sam", "change_user"))
    assert client.get("/api/staff/users").status_code == 200
    assert deactivate(client, user).status_code == 200
    user.refresh_from_db()
    assert not user.is_active


def test_change_permission_cant_change_a_superuser(boss):
    client = logged_in(make_staff("sam", "change_user"))
    assert deactivate(client, boss).status_code == 403
    boss.refresh_from_db()
    assert boss.is_active


def test_superuser_has_every_permission(boss, user):
    client = logged_in(boss)
    assert client.get("/api/staff/users").status_code == 200
    assert deactivate(client, user).status_code == 200


def test_write_needs_csrf(boss, user):
    client = logged_in(boss, enforce_csrf_checks=True)
    assert deactivate(client, user).status_code == 403

    client.get("/api/auth/me")  # sets the csrftoken cookie, as the admin app does
    response = client.patch(
        f"/api/staff/users/{user.id}",
        {"is_active": False},
        content_type="application/json",
        headers={"X-CSRFToken": client.cookies["csrftoken"].value},
    )
    assert response.status_code == 200


def test_nobody_can_deactivate_themselves(boss):
    assert deactivate(logged_in(boss), boss).status_code == 400

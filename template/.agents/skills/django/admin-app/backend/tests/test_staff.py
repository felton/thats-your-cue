import pytest
from django.contrib.auth import get_user_model
from django.test import Client


@pytest.fixture
def staff(db):
    return get_user_model().objects.create_user(
        username="sam", password="s3cret-pass!", is_staff=True
    )


def logged_in(user, **kwargs):
    client = Client(**kwargs)
    client.force_login(user)
    return client


def test_anonymous_gets_401(client, db):
    assert client.get("/api/staff/users").status_code == 401


def test_a_user_who_isnt_staff_gets_401(client_in):
    assert client_in.get("/api/staff/users").status_code == 401


def test_staff_lists_users(staff, user):
    response = logged_in(staff).get("/api/staff/users")
    assert response.status_code == 200
    assert [u["username"] for u in response.json()] == ["felix", "sam"]


def test_staff_write_needs_csrf(staff, user):
    client = logged_in(staff, enforce_csrf_checks=True)
    response = client.patch(
        f"/api/staff/users/{user.id}", {"is_active": False}, content_type="application/json"
    )
    assert response.status_code == 403

    client.get("/api/auth/me")  # sets the csrftoken cookie, as the admin app does
    response = client.patch(
        f"/api/staff/users/{user.id}",
        {"is_active": False},
        content_type="application/json",
        headers={"X-CSRFToken": client.cookies["csrftoken"].value},
    )
    assert response.status_code == 200
    user.refresh_from_db()
    assert not user.is_active


def test_staff_cant_deactivate_themselves(staff):
    response = logged_in(staff).patch(
        f"/api/staff/users/{staff.id}", {"is_active": False}, content_type="application/json"
    )
    assert response.status_code == 400

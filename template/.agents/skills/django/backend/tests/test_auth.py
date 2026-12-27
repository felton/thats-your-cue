import pytest

pytestmark = pytest.mark.django_db


def login(client, username="felix", password="s3cret-pass!"):
    client.get("/api/auth/me")
    token = client.cookies["csrftoken"].value
    return client.post(
        "/api/auth/login",
        {"username": username, "password": password},
        content_type="application/json",
        headers={"X-CSRFToken": token},
    )


def test_me_is_null_when_logged_out_and_sets_csrf_cookie(csrf_client):
    response = csrf_client.get("/api/auth/me")
    assert response.json() == {"user": None}
    assert "csrftoken" in response.cookies


def test_login_then_me(csrf_client, user):
    response = login(csrf_client)
    assert response.status_code == 200
    assert response.json()["user"]["username"] == "felix"
    assert csrf_client.get("/api/auth/me").json()["user"]["id"] == user.id


def test_login_wrong_password(csrf_client, user):
    response = login(csrf_client, password="nope")
    assert response.status_code == 401


def test_login_needs_csrf_token(csrf_client, user):
    response = csrf_client.post(
        "/api/auth/login",
        {"username": "felix", "password": "s3cret-pass!"},
        content_type="application/json",
    )
    assert response.status_code == 403


def test_logout(csrf_client, user):
    login(csrf_client)
    token = csrf_client.cookies["csrftoken"].value
    response = csrf_client.post("/api/auth/logout", headers={"X-CSRFToken": token})
    assert response.status_code == 204
    assert csrf_client.get("/api/auth/me").json() == {"user": None}

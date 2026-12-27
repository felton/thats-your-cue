import pytest
from django.test import override_settings


@pytest.fixture
def spa_dir(tmp_path):
    (tmp_path / "index.html").write_text("<!doctype html><title>app</title>")
    return tmp_path


def test_client_routes_get_index_html(client, spa_dir):
    with override_settings(SPA_DIR=spa_dir):
        response = client.get("/account")
    assert response.status_code == 200
    assert b"<title>app</title>" in response.content


def test_missing_build_explains_itself(client, tmp_path):
    with override_settings(SPA_DIR=tmp_path):
        response = client.get("/account")
    assert response.status_code == 404
    assert b"Vite dev server" in response.content


@pytest.mark.parametrize("path", ["/api/nope", "/assets/nope.js"])
def test_api_and_asset_paths_are_never_the_spa(client, spa_dir, path):
    with override_settings(SPA_DIR=spa_dir):
        assert client.get(path).status_code == 404


def test_admin_without_slash_redirects_to_the_admin(client, spa_dir):
    with override_settings(SPA_DIR=spa_dir):
        response = client.get("/admin")
    assert response.status_code == 301
    assert response["Location"] == "/admin/"


def test_paths_that_only_start_like_a_backend_path_are_the_spa(client, spa_dir):
    with override_settings(SPA_DIR=spa_dir):
        assert client.get("/administrators").status_code == 200

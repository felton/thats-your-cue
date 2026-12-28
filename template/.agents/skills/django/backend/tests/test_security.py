from django.test import override_settings


# settings.py turns the redirect on when DEBUG is off. Tests run with DEBUG on, so turn it on here.
@override_settings(SECURE_SSL_REDIRECT=True)
def test_http_redirects_to_https(client):
    response = client.get("/login")
    assert response.status_code == 301
    assert response["Location"] == "https://testserver/login"


@override_settings(SECURE_SSL_REDIRECT=True)
def test_health_probes_answer_over_http(client, db):
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/ready").status_code == 200

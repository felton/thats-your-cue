from django.db import OperationalError


def test_health_is_up_without_the_database(client):
    # No `db` fixture: pytest-django fails the test if the view touches the database.
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_ready_when_the_database_answers(client, db):
    response = client.get("/api/ready")
    assert response.status_code == 200
    assert response.json() == {"status": "ready", "error": None}


class BrokenConnection:
    def cursor(self):
        raise OperationalError("could not connect to server at db.internal as app")


def test_not_ready_when_the_database_fails(client, db, monkeypatch):
    monkeypatch.setattr("config.api.connections", {"default": BrokenConnection()})
    response = client.get("/api/ready")
    assert response.status_code == 503
    assert response.json() == {"status": "unavailable", "error": "OperationalError"}
    assert "db.internal" not in response.content.decode()

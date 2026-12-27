import pytest
from django.contrib.auth import get_user_model
from django.test import Client


@pytest.fixture
def user(db):
    return get_user_model().objects.create_user(username="felix", password="s3cret-pass!")


@pytest.fixture
def client_in(user):
    """A logged-in client. CSRF checks are off, as in Django's default test client."""
    client = Client()
    client.force_login(user)
    return client


@pytest.fixture
def csrf_client():
    """A client that enforces CSRF, like a real browser session."""
    return Client(enforce_csrf_checks=True)

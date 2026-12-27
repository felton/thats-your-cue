from django.contrib import admin
from django.contrib.auth import get_user_model

from apps.accounts.models import User


def test_project_uses_its_own_user_model():
    assert get_user_model() is User


def test_user_model_is_in_the_admin():
    assert admin.site.is_registered(User)

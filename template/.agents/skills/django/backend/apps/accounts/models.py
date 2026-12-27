from django.contrib.auth.models import AbstractUser


class User(AbstractUser):
    """The project's user model, with nothing added to Django's yet.

    It exists so fields can be added later. Django can't switch AUTH_USER_MODEL once a database
    has users in it, so a project sets its own model before its first migration. Refer to it as
    `settings.AUTH_USER_MODEL` in models and `get_user_model()` in code, never `auth.User`.
    """

"""`pnpm dev:user [username] [password]`: a superuser for local work, `admin` / `admin` by default.

It asks nothing, and running it again resets the password. The password is no secret, so it
refuses to touch anything but the local SQLite file in DEBUG.
"""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django  # noqa: E402

django.setup()

from django.conf import settings  # noqa: E402
from django.contrib.auth import get_user_model  # noqa: E402
from django.core.management import call_command  # noqa: E402

if not settings.DEBUG or os.environ.get("DATABASE_URL"):
    sys.exit(
        "dev:user is only for the local SQLite database, with DEBUG on and no DATABASE_URL.\n"
        "For any other database, run: uv --directory backend run manage.py createsuperuser"
    )

username, password = (*sys.argv[1:3], *["admin", "admin"][len(sys.argv[1:3]) :])
call_command("migrate", verbosity=0)
user, _ = get_user_model().objects.get_or_create(username=username)
user.is_active = user.is_staff = user.is_superuser = True
user.set_password(password)
user.save()
print(f"Log in as {username} with the password {password}, on the site or at /admin/.")

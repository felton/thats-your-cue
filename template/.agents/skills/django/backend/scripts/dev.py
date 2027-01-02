"""`pnpm dev` and `pnpm dev:backend`: migrate the local database, then run Django's dev server.

It migrates only the default SQLite file. A database in DATABASE_URL may be shared, so its
migrations stay a separate step, and runserver says when some are missing.
"""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django  # noqa: E402

django.setup()

from django.core.management import call_command, execute_from_command_line  # noqa: E402

# runserver starts this file again in a child process and reloads that one. Once is enough.
if not os.environ.get("DATABASE_URL") and os.environ.get("RUN_MAIN") != "true":
    call_command("migrate", verbosity=0)

execute_from_command_line(["manage.py", "runserver", *sys.argv[1:]])

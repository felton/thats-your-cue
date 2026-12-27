---
name: django
description: Add a Django + Django Ninja backend to this thats-your-cue project (API, session login, admin, database), or work on one that has it. Use when asked for an API, a backend, a login or accounts, a database, Django, or Python on the server.
---

# Django backend

This skill adds a Django backend next to the site, in a pnpm workspace: the site is `apps/web`, the backend is `backend/`. Django serves the API under `/api`, the admin under `/admin/`, and the site's SPA build for every other path, so production is one image. It needs **pnpm** and **uv**.

Check first: if `backend/` exists, the backend is in already. Skip to "Work on the backend".

## Add it

A new project: `pnpm make-it-yours --backend` (or `pnpm create thats-your-cue <dir> --backend`). It makes the workspace and adds the backend in one go.

An existing project, from its root, with every change committed:

```bash
node .agents/skills/django/add.mjs
pnpm install
pnpm check
```

`add.mjs` checks everything before it changes anything. It stops, listing every problem, when:

- `make-it-yours` hasn't run yet, it runs under npm, yarn or bun, or pnpm or uv isn't on the PATH
- git has uncommitted changes, or the project isn't a git repo. Git is the backup: the whole change shows in `git status`, and `git checkout . && git clean -fd` undoes it
- `backend/` exists, or the site's dev server already has a proxy
- `vite.config.ts`, `react-router.config.ts` or `app/routes.ts` no longer look like the template's
- a route, or `app/root.tsx`, exports a server `loader` or `action`

When it passes, it does this:

1. Makes the project a workspace with `.agents/skills/workspace/convert.mjs`, if it isn't one. The site moves to `apps/web`.
2. Copies `backend/` from this folder to the root, and adds `backend` to `pnpm-workspace.yaml`, so `pnpm check` runs its ruff, migrations check and pytest.
3. Copies `web/` into `apps/web`: the typed API client (`app/lib/api/`), `app/lib/auth.ts`, and the `login` and `account` pages, which it registers in `app/routes.ts` after the project's own routes.
4. Makes the site SPA-only (`ssr: false`), because Django serves its build. Removes the `start`, `build:spa` and `preview:spa` scripts.
5. Adds to `apps/web/vite.config.ts`: `envDir: "../.."`, so the site reads the root `.env` like Django, and a dev server proxy that forwards `/api`, `/admin` and `/static` to Django.
6. Adds `openapi-fetch` and `openapi-typescript` to `apps/web`, and leaves the generated API files out of oxfmt.
7. At the root: `dev:backend` and `api:types` scripts, `.env.example`, `docker-compose.yml`, the backend's entries in `.gitignore` and `.dockerignore`, the uv setup and Django's deploy check in `.github/workflows/ci.yml`, and a Backend section in `AGENTS.md`. The site's `AGENTS.md` gets its data, environment and deploy notes changed.
8. Deletes `apps/web/Dockerfile`. The image is `backend/Dockerfile`.
9. Updates `pnpm-lock.yaml` for the new packages, keeping every other version.

## When add.mjs stops

Fix what it lists and run it again, or make the change by hand:

- **Uncommitted changes:** commit or stash them.
- **A server `loader` or `action`:** there's no Node server once Django serves the site. Move the work into Django as an endpoint, and call it from a `clientLoader` or `clientAction` with the `api` client. Then run `add.mjs` again.
- **An edited `vite.config.ts`, `react-router.config.ts` or `app/routes.ts`:** make that file's change by hand, copying from a fresh project (`pnpm create thats-your-cue tmp --backend --yes` makes one), then the rest by hand too, following the list above. The three edits are: in `vite.config.ts`, `envDir: "../.."` and the `server.proxy` for `/api`, `/admin` and `/static` to `process.env.BACKEND_URL ?? "http://127.0.0.1:8000"`; in `react-router.config.ts`, `ssr: false`; in `app/routes.ts`, `route("login", "routes/login.tsx")` and `route("account", "routes/account.tsx")`.
- **A proxy or `backend/` that's already there:** the project has a backend of its own. Merging two backends is a design decision, not a script: ask the engineer.

## First run

```bash
uv --directory backend run manage.py migrate
uv --directory backend run manage.py createsuperuser
```

Then run Django and the site side by side, and open `http://localhost:5173/login`:

```bash
pnpm dev:backend
```

```bash
pnpm dev
```

## Work on the backend

```
backend/
├── config/          settings.py, api.py (the NinjaAPI and health checks), urls.py, views.py (the SPA), logging.py
├── apps/accounts/   the User model, and session login: GET /api/auth/me, POST /api/auth/login, POST /api/auth/logout
├── apps/<feature>/  one Django app per feature. Django apps, not the workspace's apps/
├── tests/           pytest, through Django's test client
├── scripts/         release.sh (migrate, collectstatic), entrypoint.sh (the image's)
└── Dockerfile       built from the root: Node builds apps/web, Python runs Django
apps/web/app/lib/api/   client.ts (typed client, adds the CSRF header), openapi.json and schema.d.ts (generated)
apps/web/app/lib/auth.ts   requireUser(request), for clientLoaders that need a login
```

- Run Django commands in `backend/` with `uv run` (`uv run manage.py shell`), or from the root with `uv --directory backend run …`. Add Python packages with `uv add <name>` in `backend/`.
- The user model is `accounts.User`. Use `get_user_model()` in code and `settings.AUTH_USER_MODEL` in foreign keys, never `auth.User`. Add fields to it and run `makemigrations`.
- Login is Django's session login, the same account as `/admin/`. The site calls `GET /api/auth/me` first, which sets the `csrftoken` cookie. `client.ts` sends it back as `X-CSRFToken` on every write.
- `pnpm check` fails when a model change has no migration, or when `apps/web/app/lib/api/openapi.json` doesn't match the API. Fix them with `uv run manage.py makemigrations` and `pnpm api:types`.

### Add a feature

1. In `backend/`: `uv run manage.py startapp <name> apps/<name>`. Set `name = "apps.<name>"` in its `apps.py`, and add it to `INSTALLED_APPS`.
2. Write models, then `uv run manage.py makemigrations`. Register them in `admin.py` to see them at `/admin/`.
3. Write Pydantic schemas (`ModelSchema` for output, `Schema` for input) and a `Router(auth=django_auth)` in `api.py`. Use `ninja.Status(code, value)` for responses other than 200. Keep logic that isn't HTTP in `services.py`. Mount the router in `config/api.py`.
4. Test it through the API with Django's test client, in `backend/tests/`.
5. Run `pnpm api:types`. Then, in a route's `clientLoader`, call `requireUser(request)` if it needs a login, and `api.GET("/api/<name>/…")`. `app/routes/account.tsx` is the example.

## Settings

Everything comes from environment variables, or from the root `.env`, which Vite and Django both read (real variables win). With nothing set, Django runs in DEBUG with `backend/db.sqlite3`. `.env.example` lists every variable.

In production (`DEBUG=false`), set `SECRET_KEY`, `DATABASE_URL` (Postgres: `postgres://user:pass@host:5432/name`), `ALLOWED_HOSTS` and `CSRF_TRUSTED_ORIGINS`. Then:

- http redirects to https, except `/api/health` and `/api/ready`. Cookies are secure, and the proxy in front sets `X-Forwarded-Proto`.
- HSTS is off until `SECURE_HSTS_SECONDS` is set. Raise it to `31536000` once https works everywhere.
- Logs are one JSON object per line on stdout. `LOG_FORMAT=text` changes that.

`pnpm --filter ./backend check:deploy` runs Django's deploy check with whatever is set. CI runs it with production values.

## Deploy

The image is `backend/Dockerfile`, built from the root:

```bash
docker build -f backend/Dockerfile .
```

`docker compose up --build` runs it with Postgres at `http://localhost:8000`.

- **Health checks:** `/api/health` is liveness. It answers while the process is up, without touching the database. `/api/ready` is readiness: it checks the database and returns 503 when it's down. Point the platform's probes at them.
- **Release step:** the image runs `backend/scripts/release.sh` (`migrate`, then `collectstatic`) before the server starts. With several copies of the app, or a platform release phase, run `sh scripts/release.sh` once there and set `RUN_RELEASE_ON_START=false`.
- **A database made before `accounts.User`:** one created by another Django project, or before this backend, can't be migrated. Start a fresh one.

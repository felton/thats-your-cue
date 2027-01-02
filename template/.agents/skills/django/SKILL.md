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
pnpm fmt
pnpm check
```

`add.mjs` checks everything before it changes anything. It stops, listing every problem, when:

- `make-it-yours` hasn't run yet, it runs under npm, yarn or bun, or pnpm or uv isn't on the PATH
- git has uncommitted changes, or the project isn't a git repo. Git is the backup: the whole change shows in `git status`, and `git checkout . && git clean -fd` undoes it
- `backend/` or `packages/api` exists, or the site's dev server already has a proxy
- `vite.config.ts`, `react-router.config.ts` or `app/routes.ts` no longer look like the template's
- a route, or `app/root.tsx`, exports a server `loader` or `action`

When it passes, it does this:

1. Makes the project a workspace with `.agents/skills/workspace/convert.mjs`, if it isn't one. The site moves to `apps/web`, and its components and theme to `packages/ui`.
2. Copies `backend/` and `packages/api`, the typed API client every frontend shares, from this folder to the root. Adds `backend` to `pnpm-workspace.yaml`, so `pnpm check` runs its ruff, migrations check and pytest.
3. Copies `web/` into `apps/web`: the `login` and `account` pages, which it registers in `app/routes.ts` after the project's own routes.
4. Makes the site SPA-only (`ssr: false`), because Django serves its build. Removes the `start`, `build:spa` and `preview:spa` scripts.
5. Adds to `apps/web/vite.config.ts`: `envDir: "../.."`, so the site reads the root `.env` like Django, a fixed port (5173), and a dev server proxy that forwards `/api`, `/admin` and `/static` to Django.
6. Adds `@workspace/api` (`packages/api`) to the site's dependencies.
7. At the root: `dev` for Django and every frontend, `dev:web`, `dev:backend`, `dev:user`, `add:frontend` and `api:types` scripts, `.env.example`, `docker-compose.yml`, the backend's entries in `.gitignore` and `.dockerignore`, the uv setup and Django's deploy check in `.github/workflows/ci.yml`, and a Backend section in `AGENTS.md`. The site's `AGENTS.md` gets its data, environment and deploy notes changed.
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
pnpm dev:user
pnpm dev
```

`pnpm dev` runs Django and every frontend. Open `http://localhost:5173/login` and log in as `admin` with the password `admin`. `pnpm dev:user <username> <password>` makes another superuser, or resets a password.

- Both commands migrate the local SQLite file first. With `DATABASE_URL` set, `pnpm dev` leaves migrations to you (`uv --directory backend run manage.py migrate`), and `pnpm dev:user` refuses: use `manage.py createsuperuser` there.
- `pnpm dev` stays in the foreground. To run one part, use `pnpm dev:backend` or `pnpm dev:web`.
- The ports are fixed: 8000 for Django, 5173 for the site, and the next ones for further frontends. If one is taken, `pnpm dev` stops.

## Work on the backend

```
backend/
├── config/          settings.py, api.py (the NinjaAPI and health checks), urls.py, views.py (the SPA), logging.py
├── apps/accounts/   the User model, and session login: GET /api/auth/me, POST /api/auth/login, POST /api/auth/logout
├── apps/<feature>/  one Django app per feature. Django apps, not the workspace's apps/
├── tests/           pytest, through Django's test client
├── scripts/         dev.py and dev_user.py (local work), release.sh (migrate, collectstatic), entrypoint.sh (the image's)
└── Dockerfile       built from the root: Node builds apps/web, Python runs Django
packages/api/src/   @workspace/api, shared by every frontend:
├── client.ts       api, the typed client. It adds the CSRF header
├── auth.ts         requireUser(request), for clientLoaders that need a login
└── openapi.json, schema.d.ts   generated by pnpm api:types
```

- Run Django commands in `backend/` with `uv run` (`uv run manage.py shell`), or from the root with `uv --directory backend run …`. Add Python packages with `uv add <name>` in `backend/`.
- The user model is `accounts.User`. Use `get_user_model()` in code and `settings.AUTH_USER_MODEL` in foreign keys, never `auth.User`. Add fields to it and run `makemigrations`.
- Login is Django's session login, the same account as `/admin/`. The site calls `GET /api/auth/me` first, which sets the `csrftoken` cookie. `client.ts` sends it back as `X-CSRFToken` on every write.
- `pnpm check` fails when a model change has no migration, or when `packages/api/src/openapi.json` doesn't match the API. Fix them with `uv run manage.py makemigrations` and `pnpm api:types`.

### Add a feature

1. In `backend/`: `uv run manage.py startapp <name> apps/<name>`. Set `name = "apps.<name>"` in its `apps.py`, and add it to `INSTALLED_APPS`.
2. Write models, then `uv run manage.py makemigrations`. Register them in `admin.py` to see them at `/admin/`.
3. Write Pydantic schemas (`ModelSchema` for output, `Schema` for input) and a `Router(auth=django_auth)` in `api.py`. Use `ninja.Status(code, value)` for responses other than 200. Keep logic that isn't HTTP in `services.py`. Mount the router in `config/api.py`.
4. Test it through the API with Django's test client, in `backend/tests/`.
5. Run `pnpm api:types`. Then, in a route's `clientLoader`, call `requireUser(request)` if it needs a login, and `api.GET("/api/<name>/…")`. `app/routes/account.tsx` is the example.

## Add another frontend

Use this for a second site on the same backend that is deployed on its own address, such as an admin app at `admin.example.com`. From the root, with every change committed:

```bash
pnpm add:frontend admin --staff
```

The name is the folder in `apps/`. `--staff` adds example pages that list and deactivate users, with their staff-only endpoints and tests. Leave it out for a frontend that isn't for staff. Like `add.mjs`, the script checks first, and lists what's in the way without changing anything.

It does this:

1. Copies `apps/web` to `apps/<name>`, without what's in `packages/ui`, which both share. It leaves out the site's pages, and adds a home page that needs a login next to the login page. `app/lib/site.ts` gets the app's own name.
2. Gives its dev server the next free port from 5174, and a proxy for `/api` only. Django's admin stays on the site's dev server.
3. Writes its `Dockerfile` and `nginx.conf.template`.
4. Adds a `dev:<name>` script to the root `package.json`, and the app to release-please, with tags like `<name>-v0.2.0`.
5. Adds it to `docker-compose.yml`, on port 8001 for the first, 8002 for the second, and so on.
6. With `--staff`: adds `backend/apps/accounts/staff.py`, mounted at `/api/staff`, its tests, and the pages at `/users`.
7. Installs, regenerates the API types with `--staff`, and runs `pnpm check`.

`pnpm dev` runs it with the rest. Open the address the script printed. A `pnpm dev:user` account is staff.

In dev, Django trusts the origins of ports 5173 to 5182 for its CSRF check. If the root `.env` sets `CSRF_TRUSTED_ORIGINS`, that replaces the default, so logging in to the new app answers 403 until its origin is in the list.

Don't deploy it at the path `/admin`: that's Django's own admin.

**Staff and permissions.** In Django, `is_staff` only lets someone in, as it does for `/admin/`. What they can do comes from model permissions, which you grant in `/admin/` to a user or a group, and superusers have them all. The staff router uses Django Ninja's `django_auth_is_staff`, which answers 401 to anyone who isn't staff and checks CSRF on writes. Each endpoint then checks a permission and answers 403 without it: `accounts.view_user` (or `change_user`) to read users, and `accounts.change_user` to change one. Only a superuser can change a superuser, which is stricter than `/admin/`. These checks in Django are the protection, and the admin app's error pages only explain them. Give every new staff endpoint a permission check, and test it as `backend/tests/test_staff.py` does.

**Deploy.** Build the image from the root:

```bash
docker build -f apps/admin/Dockerfile -t admin .
```

- The image serves the SPA build with nginx and forwards `/api` to Django, so the browser sees one origin: no CORS, and no shared cookie domain. `apps/web` and `backend/` stay one image.
- Run it with `BACKEND_URL` set to Django's address on the private network, such as `http://backend:8000`, with no path. nginx forwards the browser's Host, so the address has to reach Django directly, not through a platform router that picks the service by Host.
- On Django, add the admin's host to `ALLOWED_HOSTS` and its origin to `CSRF_TRUSTED_ORIGINS`, next to the site's: `ALLOWED_HOSTS=example.com,admin.example.com` and `CSRF_TRUSTED_ORIGINS=https://example.com,https://admin.example.com`.
- nginx passes on `X-Forwarded-Proto` from the platform's https proxy in front of it. If nothing in front sets it, Django sees http and redirects to https.
- The site and the admin app keep separate logins, one per address.

### A project from template 0.4.0

There the components and the API client are in `apps/web`, and the root has fewer scripts. Move it to the current layout before the first `pnpm add:frontend`. Start with every change committed, run everything from the project's root, and commit after each step.

1. Make a fresh project to copy from, and take its skills and its `restyle` script:

   ```bash
   pnpm create thats-your-cue ../fresh --backend --yes
   ```

   ```bash
   cp -R ../fresh/.agents/skills/workspace ../fresh/.agents/skills/django .agents/skills/ && cp ../fresh/packages/ui/scripts/restyle.mjs apps/web/scripts/restyle.mjs
   ```

2. Move the components and the theme to `packages/ui`:

   ```bash
   node .agents/skills/workspace/shared-ui.mjs
   ```

3. Move the API client to `packages/api`:

   ```bash
   cp -R .agents/skills/django/packages/api packages/ && git mv -f apps/web/app/lib/api/client.ts apps/web/app/lib/api/openapi.json apps/web/app/lib/api/schema.d.ts packages/api/src/ && git rm -q apps/web/app/lib/auth.ts
   ```

   ```bash
   grep -rlE '"~/lib/(api/client|auth)"' apps/web/app | xargs perl -pi -e 's#"~/lib/(api/client|auth)"#"\@workspace/api"#'
   ```

   ```bash
   pnpm --filter ./apps/web remove openapi-fetch openapi-typescript && pnpm --filter ./apps/web add "@workspace/api@workspace:*"
   ```

   In `apps/web/.oxfmtrc.json`, delete the two `app/lib/api/…` entries. In `apps/web/AGENTS.md`, the client and `requireUser` now come from `@workspace/api`.

4. Update the backend's dev scripts:

   ```bash
   cp ../fresh/backend/scripts/dev.py ../fresh/backend/scripts/dev_user.py backend/scripts/ && cp ../fresh/backend/tests/test_openapi.py backend/tests/
   ```

   Copy the `dev`, `dev:user` and `api:types` scripts from `../fresh/backend/package.json`, and `DEV_ORIGINS` and `CSRF_TRUSTED_ORIGINS` from `../fresh/backend/config/settings.py`. From `../fresh/package.json`, copy `dev` and the root scripts this project doesn't have. From `../fresh/apps/web/vite.config.ts`, copy `port` and `strictPort`. From `../fresh/AGENTS.md`, copy the command tables.

5. Run `pnpm install && pnpm api:types && pnpm fmt && pnpm check`, commit, and delete `../fresh`.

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

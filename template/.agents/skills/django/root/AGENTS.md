## Backend

`backend/` is a Django + Django Ninja backend: the API, session login, the admin and the database. It's a workspace package, so `pnpm check` at the root runs its ruff, migrations check and pytest. In production, Django serves the site's SPA build, so `apps/web` has no server of its own (`ssr: false`).

| Command                                | What it does                                                      |
| -------------------------------------- | ----------------------------------------------------------------- |
| `pnpm dev:backend`                     | Django's dev server at `http://127.0.0.1:8000`                    |
| `pnpm api:types`                       | Regenerates the site's API types from the Ninja schema            |
| `pnpm --filter ./backend check:deploy` | Django's deploy check, with whatever production variables are set |

- Run `pnpm dev` and `pnpm dev:backend` side by side. The site's dev server forwards `/api`, `/admin` and `/static` to Django, so the browser sees one origin.
- Run Django commands in `backend/` with `uv run` (`uv run manage.py makemigrations`), or from the root with `uv --directory backend run …`. Add Python dependencies with `uv add <name>` in `backend/`. uv locks them in `backend/uv.lock`.
- `backend/apps/` holds Django apps (`accounts`, then one per feature). They aren't the workspace's `apps/`.
- The user model is `accounts.User`. Use `get_user_model()` in code and `settings.AUTH_USER_MODEL` in foreign keys, never `auth.User`.
- After changing models, run `uv run manage.py makemigrations`. After changing endpoints or schemas, run `pnpm api:types`. `pnpm check` fails if either is forgotten.
- One `.env` at the root, which both Vite and Django read. See `.env.example`.
- The image is `backend/Dockerfile`, built from the root: `docker build -f backend/Dockerfile .` Its Node stage builds `apps/web`, and Django serves it. `docker compose up --build` adds Postgres.
- To add a feature, an endpoint or a deploy, read `.agents/skills/django/SKILL.md`.

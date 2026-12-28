# syntax=docker/dockerfile:1

# One image runs the whole app: Django serves the API, the admin and the
# frontend's SPA build. Build it from the repo root, so the workspace's
# lockfile and apps/web are in the context:
#   docker build -f backend/Dockerfile .
# `docker compose up` adds Postgres.

# 1. Build the frontend into apps/web/build/client.
# corepack installs the pnpm version pinned in the root package.json's
# "packageManager".
FROM node:24-alpine AS frontend
RUN npm install -g corepack@latest && corepack enable
WORKDIR /repo
# Fetching from the lockfile alone keeps the download cached until it changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm fetch --store-dir /pnpm/store
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --offline --store-dir /pnpm/store \
      --filter "{./apps/web}..."
RUN pnpm --filter ./apps/web build

# 2. Run Django with uvicorn.
FROM python:3.14-slim
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
ENV PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/venv \
    PATH="/venv/bin:$PATH" \
    DEBUG=false \
    SPA_DIR=/app/spa
WORKDIR /app/backend

# Dependencies first, so code changes don't reinstall them.
COPY backend/pyproject.toml backend/uv.lock backend/.python-version ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --extra postgres --no-install-project

COPY backend/ ./
COPY --from=frontend /repo/apps/web/build/client /app/spa
RUN SECRET_KEY=collectstatic-only python manage.py collectstatic --noinput \
    && useradd --create-home app && chown -R app /app/backend
USER app

EXPOSE 8000
# Set SECRET_KEY and DATABASE_URL when you run it. The entrypoint runs the release step
# (scripts/release.sh: migrate, then collectstatic) and then the server. Where the platform has
# its own release phase, run scripts/release.sh there and set RUN_RELEASE_ON_START=false.
ENTRYPOINT ["/app/backend/scripts/entrypoint.sh"]
CMD ["uvicorn", "config.asgi:application", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips=*"]

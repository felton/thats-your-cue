# syntax=docker/dockerfile:1

# The admin app: its SPA build, served by nginx, which forwards /api to Django.
# Build from the workspace root:
#   docker build -f apps/admin/Dockerfile .
# Run it with BACKEND_URL set to Django's address on the private network, such
# as http://backend:8000, without a path or a trailing slash.

FROM node:24-alpine AS build
RUN npm install -g corepack@latest && corepack enable
WORKDIR /repo
# Fetching from the lockfile alone keeps the download cached until it changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm fetch --store-dir /pnpm/store
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --offline --store-dir /pnpm/store \
      --filter "{./apps/admin}..."
RUN pnpm --filter ./apps/admin build

# nginx fills in templates/*.template from the environment when it starts.
# The filter limits that to BACKEND_URL, so nginx's own $variables stay.
FROM nginx:1.30-alpine
ENV NGINX_ENVSUBST_FILTER=BACKEND_URL
COPY apps/admin/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /repo/apps/admin/build/client /usr/share/nginx/html

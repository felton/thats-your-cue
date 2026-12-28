# syntax=docker/dockerfile:1

# Build from the workspace root, so the lockfile and shared packages are in
# the context:
#   docker build -f apps/web/Dockerfile .
# For another app, copy this file to apps/<name>/Dockerfile and change APP.
ARG APP=apps/web

# corepack installs the pnpm version pinned in the root package.json's
# "packageManager". It's installed explicitly because Node 25+ no longer
# bundles it.
FROM node:24-alpine AS base
RUN npm install -g corepack@latest && corepack enable
WORKDIR /repo

# All dependencies, for the build
FROM base AS build
ARG APP
# Fetching from the lockfile alone keeps the download cached until it changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm fetch --store-dir /pnpm/store
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --offline --store-dir /pnpm/store \
      --filter "{./${APP}}..."
RUN pnpm --filter "./${APP}" build

# Production dependencies only, for the app and the workspace packages it uses
FROM base AS prod-deps
ARG APP
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm fetch --prod --store-dir /pnpm/store
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --offline --prod --store-dir /pnpm/store \
      --filter "{./${APP}}..."

# Runtime: no pnpm needed, `npm run` just executes the "start" script. The
# workspace keeps its layout, because the app's node_modules links into the
# root one and into packages/.
FROM node:24-alpine
ARG APP
ENV NODE_ENV=production
COPY --from=prod-deps /repo /repo
COPY --from=build /repo/${APP}/build /repo/${APP}/build
WORKDIR /repo/${APP}
EXPOSE 3000
CMD ["npm", "run", "start"]

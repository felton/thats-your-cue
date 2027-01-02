---
name: workspace
description: Turn this thats-your-cue project into a pnpm workspace (monorepo) with the app in apps/web, or add an app or a shared package to one. Use when asked for a monorepo, a workspace, a second app, or code shared between apps.
---

# Workspace

A pnpm workspace keeps several apps and shared packages in one repo, with one lockfile. This skill turns a single-app project into one, and says how to grow it. It works with pnpm only: npm doesn't support `workspace:*`, and each package manager sets up workspaces its own way.

Check first: if `pnpm-workspace.yaml` exists, the project is a workspace already. Skip to "The shared UI package", "Add a shared package" or "Add another app".

## Convert the project

Start from a clean working tree, so the move is one reviewable commit. From the project root:

```bash
node .agents/skills/workspace/convert.mjs
pnpm install
pnpm fmt
pnpm check
pnpm build
```

It stops before changing anything if a component in `app/components/ui` imports the app's own code, or `app/app.css` points to a file by relative path, because neither can move to a shared package.

`convert.mjs` does this (`pnpm make-it-yours --workspace` runs the same script for a new project):

1. Deletes `node_modules`. The install at the root rebuilds it.
2. Moves the app into `apps/web`. These stay at the root: `.git`, `.github`, `.agents`, `.claude`, `.vscode`, `.idea`, `.nvmrc`, `LICENSE`, `README.md`, `skills-lock.json` and the release-please files.
3. Writes the root files from `root/` in this folder: `package.json`, `pnpm-workspace.yaml`, `AGENTS.md`, `CLAUDE.md`, `.gitignore`, `.dockerignore`, `.github/workflows/ci.yml` and `packages/README.md`, which starts the empty `packages/` folder. It moves `packageManager` from the app's `package.json` to the root one.
4. Replaces `apps/web/Dockerfile` with `app/Dockerfile` from this folder, which builds from the root, and deletes the app's `.dockerignore`.
5. Moves `pnpm-lock.yaml` to the root and renames its `.` importer to `apps/web`, so every version stays as it was.
6. Moves the shadcn components, the theme, the theme toggle and `cn` to `packages/ui`, and points the site's imports at it. See "The shared UI package".
7. Renames the `.` entry in `release-please-config.json` and `.release-please-manifest.json` to `apps/web`, keeping its settings and version. Tags stay `vX.Y.Z`.

Afterwards, run commands from the root: `pnpm dev`, `pnpm build`, `pnpm check`, `pnpm fmt`, `pnpm restyle`. Run the app's other scripts in `apps/web`, such as `cd apps/web && pnpm favicon`. Build the image from the root with `docker build -f apps/web/Dockerfile .`

The app's `AGENTS.md` moves with it and is still right for work inside `apps/web`. Skills stay in the root `.agents/skills/`.

If a step fails partway, `git status` shows what moved. `git checkout . && git clean -fd` puts the project back.

## The shared UI package

`packages/ui` (`@workspace/ui`) is the look of every app in the workspace:

| Import                            | What it is                                      |
| --------------------------------- | ----------------------------------------------- |
| `@workspace/ui/components/<name>` | The shadcn components                           |
| `@workspace/ui/theme-toggle`      | The Light / Dark / System menu                  |
| `@workspace/ui/lib/utils`         | `cn`                                            |
| `@workspace/ui/lib/theme`         | `themeScript`, for `app/root.tsx`               |
| `@workspace/ui/hooks/<name>`      | Hooks that components bring with them           |
| `@workspace/ui/globals.css`       | The theme, imported by each app's `app/app.css` |

- **Restyle every app:** `pnpm restyle <style>` or `pnpm restyle --preset <code>` from the root.
- **Change a color in every app:** edit its token in `packages/ui/src/styles/globals.css`. **In one app:** override the token in that app's `app/app.css`, below the import.
- **Add a component:** run `pnpm dlx shadcn@latest add <name>` in an app's folder. It lands in `packages/ui`. If it asks to overwrite a component that's there already, answer no to keep yours.
- A component that only one app needs, or that uses an app's own code, goes in that app's `app/components/`.

A workspace made before `packages/ui` existed has its components in `apps/web`. `node .agents/skills/workspace/shared-ui.mjs` moves them. It needs `packages/ui/scripts/restyle.mjs` from a fresh workspace (`pnpm create thats-your-cue <dir> --workspace --yes` makes one), copied over `apps/web/scripts/restyle.mjs` first.

## Add a shared package

1. Create `packages/<name>/package.json` with a scoped name, `"private": true`, `"type": "module"` and an `exports` field. A package used only inside this repo can export its TypeScript source, such as `"exports": { ".": "./src/index.ts" }`, because Vite compiles it.
2. Give it a `check` script if it has tests or types to check. `pnpm check` at the root runs every `check`.
3. Depend on it from the app: `pnpm --filter ./apps/web add @scope/<name>@workspace:*`.

## Add another app

Use this for a second app that is built and deployed on its own, such as an admin site.

With the Django backend (`backend/` exists), run `pnpm add:frontend <name>` instead ("Add another frontend" in `.agents/skills/django/SKILL.md`): the app shares the backend's API client and login.

1. Create `apps/<name>` with its own `package.json` and `dev`, `build` and `check` scripts. `pnpm dev`, `pnpm build` and `pnpm check` at the root pick it up. Give its dev server a port of its own. For the shared look, add `"@workspace/ui": "workspace:*"` to its dependencies, and copy `app/app.css` and `components.json` from `apps/web`.
2. Copy `.agents/skills/workspace/app/Dockerfile` to `apps/<name>/Dockerfile` and change `ARG APP=apps/web` to `ARG APP=apps/<name>`. Change the last stage if the app doesn't start with `npm run start` on port 3000. Build it from the root: `docker build -f apps/<name>/Dockerfile .`
3. Add `apps/<name>` to `packages` in `release-please-config.json`, with `"release-type": "node"` and `"component": "<name>"`, and to `.release-please-manifest.json` at `0.1.0`. Its tags are then `<name>-vX.Y.Z`. Once a second app is released, set `"include-component-in-tag": true` on `apps/web` too, so the two apps' tags can't clash.
4. To run only its dev server from the root, add a script to the root `package.json`, such as `"dev:admin": "pnpm --filter ./apps/admin dev"`.

CI needs no change. `pnpm check` and `pnpm build` cover every app and package.

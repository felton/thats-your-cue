# Workspace

A pnpm workspace (monorepo). The site is `apps/web`, made from the thats-your-cue template. Its own `AGENTS.md` has the commands, layout and conventions for working on it.

| Folder        | What it is                                        |
| ------------- | ------------------------------------------------- |
| `apps/web`    | The site                                          |
| `apps/<name>` | Further apps, each deployed on its own            |
| `packages/ui` | The components and theme that every app shares    |
| `packages/*`  | Code shared between apps, used with `workspace:*` |

## Commands

Run these from the root. **`pnpm check` must pass before a task is done.** CI runs the same command.

| Command                        | What it does                                   |
| ------------------------------ | ---------------------------------------------- |
| `pnpm dev`                     | Every app's dev server, each line labeled      |
| `pnpm dev:web`                 | Only the site's. Takes flags, such as `--host` |
| `pnpm build`                   | Builds every app and package                   |
| `pnpm check`                   | Every app's and package's `check`              |
| `pnpm fmt`                     | Formats every app and package                  |
| `pnpm restyle <style>`         | Switches the shadcn/ui style of every app      |
| `pnpm restyle --preset <code>` | Applies a shadcn/ui preset to every app        |

Run any other script in its folder (`cd apps/web && pnpm favicon`) or with `pnpm --filter ./apps/web <script>`.

## Rules

- pnpm only. There is one lockfile, `pnpm-lock.yaml` at the root, and `packageManager` in the root `package.json` pins the version.
- Components, colors and fonts that every app shares are in `packages/ui` (`@workspace/ui`). To give one app its own color, override the token in that app's `app/app.css`.
- Install a dependency in the folder that uses it: `pnpm --filter ./apps/web add <name>`.
- Each app has its own `Dockerfile`, built from the root so it can see the lockfile and shared packages: `docker build -f apps/web/Dockerfile .`
- Skills are in `.agents/skills/`. To add an app or a shared package, read `.agents/skills/workspace/SKILL.md`.

# Workspace

A pnpm workspace (monorepo). The site is `apps/web`, made from the thats-your-cue template. Its own `AGENTS.md` has the commands, layout and conventions for working on it.

| Folder        | What it is                                        |
| ------------- | ------------------------------------------------- |
| `apps/web`    | The site                                          |
| `apps/<name>` | Further apps, each deployed on its own            |
| `packages/*`  | Code shared between apps, used with `workspace:*` |

## Commands

Run these from the root. **`pnpm check` must pass before a task is done.** CI runs the same command.

| Command      | What it does                      |
| ------------ | --------------------------------- |
| `pnpm dev`   | The site's dev server             |
| `pnpm build` | Builds every app and package      |
| `pnpm check` | Every app's and package's `check` |
| `pnpm fmt`   | Formats every app and package     |

Run any other script in its folder (`cd apps/web && pnpm restyle mira`) or with `pnpm --filter ./apps/web <script>`.

## Rules

- pnpm only. There is one lockfile, `pnpm-lock.yaml` at the root, and `packageManager` in the root `package.json` pins the version.
- Install a dependency in the folder that uses it: `pnpm --filter ./apps/web add <name>`.
- Each app has its own `Dockerfile`, built from the root so it can see the lockfile and shared packages: `docker build -f apps/web/Dockerfile .`
- Skills are in `.agents/skills/`. To add an app or a shared package, read `.agents/skills/workspace/SKILL.md`.

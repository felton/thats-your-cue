# packages

Code shared between the apps in `apps/` goes here, one folder per package. `pnpm-workspace.yaml` lists both `apps/*` and `packages/*`, so pnpm links every folder here that has a `package.json`.

`packages/ui` is there from the start: the shadcn components and the theme, as `@workspace/ui`.

To add a package:

1. Create `packages/<name>/package.json` with a scoped name such as `@my-site/dates`, `"private": true`, `"type": "module"` and `"exports": { ".": "./src/index.ts" }`. Vite compiles the TypeScript, so the package needs no build step.
2. Use it from an app: `pnpm --filter ./apps/web add @my-site/dates@workspace:*`.
3. Give it a `check` script if it has tests or types to check. `pnpm check` at the root runs every package's `check`.

An app that is built and deployed on its own goes in `apps/` instead, next to `apps/web`. `.agents/skills/workspace/SKILL.md` covers adding both.

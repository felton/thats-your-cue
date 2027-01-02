#!/usr/bin/env node
// Adds the Django + Django Ninja backend to a project made from the
// thats-your-cue template. Run it from the project root:
//   node .agents/skills/django/add.mjs
// `make-it-yours --backend` runs it too. No dependencies, so it runs before
// `pnpm install`. See SKILL.md next to it.
//
// It checks everything first. If anything is in the way, it lists every
// problem and exits without changing a file. Otherwise it makes the project a
// pnpm workspace (if it isn't one), copies backend/ and packages/api (the typed
// API client) to the root and the login and account pages into apps/web, and
// edits the config.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { shareUi, sharedUiProblems } from "../workspace/shared-ui.mjs";

const APP = "apps/web";
const skill = import.meta.dirname;
const from = (...parts) => path.join(skill, ...parts);
// make-it-yours passes this for a brand-new project, which may have no git
// repo yet, or one with everything uncommitted. It skips only the git check.
const newProject = process.argv.includes("--new-project");
const quiet = process.argv.includes("--quiet");

const read = (file) => readFileSync(file, "utf8");
const readJson = (file) => JSON.parse(read(file));
const writeJson = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
const runs = (command) =>
  spawnSync(command, ["--version"], { stdio: "ignore", shell: process.platform === "win32" })
    .status === 0;

if (!existsSync("package.json") || !existsSync(path.join(".agents", "skills", "django"))) {
  console.error("django: run this from the project root.");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 1. Checks. Nothing changes until every one passes.
// ---------------------------------------------------------------------------
const problems = [];
const workspace = existsSync("pnpm-workspace.yaml");
// Where the app is now. A single-app project moves to apps/web first.
const app = workspace ? APP : ".";
const inApp = (...parts) => path.join(app, ...parts);

if (existsSync(inApp("scripts", "make-it-yours.mjs"))) {
  problems.push(
    "This is a fresh copy of the template. Run make-it-yours first: pnpm make-it-yours --backend.",
  );
}
if (workspace && !existsSync(inApp("package.json"))) {
  problems.push(
    `This is a workspace, but the site isn't in ${APP}. The backend expects the template's layout.`,
  );
}

// pnpm and uv.
const agent = process.env.npm_config_user_agent?.match(/^(npm|pnpm|yarn|bun)\//)?.[1];
if (agent && agent !== "pnpm")
  problems.push(`The backend needs pnpm, and this ran under ${agent}.`);
const otherLockfile = ["package-lock.json", "yarn.lock", "bun.lock", "bun.lockb"].find((file) =>
  existsSync(inApp(file)),
);
if (otherLockfile)
  problems.push(
    `${inApp(otherLockfile)} belongs to another package manager. The backend needs pnpm.`,
  );
if (!runs("pnpm"))
  problems.push("pnpm isn't on the PATH. Install it: https://pnpm.io/installation");
if (!runs("uv"))
  problems.push(
    "uv isn't on the PATH. Install it: https://docs.astral.sh/uv/getting-started/installation/",
  );

// Git is the backup: everything this script changes shows in `git status`.
if (!newProject) {
  const git = spawnSync("git", ["status", "--porcelain"], { encoding: "utf8" });
  if (git.status !== 0) {
    problems.push(
      "This isn't a git repository. Commit the project first, so git can undo the change.",
    );
  } else if (git.stdout.trim()) {
    problems.push(
      "There are uncommitted changes. Commit or stash them first, so the backend lands as one reviewable change.",
    );
  }
}

// Something is there already.
for (const dir of ["backend", "packages/api"]) {
  if (existsSync(dir)) problems.push(`${dir}/ exists already.`);
}

// The login and account pages use the shared components. A workspace from
// before packages/ui existed gets it now. convert.mjs does it for a new one.
const shareFirst = workspace && !existsSync("packages/ui");
if (shareFirst && existsSync(inApp("package.json"))) problems.push(...sharedUiProblems(APP));

// The files this script edits must still look the way it expects.
const vitePath = inApp("vite.config.ts");
const VITE_PLUGINS = "  plugins: [tailwindcss(), reactRouter()],\n";
const VITE_END = "  resolve: {\n    tsconfigPaths: true,\n  },\n});\n";
const vite = existsSync(vitePath) ? read(vitePath) : "";
if (!vite) {
  problems.push(`${vitePath} is missing.`);
} else {
  if (/["']\/api["']/.test(vite) || /\bproxy\s*:/.test(vite)) {
    problems.push(`${vitePath} already has a dev server proxy, so something else serves /api.`);
  } else if (
    !vite.includes(VITE_PLUGINS) ||
    !vite.endsWith(VITE_END) ||
    /\b(server|envDir)\s*:/.test(vite)
  ) {
    problems.push(
      `${vitePath} doesn't match the template's, so the proxy and envDir can't be added automatically.`,
    );
  }
}

const rrPath = inApp("react-router.config.ts");
const RR_SPA =
  /\/\/ Server-rendered by default\.[^\n]*\n(\/\/[^\n]*\n)*const spa = process\.env\.SPA === "true";\n\n/;
const rr = existsSync(rrPath) ? read(rrPath) : "";
if (!rr || !RR_SPA.test(rr) || !rr.includes("  ssr: !spa,\n")) {
  problems.push(
    `${rrPath} doesn't match the template's, so it can't be switched to ssr: false automatically.`,
  );
}

const routesPath = inApp("app", "routes.ts");
const ROUTES_IMPORT = /^import \{([^}]*)\} from "@react-router\/dev\/routes";$/m;
const routes = existsSync(routesPath) ? read(routesPath) : "";
if (
  !routes ||
  !ROUTES_IMPORT.test(routes) ||
  (routes.match(/\] satisfies RouteConfig;/g) ?? []).length !== 1
) {
  problems.push(
    `${routesPath} doesn't match the template's (one array ending in "] satisfies RouteConfig;").`,
  );
} else if (/["']routes\/(login|account)\.tsx["']/.test(routes)) {
  problems.push(`${routesPath} has a login or account route already.`);
}
for (const file of ["login.tsx", "account.tsx"]) {
  if (existsSync(inApp("app", "routes", file)))
    problems.push(`${inApp("app", "routes", file)} exists already.`);
}

// Django serves a static build, so every route must load its data in the
// browser. Server loaders and actions would stop running.
const SERVER_EXPORT =
  /^export\s+(?:async\s+)?(?:function\s*\*?\s*|const\s+|let\s+)(loader|action)\b|^export\s*\{[^}]*\b(loader|action)\b[^}]*\}/m;
const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((entry) => {
        const file = path.join(dir, entry);
        return statSync(file).isDirectory()
          ? walk(file)
          : /\.(m?[jt]sx?)$/.test(entry)
            ? [file]
            : [];
      })
    : [];
const serverRoutes = [inApp("app", "root.tsx"), ...walk(inApp("app", "routes"))].filter(
  (file) => existsSync(file) && !/\.test\.[jt]sx?$/.test(file) && SERVER_EXPORT.test(read(file)),
);
for (const file of serverRoutes) {
  problems.push(
    `${file} exports a server loader or action. Move it to clientLoader or clientAction, calling the API.`,
  );
}

// The CI workflow gets the uv setup and the deploy check, once it's the workspace one.
const ciPath = path.join(".github", "workflows", "ci.yml");
const CI_INSTALL = "      - run: pnpm install --frozen-lockfile\n";
const CI_BUILD = "      - run: pnpm build\n";
if (workspace && existsSync(ciPath)) {
  const ci = read(ciPath);
  if (!ci.includes(CI_INSTALL) || !ci.includes(CI_BUILD)) {
    problems.push(
      `${ciPath} doesn't have the "pnpm install --frozen-lockfile" and "pnpm build" steps to add the backend's next to.`,
    );
  }
}

if (problems.length > 0) {
  console.error("django: nothing was changed, because:\n");
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error("\n.agents/skills/django/SKILL.md says how to make these changes by hand.");
  process.exit(1);
}

// Splits "a(1, 2), b([3])" into its top-level entries.
function splitTopLevel(list) {
  const entries = [];
  let depth = 0;
  let quote = "";
  let current = "";
  for (const char of list) {
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === '"' || char === "'" || char === "`") {
      quote = char;
    } else if ("([{".includes(char)) {
      depth++;
    } else if (")]}".includes(char)) {
      depth--;
    } else if (char === "," && depth === 0) {
      entries.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  entries.push(current.trim());
  return entries.filter(Boolean);
}

// ---------------------------------------------------------------------------
// 2. Changes.
// ---------------------------------------------------------------------------

// A workspace first: the app moves to apps/web.
if (!workspace) {
  const convert = path.join(".agents", "skills", "workspace", "convert.mjs");
  const result = spawnSync(process.execPath, [convert, "--quiet", "--no-lockfile"], { stdio: "inherit" });
  if (result.status !== 0) {
    console.error("django: couldn't make the workspace. `git status` shows what moved.");
    process.exit(1);
  }
}
if (shareFirst) shareUi(APP);
const web = (...parts) => path.join(APP, ...parts);

// The backend, as a workspace package.
cpSync(from("backend"), "backend", { recursive: true });
const workspaceYaml = read("pnpm-workspace.yaml");
if (!/^\s*- backend\s*$/m.test(workspaceYaml)) {
  writeFileSync("pnpm-workspace.yaml", workspaceYaml.replace(/\n*$/, "\n") + "  - backend\n");
}

// The typed API client, shared by every frontend, and the site's login and account pages.
cpSync(from("packages"), "packages", { recursive: true });
cpSync(from("web"), APP, { recursive: true });

// The two routes, after the project's own.
{
  const text = read(web("app", "routes.ts")).replace(ROUTES_IMPORT, (line, names) => {
    const list = names
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean);
    if (!list.includes("route")) list.push("route");
    return `import { ${list.join(", ")} } from "@react-router/dev/routes";`;
  });
  const start = text.indexOf("export default [");
  const end = text.indexOf("] satisfies RouteConfig;");
  const body = text.slice(start + "export default [".length, end);
  // Each top-level entry on its own line. A multi-line array keeps its lines.
  const own = body.includes("\n")
    ? body.replace(/^\n+|\s+$/g, "").replace(/,$/, "")
    : splitTopLevel(body).join(",\n  ");
  const entries = [
    own && (body.includes("\n") ? `${own},` : `  ${own},`),
    '  route("login", "routes/login.tsx"),',
    '  route("account", "routes/account.tsx"),',
  ]
    .filter(Boolean)
    .join("\n");
  writeFileSync(
    web("app", "routes.ts"),
    `${text.slice(0, start)}export default [\n${entries}\n${text.slice(end)}`,
  );
}

// SPA only: Django serves build/client.
writeFileSync(
  web("react-router.config.ts"),
  read(web("react-router.config.ts"))
    .replace(
      RR_SPA,
      "// A single-page app: `pnpm build` writes build/client, and Django serves it in\n// production (see backend/config/views.py). There is no Node server.\n",
    )
    .replace("  ssr: !spa,\n", "  ssr: false,\n"),
);

// The dev server forwards /api, /admin and /static to Django, and reads the
// root .env, which Django reads too.
writeFileSync(
  web("vite.config.ts"),
  read(web("vite.config.ts"))
    .replace(
      /\nexport default defineConfig\(/,
      `
// Where \`pnpm dev:backend\` (Django) listens. The dev server forwards these
// paths to it, so the browser sees one origin and session cookies just work.
const backend = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

export default defineConfig(`,
    )
    .replace(
      VITE_PLUGINS,
      `${VITE_PLUGINS}  // One .env at the repo root, which Django reads too.\n  envDir: "../..",\n`,
    )
    .replace(
      VITE_END,
      `  resolve: {
    tsconfigPaths: true,
  },
  server: {
    // Listen on IPv4 loopback. The default, "localhost", can bind only to IPv6
    // (::1) on macOS, so http://127.0.0.1:5173 would refuse to connect. Browsers
    // still reach http://localhost:5173. Use \`pnpm dev:web --host\` to open it to your network.
    host: "127.0.0.1",
    // Fixed, so it can't take another frontend's port. Each app has its own.
    port: 5173,
    strictPort: true,
    // "/admin" without its slash goes to Django too, which redirects it to "/admin/".
    proxy: {
      "/api": backend,
      "/admin": backend,
      "/static": backend,
    },
  },
});
`,
    ),
);

// The app's package.json: the API client, and no Node server scripts.
{
  const pkg = readJson(web("package.json"));
  const sorted = (deps) =>
    Object.fromEntries(Object.entries(deps).sort(([a], [b]) => a.localeCompare(b)));
  pkg.dependencies = sorted({ ...pkg.dependencies, "@workspace/api": "workspace:*" });
  for (const script of ["start", "build:spa", "preview:spa"]) delete pkg.scripts?.[script];
  writeJson(web("package.json"), pkg);
}

// The image is backend/Dockerfile now: Node builds the SPA, and Django serves it.
rmSync(web("Dockerfile"), { force: true });
// One .env at the root.
rmSync(web(".env.example"), { force: true });
if (!existsSync(".env.example")) copyFileSync(from("root", "env.example"), ".env.example");
if (!existsSync("docker-compose.yml"))
  copyFileSync(from("root", "docker-compose.yml"), "docker-compose.yml");

// Root scripts.
{
  const pkg = readJson("package.json");
  pkg.scripts = {
    ...pkg.scripts,
    // Django and every frontend, each line labeled with where it came from.
    dev: 'pnpm --parallel --filter "./apps/*" --filter ./backend dev',
    "dev:web": "pnpm --filter ./apps/web dev",
    "dev:backend": "pnpm --filter ./backend dev",
    "dev:user": "pnpm --filter ./backend dev:user",
    "add:frontend": "node .agents/skills/django/add-frontend.mjs",
    "api:types": "pnpm --filter ./backend api:types",
  };
  writeJson("package.json", pkg);
}

// Ignore files.
const append = (file, block) => {
  const text = existsSync(file) ? read(file) : "";
  if (!text.includes(block.trim().split("\n")[0]))
    writeFileSync(file, `${text.replace(/\n*$/, "\n")}\n${block}`);
};
append(
  ".gitignore",
  `# Python backend
__pycache__/
*.pyc
/backend/.venv/
# Any SQLite file, including renamed copies and SQLite's side files
*.sqlite3*
/backend/staticfiles/
/backend/.pytest_cache/
/backend/.ruff_cache/
`,
);
append(
  ".dockerignore",
  `# Python backend
backend/.venv
**/*.sqlite3*
backend/staticfiles
**/__pycache__
**/.pytest_cache
**/.ruff_cache
`,
);

// Edits the backend doesn't need to run. A missing file skips its edit.
const skipped = [];

// CI: uv for the backend's check, then Django's deploy check.
if (!existsSync(ciPath)) {
  skipped.push(`${ciPath} doesn't exist, so CI has no uv setup or Django deploy check.`);
} else {
  const ci = read(ciPath);
  const backendCi = read(from("root", "ci.yml"));
  const uvStep = backendCi.slice(
    backendCi.indexOf("      # uv installs"),
    backendCi.indexOf(CI_INSTALL),
  );
  const deployStep = backendCi.slice(backendCi.indexOf("      # Django's deploy check"));
  writeFileSync(
    ciPath,
    ci.replace(CI_INSTALL, uvStep + CI_INSTALL).replace(CI_BUILD, CI_BUILD + deployStep),
  );
}

// AGENTS.md: the backend section at the root, and the app's notes.
{
  if (!existsSync("AGENTS.md")) {
    skipped.push("AGENTS.md doesn't exist, so it has no Backend section.");
  } else {
    const root = read("AGENTS.md");
    if (!root.includes("## Backend"))
      writeFileSync(
        "AGENTS.md",
        `${root.replace(/\n*$/, "\n")}\n${read(from("root", "AGENTS.md"))}`,
      );
  }

  const appAgents = web("AGENTS.md");
  if (existsSync(appAgents)) {
    const text = read(appAgents)
      .replace(
        /(## Environment variables\n\n)[^\n]*\n/,
        "$1Copy the repo root's `.env.example` to `.env` at the root. Both Vite (`envDir` in `vite.config.ts`) and Django read it. `VITE_*` variables are bundled into browser code, so never put secrets in them.\n",
      )
      .replace(
        /(## Deploying\n\n)(?:- [^\n]*\n)+/,
        "$1- This is an SPA (`ssr: false`): `pnpm build` writes `build/client`, and Django serves it. The image is `backend/Dockerfile`, built from the repo root. See the root `AGENTS.md`.\n",
      )
      .replace(
        /^- Data, auth and storage aren't included\.[^\n]*\n/m,
        "- Data, auth and storage live in the Django backend (`../../backend`): models in `backend/apps/<name>/`, session login in `apps/accounts`. Load data in a `clientLoader` with the typed `api` client from `@workspace/api` (`../../packages/api`). A page that needs a login calls `requireUser(request)` from the same package first, as `app/routes/account.tsx` does. Never add a server `loader` or `action`: there is no Node server.\n",
      );
    writeFileSync(appAgents, text);
  }
}

// The lockfile gets the entries for packages/api and the backend, so
// `pnpm install --frozen-lockfile` works. Every other version stays.
const lock = spawnSync("pnpm", ["install", "--lockfile-only", "--ignore-scripts", "--silent"], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
const lockNote =
  lock.status === 0
    ? ""
    : "\nThe lockfile couldn't be updated (offline?). Run pnpm install to update it.\n";

if (skipped.length > 0) {
  console.log(
    `\ndjango: skipped, nothing else needs them:\n${skipped.map((line) => `- ${line}`).join("\n")}`,
  );
}

if (!quiet)
  console.log(`
The Django backend is in backend/, and the site in ${APP} is an SPA that it serves.
${lockNote}
Next:
  pnpm install && pnpm check
  pnpm dev:user   a local login, admin / admin
  pnpm dev        Django and the site, then open http://localhost:5173/login
`);

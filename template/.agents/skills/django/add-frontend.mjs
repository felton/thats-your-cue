#!/usr/bin/env node
// Adds another frontend to a project with the Django backend: a second SPA in
// apps/<name>, deployed on its own address. Run it from the project root:
//   pnpm add:frontend admin
//   pnpm add:frontend admin --staff
// --staff also adds example pages for staff, with their API endpoints and tests.
// See SKILL.md next to it.
//
// Like add.mjs, it checks everything first. If anything is in the way, it lists
// every problem and exits without changing a file.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const WEB = "apps/web";
const from = (...parts) => path.join(import.meta.dirname, ...parts);
const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
const readJson = (file) => JSON.parse(read(file));
const writeJson = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + "\n");

const args = process.argv.slice(2);
const staff = args.includes("--staff");
const names = args.filter((arg) => !arg.startsWith("--"));
const unknown = args.filter((arg) => arg.startsWith("--") && arg !== "--staff");
const name = names[0];
if (names.length !== 1 || unknown.length > 0 || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) {
  console.error(
    "Usage: pnpm add:frontend <name> [--staff]\n" +
      "The name is the folder in apps/: lowercase letters, digits and dashes, such as admin.",
  );
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 1. Checks. Nothing changes until every one passes.
// ---------------------------------------------------------------------------
const problems = [];
const app = (...parts) => path.join("apps", name, ...parts);

if (!existsSync("backend/manage.py") || !existsSync("pnpm-workspace.yaml")) {
  console.error(
    "django: there's no backend/ here. Run this from the root of a project that has the Django backend.",
  );
  process.exit(1);
}

const git = spawnSync("git", ["status", "--porcelain"], { encoding: "utf8" });
if (git.status !== 0) {
  problems.push("This isn't a git repository. Commit the project first, so git can undo this.");
} else if (git.stdout.trim()) {
  problems.push("There are uncommitted changes. Commit or stash them first.");
}

if (existsSync(app())) problems.push(`${app()} exists already.`);
if (!existsSync("packages/api/package.json")) {
  problems.push(
    existsSync(path.join(WEB, "app/lib/api/client.ts"))
      ? `The API client is still in ${WEB}/app/lib/api. Move it to packages/api first: see "A project from template 0.4.0" in SKILL.md.`
      : "packages/api, the shared API client, is missing.",
  );
}

if (!existsSync("packages/ui/package.json"))
  problems.push(
    "packages/ui, the shared components and theme, is missing. Run this first, and commit: node .agents/skills/workspace/shared-ui.mjs",
  );

const rootPkg = readJson("package.json");
const devScript = `dev:${name}`;
if (rootPkg.scripts?.[devScript])
  problems.push(`package.json has a ${devScript} script already. Pick another name.`);

// The new app starts as a copy of the site, so the site's files must still look
// the way the edits below expect.
const vite = read(path.join(WEB, "vite.config.ts"));
const PORT = "    port: 5173,\n";
const PROXY =
  /( *\/\/ "\/admin" without its slash[^\n]*\n)?    proxy: \{\n      "\/api": backend,\n      "\/admin": backend,\n      "\/static": backend,\n    \},\n/;
if (!vite.includes(PORT) || !PROXY.test(vite))
  problems.push(`${WEB}/vite.config.ts no longer has the server block that add.mjs wrote.`);

const site = read(path.join(WEB, "app/lib/site.ts"));
const SITE_FIELDS = ["name", "description", "url", "image"];
const field = (key) => new RegExp(`^(  ${key}:)\\s*(?:"[^"\\n]*"|'[^'\\n]*'),$`, "m");
if (SITE_FIELDS.some((key) => !field(key).test(site)))
  problems.push(`${WEB}/app/lib/site.ts doesn't match the template's.`);

const login = read(path.join(WEB, "app/routes/login.tsx"));
if (!login.includes(': "/account"'))
  problems.push(`${WEB}/app/routes/login.tsx is missing, or doesn't go to "/account" by default.`);

const configApi = read("backend/config/api.py");
const AUTH_IMPORT = "from apps.accounts.api import router as auth_router\n";
const AUTH_MOUNT = 'api.add_router("/auth", auth_router)\n';
if (staff) {
  for (const file of ["backend/apps/accounts/staff.py", "backend/tests/test_staff.py"])
    if (existsSync(file)) problems.push(`${file} exists already. Leave out --staff.`);
  if (!configApi.includes(AUTH_IMPORT) || !configApi.includes(AUTH_MOUNT))
    problems.push("backend/config/api.py no longer mounts the auth router the way add.mjs wrote it.");
}

// Each frontend's dev server has a fixed port. Django trusts 5173 to 5182 in dev.
const used = readdirSync("apps").map(
  (dir) => read(path.join("apps", dir, "vite.config.ts")).match(/\bport:\s*(\d+)/)?.[1],
);
const port = Array.from({ length: 9 }, (_, i) => 5174 + i).find((p) => !used.includes(String(p)));
if (!port) problems.push("Ports 5174 to 5182 are all taken by other apps.");

if (problems.length > 0) {
  console.error("django: nothing was changed, because:\n");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 2. Changes.
// ---------------------------------------------------------------------------

// The site, without its build output, history and pages. login.tsx stays.
const skip = new Set(
  ["node_modules", "build", ".react-router", "CHANGELOG.md", "app/routes", "app/welcome"].map(
    (entry) => path.join(WEB, entry),
  ),
);
cpSync(WEB, app(), { recursive: true, filter: (source) => !skip.has(path.normalize(source)) });
mkdirSync(app("app", "routes"));
writeFileSync(app("app/routes/login.tsx"), login.replace(': "/account"', ': "/"'));
copyFileSync(from("frontend/app/routes/home.tsx"), app("app/routes/home.tsx"));
if (staff) {
  cpSync(from("staff/app"), app("app"), { recursive: true });
  const home = read(app("app/routes/home.tsx"));
  writeFileSync(
    app("app/routes/home.tsx"),
    home
      .replace("import { useNavigate }", "import { Link, useNavigate }")
      .replace(
        '<CardFooter className="justify-between">\n',
        '$&          <Link to="/users" className="text-sm underline">\n            Users\n          </Link>\n',
      ),
  );
}
// Laid out as oxfmt would, so the new app passes its check as written.
writeFileSync(
  app("app/routes.ts"),
  `import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [${
    staff
      ? `
  index("routes/home.tsx"),
  route("users", "routes/users.tsx"),
  route("users/:id", "routes/user.tsx"),
  route("login", "routes/login.tsx"),
`
      : 'index("routes/home.tsx"), route("login", "routes/login.tsx")'
  }] satisfies RouteConfig;
`,
);

const title = name
  .split("-")
  .map((word) => word[0].toUpperCase() + word.slice(1))
  .join(" ");
writeFileSync(
  app("app/lib/site.ts"),
  SITE_FIELDS.reduce(
    (text, key) => text.replace(field(key), `$1 "${key === "name" ? title : ""}",`),
    site,
  ),
);

writeFileSync(
  app("vite.config.ts"),
  vite
    .replace(PORT, `    port: ${port},\n`)
    .replaceAll("dev:web", devScript)
    .replaceAll("localhost:5173", `localhost:${port}`)
    .replaceAll("127.0.0.1:5173", `127.0.0.1:${port}`)
    .replace(PROXY, '    proxy: {\n      "/api": backend,\n    },\n'),
);

{
  const pkg = readJson(app("package.json"));
  pkg.name = name;
  pkg.version = "0.1.0";
  // The site's page tests aren't copied.
  for (const script of ["test", "check"])
    if (pkg.scripts?.[script])
      pkg.scripts[script] = pkg.scripts[script].replace(
        /\bvitest run\b(?! --passWithNoTests)/,
        "vitest run --passWithNoTests",
      );
  writeJson(app("package.json"), pkg);
}

// Its image: nginx serves the build and forwards /api to Django.
writeFileSync(
  app("Dockerfile"),
  read(from("frontend/Dockerfile")).replaceAll("apps/admin", `apps/${name}`),
);
copyFileSync(from("frontend/nginx.conf.template"), app("nginx.conf.template"));

if (existsSync(app("AGENTS.md")))
  writeFileSync(
    app("AGENTS.md"),
    read(app("AGENTS.md"))
      .replace("`app/routes/account.tsx`", "`app/routes/home.tsx`")
      .replace(
        /(## Deploying\n\n)(?:- [^\n]*\n)+/,
        `$1- This is an SPA (\`ssr: false\`), deployed on its own address. \`Dockerfile\`, built from the repo root, serves \`build/client\` with nginx and forwards \`/api\` to Django at \`BACKEND_URL\`. See "Add another frontend" in \`.agents/skills/django/SKILL.md\`.\n`,
      ),
  );

if (staff) {
  cpSync(from("staff/backend"), "backend", { recursive: true });
  writeFileSync(
    "backend/config/api.py",
    configApi
      .replace(AUTH_IMPORT, `$&from apps.accounts.staff import router as staff_router\n`)
      .replace(AUTH_MOUNT, `$&api.add_router("/staff", staff_router)\n`),
  );
}

rootPkg.scripts = { ...rootPkg.scripts, [devScript]: `pnpm --filter ./apps/${name} dev` };
writeJson("package.json", rootPkg);

// Releases: tags are <name>-vX.Y.Z.
if (existsSync("release-please-config.json") && existsSync(".release-please-manifest.json")) {
  const config = readJson("release-please-config.json");
  config.packages = {
    ...config.packages,
    [`apps/${name}`]: { "release-type": "node", component: name },
  };
  writeJson("release-please-config.json", config);
  writeJson(".release-please-manifest.json", {
    ...readJson(".release-please-manifest.json"),
    [`apps/${name}`]: "0.1.0",
  });
}

// Compose: its image next to Django's, on the port after 8000 that matches its dev port.
const composePort = port - 5173 + 8000;
let compose = read("docker-compose.yml");
const COMPOSE_DB = "\n  db:\n    image: postgres";
const COMPOSE_ORIGINS = /^( *CSRF_TRUSTED_ORIGINS: http:\/\/localhost:8000\S*)$/m;
const inCompose =
  compose.includes(COMPOSE_DB) &&
  COMPOSE_ORIGINS.test(compose) &&
  compose.includes("\n  app:\n") &&
  !compose.includes(`\n  ${name}:\n`);
if (inCompose) {
  compose = compose
    .replace(COMPOSE_ORIGINS, `$1,http://localhost:${composePort}`)
    .replace(
      COMPOSE_DB,
      `
  ${name}:
    build:
      context: .
      dockerfile: apps/${name}/Dockerfile
    ports:
      - "${composePort}:80"
    environment:
      BACKEND_URL: http://app:8000
    depends_on:
      app:
        condition: service_healthy
${COMPOSE_DB}`,
    );
  writeFileSync("docker-compose.yml", compose);
}

// The lockfile gets the new app's entry. Every version stays.
const pnpm = (...args) =>
  spawnSync("pnpm", args, { stdio: "inherit", shell: process.platform === "win32" }).status === 0;
const steps = [["install", "--no-frozen-lockfile"], ...(staff ? [["api:types"]] : []), ["check"]];
const failed = steps.find((step) => !pnpm(...step));

console.log(`
The ${name} frontend is in apps/${name}, on the same backend and login as the site.
${failed ? `\n\`pnpm ${failed[0]}\` failed: see above. Fix it, then run: pnpm install${staff ? " && pnpm api:types" : ""} && pnpm check\n` : ""}${inCompose ? "" : "\ndocker-compose.yml doesn't look like the template's, so the app isn't in it.\n"}
Next:
  pnpm dev, then open http://localhost:${port}
`);
if (failed) process.exit(1);

#!/usr/bin/env node
// Turns a fresh copy of the thats-your-cue template into your own project, then
// deletes itself. No dependencies, so it runs before `pnpm install`.
// Usage: pnpm make-it-yours [--name "Bakery Co"] [--description "…"] [--url https://…]
//                           [--style mira | --preset <code>] [--workspace] [--backend] [--yes]
//
// Missing values are asked for in a terminal. With --yes, or without a terminal
// (agents, CI), the name defaults to the directory name, the style to the
// template's own, and the rest to empty. A different style or a preset is
// applied after install with `pnpm restyle`, which needs the network.
// --workspace makes a pnpm workspace (monorepo) with the app in apps/web.
// --backend adds a Django backend in backend/, and implies --workspace.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

// --backend takes an optional value, which parseArgs can't express: plain
// --backend means Django, the only backend so far, and --backend=django works too.
const BACKENDS = ["django"];
let backend = "";
const args = process.argv.slice(2).filter((arg) => {
  const match = arg.match(/^--backend(?:=(.*))?$/);
  if (!match) return true;
  backend = match[1] ?? "django";
  return false;
});

const { values: flags } = parseArgs({
  args,
  options: {
    name: { type: "string" },
    description: { type: "string" },
    url: { type: "string" },
    style: { type: "string" },
    preset: { type: "string" },
    workspace: { type: "boolean", default: false },
    yes: { type: "boolean", short: "y", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
});

if (flags.help) {
  console.log(`Usage: pnpm make-it-yours [options]

Options:
  --name <name>         Site name (default: the directory name)
  --description <text>  One-line description
  --url <url>           Public address, including any subpath
  --style <style>       shadcn/ui style, such as mira (default: the template's)
  --preset <code>       shadcn/ui preset code from ui.shadcn.com/create
  --workspace           Make a pnpm workspace (monorepo), with the app in apps/web
  --backend             Add a Django backend in backend/ (implies --workspace;
                        needs pnpm and uv)
  -y, --yes             Don't ask; use defaults for anything not given
  -h, --help            Show this help`);
  process.exit(0);
}

const fail = (message) => {
  console.error(`make-it-yours: ${message}`);
  process.exit(1);
};

if (backend && !BACKENDS.includes(backend)) {
  fail(`--backend=${backend} isn't a backend this template has. Use --backend (Django).`);
}
// The backend lives next to apps/web, so it always comes with a workspace.
if (backend) flags.workspace = true;

if (existsSync("TEMPLATE_VERSION")) {
  fail("TEMPLATE_VERSION exists, so this project has already been made yours.");
}
if (!existsSync("app/lib/site.ts")) {
  fail("run this from the project root.");
}

// shadcn/ui styles that scripts/restyle.mjs can switch to.
const STYLES = ["vega", "nova", "maia", "lyra", "mira", "luma", "rhea", "sera"];
const templateStyle = JSON.parse(readFileSync("components.json", "utf8")).style.split("-").pop();

// 1. Ask for whatever the flags didn't give.
const defaults = {
  name: path.basename(process.cwd()),
  description: "",
  url: "",
  style: templateStyle,
  preset: "",
};
const answers = { ...flags };
if (!flags.yes && process.stdin.isTTY) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const ask = async (key, question) => {
    if (answers[key] !== undefined) return;
    const hint = defaults[key] ? ` (${defaults[key]})` : "";
    answers[key] = (await rl.question(`${question}${hint}: `)).trim() || defaults[key];
  };
  await ask("name", "Site name");
  await ask("description", "One-line description");
  await ask("url", "Public URL, if you know it (leave empty for now)");
  if (answers.style === undefined) {
    await ask("preset", "Preset code from ui.shadcn.com/create (leave empty to pick a style)");
  }
  if (!answers.preset) await ask("style", `Component style: ${STYLES.join(", ")}`);
  rl.close();
}
const name = (answers.name ?? defaults.name).trim();
const description = (answers.description ?? defaults.description).trim();
const url = (answers.url ?? defaults.url).trim().replace(/\/$/, "");
const style = (answers.style ?? defaults.style).trim().toLowerCase();
const preset = (answers.preset ?? defaults.preset).trim();

if (!name) fail("the name can't be empty.");
if (url && !/^https?:\/\/[^/\s]+/.test(url)) {
  fail(`the URL must be a full address like https://example.com, not "${url}".`);
}
if (!STYLES.includes(style)) {
  fail(`the style must be one of ${STYLES.join(", ")}, not "${style}".`);
}
if (preset && flags.style !== undefined) {
  fail("pass --style or --preset, not both: a preset includes its own style.");
}
if (preset && !/^[A-Za-z0-9-]+$/.test(preset) && !preset.startsWith("https://")) {
  fail(`"${preset}" isn't a preset code, name or URL.`);
}

// The package manager that ran this (or `create`), for the commands printed
// below. They all set npm_config_user_agent; plain `node` doesn't, so pnpm.
const pm = process.env.npm_config_user_agent?.match(/^(npm|pnpm|yarn|bun)\//)?.[1] ?? "pnpm";
const run = pm === "npm" ? "npm run" : pm;
if (flags.workspace && pm !== "pnpm") {
  const flag = backend ? "--backend" : "--workspace";
  fail(`${flag} needs pnpm. Run it with: pnpm make-it-yours ${flag}`);
}
if (backend) {
  const has = (command) =>
    spawnSync(command, ["--version"], { stdio: "ignore", shell: process.platform === "win32" })
      .status === 0;
  const missing = ["pnpm", "uv"].filter((command) => !has(command));
  if (missing.length > 0) {
    fail(
      `--backend needs ${missing.join(" and ")} on the PATH. uv: https://docs.astral.sh/uv/getting-started/installation/`,
    );
  }
}

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const writeJson = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
const slug =
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "my-app";

// 2. Record the template release this project starts from.
const pkg = readJson("package.json");
const templateVersion = pkg.version;
writeFileSync("TEMPLATE_VERSION", `${templateVersion}\n`);

// 3. package.json: your name, your versioning, no template-only fields.
pkg.name = slug;
pkg.version = "0.1.0";
delete pkg.homepage;
delete pkg.scripts["make-it-yours"];
writeJson("package.json", pkg);

// 4. release-please starts from 0.1.0.
writeJson(".release-please-manifest.json", { ".": "0.1.0" });

// 5. Site facts. Each value is one line in site.ts; fail rather than guess.
let site = readFileSync("app/lib/site.ts", "utf8");
for (const [key, value] of Object.entries({ name, description, url })) {
  const line = new RegExp(`^(  ${key}: )".*",$`, "m");
  if (!line.test(site)) fail(`couldn't find the ${key} line in app/lib/site.ts.`);
  site = site.replace(line, `$1${JSON.stringify(value)},`);
}
writeFileSync("app/lib/site.ts", site);

// 6. A README about this project, keeping the template's scripts table.
const templateReadme = readFileSync("README.md", "utf8");
let scripts = templateReadme.match(/## Scripts\n[\s\S]*?(?=\n## )/)?.[0].trim() ?? "";
// With the backend, the site is an SPA that Django serves: no Node server scripts.
if (backend) {
  scripts = scripts
    .split("\n")
    .filter((line) => !/^\| `pnpm (start|build:spa|preview:spa)`/.test(line))
    .join("\n")
    .replace(/^(\| `pnpm build` +\| ).*\|$/m, (row, start) => {
      const text = "SPA build to `build/client`, served by Django";
      return `${start}${text.padEnd(row.length - start.length - 2)} |`;
    });
}
writeFileSync(
  "README.md",
  [
    `# ${name}`,
    description,
    `## Getting started\n\n\`\`\`bash\n${pm} install\n${run} dev\n\`\`\``,
    backend &&
      `The Django backend is in \`backend/\`. Set up its database and a login, then run it next to \`${run} dev\`:\n\n\`\`\`bash\nuv --directory backend run manage.py migrate\nuv --directory backend run manage.py createsuperuser\npnpm dev:backend\n\`\`\``,
    flags.workspace &&
      "This is a pnpm workspace. The site is in `apps/web`: run the scripts below there, or from the root with `pnpm --filter ./apps/web <script>`. `pnpm dev`, `pnpm build`, `pnpm check` and `pnpm fmt` also work from the root.",
    scripts,
    `Built from [That's your cue](https://felton.github.io/thats-your-cue/) v${templateVersion}.`,
  ]
    .filter(Boolean)
    .join("\n\n") + "\n",
);

// 7. AGENTS.md: setup is done, so drop the instructions for doing it.
let agents = readFileSync("AGENTS.md", "utf8");
agents = agents
  .replace(/ The one exception is setting up a new project[^\n]*/, "")
  .replace(/^- If `scripts\/make-it-yours\.mjs` exists[^\n]*\n/m, "");
writeFileSync("AGENTS.md", agents);

// 8. Template-only files, this script included.
rmSync("CHANGELOG.md", { force: true });
rmSync(new URL(import.meta.url), { force: true });

// 9. With --workspace, the workspace skill's script moves the app to apps/web.
if (flags.workspace) {
  const convert = path.join(".agents", "skills", "workspace", "convert.mjs");
  const result = spawnSync(process.execPath, [convert, "--quiet"], { stdio: "inherit" });
  if (result.status !== 0) fail("couldn't make the workspace.");
}
// 10. With --backend, the django skill's script adds it. The project is brand
// new, so its git check is skipped.
if (backend) {
  const add = path.join(".agents", "skills", "django", "add.mjs");
  const result = spawnSync(process.execPath, [add, "--new-project", "--quiet"], {
    stdio: "inherit",
  });
  if (result.status !== 0) fail("couldn't add the backend.");
}
const app = flags.workspace ? "apps/web/" : "";
const appRun = flags.workspace ? "pnpm --filter ./apps/web" : run;

const restyle = preset
  ? `${appRun} restyle --preset ${preset} && `
  : style === templateStyle
    ? ""
    : `${appRun} restyle ${style} && `;

console.log(`
${name} is yours (from thats-your-cue v${templateVersion})${backend ? ", as a pnpm workspace with a Django backend" : flags.workspace ? ", as a pnpm workspace" : ""}.

Next:
  ${pm} install && ${restyle}${run} dev${
    backend
      ? `
  - Set up the database and a login, then run Django next to the site:
    uv --directory backend run manage.py migrate
    uv --directory backend run manage.py createsuperuser
    pnpm dev:backend, then open http://localhost:5173/login`
      : ""
  }
  - Swap the hero image and its credit in ${app}app/welcome/welcome.tsx
  - Replace the favicon: edit ${app}assets/favicon-tile.svg, then ${appRun} favicon
  - For automated releases, allow GitHub Actions to create pull requests
    (Settings → Actions → General)${url ? "" : `\n  - Set url in ${app}app/lib/site.ts once you know where it'll be public`}
`);

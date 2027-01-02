#!/usr/bin/env node
// Turns a project made from the thats-your-cue template into a pnpm workspace
// (monorepo), with the app in apps/web. Run it from the project root:
//   node .agents/skills/workspace/convert.mjs
// `make-it-yours --workspace` runs it too. No dependencies, so it runs before
// `pnpm install`. See SKILL.md next to it.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { shareUi, sharedUiProblems, updateLockfile } from "./shared-ui.mjs";

const APP = "apps/web";
const skill = import.meta.dirname;

// Files that describe the whole repo stay at the root. Everything else is the
// app and moves to apps/web.
const STAY = new Set([
  ".git",
  ".github",
  ".agents",
  ".claude",
  ".vscode",
  ".idea",
  ".nvmrc",
  "LICENSE",
  "skills-lock.json",
  "README.md",
  "release-please-config.json",
  ".release-please-manifest.json",
  "apps",
  "packages",
]);

const fail = (message) => {
  console.error(`workspace: ${message}`);
  process.exit(1);
};

if (existsSync("pnpm-workspace.yaml")) fail("pnpm-workspace.yaml exists, so this is a workspace already.");
if (existsSync(APP)) fail(`${APP} exists already.`);
if (!existsSync("package.json") || !existsSync(path.join(".agents", "skills", "workspace"))) {
  fail("run this from the project root.");
}
if (existsSync("scripts/make-it-yours.mjs")) {
  fail("run make-it-yours first: pnpm make-it-yours --workspace.");
}

const problems = sharedUiProblems(".");
if (problems.length > 0) {
  fail(`nothing was changed, because:\n\n${problems.map((problem) => `  - ${problem}`).join("\n")}`);
}

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const writeJson = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + "\n");

// 1. node_modules is rebuilt by the first install at the root.
if (existsSync("node_modules")) {
  rmSync("node_modules", { recursive: true, force: true });
  console.log("Removed node_modules; pnpm install at the root rebuilds it.");
}

// 2. Move the app.
mkdirSync(APP, { recursive: true });
for (const entry of readdirSync(".")) {
  if (!STAY.has(entry)) renameSync(entry, path.join(APP, entry));
}

// 3. The root files.
const from = (...parts) => path.join(skill, ...parts);
const app = readJson(path.join(APP, "package.json"));
const root = readJson(from("root", "package.json"));
// One pnpm version for the whole repo, pinned at the root.
if (app.packageManager) root.packageManager = app.packageManager;
delete app.packageManager;
writeJson(path.join(APP, "package.json"), app);
writeJson("package.json", root);
copyFileSync(from("root", "pnpm-workspace.yaml"), "pnpm-workspace.yaml");
copyFileSync(from("root", "AGENTS.md"), "AGENTS.md");
copyFileSync(from("root", "CLAUDE.md"), "CLAUDE.md");
// An empty packages/ folder with a README, so shared code has an obvious home.
mkdirSync("packages", { recursive: true });
if (!existsSync(path.join("packages", "README.md"))) {
  copyFileSync(from("root", "packages", "README.md"), path.join("packages", "README.md"));
}
// Stored without the dot, so they don't act on the skill's own folder.
copyFileSync(from("root", "gitignore"), ".gitignore");
copyFileSync(from("root", "dockerignore"), ".dockerignore");
rmSync(path.join(APP, ".dockerignore"), { force: true });
mkdirSync(path.join(".github", "workflows"), { recursive: true });
copyFileSync(from("root", "ci.yml"), path.join(".github", "workflows", "ci.yml"));
copyFileSync(from("app", "Dockerfile"), path.join(APP, "Dockerfile"));

// 4. The lockfile moves to the root and keeps its versions: the app's entry
// becomes apps/web, and the root gets an empty one.
const lockfile = path.join(APP, "pnpm-lock.yaml");
if (existsSync(lockfile)) {
  const lock = readFileSync(lockfile, "utf8");
  const moved = lock.replace(/^importers:\n\n {2}\.:\n/m, `importers:\n\n  .: {}\n\n  ${APP}:\n`);
  if (moved !== lock) writeFileSync("pnpm-lock.yaml", moved);
  rmSync(lockfile);
}

// 5. release-please versions apps/web, keeping its settings and version.
for (const file of ["release-please-config.json", ".release-please-manifest.json"]) {
  if (!existsSync(file)) continue;
  const data = readJson(file);
  const entries = file.startsWith(".") ? data : data.packages;
  if (entries?.["."] !== undefined) {
    entries[APP] = entries["."];
    delete entries["."];
    writeJson(file, data);
  }
}

// 6. The components and the theme move to packages/ui, for every app to share.
// add.mjs updates the lockfile itself, after adding more packages.
shareUi(APP);
if (!process.argv.includes("--no-lockfile") && !updateLockfile()) {
  console.log("The lockfile couldn't be updated (offline?). Run pnpm install to update it.");
}

if (!process.argv.includes("--quiet")) console.log(`
This project is now a pnpm workspace, with the app in ${APP}.

Next:
  pnpm install && pnpm dev
  - The components and the theme are in packages/ui, shared by every app
  - Other shared code goes in packages/<name>; see packages/README.md
  - Build the image from the root: docker build -f ${APP}/Dockerfile .
`);

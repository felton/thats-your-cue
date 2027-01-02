#!/usr/bin/env node
// Makes a scratch project from the working tree's template/, the way
// `create` would from a release, uncommitted changes included:
//   pnpm try                                     a single app
//   pnpm try --workspace                         a pnpm workspace
//   pnpm try --backend --frontend admin          Django and another frontend
//   pnpm try --backend --staff admin my-dir      the frontend with staff pages
// CI's "fresh" jobs run it too, so both test the same steps. It installs the
// project and commits it, so the project's own scripts can run next. Any other
// flag goes to make-it-yours (--name, --url, --style, --preset …).
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const repo = path.resolve(import.meta.dirname, "..");
// pnpm runs scripts from the repo root. INIT_CWD is where the person is.
const cwd = process.env.INIT_CWD ?? process.cwd();

const fail = (message) => {
  console.error(`try: ${message}`);
  process.exit(1);
};

const VALUES = new Set(["--name", "--description", "--url", "--style", "--preset"]);
const frontends = [];
const pass = [];
let dir;
let install = true;
const args = process.argv.slice(2);
while (args.length > 0) {
  const arg = args.shift();
  if (arg === "--frontend" || arg === "--staff") {
    const name = args.shift();
    if (!name || name.startsWith("-")) fail(`${arg} needs a name, such as admin.`);
    frontends.push({ name, staff: arg === "--staff" });
  } else if (arg === "--no-install") {
    install = false;
  } else if (VALUES.has(arg)) {
    pass.push(arg, args.shift() ?? fail(`${arg} needs a value.`));
  } else if (arg.startsWith("-")) {
    pass.push(arg);
  } else if (dir) {
    fail(`pass one directory, not "${dir}" and "${arg}".`);
  } else {
    dir = arg;
  }
}
const backend = pass.some((arg) => /^--backend(=|$)/.test(arg));
if (frontends.length > 0 && !backend) fail("--frontend and --staff need --backend.");
if (frontends.length > 0 && !install) fail("--frontend and --staff install, so drop --no-install.");

const target = dir ? path.resolve(cwd, dir) : path.join(tmpdir(), "thats-your-cue-try");
// Only a project this script made is replaced. The marker is in .git, so the
// project itself has no trace of it.
const marker = path.join(target, ".git", "thats-your-cue-try");
if (existsSync(target) && readdirSync(target).length > 0) {
  if (!existsSync(marker)) fail(`${target} isn't empty, and this script didn't make it.`);
  rmSync(target, { recursive: true, force: true });
}

const windows = process.platform === "win32";
const run = (command, ...rest) => {
  const result = spawnSync(command, rest, {
    cwd: target,
    stdio: "inherit",
    shell: windows && command === "pnpm",
    // pnpm sets these for its own run, which would point at this repo.
    env: { ...process.env, INIT_CWD: target },
  });
  if (result.status !== 0) fail(`${command} ${rest.join(" ")} failed in ${target}.`);
};
const commit = (message) => {
  run("git", "add", "-A");
  run(
    "git",
    ...["-c", "user.name=try", "-c", "user.email=try@example.com", "-c", "commit.gpgsign=false"],
    ...["commit", "-q", "-m", message],
  );
};

// What git would ship: tracked files and new ones that aren't ignored.
const files = execFileSync(
  "git",
  ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "template"],
  { cwd: repo, encoding: "utf8" },
)
  .split("\0")
  .filter((file) => file && existsSync(path.join(repo, file)));
mkdirSync(target, { recursive: true });
for (const file of files)
  cpSync(path.join(repo, file), path.join(target, path.relative("template", file)), {
    recursive: true,
    verbatimSymlinks: true,
  });
run("git", "init", "-q");
writeFileSync(marker, "");

const named = pass.includes("--name") ? [] : ["--name", "Test Site"];
run(process.execPath, path.join("scripts", "make-it-yours.mjs"), ...named, ...pass, "--yes");
// Frozen: the lockfile make-it-yours leaves has to be right as it is.
if (install) run("pnpm", "install", "--frozen-lockfile");
commit("start");

for (const { name, staff } of frontends) {
  run("pnpm", "add:frontend", name, ...(staff ? ["--staff"] : []));
  commit(`add ${name}`);
}

console.log(`\nThe scratch project is in ${target}. Running this again replaces it.`);

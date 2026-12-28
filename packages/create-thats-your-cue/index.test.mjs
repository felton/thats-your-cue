// Runs the CLI as a child process. CREATE_TYC_SOURCE points it at a small fake
// template, so nothing is downloaded.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const cli = path.join(import.meta.dirname, "index.mjs");
const tmp = () => mkdtempSync(path.join(tmpdir(), "create-tyc-"));

// A template whose make-it-yours records the arguments it was given.
function fakeTemplate({ withScript = true } = {}) {
  const dir = tmp();
  writeFileSync(path.join(dir, "package.json"), "{}\n");
  if (withScript) {
    mkdirSync(path.join(dir, "scripts"));
    writeFileSync(
      path.join(dir, "scripts", "make-it-yours.mjs"),
      'import { writeFileSync } from "node:fs";\nwriteFileSync("args.json", JSON.stringify(process.argv.slice(2)));\n',
    );
  }
  return dir;
}

const run = (args, env = {}) =>
  spawnSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, CREATE_TYC_SOURCE: "", ...env },
  });

test("copies the template and passes flags to make-it-yours", () => {
  const target = path.join(tmp(), "bakery");
  const result = run(
    ["--name", "Bakery Co", "--url", "https://example.com", "--style", "mira", "--yes", target],
    {
      CREATE_TYC_SOURCE: fakeTemplate(),
    },
  );
  assert.equal(result.status, 0, result.stderr);
  const args = JSON.parse(readFileSync(path.join(target, "args.json"), "utf8"));
  assert.deepEqual(args, [
    "--name",
    "Bakery Co",
    "--url",
    "https://example.com",
    "--style",
    "mira",
    "--yes",
  ]);
});

test("passes --preset to make-it-yours", () => {
  const target = path.join(tmp(), "bakery");
  const result = run(["--preset", "bdyfZVVvU", "--yes", target], {
    CREATE_TYC_SOURCE: fakeTemplate(),
  });
  assert.equal(result.status, 0, result.stderr);
  const args = JSON.parse(readFileSync(path.join(target, "args.json"), "utf8"));
  assert.deepEqual(args, ["--preset", "bdyfZVVvU", "--yes"]);
});

test("refuses a directory that isn't empty", () => {
  const target = tmp();
  writeFileSync(path.join(target, "keep.txt"), "");
  const result = run([target], { CREATE_TYC_SOURCE: fakeTemplate() });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /isn't empty/);
});

test("refuses a template that isn't a release tag", () => {
  const result = run(["--template", "main", path.join(tmp(), "app")]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /release such as/);
});

test("fails when the template has no make-it-yours", () => {
  const result = run([path.join(tmp(), "app")], {
    CREATE_TYC_SOURCE: fakeTemplate({ withScript: false }),
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /no scripts\/make-it-yours\.mjs/);
});

test("needs a directory when it can't ask", () => {
  const result = run(["--yes"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /give a directory/);
});

test("passes --workspace to make-it-yours under pnpm", () => {
  const target = path.join(tmp(), "bakery");
  const result = run(["--workspace", "--yes", target], {
    CREATE_TYC_SOURCE: fakeTemplate(),
    npm_config_user_agent: "pnpm/10.33.2 npm/? node/v24.0.0 linux x64",
  });
  assert.equal(result.status, 0, result.stderr);
  const args = JSON.parse(readFileSync(path.join(target, "args.json"), "utf8"));
  assert.deepEqual(args, ["--workspace", "--yes"]);
});

test("refuses --workspace under another package manager", () => {
  const result = run(["--workspace", "--yes", path.join(tmp(), "app")], {
    CREATE_TYC_SOURCE: fakeTemplate(),
    npm_config_user_agent: "npm/11.0.0 node/v24.0.0 linux x64",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--workspace needs pnpm/);
});

const pnpmAgent = "pnpm/10.33.2 npm/? node/v24.0.0 linux x64";

// A PATH holding only a uv that works, or nothing at all. The CLI itself runs
// from process.execPath, so it doesn't need node on the PATH.
function pathWithUv({ uv = true } = {}) {
  const dir = tmp();
  if (uv) {
    writeFileSync(path.join(dir, "uv"), "#!/bin/sh\necho uv 0.0.0\n");
    chmodSync(path.join(dir, "uv"), 0o755);
    writeFileSync(path.join(dir, "uv.cmd"), "@echo uv 0.0.0\r\n");
  }
  return { PATH: dir, Path: dir };
}

test("passes --backend to make-it-yours under pnpm", () => {
  for (const flag of ["--backend", "--backend=django"]) {
    const target = path.join(tmp(), "bakery");
    const result = run([flag, "--yes", target], {
      CREATE_TYC_SOURCE: fakeTemplate(),
      npm_config_user_agent: pnpmAgent,
      ...pathWithUv(),
    });
    assert.equal(result.status, 0, result.stderr);
    const args = JSON.parse(readFileSync(path.join(target, "args.json"), "utf8"));
    assert.deepEqual(args, ["--backend", "--yes"]);
  }
});

test("passes --backend alone when --workspace is given too", () => {
  const target = path.join(tmp(), "bakery");
  const result = run(["--workspace", "--backend", "--yes", target], {
    CREATE_TYC_SOURCE: fakeTemplate(),
    npm_config_user_agent: pnpmAgent,
    ...pathWithUv(),
  });
  assert.equal(result.status, 0, result.stderr);
  const args = JSON.parse(readFileSync(path.join(target, "args.json"), "utf8"));
  assert.deepEqual(args, ["--backend", "--yes"]);
});

test("refuses --backend under another package manager, as it implies a workspace", () => {
  for (const agent of ["npm/11.0.0 node/v24.0.0 linux x64", "yarn/4.9.0", "bun/1.3.0"]) {
    const result = run(["--backend", "--yes", path.join(tmp(), "app")], {
      CREATE_TYC_SOURCE: fakeTemplate(),
      npm_config_user_agent: agent,
      ...pathWithUv(),
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /--backend needs pnpm/);
  }
});

test("refuses --backend without uv", () => {
  const target = path.join(tmp(), "app");
  const result = run(["--backend", "--yes", target], {
    CREATE_TYC_SOURCE: fakeTemplate(),
    npm_config_user_agent: pnpmAgent,
    ...pathWithUv({ uv: false }),
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--backend needs uv/);
  assert.throws(() => readFileSync(path.join(target, "package.json")));
});

test("refuses a backend the template doesn't have", () => {
  const result = run(["--backend=rails", "--yes", path.join(tmp(), "app")], {
    CREATE_TYC_SOURCE: fakeTemplate(),
    npm_config_user_agent: pnpmAgent,
    ...pathWithUv(),
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--backend=rails isn't a backend/);
});

test("refuses --backend with a template older than 0.4.0, before downloading", () => {
  const target = path.join(tmp(), "app");
  const result = run(["--template", "0.3.0", "--backend", "--yes", target], {
    npm_config_user_agent: pnpmAgent,
    ...pathWithUv(),
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--backend needs template 0\.4\.0 or later; 0\.3\.0/);
  assert.doesNotMatch(result.stdout, /Downloading/);
  assert.throws(() => readFileSync(path.join(target, "package.json")));
});

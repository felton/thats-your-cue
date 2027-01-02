#!/usr/bin/env node
// Moves the site's shadcn/ui components and theme into packages/ui
// (@workspace/ui), so every app in the workspace shares one look. convert.mjs
// does this for every new workspace. Run it from the root of a workspace made
// before packages/ui existed (template 0.4.0 and earlier):
//   node .agents/skills/workspace/shared-ui.mjs
// It checks everything first. If anything is in the way, it lists every
// problem and exits without changing a file. See SKILL.md next to it.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const PACKAGE = "@workspace/ui";
const UI = "packages/ui";
const skill = import.meta.dirname;
const read = (file) => readFileSync(file, "utf8");
const readJson = (file) => JSON.parse(read(file));
const writeJson = (file, data) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
};
const slash = (file) => file.split(path.sep).join("/");
const list = (dir) =>
  existsSync(dir) ? readdirSync(dir).filter((f) => statSync(path.join(dir, f)).isFile()) : [];

// Every specifier in `from "x"`, `import "x"`, `import("x")` and `vi.mock("x")`.
const SPECIFIER = /(\bfrom\s*|\bimport\s*\(?\s*|\bvi\.mock\(\s*)(["'])([^"'\n]+)\2/g;
const specifiers = (text) => [...text.matchAll(SPECIFIER)].map((match) => match[3]);
// "@base-ui/react/button" → "@base-ui/react"
const packageOf = (specifier) =>
  specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/");
// The file in app/ that an import points to, relative to the app's folder.
function resolveIn(root, file, specifier) {
  const base = specifier.startsWith("~/")
    ? path.join("app", specifier.slice(2))
    : specifier.startsWith(".")
      ? path.join(path.dirname(file), specifier)
      : undefined;
  if (!base) return undefined;
  const found = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].find((end) => {
    const candidate = path.join(root, base + end);
    return existsSync(candidate) && statSync(candidate).isFile();
  });
  return found === undefined ? undefined : slash(base + found);
}

// Markdown tables with every column as wide as its longest cell, as oxfmt wants.
const alignTables = (text) =>
  text.replace(/(?:^\|.*\|\n)+/gm, (table) => {
    const rows = table
      .trimEnd()
      .split("\n")
      .map((row) => row.slice(1, -1).split(/(?<!\\)\|/).map((cell) => cell.trim()));
    if (rows.some((row) => row.length !== rows[0].length)) return table;
    const divider = (cell) => /^-+$/.test(cell);
    const widths = rows[0].map((_, i) =>
      Math.max(3, ...rows.map((row) => (divider(row[i]) ? 0 : row[i].length))),
    );
    return rows
      .map(
        (row) =>
          `| ${row.map((cell, i) => (divider(cell) ? "-".repeat(widths[i]) : cell.padEnd(widths[i]))).join(" | ")} |\n`,
      )
      .join("");
  });

// What moves, as app file → package file. `root` is the app's folder.
function plan(root) {
  const problems = [];
  const moves = new Map();
  const at = (file) => slash(path.join(root, file));
  for (const file of list(path.join(root, "app/components/ui")))
    if (/\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      moves.set(`app/components/ui/${file}`, `src/components/${file}`);
  if (moves.size === 0) problems.push(`${at("app/components/ui")} has no components.`);
  for (const [from, to] of [
    ["app/lib/utils.ts", "src/lib/utils.ts"],
    ["app/lib/theme.ts", "src/lib/theme.ts"],
    ["app/components/theme-toggle.tsx", "src/theme-toggle.tsx"],
  ])
    if (existsSync(path.join(root, from))) moves.set(from, to);

  // Anything a moved file imports has to move with it. Hooks can. Other app
  // code can't, because the package would depend on the app.
  for (const file of moves.keys()) {
    for (const specifier of specifiers(read(path.join(root, file)))) {
      const target = resolveIn(root, file, specifier);
      if (!target || moves.has(target)) continue;
      const hook = target.match(/^app\/hooks\/([^/]+)$/)?.[1];
      if (hook) moves.set(target, `src/hooks/${hook}`);
      else
        problems.push(
          `${at(file)} imports ${target}, which belongs to the app. Pass it in as a prop, or move the component out of components/ui.`,
        );
    }
  }

  const css = path.join(root, "app/app.css");
  if (!existsSync(css)) problems.push(`${at("app/app.css")} is missing.`);
  else if (/(@(import|source|plugin|config|reference)\s+(not\s+)?["']\.)|url\(\s*["']?\.{1,2}\//.test(read(css)))
    problems.push(
      `${at("app/app.css")} points to other files by relative path, which would break when the theme moves. Take those lines out, and put them back in the new app.css afterwards.`,
    );
  if (!existsSync(path.join(root, "components.json")))
    problems.push(`${at("components.json")} is missing.`);
  const restyle = path.join(root, "scripts/restyle.mjs");
  if (existsSync(restyle) && !read(restyle).includes(UI))
    problems.push(
      `${at("scripts/restyle.mjs")} is from an older template, and can't restyle a shared package. Copy it from a fresh project first.`,
    );
  return { problems, moves };
}

/** What's in the way of sharing the UI of the app in `root`. Empty when nothing is. */
export const sharedUiProblems = (root) => plan(root).problems;

/** Moves the UI of the app in `root` (apps/web) to packages/ui. */
export function shareUi(root) {
  const { problems, moves } = plan(root);
  if (problems.length > 0) throw new Error(problems.join("\n"));
  const inApp = (...parts) => path.join(root, ...parts);
  const inUi = (...parts) => path.join(UI, ...parts);
  const specifierOf = (file) =>
    `${PACKAGE}/${moves
      .get(file)
      .replace(/^src\//, "")
      .replace(/\.tsx?$/, "")}`;

  // 1. Point every import at the package, while the files are still in place.
  const walk = (dir) =>
    readdirSync(inApp(dir), { withFileTypes: true }).flatMap((entry) => {
      const file = `${dir}/${entry.name}`;
      if (entry.isDirectory()) return walk(file);
      return /\.tsx?$/.test(entry.name) ? [file] : [];
    });
  const sources = walk("app");
  for (const file of sources) {
    const text = read(inApp(file));
    const next = text.replace(SPECIFIER, (match, start, quote, specifier) => {
      const target = resolveIn(root, file, specifier);
      return target && moves.has(target)
        ? `${start}${quote}${specifierOf(target)}${quote}`
        : match;
    });
    if (next !== text) writeFileSync(inApp(file), next);
  }

  // 2. Move the files and the theme.
  for (const [from, to] of moves) {
    mkdirSync(path.dirname(inUi(to)), { recursive: true });
    renameSync(inApp(from), inUi(to));
    // Git ignores an empty folder, but it still shows up in an editor.
    const folder = path.dirname(inApp(from));
    if (readdirSync(folder).length === 0) rmdirSync(folder);
  }
  mkdirSync(inUi("src/styles"), { recursive: true });
  const css = read(inApp("app/app.css"));
  // Tailwind looks for class names in the app it builds. The package is outside it.
  const lastImport = css.lastIndexOf("@import ");
  const split = lastImport < 0 ? 0 : css.indexOf("\n", lastImport) + 1;
  writeFileSync(
    inUi("src/styles/globals.css"),
    `${css.slice(0, split)}\n/* Tailwind scans each app by itself. This adds the shared components. */\n@source "../";\n${css.slice(split)}`,
  );
  copyFileSync(path.join(skill, "app", "app.css"), inApp("app/app.css"));

  // 3. Dependencies follow the files that import them.
  const app = readJson(inApp("package.json"));
  const moved = [...moves.values()].map((file) => read(inUi(file)));
  const cssImports = [...css.matchAll(/@import\s+["']([^"']+)["']/g)].map((match) => match[1]);
  const needed = new Set([...moved.flatMap(specifiers), ...cssImports].map(packageOf));
  const left = [
    ...sources.filter((file) => !moves.has(file)).map((file) => inApp(file)),
    ...list(root)
      .filter((file) => /\.(m?[jt]s)$/.test(file))
      .map((file) => inApp(file)),
  ];
  const stillUsed = new Set(left.flatMap((file) => specifiers(read(file))).map(packageOf));
  const KEEP = new Set(["react", "react-dom", "tailwindcss"]);
  const ui = {
    name: PACKAGE,
    private: true,
    type: "module",
    exports: {
      "./globals.css": "./src/styles/globals.css",
      "./theme-toggle": "./src/theme-toggle.tsx",
      "./components/*": "./src/components/*.tsx",
      "./hooks/*": "./src/hooks/*.ts",
      "./lib/*": "./src/lib/*.ts",
    },
    scripts: { fmt: "oxfmt", check: "oxfmt --check && oxlint && tsc" },
    dependencies: {},
    devDependencies: {},
    peerDependencies: { react: app.dependencies?.react ?? "*" },
  };
  if (!moves.has("app/components/theme-toggle.tsx")) delete ui.exports["./theme-toggle"];
  for (const section of ["dependencies", "devDependencies"])
    for (const [name, version] of Object.entries(app[section] ?? {})) {
      if (!needed.has(name) || name === "react") continue;
      ui[section][name] = version;
      if (!stillUsed.has(name) && !KEEP.has(name)) delete app[section][name];
    }
  for (const name of ["@types/react", "@types/react-dom", "oxfmt", "oxlint", "typescript"])
    if (app.devDependencies?.[name]) ui.devDependencies[name] = app.devDependencies[name];
  if (app.dependencies?.react) ui.devDependencies.react = app.dependencies.react;
  const sorted = (deps) =>
    Object.fromEntries(Object.entries(deps).sort(([a], [b]) => (a < b ? -1 : 1)));
  ui.dependencies = sorted(ui.dependencies);
  ui.devDependencies = sorted(ui.devDependencies);
  app.dependencies = sorted({ ...app.dependencies, [PACKAGE]: "workspace:*" });
  delete app.scripts?.restyle;
  writeJson(inApp("package.json"), app);
  writeJson(inUi("package.json"), ui);
  copyFileSync(path.join(skill, "ui", "tsconfig.json"), inUi("tsconfig.json"));
  if (existsSync(inApp(".oxfmtrc.json")))
    copyFileSync(inApp(".oxfmtrc.json"), inUi(".oxfmtrc.json"));

  // 4. shadcn: both files send components to the package.
  const config = readJson(inApp("components.json"));
  const shared = {
    ui: `${PACKAGE}/components`,
    utils: `${PACKAGE}/lib/utils`,
    // Some components bring a hook, and import it from the package.
    hooks: `${PACKAGE}/hooks`,
  };
  writeJson(inUi("components.json"), {
    ...config,
    tailwind: { ...config.tailwind, css: "src/styles/globals.css" },
    aliases: {
      components: `${PACKAGE}/components`,
      ...shared,
      lib: `${PACKAGE}/lib`,
    },
  });
  writeJson(inApp("components.json"), {
    ...config,
    tailwind: {
      ...config.tailwind,
      css: slash(path.join(path.relative(root, UI), "src/styles/globals.css")),
    },
    aliases: { ...config.aliases, ...shared },
  });

  // 5. `pnpm restyle` runs at the root, for every app at once.
  if (existsSync(inApp("scripts/restyle.mjs"))) {
    mkdirSync(inUi("scripts"), { recursive: true });
    renameSync(inApp("scripts/restyle.mjs"), inUi("scripts/restyle.mjs"));
    const pkg = readJson("package.json");
    pkg.scripts = { ...pkg.scripts, restyle: `node ${UI}/scripts/restyle.mjs` };
    writeJson("package.json", pkg);
  }

  // 6. The app's agent guide. A line that was rewritten by hand stays as it is.
  if (existsSync(inApp("AGENTS.md"))) {
    const agents = alignTables(
      read(inApp("AGENTS.md"))
      .replace(/^\| `pnpm restyle[^\n]*\n/gm, "")
      .replace(
        /^- `app\/components\/ui\/`:[^\n]*$/m,
        "- `@workspace/ui` (`../../packages/ui`): the shadcn components, `cn`, the theme toggle and the theme, shared by every app. Import them as `@workspace/ui/components/button`. Add with the CLI; avoid hand-editing.\n- `app/app.css`: imports the shared theme. To give only this app another color, override its token here.",
      )
      .replace("with components in `app/components/ui/`", "with components in `packages/ui`")
      .replace(
        /To change the style, run `pnpm restyle <style>`[^\n]*$/m,
        "To change the look of every app, run `pnpm restyle <style>` or `pnpm restyle --preset <code>` from the repo root. For anything they don't cover, such as a brand palette, edit the tokens in `packages/ui/src/styles/globals.css`, or in this app's `app/app.css` for this app alone.",
      )
      .replace(
        /^- Add components with `pnpm dlx shadcn@latest add <name>`\.$/m,
        "- Add components with `pnpm dlx shadcn@latest add <name>`, from this folder. They land in `packages/ui`.",
      )
      .replaceAll("`app/lib/theme.ts`", "`packages/ui/src/lib/theme.ts`"),
    );
    writeFileSync(inApp("AGENTS.md"), agents);
  }
}

/** Updates pnpm-lock.yaml for the moved dependencies. Every version stays. */
export function updateLockfile() {
  const result = spawnSync(
    "pnpm",
    ["install", "--lockfile-only", "--ignore-scripts", "--silent", "--no-frozen-lockfile"],
    { stdio: "inherit", shell: process.platform === "win32" },
  );
  return result.status === 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = [];
  if (!existsSync("pnpm-workspace.yaml") || !existsSync("apps/web/package.json")) {
    console.error(
      "workspace: run this from the root of a pnpm workspace with the site in apps/web. To make one, run convert.mjs.",
    );
    process.exit(1);
  }
  const git = spawnSync("git", ["status", "--porcelain"], { encoding: "utf8" });
  if (git.status !== 0 || git.stdout.trim())
    problems.push("There are uncommitted changes, or no git repository. Commit first.");
  if (existsSync(UI)) problems.push(`${UI} exists already.`);
  else problems.push(...sharedUiProblems("apps/web"));
  if (problems.length > 0) {
    console.error("workspace: nothing was changed, because:\n");
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  shareUi("apps/web");
  updateLockfile();
  console.log(`
The components and the theme are in ${UI}, and apps/web imports them from ${PACKAGE}.

Next:
  pnpm install && pnpm fmt && pnpm check
`);
}

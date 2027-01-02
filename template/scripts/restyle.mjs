#!/usr/bin/env node
// Switches the shadcn/ui style or preset.
// Usage: pnpm restyle <style>                 e.g. pnpm restyle mira
//        pnpm restyle --preset <code>         e.g. a code from ui.shadcn.com/create
//        pnpm restyle --preset <code> --only theme,font
//        pnpm restyle --reset                 back to the template's own look
//
// A style is the geometry of every component in app/components/ui (padding,
// heights, radius classes, density). This sets `style` in components.json and
// reinstalls each installed component from the shadcn registry, keeping the
// base (Base UI) and icon library. Colors, fonts and app/app.css stay as they are.
//
// A preset is a style plus a theme: base color, accent color, fonts, radius and
// icons. --preset runs `shadcn apply`, which rewrites the theme in app/app.css
// as well as the components. --only theme,font changes colors and fonts but
// leaves the components alone. Both need the network and installed dependencies.
//
// In a pnpm workspace this script is in packages/ui/scripts, runs from the repo
// root, and changes packages/ui, so every app gets the new look.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const STYLES = {
  vega: "The classic shadcn/ui look.",
  nova: "Reduced padding and margins, for compact layouts.",
  maia: "Soft and rounded, with generous spacing.",
  lyra: "Boxy and sharp. The template's default.",
  mira: "Compact, for dense interfaces, with rounded corners.",
  luma: "Rounded geometry, soft elevation, breathable layouts.",
  rhea: "Luma, but more compact.",
  sera: "Editorial and typographic.",
};
const SHARED = "packages/ui";
const workspace = existsSync(path.join(SHARED, "components.json"));
const UI_DIR = workspace ? `${SHARED}/src/components` : "app/components/ui";
const CSS = workspace ? `${SHARED}/src/styles/globals.css` : "app/app.css";
// Every app that uses the shared components. Their components.json files name
// the style too, so they have to agree with the package's.
const apps = workspace
  ? readdirSync("apps")
      .map((name) => path.join("apps", name))
      .filter((app) => existsSync(path.join(app, "components.json")))
  : ["."];
if (apps.length === 0) {
  console.error("restyle: no app in apps/ has a components.json.");
  process.exit(1);
}
// The template's own preset: Lyra, neutral grays, indigo accent, Lucide icons,
// Inter for text and Noto Sans for headings. `--reset` applies it.
const TEMPLATE_PRESET = "bdyfZVVvU";

const fail = (message) => {
  console.error(`restyle: ${message}`);
  process.exit(1);
};
const list = Object.entries(STYLES)
  .map(([name, about]) => `  ${name.padEnd(5)} ${about}`)
  .join("\n");

const usage = `Usage:
  restyle <style>                     Switch the component style
  restyle --preset <code> [--only theme,font]
                                      Apply a preset from ui.shadcn.com/create
  restyle --reset                     Back to the template's look (${TEMPLATE_PRESET})

Styles:
${list}`;

let args;
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      preset: { type: "string" },
      only: { type: "string" },
      reset: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
} catch (error) {
  fail(`${error.message}\n\n${usage}`);
}
const { values: flags, positionals } = args;
if (flags.help) {
  console.log(usage);
  process.exit(0);
}

// npx works under every package manager. On Windows it's a .cmd script,
// which spawn can only start through a shell.
const npx = (args, cwd = ".") =>
  spawnSync("npx", args, { cwd, stdio: "inherit", shell: process.platform === "win32" }).status ===
  0;
// The registry's files aren't in this project's format, and shadcn also
// rewrites files outside app/components/ui (app/lib/utils.ts, for one).
const format = () => npx(["oxfmt"], workspace ? SHARED : ".");
// `shadcn apply` adds "use client" to some components even with rsc: false.
// This app has no React Server Components, so the line means nothing here.
const stripUseClient = () => {
  for (const file of readdirSync(UI_DIR)) {
    if (!file.endsWith(".tsx")) continue;
    const target = path.join(UI_DIR, file);
    const source = readFileSync(target, "utf8");
    const stripped = source.replace(/^["']use client["'];?\n+/, "");
    if (stripped !== source) writeFileSync(target, stripped);
  }
};

const readConfig = (dir) => JSON.parse(readFileSync(path.join(dir, "components.json"), "utf8"));
const writeConfig = (dir, config) =>
  writeFileSync(path.join(dir, "components.json"), JSON.stringify(config, null, 2) + "\n");

const preset = flags.reset ? TEMPLATE_PRESET : flags.preset;
if (preset !== undefined) {
  if (positionals.length > 0) fail("pass a style or --preset, not both.");
  if (flags.reset && flags.preset) fail("pass --preset or --reset, not both.");
  if (!/^[A-Za-z0-9-]+$/.test(preset) && !preset.startsWith("https://")) {
    fail(`"${preset}" isn't a preset code, name or URL.`);
  }
  if (flags.only !== undefined && !/^(theme|font)(,(theme|font))?$/.test(flags.only)) {
    fail(`--only takes theme, font or theme,font, not "${flags.only}".`);
  }
  const only = flags.only ? ["--only", flags.only] : [];
  console.log(`Applying preset ${preset}${flags.only ? ` (${flags.only} only)` : ""}…`);
  // In a workspace it has to run in an app: shadcn needs a framework there, and
  // follows the app's components.json to packages/ui.
  const [app, ...otherApps] = apps;
  const utils = path.join(app, "app/lib/utils.ts");
  const hadUtils = existsSync(utils);
  if (!npx(["--yes", "shadcn@latest", "apply", preset, ...only, "--yes"], app)) {
    fail(
      "shadcn couldn't apply the preset. Files it already changed are in your working tree;\n" +
        "  git restore . undoes them.",
    );
  }
  if (workspace) {
    // shadcn adds a copy of cn to the app, which imports the package's.
    if (!hadUtils) rmSync(utils, { force: true });
    const { aliases: _aliases, tailwind, ...look } = readConfig(app);
    for (const other of otherApps) {
      const config = readConfig(other);
      writeConfig(other, {
        ...config,
        ...look,
        tailwind: { ...tailwind, css: config.tailwind.css },
      });
    }
  }
  stripUseClient();
  format();
  console.log(`
Applied ${preset}. ${flags.only ? "Components are unchanged." : "Components you edited by hand were overwritten."}
A preset can add font or icon packages: remove the ones nothing imports any more.
Check the diff before committing. pnpm restyle --reset goes back to the template's look.`);
  process.exit(0);
}
if (flags.only !== undefined) fail("--only goes with --preset.");

const style = positionals[0]?.toLowerCase();
if (!style) {
  console.log(usage);
  process.exit(1);
}
if (!(style in STYLES)) fail(`"${style}" isn't a shadcn style. Pick one of:\n${list}`);

let config;
try {
  config = readConfig(workspace ? SHARED : ".");
} catch {
  fail("run this from the project root, where components.json is.");
}
// Styles are named <base>-<style>, such as base-lyra.
const [base, current] = config.style.split(/-(.*)/s);
if (!current) fail(`components.json has an unexpected style, "${config.style}".`);
if (current === style) {
  console.log(`Already ${base}-${style}. Nothing to do.`);
  process.exit(0);
}

const components = readdirSync(UI_DIR)
  .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
  .map((file) => file.slice(0, -".tsx".length));
if (components.length === 0) fail(`no components found in ${UI_DIR}.`);

const setStyle = (style) => {
  for (const dir of workspace ? [SHARED, ...apps] : ["."])
    writeConfig(dir, { ...readConfig(dir), style });
};
setStyle(`${base}-${style}`);

console.log(`Switching ${base}-${current} → ${base}-${style} (${components.length} components)…`);
if (
  !npx(
    ["--yes", "shadcn@latest", "add", ...components, "--overwrite", "--yes"],
    workspace ? SHARED : ".",
  )
) {
  setStyle(config.style);
  fail(
    `shadcn couldn't reinstall the components, so components.json is back to ${base}-${current}.\n` +
      `  Files it already rewrote are in your working tree; git restore ${UI_DIR} undoes them.`,
  );
}
format();

console.log(`
Now ${base}-${style}${workspace ? `, in ${apps.join(", ")}` : ""}. Colors, fonts and ${CSS} are unchanged.
Components you edited by hand were overwritten: check the diff before committing.`);

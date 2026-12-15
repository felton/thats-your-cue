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
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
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
const UI_DIR = "app/components/ui";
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
const npx = (args) =>
  spawnSync("npx", args, { stdio: "inherit", shell: process.platform === "win32" }).status === 0;
// The registry's files aren't in this project's format, and shadcn also
// rewrites files outside app/components/ui (app/lib/utils.ts, for one).
const format = () => npx(["oxfmt"]);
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
  if (!npx(["--yes", "shadcn@latest", "apply", preset, ...only, "--yes"])) {
    fail(
      "shadcn couldn't apply the preset. Files it already changed are in your working tree;\n" +
        "  git restore . undoes them.",
    );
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
  config = JSON.parse(readFileSync("components.json", "utf8"));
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

config.style = `${base}-${style}`;
writeFileSync("components.json", JSON.stringify(config, null, 2) + "\n");

console.log(`Switching ${base}-${current} → ${base}-${style} (${components.length} components)…`);
if (!npx(["--yes", "shadcn@latest", "add", ...components, "--overwrite", "--yes"])) {
  config.style = `${base}-${current}`;
  writeFileSync("components.json", JSON.stringify(config, null, 2) + "\n");
  fail(
    `shadcn couldn't reinstall the components, so components.json is back to ${base}-${current}.\n` +
      `  Files it already rewrote are in your working tree; git restore ${UI_DIR} undoes them.`,
  );
}
format();

console.log(`
Now ${base}-${style}. Colors, fonts and app/app.css are unchanged.
Components you edited by hand were overwritten: check the diff before committing.`);

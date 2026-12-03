#!/usr/bin/env node
// Switches the shadcn/ui style: the geometry of every component in
// app/components/ui (padding, heights, radius classes, density).
// Usage: pnpm restyle <style>     e.g. pnpm restyle mira
//
// It sets `style` in components.json and reinstalls each installed component
// from the shadcn registry, keeping the base (Base UI) and icon library.
// Colors, fonts and anything else in app/app.css are left alone: those belong
// to your theme, not the style. Needs the network and installed dependencies.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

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

const fail = (message) => {
  console.error(`restyle: ${message}`);
  process.exit(1);
};
const list = Object.entries(STYLES)
  .map(([name, about]) => `  ${name.padEnd(5)} ${about}`)
  .join("\n");

const style = process.argv[2]?.toLowerCase();
if (!style || style === "-h" || style === "--help") {
  console.log(`Usage: restyle <style>\n\nStyles:\n${list}`);
  process.exit(style ? 0 : 1);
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

// npx works under every package manager. On Windows it's a .cmd script,
// which spawn can only start through a shell.
const npx = (args) =>
  spawnSync("npx", args, { stdio: "inherit", shell: process.platform === "win32" }).status === 0;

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
// The registry's files aren't in this project's format.
npx(["oxfmt", UI_DIR, "components.json"]);

console.log(`
Now ${base}-${style}. Colors, fonts and app/app.css are unchanged.
Components you edited by hand were overwritten: check the diff before committing.`);

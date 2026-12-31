/**
 * Checks the app is one theme from launch to the last pop-up.
 *
 * The launch screen, the browser's bars, the offline page and the app are
 * coloured in four different files, and nothing errors when one is
 * forgotten: the app just opens in the wrong colour. It also checks that
 * the grays stay gray. They leaned blue until v103, and the opening
 * screen, which is all panels, read as navy.
 *
 *   npx tsx scripts/test-theme.ts
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { APPLE_SCREENS, PAGE } from "../lib/theme";

let failures = 0;
function check(name: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok || !detail ? "" : ` — ${detail}`}`);
  if (!ok) failures++;
}
const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const css = file("app/globals.css");
const token = (name: string) => new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(css)?.[1] ?? "";
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const manifest = JSON.parse(file("public/manifest.json"));
check("page colour matches globals.css", token("page") === PAGE, token("page"));
check("launch background matches", manifest.background_color === PAGE, manifest.background_color);
check("app bar matches", manifest.theme_color === PAGE, manifest.theme_color);
check("offline page matches", file("public/sw.js").includes(`background:${PAGE}`));

for (const name of ["page", "sheet", "chip", "chip-2", "line", "ink", "ink-2", "midday", "dark"]) {
  const parts = rgb(token(name));
  const spread = Math.max(...parts) - Math.min(...parts);
  check(`--${name} is a neutral gray`, spread <= 5, `${token(name)} spreads ${spread}`);
}

const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((n) => {
    const c = n / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
};
for (const [text, ground] of [
  ["ink", "page"], ["ink", "chip-2"], ["ink-2", "page"], ["ink-2", "sheet"], ["ink-2", "chip"],
  ["ink-2", "chip-2"], ["link", "page"], ["link", "sheet"], ["alert", "sheet"], ["on-accent", "accent"],
]) {
  const ratio = contrast(token(text), token(ground));
  check(`--${text} is readable on --${ground}`, ratio >= 4.5, ratio.toFixed(2));
}

for (const icon of manifest.icons) check(`${icon.src} exists`, existsSync(new URL(`../public/${icon.src}`, import.meta.url)));
const drawn = readdirSync(new URL("../public/launch", import.meta.url)).sort();
const wanted = APPLE_SCREENS.map(([w, h, r]) => `${w}x${h}@${r}.png`).sort();
check("a launch screen for every listed device", drawn.join() === wanted.join(), "run npm run icons");

console.log("");
if (failures) {
  console.error(`${failures} check(s) failed.`);
  process.exitCode = 1;
} else console.log("All theme checks passed.");

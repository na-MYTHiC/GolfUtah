/**
 * Regenerates everything drawn from public/icon.svg: the icons, the
 * browser tab's favicon and the iPhone's launch screens. Run after
 * changing the icon, the page colour or the list of screens:
 *
 *   npm run icons
 */
import sharp from "sharp";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { APPLE_SCREENS, PAGE } from "../lib/theme";

const svg = readFileSync("public/icon.svg", "utf8");
// Phones cut their own corners. Handing them ours leaves slivers of
// another colour wherever the two curves disagree.
const square = svg.replace(/ rx="\d+"/, "");
const mark = svg.replace(/<rect[^>]*\/>/, "");
if (square === svg || mark === svg) throw new Error("icon.svg no longer has the <rect rx> this expects");

const draw = (source: string, size: number) =>
  sharp(Buffer.from(source), { density: 400 }).resize(size, size).png({ compressionLevel: 9 });

async function main() {
  // 180 is the iOS home-screen size; the rest cover older iPads and iPhones.
  for (const size of [120, 152, 167, 180]) await draw(square, size).toFile(`public/icon-${size}.png`);
  for (const size of [192, 512]) {
    await draw(svg, size).toFile(`public/icon-${size}.png`);
    await draw(square, size).toFile(`public/icon-maskable-${size}.png`);
  }

  // An .ico is a small header in front of an ordinary PNG.
  const tab = await draw(svg, 48).toBuffer();
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.writeUInt8(48, 6);
  header.writeUInt8(48, 7);
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(tab.length, 14);
  header.writeUInt32LE(22, 18);
  writeFileSync("app/favicon.ico", Buffer.concat([header, tab]));

  rmSync("public/launch", { recursive: true, force: true });
  mkdirSync("public/launch", { recursive: true });
  for (const [w, h, ratio] of APPLE_SCREENS) {
    const input = await draw(mark, 224 * ratio).toBuffer();
    await sharp({ create: { width: w * ratio, height: h * ratio, channels: 3, background: PAGE } })
      .composite([{ input }])
      .png({ palette: true, compressionLevel: 9 })
      .toFile(`public/launch/${w}x${h}@${ratio}.png`);
  }
}

void main();

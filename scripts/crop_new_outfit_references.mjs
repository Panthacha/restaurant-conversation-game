import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const source = path.resolve("art/generated/shop/new-outfit-master.png");
const outputRoot = path.resolve("art/generated/shop/new-outfit-reference-cells");

const pets = ["peach-star-pig", "skyflare-dragon", "moonwhisker-cat"];
const columns = [
  { left: 4, width: 263 },
  { left: 270, width: 258 },
  { left: 532, width: 259 },
  { left: 794, width: 259 },
  { left: 1057, width: 261 },
];
const rows = [
  { top: 48, height: 352 },
  { top: 409, height: 365 },
  { top: 783, height: 377 },
];

await mkdir(outputRoot, { recursive: true });

for (const [petIndex, petId] of pets.entries()) {
  for (const [levelIndex, column] of columns.entries()) {
    const row = rows[petIndex];
    const output = path.join(outputRoot, `${petId}-level-${levelIndex + 1}.png`);
    await sharp(source)
      .extract({ left: column.left, top: row.top, width: column.width, height: row.height })
      .resize({ width: 768, height: 1024, fit: "contain", background: "#ffffff" })
      .png()
      .toFile(output);
  }
}

console.log(`Created ${pets.length * columns.length} outfit reference cells in ${outputRoot}`);

import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const outputRoot = path.join(root, "public/assets/virtual-pet/qa/new-wardrobe");
const pets = ["peach-star-pig", "skyflare-dragon", "moonwhisker-cat"];
const states = [
  ["base", "BASE"],
  ["top", "TOP"],
  ["bottom", "BOTTOM"],
  ["top-bottom", "TOP + BOTTOM"],
  ["top-bottom-shoes", "+ SHOES"],
  ["top-bottom-shoes-hat", "+ HAT"],
  ["top-bottom-shoes-hat-glasses", "+ GLASSES"],
  ["top-bottom-shoes-hat-glasses-bag", "+ BAG"],
];

const cellWidth = 260;
const cellHeight = 410;
const headerHeight = 72;
const boardWidth = states.length * cellWidth;
const boardHeight = headerHeight + 5 * cellHeight;

await mkdir(outputRoot, { recursive: true });

for (const petId of pets) {
  const composites = [];
  for (let level = 1; level <= 5; level += 1) {
    for (let column = 0; column < states.length; column += 1) {
      const [state] = states[column];
      const input = path.join(root, `public/assets/virtual-pet/new-wardrobe/${petId}/level-${level}/looks/${state}.png`);
      const image = await sharp(input)
        .resize({ width: cellWidth - 20, height: cellHeight - 58, fit: "contain" })
        .png()
        .toBuffer();
      composites.push({ input: image, left: column * cellWidth + 10, top: headerHeight + (level - 1) * cellHeight + 44 });
    }
  }

  const columnLabels = states.map(([, label], index) =>
    `<text x="${index * cellWidth + cellWidth / 2}" y="45" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="#493c43">${label}</text>`,
  ).join("");
  const rowLabels = Array.from({ length: 5 }, (_, index) =>
    `<text x="18" y="${headerHeight + index * cellHeight + 30}" font-family="Arial, sans-serif" font-size="20" font-weight="800" fill="#7c3aed">LEVEL ${index + 1}</text>`,
  ).join("");
  const separators = Array.from({ length: 5 }, (_, index) =>
    `<rect x="0" y="${headerHeight + index * cellHeight}" width="${boardWidth}" height="${cellHeight}" fill="${index % 2 === 0 ? "#fffaf8" : "#f8f4ff"}" stroke="#e9dff0" stroke-width="2"/>`,
  ).join("");
  const svg = Buffer.from(`<svg width="${boardWidth}" height="${boardHeight}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="#ffffff"/>
    ${separators}
    <rect width="${boardWidth}" height="${headerHeight}" fill="#fce7f3"/>
    ${columnLabels}
    ${rowLabels}
  </svg>`);

  await sharp(svg)
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toFile(path.join(outputRoot, `${petId}.png`));
}

console.log(`Built ${pets.length} QA boards in ${outputRoot}`);

import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const PET_ROOT = path.join(ROOT, "public/assets/virtual-pet");
const catalog = JSON.parse(await fs.readFile(path.join(PET_ROOT, "catalog.json"), "utf8"));
const baseUrl = process.env.PET_QA_BASE_URL ?? "http://127.0.0.1:3000";
const destination = path.join(PET_ROOT, "qa/accessory-level-matrix");
const accessoryItems = catalog.items.filter((item) => !["upper", "lower", "full"].includes(item.fitSlot));
const cell = { width: 176, height: 252 };
const preview = { width: 150, height: 225 };
const concurrency = 8;

await fs.mkdir(destination, { recursive: true });

function escapeXml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

async function mapLimit(values, limit, worker) {
  const results = new Array(values.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, values.length) }, async () => {
    while (cursor < values.length) {
      const index = cursor++;
      results[index] = await worker(values[index], index);
    }
  }));
  return results;
}

for (const pet of catalog.pets) {
  const items = accessoryItems.filter((item) => item.supportedPets.includes(pet.id));
  const states = items.flatMap((item, row) => pet.levels
    .filter((level) => item.supportedLevels.includes(level.level))
    .map((level) => ({ item, level: level.level, row, column: level.level - 1 })));
  const rendered = await mapLimit(states, concurrency, async ({ item, level, row, column }) => {
    const query = new URLSearchParams({ pet: pet.id, level: String(level), items: item.id });
    const response = await fetch(`${baseUrl}/api/pet-look?${query}`);
    if (!response.ok) throw new Error(`${pet.id} L${level} ${item.id}: ${response.status}`);
    const image = await sharp(Buffer.from(await response.arrayBuffer()))
      .resize(preview.width, preview.height, { fit: "contain" })
      .png()
      .toBuffer();
    return { image, item, level, row, column };
  });
  const layers = [];
  for (const { image, item, level, row, column } of rendered) {
    const left = column * cell.width;
    const top = row * cell.height;
    const label = Buffer.from(`<svg width="${cell.width}" height="${cell.height}" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="3" width="${cell.width - 6}" height="${cell.height - 6}" rx="16" fill="#fffaf7" stroke="#cbddeb" stroke-width="2"/>
      <text x="${cell.width / 2}" y="20" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" font-weight="700" fill="#26465d">L${level} · ${escapeXml(item.id)}</text>
    </svg>`);
    layers.push({ input: label, left, top });
    layers.push({ input: image, left: left + 13, top: top + 23 });
  }
  await sharp({
    create: {
      width: cell.width * 5,
      height: cell.height * items.length,
      channels: 4,
      background: "#eef5fa",
    },
  })
    .composite(layers)
    .png({ compressionLevel: 9 })
    .toFile(path.join(destination, `${pet.id}.png`));
}

console.log(JSON.stringify({
  pets: catalog.pets.length,
  accessoryStates: catalog.pets.reduce((sum, pet) => sum + accessoryItems.reduce(
    (petSum, item) => petSum + (item.supportedPets.includes(pet.id) ? item.supportedLevels.length : 0),
    0,
  ), 0),
  destination,
}, null, 2));

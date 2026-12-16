import { access, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const catalog = JSON.parse(await readFile(path.join(root, "public/assets/virtual-pet/catalog.json"), "utf8"));
const pets = ["peach-star-pig", "skyflare-dragon", "moonwhisker-cat"];
const states = [
  "base",
  "top",
  "bottom",
  "top-bottom",
  "top-bottom-shoes",
  "top-bottom-shoes-hat",
  "top-bottom-shoes-hat-glasses",
  "top-bottom-shoes-hat-glasses-bag",
];
const pieces = ["top", "bottom", "shoes", "hat", "glasses", "bag"];
const failures = [];

if (catalog.version !== 9) failures.push(`catalog version is ${catalog.version}, expected 9`);
if (catalog.items.length !== 90) failures.push(`catalog has ${catalog.items.length} items, expected 90`);
async function checkCard(asset) {
  const file = path.join(root, "public", asset);
  try {
    const metadata = await sharp(file).metadata();
    if (!metadata.hasAlpha) failures.push(`Missing transparent background: ${asset}`);
  } catch (error) {
    failures.push(`${asset}: ${error.message}`);
  }
}

for (const item of catalog.items) {
  await checkCard(item.icon);
  if (item.outfitPiece === "top") await checkCard(`/assets/virtual-pet/catalog-cards-v2/${item.outfitSet}-top-bottom.webp`);
}

for (const petId of pets) {
  for (let level = 1; level <= 5; level += 1) {
    const outfitSet = `${petId}-l${level}`;
    for (const item of catalog.items) {
      if (!item.supportedPets.includes(petId) || !item.supportedLevels.includes(level)) failures.push(`${item.id} unavailable on ${outfitSet}`);
      if (item.outfitSet === outfitSet) continue;
      const file = path.join(root, "public/assets/virtual-pet/cross-fit", petId, `l${level}`, item.id + ".webp");
      try {
        const image = await sharp(file).metadata();
        if (!image.hasAlpha || image.width !== 640 || image.height !== 960) failures.push(`Invalid fitted layer: ${file}`);
      } catch (error) {
        failures.push(`${file}: ${error.message}`);
      }
    }
    const items = catalog.items.filter((item) => item.outfitSet === outfitSet);
    if (items.length !== 6) failures.push(`${outfitSet} has ${items.length} items, expected 6`);
    for (const piece of pieces) {
      if (!items.some((item) => item.outfitPiece === piece)) failures.push(`${outfitSet} is missing ${piece}`);
    }
    for (const state of states) {
      const file = path.join(root, `public/assets/virtual-pet/new-wardrobe/${petId}/level-${level}/looks/${state}.png`);
      try {
        await access(file);
        const metadata = await sharp(file).metadata();
        if (metadata.width !== 1024 || metadata.height !== 1536) failures.push(`${file} is ${metadata.width}x${metadata.height}`);
        if (!metadata.hasAlpha) failures.push(`${file} has no alpha channel`);
        const { data } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        let visiblePixels = 0;
        let alphaTotal = 0;
        for (let index = 3; index < data.length; index += 4) {
          if (data[index] === 0) continue;
          visiblePixels += 1;
          alphaTotal += data[index];
        }
        const meanVisibleAlpha = visiblePixels > 0 ? alphaTotal / visiblePixels : 0;
        if (meanVisibleAlpha < 230) failures.push(`${file} is too translucent (mean visible alpha ${meanVisibleAlpha.toFixed(1)})`);
      } catch (error) {
        failures.push(`${file}: ${error.message}`);
      }
    }
  }
}

if (failures.length > 0) {
  console.error(`New wardrobe validation failed (${failures.length})`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log("New wardrobe validation passed: 3 pets × 5 levels × 8 looks = 120 transparent renders; 90 catalog items.");
}

import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { RENDER_ORDER, buildAttachmentPoints, dressUpRuleForItem } from "./virtual_pet_dressup_schema.mjs";

const ROOT = process.cwd();
const PET_ROOT = path.join(ROOT, "public/assets/virtual-pet");
const MANIFEST_PATH = path.join(PET_ROOT, "peach-star-pig/manifest.json");
const CATALOG_PATH = path.join(PET_ROOT, "catalog.json");
const CANVAS = { width: 512, height: 768 };

const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, "utf8"));
const catalog = JSON.parse(await fs.readFile(CATALOG_PATH, "utf8"));

// Headwear used to be disabled for the dragon and cat. The dress-up UI now promises every
// standard wardrobe category, so enable the five ordinary head pieces and fit them around the
// species' existing ears/horns. Costume ears and replacement tails remain intentionally excluded.
const universalHeadwearIds = new Set([
  "cap-coral",
  "beanie-icy-blue",
  "bucket-hat-yellow",
  "crown-gold",
  "headband-lavender-star",
]);
for (const item of catalog.items) {
  if (!universalHeadwearIds.has(item.id)) continue;
  item.supportedPets = catalog.pets.map((pet) => pet.id);
}
for (const pet of catalog.pets) {
  pet.incompatibleItems = pet.incompatibleItems.filter((id) => !universalHeadwearIds.has(id));
}

const clothingIds = manifest.items.filter((item) => item.category === "clothing").map((item) => item.id);
const dragonAccessoryIds = [
  "glasses-round-gold",
  "sunglasses-black",
  "glasses-heart-red",
  "glasses-fashion-lavender",
  "necklace-star-gold",
  "neck-bow-navy-coral",
  "scarf-winter-cream-blue",
  "bag-crossbody-sky-blue",
  "aura-star-gold",
  "sneakers-coral-white",
  "boots-winter-navy",
];
const catAccessoryIds = [
  "hair-bow-sky-blue",
  "glasses-round-gold",
  "sunglasses-black",
  "glasses-heart-red",
  "glasses-fashion-lavender",
  "necklace-star-gold",
  "neck-bow-navy-coral",
  "scarf-winter-cream-blue",
  "bag-crossbody-sky-blue",
  "wings-fantasy-gold",
  "aura-star-gold",
  "sneakers-coral-white",
  "boots-winter-navy",
];

const sheetSpecs = {
  "skyflare-dragon": [
    { file: "sheets/clothing-sheet-v2.png", rows: [clothingIds.slice(0, 4), clothingIds.slice(4, 8), clothingIds.slice(8, 12), clothingIds.slice(12, 16)] },
    { file: "sheets/accessory-sheet-v2.png", rows: [dragonAccessoryIds.slice(0, 4), dragonAccessoryIds.slice(4, 8), dragonAccessoryIds.slice(8, 11)] },
    { file: "sheets/headwear-sheet-v3.png", rows: [[...universalHeadwearIds]], transparent: true },
  ],
  "moonwhisker-cat": [
    { file: "sheets/clothing-sheet-v2.png", rows: [clothingIds.slice(0, 4), clothingIds.slice(4, 8), clothingIds.slice(8, 12), clothingIds.slice(12, 16)] },
    { file: "sheets/accessory-sheet-v2.png", rows: [catAccessoryIds.slice(0, 4), catAccessoryIds.slice(4, 8), catAccessoryIds.slice(8, 12), catAccessoryIds.slice(12, 13)] },
    { file: "sheets/headwear-sheet-v3.png", rows: [[...universalHeadwearIds]], transparent: true },
  ],
};

// Lower stages have large heads and short bodies. Scaling both axes equally makes adult clothes look
// like rigid stickers, so torso and leg pieces use a shorter vertical scale at Levels 1-3.
const levelProfiles = {
  1: {
    aura: [0.56, 0.60, 256, 535], back: [0.55, 0.52, 256, 555], tail: [0.55, 0.55, 256, 585],
    lower: [0.52, 0.44, 256, 628], upper: [0.54, 0.44, 256, 598], full: [0.54, 0.46, 256, 612],
    neck: [0.48, 0.45, 256, 568], face: [0.50, 0.55, 256, 495], head: [0.46, 0.42, 256, 388], feet: [0.52, 0.48, 256, 680],
  },
  2: {
    aura: [0.70, 0.72, 256, 485], back: [0.68, 0.68, 256, 500], tail: [0.68, 0.68, 256, 545],
    lower: [0.66, 0.60, 256, 614], upper: [0.67, 0.59, 256, 548], full: [0.67, 0.60, 256, 568],
    neck: [0.60, 0.58, 256, 500], face: [0.60, 0.65, 256, 410], head: [0.66, 0.68, 256, 325], feet: [0.64, 0.62, 256, 685],
  },
  3: {
    aura: [0.86, 0.86, 256, 415], back: [0.84, 0.84, 256, 440], tail: [0.84, 0.84, 256, 520],
    lower: [0.84, 0.78, 256, 589], upper: [0.84, 0.78, 256, 477], full: [0.84, 0.78, 256, 507],
    neck: [0.80, 0.78, 256, 420], face: [0.78, 0.78, 256, 315], head: [0.82, 0.85, 256, 205], feet: [0.82, 0.82, 256, 690],
  },
  4: {
    aura: [1, 1, 256, 365], back: [1, 1, 256, 435], tail: [1, 1, 256, 499],
    lower: [1, 1, 256, 570], upper: [1, 1, 256, 430], full: [1, 1, 256, 443],
    neck: [1, 1, 256, 405], face: [1, 1, 256, 277], head: [1, 1, 256, 155], feet: [1, 1, 256, 690],
  },
  5: {
    aura: [1.04, 1.04, 256, 340], back: [1.03, 1.03, 256, 355], tail: [1.08, 1.08, 256, 475],
    lower: [1.10, 1.08, 256, 565], upper: [1.08, 1.08, 256, 390], full: [1.08, 1.08, 256, 430],
    neck: [1.06, 1.06, 256, 330], face: [1.03, 1.03, 256, 215], head: [1.03, 1.00, 256, 100], feet: [0.96, 0.94, 256, 690],
  },
};

const speciesFit = {
  "peach-star-pig": {
    upper: [0.92, 0.90, 0, 6], lower: [0.92, 0.94, 0, 5], full: [0.92, 0.92, 0, 7],
    neck: [0.94, 0.94, 0, 5], face: [0.88, 0.90, 0, 0], head: [0.96, 0.96, 0, 0],
    feet: [0.85, 0.88, 0, 0], back: [1, 1, 0, 0], tail: [1, 1, 0, 0], aura: [1, 1, 0, 0],
  },
  "skyflare-dragon": {
    upper: [0.84, 0.90, 0, 9], lower: [0.86, 0.94, 0, 7], full: [0.85, 0.92, 0, 10],
    neck: [0.85, 0.92, 0, 9], face: [0.65, 0.76, 0, 0], head: [0.84, 0.90, 0, 0],
    feet: [0.98, 0.72, 0, 0], back: [0.92, 0.94, 0, 0], tail: [0.90, 0.94, 0, 0], aura: [0.95, 0.96, 0, 0],
  },
  "moonwhisker-cat": {
    upper: [0.90, 0.92, 0, 9], lower: [0.92, 0.95, 0, 8], full: [0.90, 0.93, 0, 10],
    neck: [0.90, 0.94, 0, 8], face: [0.62, 0.74, 0, 0], head: [0.88, 0.90, 0, 0],
    feet: [1.02, 0.70, 0, 0], back: [0.96, 0.96, 0, 0], tail: [0.94, 0.96, 0, 0], aura: [0.96, 0.97, 0, 0],
  },
};

const itemBoxOverrides = {
  "skyflare-dragon": {
    "bag-crossbody-sky-blue": { left: 247, top: 378, width: 165, height: 190 },
  },
  "moonwhisker-cat": {
    "hair-bow-sky-blue": { left: 92, top: 120, width: 126, height: 102 },
    "bag-crossbody-sky-blue": { left: 247, top: 380, width: 165, height: 190 },
    "wings-fantasy-gold": { left: 30, top: 275, width: 452, height: 315 },
  },
};

// Closed accessories such as necklaces contain background "holes" inside their loops. The
// generated wardrobe sheets use a soft gradient background, so extracting those holes from a
// single flattened sheet can leave a pale patch over the pet's chest. Reuse the already-clean
// transparent necklace master, then apply the same species/level fitting transforms.
const transparentMasterOverrides = new Set(["necklace-star-gold", "bag-crossbody-sky-blue"]);
const speciesTransparentMasterOverrides = {
  // The dragon sheet cell contains the top of a second glasses row, which changes the crop bounds
  // and pushes the intended frame onto the forehead. The clean master preserves eye alignment.
  "skyflare-dragon": new Set(["glasses-round-gold", "glasses-fashion-lavender"]),
};

const itemLevelAdjustments = {
  // Brimmed headwear needs to sit on the skull instead of hovering above the ears. The small
  // downward correction is retained at every growth stage while the level profile scales it.
  "cap-coral": { dx: 0, dy: 10 },
  "bucket-hat-yellow": { dx: 0, dy: 8 },
  "crown-gold": { dx: 0, dy: 7 },
  "beanie-icy-blue": { dx: 0, dy: 5 },
  // Costume ears need to meet the skull. A larger correction at the baby stage closes the gap
  // created by its oversized head without pushing the adult version into the eyes.
  "cat-ears-cream-coral": {
    levels: {
      1: { dy: 45 },
      2: { dy: 30 },
      3: { dy: 22 },
      4: { dy: 15 },
      5: { dy: 10 },
    },
  },
  // Scarves are volumetric and were the most likely accessory to cover the mouth when the same
  // neck scale was used as necklaces. Keep them narrower, shorter, and below the chin.
  "scarf-winter-cream-blue": {
    scaleX: 0.88,
    scaleY: 0.78,
    dx: 0,
    dy: 18,
    levels: {
      4: { scaleX: 0.82, scaleY: 0.72, dy: 25 },
      5: { scaleX: 0.72, scaleY: 0.64, dy: 32 },
    },
  },
  "necklace-star-gold": { scaleX: 0.78, scaleY: 0.78, dx: 0, dy: 15 },
  "neck-bow-navy-coral": {
    scaleX: 0.82,
    scaleY: 0.82,
    dx: 0,
    dy: 12,
    levels: {
      4: { scaleX: 0.76, scaleY: 0.76, dy: 22 },
      5: { scaleX: 0.72, scaleY: 0.72, dy: 30 },
    },
  },
  "sneakers-coral-white": {
    levels: {
      4: { scaleX: 0.96, scaleY: 0.97 },
      5: { scaleX: 0.92, scaleY: 0.94 },
    },
  },
  "boots-winter-navy": {
    levels: {
      4: { scaleX: 0.96, scaleY: 0.97 },
      5: { scaleX: 0.92, scaleY: 0.94 },
    },
  },
  // A crossbody bag is stored near the neck in the legacy source sheet, but its visual anchor is
  // the upper body. Absolute level centers keep the strap on the shoulder and the bag off the face.
  "bag-crossbody-sky-blue": {
    scaleX: 0.80,
    scaleY: 0.78,
    levels: {
      1: { centerX: 298, centerY: 606 },
      2: { centerX: 309, centerY: 559 },
      3: { centerX: 320, centerY: 509 },
      4: { centerX: 328, centerY: 472 },
      5: { centerX: 338, centerY: 447 },
    },
  },
  // The decorative tail must remain behind the pet while still extending beyond the body edge.
  "tail-decorative-sky-blue": {
    levels: {
      1: { centerX: 345, centerY: 600 },
      2: { centerX: 365, centerY: 560 },
      3: { centerX: 395, centerY: 535 },
      5: { centerX: 430, centerY: 500 },
    },
  },
};

const speciesItemAdjustments = {
  "peach-star-pig": {
    "glasses-round-gold": { levels: { 1: { scaleX: 0.96, scaleY: 0.98 }, 5: { scaleX: 0.78, scaleY: 0.80 } } },
    "sunglasses-black": { levels: { 1: { scaleX: 0.96, scaleY: 0.98 }, 5: { scaleX: 0.78, scaleY: 0.80 } } },
    "glasses-heart-red": { levels: { 1: { scaleX: 0.96, scaleY: 0.98 }, 5: { scaleX: 0.78, scaleY: 0.80 } } },
    "glasses-fashion-lavender": { levels: { 1: { scaleX: 0.96, scaleY: 0.98 }, 5: { scaleX: 0.78, scaleY: 0.80 } } },
  },
  "skyflare-dragon": {
    "cap-coral": { levels: { 1: { dy: 40 }, 2: { dy: 24 } } },
    "beanie-icy-blue": { levels: { 1: { dy: 38 }, 2: { dy: 22 } } },
    "bucket-hat-yellow": { levels: { 1: { dy: 38 }, 2: { dy: 22 } } },
    "crown-gold": { levels: { 1: { dy: 36 }, 2: { dy: 20 } } },
    "headband-lavender-star": { levels: { 1: { dy: 34 }, 2: { dy: 18 } } },
    "glasses-round-gold": { dy: 6, levels: { 5: { scaleX: 0.88, scaleY: 0.90 } } },
    "sunglasses-black": { dy: 6, levels: { 5: { scaleX: 0.88, scaleY: 0.90 } } },
    "glasses-heart-red": { dy: 6, levels: { 5: { scaleX: 0.88, scaleY: 0.90 } } },
    "glasses-fashion-lavender": { dy: 6, levels: { 5: { scaleX: 0.88, scaleY: 0.90 } } },
  },
  "moonwhisker-cat": {
    "hair-bow-sky-blue": {
      levels: {
        1: { centerX: 178, centerY: 455 },
        2: { centerX: 165, centerY: 350 },
        3: { centerX: 145, centerY: 245 },
        4: { centerX: 115, centerY: 180 },
        5: { centerX: 115, centerY: 160 },
      },
    },
    "cap-coral": { dy: 14 },
    "beanie-icy-blue": { dy: 24 },
    "bucket-hat-yellow": { dy: 16 },
    "crown-gold": { dy: 8 },
    "headband-lavender-star": { dy: 10 },
    "glasses-round-gold": { dy: 24, levels: { 5: { scaleX: 0.86, scaleY: 0.88 } } },
    "sunglasses-black": { dy: 24, levels: { 5: { scaleX: 0.86, scaleY: 0.88 } } },
    "glasses-heart-red": { dy: 24, levels: { 5: { scaleX: 0.86, scaleY: 0.88 } } },
    "glasses-fashion-lavender": { dy: 24, levels: { 5: { scaleX: 0.86, scaleY: 0.88 } } },
  },
};

const foregroundAdult = {
  "peach-star-pig": { hands: [[118, 459, 31, 30], [394, 459, 31, 30]], feet: [[194, 680, 39, 31], [318, 680, 39, 31]] },
  "skyflare-dragon": { hands: [[125, 463, 28, 30], [387, 463, 28, 30]], feet: [[190, 680, 38, 31], [322, 680, 38, 31]] },
  "moonwhisker-cat": { hands: [[112, 476, 31, 32], [400, 476, 31, 32]], feet: [[187, 680, 39, 31], [325, 680, 39, 31]] },
};

const bodyScale = {
  1: [0.52, 0.52],
  2: [0.67, 0.67],
  3: [0.83, 0.82],
  4: [1, 1],
  5: [1.08, 1.10],
};

function itemById(id) {
  return manifest.items.find((item) => item.id === id);
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function alphaBounds(input, threshold = 20) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let minX = info.width;
  let minY = info.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      if (data[(y * info.width + x) * 4 + 3] <= threshold) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  if (maxX < 0) throw new Error(`No visible pixels in ${input}`);
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function averagePatch(data, width, channels, x0, y0, size) {
  const sum = [0, 0, 0];
  let count = 0;
  for (let y = y0; y < y0 + size; y += 1) {
    for (let x = x0; x < x0 + size; x += 1) {
      const i = (y * width + x) * channels;
      sum[0] += data[i];
      sum[1] += data[i + 1];
      sum[2] += data[i + 2];
      count += 1;
    }
  }
  return sum.map((value) => value / count);
}

async function removeSheetBackground(cell) {
  const { data, info } = await sharp(cell).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const patch = Math.max(4, Math.min(12, Math.floor(Math.min(info.width, info.height) * 0.035)));
  const corners = [
    averagePatch(data, info.width, info.channels, 0, 0, patch),
    averagePatch(data, info.width, info.channels, info.width - patch, 0, patch),
    averagePatch(data, info.width, info.channels, 0, info.height - patch, patch),
    averagePatch(data, info.width, info.channels, info.width - patch, info.height - patch, patch),
  ];
  const rgba = Buffer.alloc(info.width * info.height * 4);
  for (let y = 0; y < info.height; y += 1) {
    const ty = info.height === 1 ? 0 : y / (info.height - 1);
    for (let x = 0; x < info.width; x += 1) {
      const tx = info.width === 1 ? 0 : x / (info.width - 1);
      const top = corners[0].map((value, channel) => value * (1 - tx) + corners[1][channel] * tx);
      const bottom = corners[2].map((value, channel) => value * (1 - tx) + corners[3][channel] * tx);
      const background = top.map((value, channel) => value * (1 - ty) + bottom[channel] * ty);
      const source = (y * info.width + x) * info.channels;
      const target = (y * info.width + x) * 4;
      const dr = data[source] - background[0];
      const dg = data[source + 1] - background[1];
      const db = data[source + 2] - background[2];
      const distance = Math.sqrt(dr * dr + dg * dg + db * db);
      let alpha = Math.round(((distance - 8) / 12) * 255);
      alpha = Math.max(0, Math.min(255, alpha));
      if (x < 2 || y < 2 || x >= info.width - 2 || y >= info.height - 2) alpha = 0;
      rgba[target] = data[source];
      rgba[target + 1] = data[source + 1];
      rgba[target + 2] = data[source + 2];
      rgba[target + 3] = alpha < 18 ? 0 : alpha;
    }
  }
  const raw = sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } });
  const { data: alphaData, info: alphaInfo } = await raw.clone().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let minX = alphaInfo.width;
  let minY = alphaInfo.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < alphaInfo.height; y += 1) {
    for (let x = 0; x < alphaInfo.width; x += 1) {
      if (alphaData[(y * alphaInfo.width + x) * 4 + 3] < 32) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  if (maxX < 0) throw new Error("No item found while removing sheet background");
  const padding = 3;
  const left = Math.max(0, minX - padding);
  const top = Math.max(0, minY - padding);
  const width = Math.min(alphaInfo.width, maxX + padding + 1) - left;
  const height = Math.min(alphaInfo.height, maxY + padding + 1) - top;
  return raw.extract({ left, top, width, height }).png().toBuffer();
}

async function trimTransparentCell(cell) {
  const bounds = await alphaBounds(cell, 18);
  const padding = 3;
  const metadata = await sharp(cell).metadata();
  const left = Math.max(0, bounds.left - padding);
  const top = Math.max(0, bounds.top - padding);
  const width = Math.min(metadata.width, bounds.left + bounds.width + padding) - left;
  const height = Math.min(metadata.height, bounds.top + bounds.height + padding) - top;
  return sharp(cell).extract({ left, top, width, height }).png().toBuffer();
}

async function extractSpeciesSheets(petId) {
  const destination = path.join(PET_ROOT, petId, "fitted-sources/trimmed");
  await ensureDir(destination);
  for (const spec of sheetSpecs[petId]) {
    const sheetPath = path.join(PET_ROOT, petId, spec.file);
    const metadata = await sharp(sheetPath).metadata();
    const rowHeight = metadata.height / spec.rows.length;
    for (let row = 0; row < spec.rows.length; row += 1) {
      const ids = spec.rows[row];
      const columnWidth = metadata.width / ids.length;
      for (let column = 0; column < ids.length; column += 1) {
        const left = Math.round(column * columnWidth);
        const right = Math.round((column + 1) * columnWidth);
        const top = Math.round(row * rowHeight);
        const bottom = Math.round((row + 1) * rowHeight);
        const inset = 3;
        const cell = await sharp(sheetPath)
          .extract({ left: left + inset, top: top + inset, width: right - left - inset * 2, height: bottom - top - inset * 2 })
          .png()
          .toBuffer();
        const item = spec.transparent ? await trimTransparentCell(cell) : await removeSheetBackground(cell);
        await sharp(item).png({ compressionLevel: 9 }).toFile(path.join(destination, `${ids[column]}.png`));
      }
    }
  }
}

function adjustedBox(box, petId, slot) {
  const [scaleX, scaleY, dx, dy] = speciesFit[petId][slot] ?? [1, 1, 0, 0];
  const centerX = box.left + box.width / 2 + dx;
  const centerY = box.top + box.height / 2 + dy;
  const width = Math.round(box.width * scaleX);
  const height = Math.round(box.height * scaleY);
  return {
    left: Math.round(centerX - width / 2),
    top: Math.round(centerY - height / 2),
    width,
    height,
  };
}

async function adultSource(petId, item) {
  const pigSource = path.join(PET_ROOT, "peach-star-pig", item.overlay);
  const rawBase = await alphaBounds(pigSource);
  // The legacy costume-ear PNG contains a detached cyan guide line above the actual item. Crop
  // that disconnected strip before fitting so it cannot reappear at any level or on any backdrop.
  const base = item.id === "cat-ears-cream-coral"
    ? {
        ...rawBase,
        top: rawBase.top + Math.round(rawBase.height * 0.24),
        height: rawBase.height - Math.round(rawBase.height * 0.24),
      }
    : rawBase;
  const target = itemBoxOverrides[petId]?.[item.id] ?? adjustedBox(base, petId, item.slot);
  const source = petId === "peach-star-pig" || transparentMasterOverrides.has(item.id) || speciesTransparentMasterOverrides[petId]?.has(item.id)
    ? await sharp(pigSource).extract(base).png().toBuffer()
    : await sharp(path.join(PET_ROOT, petId, "fitted-sources/trimmed", `${item.id}.png`)).png().toBuffer();
  const fitted = await sharp(source).resize(target.width, target.height, { fit: "fill", kernel: sharp.kernel.lanczos3 }).png().toBuffer();
  const left = Math.max(0, Math.min(CANVAS.width - target.width, target.left));
  const top = Math.max(0, Math.min(CANVAS.height - target.height, target.top));
  return sharp({ create: { ...CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: fitted, left, top }])
    .png()
    .toBuffer();
}

async function levelOverlay(adult, slot, level, itemId, petId) {
  const bounds = await alphaBounds(adult);
  const itemAdjustment = itemLevelAdjustments[itemId];
  const speciesAdjustment = speciesItemAdjustments[petId]?.[itemId];
  const levelAdjustment = itemAdjustment?.levels?.[level];
  const speciesLevelAdjustment = speciesAdjustment?.levels?.[level];
  const hasSharedAdjustment = [itemAdjustment, speciesAdjustment].some((adjustment) =>
    adjustment && ["scaleX", "scaleY", "dx", "dy"].some((key) => adjustment[key] !== undefined)
  );
  if (level === 4 && !hasSharedAdjustment && !levelAdjustment && !speciesLevelAdjustment) return adult;
  const adjustment = {
    scaleX: itemAdjustment?.scaleX ?? 1,
    scaleY: itemAdjustment?.scaleY ?? 1,
    dx: itemAdjustment?.dx ?? 0,
    dy: (itemAdjustment?.dy ?? 0) + (speciesAdjustment?.dy ?? 0),
    ...levelAdjustment,
    ...speciesLevelAdjustment,
  };
  const profile = levelProfiles[level][slot];
  const scaleX = (level === 4 ? 1 : profile[0]) * adjustment.scaleX;
  const scaleY = (level === 4 ? 1 : profile[1]) * adjustment.scaleY;
  const centerX = adjustment.centerX ?? (level === 4 ? bounds.left + bounds.width / 2 : profile[2]) + adjustment.dx;
  const centerY = adjustment.centerY ?? (level === 4 ? bounds.top + bounds.height / 2 : profile[3]) + adjustment.dy;
  let width = Math.max(1, Math.round(bounds.width * scaleX));
  let height = Math.max(1, Math.round(bounds.height * scaleY));
  if (width > 504) {
    height = Math.round((height * 504) / width);
    width = 504;
  }
  const piece = await sharp(adult)
    .extract(bounds)
    .resize(width, height, { fit: "fill", kernel: sharp.kernel.lanczos3 })
    .png()
    .toBuffer();
  const left = Math.max(0, Math.min(CANVAS.width - width, Math.round(centerX - width / 2)));
  const top = Math.max(0, Math.min(CANVAS.height - height, Math.round(centerY - height / 2)));
  return sharp({ create: { ...CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: piece, left, top }])
    .png()
    .toBuffer();
}

async function crossbodyBagOverlay(adult, level, petId) {
  const bounds = await alphaBounds(adult);
  const cropOffset = Math.round(bounds.height * 0.36);
  const bagSource = await sharp(adult)
    .extract({
      left: bounds.left,
      top: bounds.top + cropOffset,
      width: bounds.width,
      height: bounds.height - cropOffset,
    })
    .png()
    .toBuffer();
  const sourceMetadata = await sharp(bagSource).metadata();
  const points = buildAttachmentPoints(levelProfiles[level], petId);
  const upper = points.upperBody;
  const waist = points.waist;
  const bagWidth = Math.round(Math.max(48, Math.min(110, 100 * upper.scaleX)));
  const bagHeight = Math.round(bagWidth * sourceMetadata.height / sourceMetadata.width);
  const bagCenterX = Math.round(waist.x + 76 * waist.scaleX);
  const bagCenterY = Math.round(waist.y + 6 * waist.scaleY);
  const bagLeft = Math.round(bagCenterX - bagWidth / 2);
  const bagTop = Math.round(bagCenterY - bagHeight / 2);
  const shoulderX = Math.round(upper.x - 64 * upper.scaleX);
  const shoulderY = Math.round(upper.y - 58 * upper.scaleY);
  const ringX = Math.round(bagCenterX - bagWidth * 0.31);
  const ringY = Math.round(bagTop + bagHeight * 0.18);
  const strokeWidth = Math.max(6, Math.round(13 * upper.scaleX));
  const controlX = Math.round((shoulderX + ringX) / 2 - 18 * upper.scaleX);
  const controlY = Math.round((shoulderY + ringY) / 2 - 6 * upper.scaleY);
  const strap = Buffer.from(`<svg width="${CANVAS.width}" height="${CANVAS.height}" xmlns="http://www.w3.org/2000/svg">
    <path d="M ${shoulderX} ${shoulderY} Q ${controlX} ${controlY} ${ringX} ${ringY}" fill="none" stroke="#315b86" stroke-opacity="0.34" stroke-width="${strokeWidth + 4}" stroke-linecap="round"/>
    <path d="M ${shoulderX} ${shoulderY} Q ${controlX} ${controlY} ${ringX} ${ringY}" fill="none" stroke="#70a9df" stroke-width="${strokeWidth}" stroke-linecap="round"/>
    <path d="M ${shoulderX - 1} ${shoulderY - 1} Q ${controlX - 1} ${controlY - 2} ${ringX - 1} ${ringY - 1}" fill="none" stroke="#bfe2fb" stroke-width="${Math.max(2, Math.round(strokeWidth * 0.24))}" stroke-linecap="round"/>
  </svg>`);
  const bagBody = await sharp(bagSource)
    .resize(bagWidth, bagHeight, { fit: "fill", kernel: sharp.kernel.lanczos3 })
    .png()
    .toBuffer();
  return sharp({ create: { ...CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: strap, left: 0, top: 0 },
      { input: bagBody, left: bagLeft, top: bagTop },
    ])
    .png()
    .toBuffer();
}

function scaleForegroundPoint(point, level) {
  const [scaleX, scaleY] = bodyScale[level];
  const [x, y, radiusX, radiusY] = point;
  return [
    256 + (x - 256) * scaleX,
    706 - (706 - y) * scaleY,
    radiusX * scaleX,
    radiusY * scaleY,
  ];
}

async function makeForeground(petId, level, destination) {
  const points = [...foregroundAdult[petId].hands, ...foregroundAdult[petId].feet].map((point) => scaleForegroundPoint(point, level));
  const ellipses = points.map(([cx, cy, rx, ry]) => `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="white"/>`).join("");
  const mask = Buffer.from(`<svg width="512" height="768" xmlns="http://www.w3.org/2000/svg">${ellipses}</svg>`);
  const pet = path.join(PET_ROOT, petId, "runtime", `level-${level}`, "pet.png");
  await sharp(pet).composite([{ input: mask, blend: "dest-in" }]).png({ compressionLevel: 9 }).toFile(destination);
}

function supportedClothingBySlot(petId, level) {
  const supports = (item) => item.supportedPets.includes(petId) && item.supportedLevels.includes(level);
  return {
    upper: catalog.items.filter((item) => item.fitSlot === "upper" && supports(item)),
    lower: catalog.items.filter((item) => item.fitSlot === "lower" && supports(item)),
    full: catalog.items.filter((item) => item.fitSlot === "full" && supports(item)),
  };
}

async function writeBodyComposite(levelRoot, destination, clothingIds) {
  const layers = [
    { input: path.join(levelRoot, "pet.png"), left: 0, top: 0 },
    ...clothingIds.map((id) => ({ input: path.join(levelRoot, "overlays", `${id}.png`), left: 0, top: 0 })),
    { input: path.join(levelRoot, "foreground.png"), left: 0, top: 0 },
  ];
  await ensureDir(path.dirname(destination));
  await sharp({ create: { ...CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(layers)
    .png({ compressionLevel: 9 })
    .toFile(destination);
}

async function buildBodyComposites(petId, level, levelRoot) {
  const petSource = path.join(PET_ROOT, petId, "runtime", `level-${level}`, "pet.png");
  await sharp(petSource).png({ compressionLevel: 9 }).toFile(path.join(levelRoot, "pet.png"));
  const compositeRoot = path.join(levelRoot, "composites");
  const clothes = supportedClothingBySlot(petId, level);

  for (const item of clothes.upper) {
    await writeBodyComposite(levelRoot, path.join(compositeRoot, "upper", `${item.id}.png`), [item.id]);
  }
  for (const item of clothes.lower) {
    await writeBodyComposite(levelRoot, path.join(compositeRoot, "lower", `${item.id}.png`), [item.id]);
  }
  for (const item of clothes.full) {
    await writeBodyComposite(levelRoot, path.join(compositeRoot, "full", `${item.id}.png`), [item.id]);
  }
  for (const upper of clothes.upper) {
    for (const lower of clothes.lower) {
      await writeBodyComposite(
        levelRoot,
        path.join(compositeRoot, "upper-lower", `${upper.id}--${lower.id}.png`),
        [lower.id, upper.id],
      );
    }
  }
}

async function buildFittedRuntime() {
  for (const pet of catalog.pets) {
    if (sheetSpecs[pet.id]) await extractSpeciesSheets(pet.id);
    const supported = new Set(catalog.items.filter((item) => item.supportedPets.includes(pet.id)).map((item) => item.id));
    const sources = new Map();
    for (const item of manifest.items) {
      if (!supported.has(item.id)) continue;
      sources.set(item.id, await adultSource(pet.id, item));
    }
    for (let level = 1; level <= 5; level += 1) {
      const levelRoot = path.join(PET_ROOT, pet.id, "runtime-fitted", `level-${level}`);
      const overlayRoot = path.join(levelRoot, "overlays");
      await ensureDir(overlayRoot);
      for (const item of manifest.items) {
        if (!supported.has(item.id)) continue;
        const overlay = item.id === "bag-crossbody-sky-blue"
          ? await crossbodyBagOverlay(sources.get(item.id), level, pet.id)
          : await levelOverlay(sources.get(item.id), item.slot, level, item.id, pet.id);
        await sharp(overlay).png({ compressionLevel: 9 }).toFile(path.join(overlayRoot, `${item.id}.png`));
      }
      await makeForeground(pet.id, level, path.join(levelRoot, "foreground.png"));
      await buildBodyComposites(pet.id, level, levelRoot);
    }
  }
}

async function updateCatalog() {
  catalog.version = Math.max(catalog.version, 6);
  catalog.renderOrder = RENDER_ORDER;
  catalog.items = catalog.items.map((item) => {
    const source = itemById(item.id);
    const rule = dressUpRuleForItem(source);
    const next = { ...item, ...rule };
    delete next.slot;
    return next;
  });
  for (const pet of catalog.pets) {
    for (const level of pet.levels) {
      level.overlayRoot = `/assets/virtual-pet/${pet.id}/runtime-fitted/level-${level.level}/overlays`;
      level.foregroundAsset = `/assets/virtual-pet/${pet.id}/runtime-fitted/level-${level.level}/foreground.png`;
      level.compositeRoot = `/assets/virtual-pet/${pet.id}/runtime-fitted/level-${level.level}/composites`;
      level.aiWornRoot = `/assets/virtual-pet/${pet.id}/ai-worn/level-${level.level}`;
      level.attachmentPoints = buildAttachmentPoints(levelProfiles[level.level], pet.id);
    }
  }
  await fs.writeFile(CATALOG_PATH, `${JSON.stringify(catalog, null, 2)}\n`);
}

async function makeQaBoard() {
  const qaRoot = path.join(PET_ROOT, "qa");
  await ensureDir(qaRoot);
  const cellWidth = 260;
  const cellHeight = 390;
  const boardWidth = cellWidth * 5;
  const boardHeight = cellHeight * catalog.pets.length;
  const layers = [];
  for (let row = 0; row < catalog.pets.length; row += 1) {
    const pet = catalog.pets[row];
    const supported = new Set(catalog.items.filter((item) => item.supportedPets.includes(pet.id)).map((item) => item.id));
    const outfit = ["wings-fantasy-gold", "shorts-denim", "tshirt-sky-blue", "glasses-round-gold", "cap-coral", "sneakers-coral-white"].filter((id) => supported.has(id));
    for (let level = 1; level <= 5; level += 1) {
      const base = path.join(PET_ROOT, pet.id, "runtime", `level-${level}`);
      const fitted = path.join(PET_ROOT, pet.id, "runtime-fitted", `level-${level}`);
      const slotOf = (id) => itemById(id).slot;
      const back = outfit.filter((id) => ["aura", "back", "tail"].includes(slotOf(id)));
      const clothes = outfit.filter((id) => ["upper", "lower", "full"].includes(slotOf(id)));
      const accessories = outfit.filter((id) => !back.includes(id) && !clothes.includes(id));
      const composites = [
        ...back.map((id) => ({ input: path.join(fitted, "overlays", `${id}.png`), left: 0, top: 0 })),
        { input: path.join(base, "pet.png"), left: 0, top: 0 },
        ...clothes.map((id) => ({ input: path.join(fitted, "overlays", `${id}.png`), left: 0, top: 0 })),
        { input: path.join(fitted, "foreground.png"), left: 0, top: 0 },
        ...accessories.map((id) => ({ input: path.join(fitted, "overlays", `${id}.png`), left: 0, top: 0 })),
      ];
      const composed = await sharp({ create: { ...CANVAS, channels: 4, background: "#fffaf5" } })
        .composite(composites)
        .png()
        .toBuffer();
      const preview = await sharp(composed).resize(220, 330, { fit: "contain" }).png().toBuffer();
      const label = Buffer.from(`<svg width="${cellWidth}" height="${cellHeight}" xmlns="http://www.w3.org/2000/svg"><rect x="8" y="8" width="244" height="374" rx="24" fill="#ffffff" stroke="#c8ddf2" stroke-width="3"/><text x="130" y="34" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="15" fill="#31566f">${pet.nameEn} · L${level} fitted</text></svg>`);
      layers.push({ input: label, left: (level - 1) * cellWidth, top: row * cellHeight });
      layers.push({ input: preview, left: (level - 1) * cellWidth + 20, top: row * cellHeight + 44 });
    }
  }
  await sharp({ create: { width: boardWidth, height: boardHeight, channels: 4, background: "#f2f7fb" } })
    .composite(layers)
    .png({ compressionLevel: 9 })
    .toFile(path.join(qaRoot, "level-fit-board-v3.png"));
}

async function makeItemQaBoards() {
  const qaRoot = path.join(PET_ROOT, "qa");
  const columns = 6;
  const cellWidth = 190;
  const cellHeight = 285;
  const level = 4;
  for (const pet of catalog.pets) {
    const items = catalog.items.filter((item) => item.supportedPets.includes(pet.id));
    const rows = Math.ceil(items.length / columns);
    const layers = [];
    const base = path.join(PET_ROOT, pet.id, "runtime", `level-${level}`);
    const fitted = path.join(PET_ROOT, pet.id, "runtime-fitted", `level-${level}`);
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      const column = index % columns;
      const row = Math.floor(index / columns);
      const overlay = path.join(fitted, "overlays", `${item.id}.png`);
      const back = item.renderLayer.endsWith("Back") || item.renderLayer === "backAccessory";
      const clothing = ["lowerClothing", "upperClothing", "fullClothing"].includes(item.renderLayer);
      const composites = back
        ? [{ input: overlay, left: 0, top: 0 }, { input: path.join(base, "pet.png"), left: 0, top: 0 }]
        : [
            { input: path.join(base, "pet.png"), left: 0, top: 0 },
            { input: overlay, left: 0, top: 0 },
            ...(clothing ? [{ input: path.join(fitted, "foreground.png"), left: 0, top: 0 }] : []),
          ];
      const composed = await sharp({ create: { ...CANVAS, channels: 4, background: "#fffaf5" } })
        .composite(composites)
        .png()
        .toBuffer();
      const preview = await sharp(composed).resize(150, 225, { fit: "contain" }).png().toBuffer();
      const label = Buffer.from(`<svg width="${cellWidth}" height="${cellHeight}" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="4" width="182" height="277" rx="18" fill="#fff" stroke="#d6e5f2" stroke-width="2"/><text x="95" y="266" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" font-weight="700" fill="#31566f">${item.id}</text></svg>`);
      layers.push({ input: label, left: column * cellWidth, top: row * cellHeight });
      layers.push({ input: preview, left: column * cellWidth + 20, top: row * cellHeight + 18 });
    }
    await sharp({ create: { width: columns * cellWidth, height: rows * cellHeight, channels: 4, background: "#eef5fb" } })
      .composite(layers)
      .png({ compressionLevel: 9 })
      .toFile(path.join(qaRoot, `${pet.id}-item-fit-v3.png`));
  }
}

async function makeThemeQaBoard(name, requestedOutfit) {
  const qaRoot = path.join(PET_ROOT, "qa");
  const cellWidth = 260;
  const cellHeight = 390;
  const layers = [];
  for (let row = 0; row < catalog.pets.length; row += 1) {
    const pet = catalog.pets[row];
    const supported = new Set(catalog.items.filter((item) => item.supportedPets.includes(pet.id)).map((item) => item.id));
    const outfit = requestedOutfit.filter((id) => supported.has(id));
    for (let level = 1; level <= 5; level += 1) {
      const base = path.join(PET_ROOT, pet.id, "runtime", `level-${level}`);
      const fitted = path.join(PET_ROOT, pet.id, "runtime-fitted", `level-${level}`);
      const slotOf = (id) => itemById(id).slot;
      const back = outfit.filter((id) => ["aura", "back", "tail"].includes(slotOf(id)));
      const clothes = outfit.filter((id) => ["upper", "lower", "full"].includes(slotOf(id)));
      const accessories = outfit.filter((id) => !back.includes(id) && !clothes.includes(id));
      const composed = await sharp({ create: { ...CANVAS, channels: 4, background: "#fffaf5" } })
        .composite([
          ...back.map((id) => ({ input: path.join(fitted, "overlays", `${id}.png`), left: 0, top: 0 })),
          { input: path.join(base, "pet.png"), left: 0, top: 0 },
          ...clothes.map((id) => ({ input: path.join(fitted, "overlays", `${id}.png`), left: 0, top: 0 })),
          { input: path.join(fitted, "foreground.png"), left: 0, top: 0 },
          ...accessories.map((id) => ({ input: path.join(fitted, "overlays", `${id}.png`), left: 0, top: 0 })),
        ])
        .png()
        .toBuffer();
      const preview = await sharp(composed).resize(220, 330, { fit: "contain" }).png().toBuffer();
      const label = Buffer.from(`<svg width="${cellWidth}" height="${cellHeight}" xmlns="http://www.w3.org/2000/svg"><rect x="8" y="8" width="244" height="374" rx="24" fill="#ffffff" stroke="#d8c8ed" stroke-width="3"/><text x="130" y="34" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="15" fill="#5b3f78">${pet.nameEn} · L${level} ${name}</text></svg>`);
      layers.push({ input: label, left: (level - 1) * cellWidth, top: row * cellHeight });
      layers.push({ input: preview, left: (level - 1) * cellWidth + 20, top: row * cellHeight + 44 });
    }
  }
  await sharp({ create: { width: cellWidth * 5, height: cellHeight * catalog.pets.length, channels: 4, background: "#f7f2fb" } })
    .composite(layers)
    .png({ compressionLevel: 9 })
    .toFile(path.join(qaRoot, `level-fit-${name}-board-v3.png`));
}

async function makeCategoryQaBoards() {
  const qaRoot = path.join(PET_ROOT, "qa/categories");
  await ensureDir(qaRoot);
  const cellWidth = 170;
  const cellHeight = 255;
  const petBoundary = catalog.renderOrder.indexOf("pet");
  const foregroundBoundary = catalog.renderOrder.indexOf("bodyForeground");

  for (const pet of catalog.pets) {
    const categories = [...new Set(catalog.items.filter((item) => item.supportedPets.includes(pet.id)).map((item) => item.shopCategory))];
    for (const category of categories) {
      const items = catalog.items.filter((item) => item.shopCategory === category && item.supportedPets.includes(pet.id));
      const layers = [];
      for (let row = 0; row < items.length; row += 1) {
        const item = items[row];
        const layerIndex = catalog.renderOrder.indexOf(item.renderLayer);
        for (let level = 1; level <= 5; level += 1) {
          const runtime = path.join(PET_ROOT, pet.id, "runtime", `level-${level}`);
          const fitted = path.join(PET_ROOT, pet.id, "runtime-fitted", `level-${level}`);
          const overlay = path.join(fitted, "overlays", `${item.id}.png`);
          let composites;
          if (layerIndex < petBoundary) {
            composites = [{ input: overlay, left: 0, top: 0 }, { input: path.join(runtime, "pet.png"), left: 0, top: 0 }];
          } else if (layerIndex < foregroundBoundary) {
            composites = [
              { input: path.join(runtime, "pet.png"), left: 0, top: 0 },
              { input: overlay, left: 0, top: 0 },
              { input: path.join(fitted, "foreground.png"), left: 0, top: 0 },
            ];
          } else {
            composites = [
              { input: path.join(runtime, "pet.png"), left: 0, top: 0 },
              { input: path.join(fitted, "foreground.png"), left: 0, top: 0 },
              { input: overlay, left: 0, top: 0 },
            ];
          }
          const composed = await sharp({ create: { ...CANVAS, channels: 4, background: "#fffaf5" } }).composite(composites).png().toBuffer();
          const preview = await sharp(composed).resize(140, 210, { fit: "contain" }).png().toBuffer();
          const label = Buffer.from(`<svg width="${cellWidth}" height="${cellHeight}" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="3" width="164" height="249" rx="15" fill="#fff" stroke="#d8e5ef" stroke-width="2"/><text x="85" y="18" text-anchor="middle" font-family="Arial, sans-serif" font-size="9" font-weight="700" fill="#31566f">L${level} · ${item.id}</text></svg>`);
          layers.push({ input: label, left: (level - 1) * cellWidth, top: row * cellHeight });
          layers.push({ input: preview, left: (level - 1) * cellWidth + 15, top: row * cellHeight + 24 });
        }
      }
      await sharp({ create: { width: cellWidth * 5, height: cellHeight * items.length, channels: 4, background: "#eef5fb" } })
        .composite(layers)
        .png({ compressionLevel: 9 })
        .toFile(path.join(qaRoot, `${pet.id}-${category}.png`));
    }
  }
}

await buildFittedRuntime();
await updateCatalog();
await makeQaBoard();
await makeItemQaBoards();
await makeThemeQaBoard("winter", ["winter-jacket-icy-blue", "scarf-winter-cream-blue", "boots-winter-navy"]);
await makeThemeQaBoard("fantasy", ["aura-star-gold", "tunic-fantasy-star", "necklace-star-gold", "sneakers-coral-white"]);
await makeThemeQaBoard("luxury", ["luxury-coat-black-gold", "glasses-fashion-lavender", "boots-winter-navy"]);
await makeCategoryQaBoards();
console.log("Built fitted overlays and pet-with-outfit composites for every species and level");

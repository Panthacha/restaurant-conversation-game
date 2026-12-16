import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ATTACHMENT_POINTS, EQUIP_SLOTS, RENDER_ORDER } from "./virtual_pet_dressup_schema.mjs";

const ROOT = process.cwd();
const PUBLIC_ROOT = path.join(ROOT, "public");
const CATALOG_PATH = path.join(PUBLIC_ROOT, "assets/virtual-pet/catalog.json");
const REPORT_PATH = path.join(PUBLIC_ROOT, "assets/virtual-pet/qa/dress-up-validation-v8.json");
const catalog = JSON.parse(await fs.readFile(CATALOG_PATH, "utf8"));
const errors = [];
const warnings = [];
let filesChecked = 0;
let overlaysChecked = 0;
let compositesChecked = 0;
let aiWornAssetsChecked = 0;
const bodyOverlapTotals = {
  upper: { states: 0, ratioTotal: 0, overlappingPixels: 0 },
  lower: { states: 0, ratioTotal: 0, overlappingPixels: 0 },
  full: { states: 0, ratioTotal: 0, overlappingPixels: 0 },
};

function publicPath(url) {
  return path.join(PUBLIC_ROOT, url.replace(/^\//, ""));
}

async function checkImage(url, label) {
  const file = publicPath(url);
  try {
    const metadata = await sharp(file).metadata();
    filesChecked += 1;
    if (metadata.width !== catalog.canvas.width || metadata.height !== catalog.canvas.height) {
      errors.push(`${label}: expected ${catalog.canvas.width}x${catalog.canvas.height}, got ${metadata.width}x${metadata.height}`);
    }
    const stats = await sharp(file).ensureAlpha().stats();
    if ((stats.channels[3]?.max ?? 0) === 0) errors.push(`${label}: image is fully transparent`);
    return true;
  } catch (error) {
    errors.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

async function alphaPixels(url) {
  const { data } = await sharp(publicPath(url)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data;
}

function recordBodyOverlap(slot, petPixels, garmentPixels) {
  let visiblePixels = 0;
  let overlappingPixels = 0;
  for (let index = 3; index < garmentPixels.length; index += 4) {
    if (garmentPixels[index] <= 20) continue;
    visiblePixels += 1;
    if (petPixels[index] > 20) overlappingPixels += 1;
  }
  if (visiblePixels === 0) return;
  bodyOverlapTotals[slot].states += 1;
  bodyOverlapTotals[slot].ratioTotal += overlappingPixels / visiblePixels;
  bodyOverlapTotals[slot].overlappingPixels += overlappingPixels;
}

if (catalog.version < 8) errors.push(`catalog version ${catalog.version} does not include high-resolution generated upper-and-lower worn-pet assets`);
if (JSON.stringify(catalog.renderOrder) !== JSON.stringify(RENDER_ORDER)) errors.push("catalog renderOrder does not match the standard layer order");

const itemIds = new Set();
for (const item of catalog.items) {
  if (itemIds.has(item.id)) errors.push(`duplicate item id: ${item.id}`);
  itemIds.add(item.id);
  if (!EQUIP_SLOTS.includes(item.equipSlot)) errors.push(`${item.id}: invalid equipSlot ${item.equipSlot}`);
  if (!ATTACHMENT_POINTS.includes(item.attachmentPoint)) errors.push(`${item.id}: invalid attachmentPoint ${item.attachmentPoint}`);
  if (!RENDER_ORDER.includes(item.renderLayer)) errors.push(`${item.id}: invalid renderLayer ${item.renderLayer}`);
  for (const conflict of item.conflictsWithSlots) {
    if (!EQUIP_SLOTS.includes(conflict)) errors.push(`${item.id}: invalid conflicting slot ${conflict}`);
  }
  try {
    await fs.access(publicPath(item.icon));
  } catch {
    errors.push(`${item.id}: missing shop icon ${item.icon}`);
  }
}

for (const pet of catalog.pets) {
  if (pet.levels.length !== 5) errors.push(`${pet.id}: expected five levels`);
  for (const level of pet.levels) {
    for (const name of ATTACHMENT_POINTS) {
      const anchor = level.attachmentPoints[name];
      if (!anchor) {
        errors.push(`${pet.id} L${level.level}: missing ${name} attachment point`);
        continue;
      }
      if (anchor.x < 0 || anchor.x > catalog.canvas.width || anchor.y < 0 || anchor.y > catalog.canvas.height) {
        errors.push(`${pet.id} L${level.level} ${name}: anchor is outside the canvas`);
      }
      if (anchor.scaleX <= 0 || anchor.scaleY <= 0) errors.push(`${pet.id} L${level.level} ${name}: invalid dynamic scale`);
    }
    await checkImage(level.petAsset, `${pet.id} L${level.level} pet`);
    const petPixels = await alphaPixels(level.petAsset);
    if (!level.foregroundAsset) errors.push(`${pet.id} L${level.level}: missing foreground occlusion asset`);
    else await checkImage(level.foregroundAsset, `${pet.id} L${level.level} foreground`);

    for (const item of catalog.items) {
      const supported = item.supportedPets.includes(pet.id) && item.supportedLevels.includes(level.level);
      if (!supported) continue;
      overlaysChecked += 1;
      const overlay = `${level.overlayRoot}/${item.id}.png`;
      const valid = await checkImage(overlay, `${pet.id} L${level.level} ${item.id}`);
      if (valid && ["upper", "lower", "full"].includes(item.fitSlot)) {
        recordBodyOverlap(item.fitSlot, petPixels, await alphaPixels(overlay));
      }
    }

    if (!level.compositeRoot) {
      errors.push(`${pet.id} L${level.level}: missing pet-with-outfit composite root`);
      continue;
    }
    const supports = (item) => item.supportedPets.includes(pet.id) && item.supportedLevels.includes(level.level);
    const upperItems = catalog.items.filter((item) => item.fitSlot === "upper" && supports(item));
    const lowerItems = catalog.items.filter((item) => item.fitSlot === "lower" && supports(item));
    const fullItems = catalog.items.filter((item) => item.fitSlot === "full" && supports(item));
    for (const item of upperItems) {
      compositesChecked += 1;
      await checkImage(`${level.compositeRoot}/upper/${item.id}.png`, `${pet.id} L${level.level} composite upper ${item.id}`);
    }
    for (const item of lowerItems) {
      compositesChecked += 1;
      await checkImage(`${level.compositeRoot}/lower/${item.id}.png`, `${pet.id} L${level.level} composite lower ${item.id}`);
    }
    for (const item of fullItems) {
      compositesChecked += 1;
      await checkImage(`${level.compositeRoot}/full/${item.id}.png`, `${pet.id} L${level.level} composite full ${item.id}`);
    }
    for (const upper of upperItems) {
      for (const lower of lowerItems) {
        compositesChecked += 1;
        await checkImage(
          `${level.compositeRoot}/upper-lower/${upper.id}--${lower.id}.png`,
          `${pet.id} L${level.level} composite ${upper.id} + ${lower.id}`,
        );
      }
    }

    if (!level.aiWornRoot) {
      errors.push(`${pet.id} L${level.level}: missing generated worn-pet root`);
      continue;
    }
    for (const item of [...upperItems, ...lowerItems, ...fullItems]) {
      aiWornAssetsChecked += 1;
      await checkImage(`${level.aiWornRoot}/${item.fitSlot}/${item.id}.png`, `${pet.id} L${level.level} AI-worn ${item.id}`);
    }
    for (const upper of upperItems) {
      for (const lower of lowerItems) {
        aiWornAssetsChecked += 1;
        await checkImage(
          `${level.aiWornRoot}/upper-lower/${upper.id}--${lower.id}.png`,
          `${pet.id} L${level.level} AI-worn ${upper.id} + ${lower.id}`,
        );
      }
    }
  }
}

const requiredCategories = ["tops", "pants", "skirts", "dresses", "outfits", "hats", "glasses", "neckwear", "bags", "back", "tail", "aura", "shoes"];
for (const category of requiredCategories) {
  if (!catalog.items.some((item) => item.shopCategory === category)) warnings.push(`no items in category ${category}`);
}

const report = {
  generatedAt: new Date().toISOString(),
  catalogVersion: catalog.version,
  pets: catalog.pets.length,
  levelsPerPet: 5,
  items: catalog.items.length,
  supportedOverlayCombinations: overlaysChecked,
  petWithOutfitComposites: compositesChecked,
  generatedWornPetAssets: aiWornAssetsChecked,
  filesChecked,
  bodyOverlapAnalysis: Object.fromEntries(Object.entries(bodyOverlapTotals).map(([slot, total]) => [slot, {
    fittedStates: total.states,
    meanGarmentPixelsCoveringBodyPercent: Number(((total.ratioTotal / total.states) * 100).toFixed(1)),
    overlappingPixels: total.overlappingPixels,
    renderingDecision: "pet-with-outfit-composite",
  }])),
  attachmentPoints: ATTACHMENT_POINTS,
  equipSlots: EQUIP_SLOTS,
  renderOrder: RENDER_ORDER,
  errors,
  warnings,
  passed: errors.length === 0,
};

await fs.mkdir(path.dirname(REPORT_PATH), { recursive: true });
await fs.writeFile(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
if (errors.length > 0) process.exitCode = 1;

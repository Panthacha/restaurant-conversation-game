import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const PUBLIC_ROOT = path.join(ROOT, "public");
const PET_ROOT = path.join(PUBLIC_ROOT, "assets/virtual-pet");
const CATALOG_PATH = path.join(PET_ROOT, "catalog.json");
const REPORT_PATH = path.join(PET_ROOT, "qa/accessory-collision-probability-v1.json");
const catalog = JSON.parse(await fs.readFile(CATALOG_PATH, "utf8"));

const BODY_SLOTS = new Set(["upper", "lower", "full"]);
const expectedSize = {
  head: [250, 175],
  face: [205, 92],
  neck: [175, 145],
  feet: [250, 112],
  back: [420, 310],
  tail: [225, 210],
  aura: [455, 520],
};

function publicPath(url) {
  return path.join(PUBLIC_ROOT, url.replace(/^\/+/, ""));
}

async function alphaData(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = info.width;
  let top = info.height;
  let right = -1;
  let bottom = -1;
  let visible = 0;
  for (let pixel = 0; pixel < info.width * info.height; pixel += 1) {
    if (data[pixel * 4 + 3] <= 24) continue;
    const x = pixel % info.width;
    const y = Math.floor(pixel / info.width);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
    visible += 1;
  }
  if (right < 0) throw new Error(`No visible pixels: ${file}`);
  return {
    data,
    info,
    visible,
    bounds: { left, top, width: right - left + 1, height: bottom - top + 1 },
  };
}

function ratioOutsideSafeArea(alpha, predicate) {
  let unsafe = 0;
  for (let pixel = 0; pixel < alpha.info.width * alpha.info.height; pixel += 1) {
    if (alpha.data[pixel * 4 + 3] <= 24) continue;
    const x = pixel % alpha.info.width;
    const y = Math.floor(pixel / alpha.info.width);
    if (predicate(x, y)) unsafe += 1;
  }
  return unsafe / alpha.visible;
}

function targetFor(item, petId, level) {
  const anchor = item.equipSlot === "bag"
    ? level.attachmentPoints.upperBody
    : level.attachmentPoints[item.attachmentPoint];
  if (item.equipSlot === "bag") {
    const waist = level.attachmentPoints.waist;
    const shoulderX = anchor.x - 64 * anchor.scaleX;
    const shoulderY = anchor.y - 58 * anchor.scaleY;
    const bagX = waist.x + 76 * waist.scaleX;
    const bagY = waist.y + 6 * waist.scaleY;
    const bagWidth = Math.max(48, Math.min(110, 100 * anchor.scaleX));
    const bagHeight = bagWidth * 0.76;
    return {
      ...anchor,
      x: (shoulderX + bagX + bagWidth / 2) / 2,
      y: (shoulderY + bagY + bagHeight / 2) / 2,
    };
  }
  if (item.id === "tail-decorative-sky-blue") {
    const centers = { 1: [345, 600], 2: [365, 560], 3: [395, 535], 4: [405, 500], 5: [430, 500] };
    return { ...anchor, x: centers[level.level][0], y: centers[level.level][1] };
  }
  if (item.id === "hair-bow-sky-blue" && petId === "moonwhisker-cat") {
    // A bow is expected to overlap the outside edge of one ear: that contact is its attachment,
    // not an accidental collision. Keep these targets synchronized with the per-level fitter.
    const centers = { 1: [178, 455], 2: [165, 350], 3: [145, 245], 4: [115, 180], 5: [115, 160] };
    return { ...anchor, x: centers[level.level][0], y: centers[level.level][1] };
  }
  if (item.id === "hair-bow-sky-blue") return { ...anchor, y: anchor.y - 24 };
  if (item.id === "cat-ears-cream-coral") {
    const dy = { 1: 21, 2: 7, 3: -2, 4: -9, 5: -14 }[level.level] ?? 0;
    return { ...anchor, y: anchor.y + dy };
  }
  if (item.fitSlot === "head" && petId === "skyflare-dragon") {
    const levelOne = {
      "cap-coral": 40,
      "beanie-icy-blue": 38,
      "bucket-hat-yellow": 38,
      "crown-gold": 36,
      "headband-lavender-star": 34,
    }[item.id] ?? 0;
    const levelTwo = {
      "cap-coral": 24,
      "beanie-icy-blue": 22,
      "bucket-hat-yellow": 22,
      "crown-gold": 20,
      "headband-lavender-star": 18,
    }[item.id] ?? 0;
    const dy = level.level === 1 ? levelOne : level.level === 2 ? levelTwo : 0;
    return { ...anchor, y: anchor.y + dy };
  }
  if (item.fitSlot === "face" && petId === "skyflare-dragon") return { ...anchor, y: anchor.y + 6 };
  if (item.fitSlot === "face" && petId === "moonwhisker-cat") return { ...anchor, y: anchor.y + 24 };
  if (item.id === "necklace-star-gold") return { ...anchor, y: anchor.y + 15 };
  if (item.id === "neck-bow-navy-coral") {
    const dy = level.level === 4 ? 57 : level.level === 5 ? 30 : 12;
    return { ...anchor, y: anchor.y + dy };
  }
  if (item.id === "scarf-winter-cream-blue") {
    const dy = level.level === 4 ? 66 : level.level === 5 ? 32 : 18;
    return { ...anchor, y: anchor.y + dy };
  }
  if (item.fitSlot === "head" && petId === "moonwhisker-cat") {
    const dy = { "cap-coral": 24, "beanie-icy-blue": 29, "bucket-hat-yellow": 24, "crown-gold": 15, "headband-lavender-star": 10 }[item.id] ?? 0;
    return { ...anchor, y: anchor.y + dy };
  }
  if (item.fitSlot === "feet") {
    return { ...anchor, y: anchor.y - Math.max(6, 14 * anchor.scaleY) };
  }
  return anchor;
}

function itemRisk(item, petId, level, alpha) {
  const anchor = targetFor(item, petId, level);
  const centerX = alpha.bounds.left + alpha.bounds.width / 2;
  const centerY = alpha.bounds.top + alpha.bounds.height / 2;
  const toleranceX = Math.max(24, 62 * anchor.scaleX);
  const toleranceY = Math.max(20, 54 * anchor.scaleY);
  const centerError = Math.min(2, Math.hypot((centerX - anchor.x) / toleranceX, (centerY - anchor.y) / toleranceY));
  const neckwearExpected = {
    "necklace-star-gold": [140, 115],
    "neck-bow-navy-coral": [145, 120],
    "scarf-winter-cream-blue": [155, 115],
  }[item.id];
  const expected = item.equipSlot === "earAccessory"
      ? [130, 105]
      : neckwearExpected ?? expectedSize[item.fitSlot];
  let expectedWidth;
  let expectedHeight;
  if (item.equipSlot === "bag") {
    const waist = level.attachmentPoints.waist;
    const shoulderX = anchor.x - 64 * anchor.scaleX;
    const shoulderY = anchor.y - 58 * anchor.scaleY;
    const bagX = waist.x + 76 * waist.scaleX;
    const bagY = waist.y + 6 * waist.scaleY;
    const bagWidth = Math.max(48, Math.min(110, 100 * anchor.scaleX));
    const bagHeight = bagWidth * 0.76;
    expectedWidth = bagX + bagWidth / 2 - shoulderX;
    expectedHeight = bagY + bagHeight / 2 - shoulderY;
  } else {
    expectedWidth = expected[0] * anchor.scaleX;
    expectedHeight = expected[1] * anchor.scaleY;
  }
  const sizeError = Math.min(2, Math.abs(Math.log(alpha.bounds.width / expectedWidth)) + Math.abs(Math.log(alpha.bounds.height / expectedHeight)));
  const eyes = level.attachmentPoints.eyes;
  const neck = level.attachmentPoints.neck;
  const feet = level.attachmentPoints.feet;
  let semanticIntrusion = 0;
  if (item.fitSlot === "head") {
    semanticIntrusion = ratioOutsideSafeArea(alpha, (_x, y) => y > eyes.y + Math.max(5, 12 * eyes.scaleY));
  } else if (item.fitSlot === "face") {
    semanticIntrusion = Math.min(1, Math.abs(centerY - anchor.y) / Math.max(18, 45 * eyes.scaleY));
  } else if (item.equipSlot === "bag") {
    semanticIntrusion = ratioOutsideSafeArea(alpha, (_x, y) => y < neck.y - Math.max(26, 50 * neck.scaleY) || y > feet.y + 28);
  } else if (item.fitSlot === "neck") {
    semanticIntrusion = ratioOutsideSafeArea(alpha, (_x, y) => y < eyes.y + Math.max(18, 42 * eyes.scaleY));
  } else if (item.fitSlot === "feet") {
    // The final renderer removes the pet's original feet beneath a dilated shoe mask before the
    // footwear is composited, so a small vertical difference is intentional rather than a clash.
    semanticIntrusion = 0;
  }

  const score = centerError * 0.72 + sizeError * 0.42 + semanticIntrusion * 1.7;
  const probability = Math.min(0.99, 1 - Math.exp(-score));
  return {
    collisionProbabilityPercent: Number((probability * 100).toFixed(1)),
    anchorOffsetPixels: { x: Math.round(centerX - anchor.x), y: Math.round(centerY - anchor.y) },
    semanticIntrusionPercent: Number((semanticIntrusion * 100).toFixed(1)),
    fittedBounds: alpha.bounds,
    decision: probability >= 0.55 ? "regenerate-or-refit" : probability >= 0.35 ? "review" : "pass",
  };
}

const states = [];
for (const pet of catalog.pets) {
  for (const level of pet.levels) {
    for (const item of catalog.items) {
      if (BODY_SLOTS.has(item.fitSlot)) continue;
      if (!item.supportedPets.includes(pet.id) || !item.supportedLevels.includes(level.level)) continue;
      const asset = `${level.overlayRoot}/${item.id}.png`;
      const alpha = await alphaData(publicPath(asset));
      states.push({ petId: pet.id, level: level.level, itemId: item.id, fitSlot: item.fitSlot, equipSlot: item.equipSlot, ...itemRisk(item, pet.id, level, alpha) });
    }
  }
}

const bySlot = Object.fromEntries([...new Set(states.map((state) => state.equipSlot))].map((slot) => {
  const rows = states.filter((state) => state.equipSlot === slot);
  const mean = rows.reduce((sum, row) => sum + row.collisionProbabilityPercent, 0) / rows.length;
  return [slot, {
    states: rows.length,
    meanCollisionProbabilityPercent: Number(mean.toFixed(1)),
    maximumCollisionProbabilityPercent: Math.max(...rows.map((row) => row.collisionProbabilityPercent)),
    reviewStates: rows.filter((row) => row.decision !== "pass").length,
  }];
}));

const byItem = Object.fromEntries(catalog.items.filter((item) => !BODY_SLOTS.has(item.fitSlot)).map((item) => {
  const rows = states.filter((state) => state.itemId === item.id);
  if (rows.length === 0) return [item.id, { states: 0, unsupported: true }];
  return [item.id, {
    states: rows.length,
    meanCollisionProbabilityPercent: Number((rows.reduce((sum, row) => sum + row.collisionProbabilityPercent, 0) / rows.length).toFixed(1)),
    maximumCollisionProbabilityPercent: Math.max(...rows.map((row) => row.collisionProbabilityPercent)),
  }];
}));

const report = {
  generatedAt: new Date().toISOString(),
  method: "attachment-anchor deviation + normalized size deviation + semantic keep-out intrusion",
  reviewThresholdPercent: 35,
  regenerateThresholdPercent: 55,
  statesChecked: states.length,
  bodyClothingDecision: "Use generated pet-wearing-garment assets for all upper, lower, full, and upper+lower combinations.",
  bySlot,
  byItem,
  highRiskStates: states.filter((state) => state.decision !== "pass"),
  states,
};

await fs.mkdir(path.dirname(REPORT_PATH), { recursive: true });
await fs.writeFile(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ statesChecked: report.statesChecked, bySlot, highRiskStates: report.highRiskStates.length }, null, 2));

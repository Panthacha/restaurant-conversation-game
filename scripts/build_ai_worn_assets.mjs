import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const PUBLIC_ROOT = path.join(ROOT, "public");
const PET_ROOT = path.join(PUBLIC_ROOT, "assets/virtual-pet");
const CATALOG_PATH = path.join(PET_ROOT, "catalog.json");
const REPORT_PATH = path.join(PET_ROOT, "qa/ai-worn-collision-analysis-v8.json");
const catalog = JSON.parse(await fs.readFile(CATALOG_PATH, "utf8"));
const CANVAS = catalog.canvas;
const BODY_SLOTS = new Set(["upper", "lower", "full"]);

const clothingIds = [
  "tshirt-sky-blue", "long-sleeve-coral-stripe", "shirt-white-navy", "hoodie-lavender",
  "winter-jacket-icy-blue", "varsity-jacket-navy-coral", "dress-sunny-yellow", "luxury-coat-black-gold",
  "skirt-short-coral", "skirt-long-lilac", "shorts-denim", "trousers-charcoal",
  "overalls-denim", "tunic-fantasy-star", "jersey-sport-red-white", "blazer-school-navy",
];

const itemById = Object.fromEntries(catalog.items.map((item) => [item.id, item]));

function publicPath(url) {
  return path.join(PUBLIC_ROOT, url.replace(/^\//, ""));
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

function componentData(rgba, width, height, threshold = 24) {
  const seen = new Uint8Array(width * height);
  const components = [];
  for (let start = 0; start < width * height; start += 1) {
    if (seen[start] || rgba[start * 4 + 3] <= threshold) continue;
    const stack = [start];
    seen[start] = 1;
    const pixels = [];
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    while (stack.length > 0) {
      const index = stack.pop();
      pixels.push(index);
      const x = index % width;
      const y = Math.floor(index / width);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      const neighbors = [index - 1, index + 1, index - width, index + width];
      for (const next of neighbors) {
        if (next < 0 || next >= width * height || seen[next]) continue;
        const nx = next % width;
        const ny = Math.floor(next / width);
        if (Math.abs(nx - x) + Math.abs(ny - y) !== 1 || rgba[next * 4 + 3] <= threshold) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    components.push({ pixels, size: pixels.length, bounds: { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 } });
  }
  return components.sort((a, b) => b.size - a.size);
}

function largestBounds(rgba, width, height) {
  return componentData(rgba, width, height)[0]?.bounds ?? { left: 0, top: 0, width, height };
}

function isGreenScreen(data, width, height) {
  const points = [[2, 2], [width - 3, 2], [2, height - 3], [width - 3, height - 3]];
  return points.filter(([x, y]) => {
    const i = (y * width + x) * 4;
    return data[i + 1] > 160 && data[i + 1] - Math.max(data[i], data[i + 2]) > 70;
  }).length >= 3;
}

function cleanGreenEdges(rgba) {
  const result = Buffer.from(rgba);
  // Remove the low-opacity green/yellow fringe left by chroma-key antialiasing.
  // Warm yellow outfit details are retained, but their edge pixels are de-spilled
  // toward the neighbouring red/blue channels instead of neon green.
  for (let i = 0; i < result.length; i += 4) {
    const maxNonGreen = Math.max(result[i], result[i + 2]);
    const spill = result[i + 1] - maxNonGreen;
    if (result[i + 3] <= 40) {
      result[i + 3] = 0;
      continue;
    }

    result[i + 3] = Math.min(255, Math.round(((result[i + 3] - 40) * 255) / 215));
    if (spill > 6) result[i + 1] = maxNonGreen + 4;
    if (result[i + 3] < 235 && result[i + 1] > result[i + 2] + 20 && result[i + 1] > result[i] - 10) {
      result[i + 1] = Math.min(result[i + 1], result[i] + 2);
    }
  }
  return result;
}

function removeGreen(rgba) {
  const result = Buffer.from(rgba);
  for (let i = 0; i < result.length; i += 4) {
    const dominance = result[i + 1] - Math.max(result[i], result[i + 2]);
    if (result[i + 1] <= 110 || dominance <= 24) continue;
    const keep = Math.max(0, Math.min(1, (62 - dominance) / 38));
    result[i + 3] = Math.round(result[i + 3] * keep);
    if (result[i + 3] > 0) result[i + 1] = Math.min(result[i + 1], Math.max(result[i], result[i + 2]) + 6);
  }
  return cleanGreenEdges(result);
}

function keepLargestComponent(rgba, width, height) {
  const components = componentData(rgba, width, height);
  if (components.length <= 1) return rgba;
  const keep = new Uint8Array(width * height);
  for (const index of components[0].pixels) keep[index] = 1;
  const result = Buffer.from(rgba);
  for (let index = 0; index < keep.length; index += 1) {
    if (!keep[index]) result[index * 4 + 3] = 0;
  }
  return result;
}

async function baseBodyBounds(url) {
  const { data, info } = await sharp(publicPath(url)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return largestBounds(data, info.width, info.height);
}

async function sheetCells(sheetPath, columns = 4, rows = 4) {
  const { data, info } = await sharp(sheetPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const chroma = isGreenScreen(data, info.width, info.height);
  const cells = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const left = Math.round((column * info.width) / columns);
      const right = Math.round(((column + 1) * info.width) / columns);
      const top = Math.round((row * info.height) / rows);
      const bottom = Math.round(((row + 1) * info.height) / rows);
      const width = right - left;
      const height = bottom - top;
      let cell = await sharp(sheetPath).extract({ left, top, width, height }).ensureAlpha().raw().toBuffer();
      if (chroma) cell = removeGreen(cell);
      else cell = keepLargestComponent(cell, width, height);
      const bounds = largestBounds(cell, width, height);
      const png = await sharp(cell, { raw: { width, height, channels: 4 } }).extract(bounds).png().toBuffer();
      cells.push({ png, bounds });
    }
  }
  return cells;
}

async function placeCell(cell, scale, target, destination) {
  const width = Math.max(1, Math.round(cell.bounds.width * scale));
  const height = Math.max(1, Math.round(cell.bounds.height * scale));
  const resized = await sharp(cell.png).resize(width, height, { fit: "fill", kernel: sharp.kernel.lanczos3 }).ensureAlpha().raw().toBuffer();
  const piece = await sharp(cleanGreenEdges(resized), { raw: { width, height, channels: 4 } }).png().toBuffer();
  const centerX = target.left + target.width / 2;
  const bottom = target.top + target.height;
  const left = Math.max(0, Math.min(CANVAS.width - width, Math.round(centerX - width / 2)));
  const top = Math.max(0, Math.min(CANVAS.height - height, Math.round(bottom - height)));
  await ensureDir(path.dirname(destination));
  await sharp({ create: { ...CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: piece, left, top }])
    .png({ compressionLevel: 9 })
    .toFile(destination);
}

async function buildAiWornAssets() {
  let singleAssets = 0;
  let pairAssets = 0;
  for (const pet of catalog.pets) {
    for (const level of pet.levels) {
      const sheetPath = path.join(PET_ROOT, pet.id, "ai-worn/sheets", `level-${level.level}.png`);
      const cells = await sheetCells(sheetPath);
      const target = await baseBodyBounds(level.petAsset);
      const medianHeight = [...cells].sort((a, b) => a.bounds.height - b.bounds.height)[Math.floor(cells.length / 2)].bounds.height;
      const scale = target.height / medianHeight;
      const root = path.join(PET_ROOT, pet.id, "ai-worn", `level-${level.level}`);
      for (let index = 0; index < clothingIds.length; index += 1) {
        const id = clothingIds[index];
        const slot = itemById[id].fitSlot;
        await placeCell(cells[index], scale, target, path.join(root, slot, `${id}.png`));
        singleAssets += 1;
      }
      const upperItems = clothingIds.filter((id) => itemById[id].fitSlot === "upper");
      const lowerItems = clothingIds.filter((id) => itemById[id].fitSlot === "lower");
      const upperGroups = [upperItems.slice(0, 4), upperItems.slice(4, 8)];
      for (let groupIndex = 0; groupIndex < upperGroups.length; groupIndex += 1) {
        const upperGroup = upperGroups[groupIndex];
        const suffix = groupIndex === 0 ? "a" : "b";
        const pairSheetPath = path.join(PET_ROOT, pet.id, "ai-worn/pair-sheets-hq", `level-${level.level}-${suffix}.png`);
        const pairCells = await sheetCells(pairSheetPath, upperGroup.length, lowerItems.length);
        const pairMedianHeight = [...pairCells].sort((a, b) => a.bounds.height - b.bounds.height)[Math.floor(pairCells.length / 2)].bounds.height;
        const pairScale = target.height / pairMedianHeight;
        for (let lowerIndex = 0; lowerIndex < lowerItems.length; lowerIndex += 1) {
          for (let upperIndex = 0; upperIndex < upperGroup.length; upperIndex += 1) {
            const upper = upperGroup[upperIndex];
            const lower = lowerItems[lowerIndex];
            const cellIndex = lowerIndex * upperGroup.length + upperIndex;
            await placeCell(
              pairCells[cellIndex],
              pairScale,
              target,
              path.join(root, "upper-lower", `${upper}--${lower}.png`),
            );
            pairAssets += 1;
          }
        }
      }
      level.aiWornRoot = `/assets/virtual-pet/${pet.id}/ai-worn/level-${level.level}`;
    }
  }
  catalog.version = 8;
  await fs.writeFile(CATALOG_PATH, `${JSON.stringify(catalog, null, 2)}\n`);
  return { singleAssets, pairAssets };
}

async function collisionProbabilityReport() {
  const states = [];
  for (const pet of catalog.pets) {
    for (const level of pet.levels) {
      const petPixels = await sharp(publicPath(level.petAsset)).ensureAlpha().raw().toBuffer();
      const foregroundPixels = await sharp(publicPath(level.foregroundAsset)).ensureAlpha().raw().toBuffer();
      for (const item of catalog.items.filter((entry) => BODY_SLOTS.has(entry.fitSlot) && entry.supportedPets.includes(pet.id) && entry.supportedLevels.includes(level.level))) {
        const overlayPixels = await sharp(publicPath(`${level.overlayRoot}/${item.id}.png`)).ensureAlpha().raw().toBuffer();
        let visible = 0;
        let head = 0;
        let limbs = 0;
        let outside = 0;
        const headCutoff = Math.max(0, Math.round(level.attachmentPoints.neck.y - 24));
        for (let pixel = 0; pixel < CANVAS.width * CANVAS.height; pixel += 1) {
          const alpha = overlayPixels[pixel * 4 + 3];
          if (alpha <= 20) continue;
          visible += 1;
          const y = Math.floor(pixel / CANVAS.width);
          if (petPixels[pixel * 4 + 3] <= 20) outside += 1;
          if (foregroundPixels[pixel * 4 + 3] > 20) limbs += 1;
          if (y < headCutoff && petPixels[pixel * 4 + 3] > 20) head += 1;
        }
        const headRate = head / visible;
        const limbRate = limbs / visible;
        const outsideRate = outside / visible;
        const probability = Math.min(0.99, 1 - Math.exp(-(headRate * 12 + limbRate * 8 + Math.max(0, outsideRate - 0.12) * 4)));
        states.push({ petId: pet.id, level: level.level, itemId: item.id, fitSlot: item.fitSlot, collisionProbabilityPercent: Number((probability * 100).toFixed(1)), headCollisionPercent: Number((headRate * 100).toFixed(1)), limbCollisionPercent: Number((limbRate * 100).toFixed(1)), floatingOutsideBodyPercent: Number((outsideRate * 100).toFixed(1)), decision: "replace-with-generated-worn-image" });
      }
    }
  }
  const bySlot = Object.fromEntries(["upper", "lower", "full"].map((slot) => {
    const rows = states.filter((state) => state.fitSlot === slot);
    return [slot, { states: rows.length, meanCollisionProbabilityPercent: Number((rows.reduce((sum, row) => sum + row.collisionProbabilityPercent, 0) / rows.length).toFixed(1)), maximumCollisionProbabilityPercent: Math.max(...rows.map((row) => row.collisionProbabilityPercent)) }];
  }));
  const report = { generatedAt: new Date().toISOString(), modelDecisionThresholdPercent: 25, bySlot, states };
  await ensureDir(path.dirname(REPORT_PATH));
  await fs.writeFile(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

const built = await buildAiWornAssets();
const collisionReport = await collisionProbabilityReport();
console.log(JSON.stringify({ ...built, totalAiWornAssets: built.singleAssets + built.pairAssets, collisionRisk: collisionReport.bySlot }, null, 2));

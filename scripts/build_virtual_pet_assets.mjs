import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { RENDER_ORDER, buildAttachmentPoints, dressUpRuleForItem } from "./virtual_pet_dressup_schema.mjs";

const ROOT = process.cwd();
const PUBLIC_ROOT = path.join(ROOT, "public/assets/virtual-pet");
const SOURCE_PIG = path.join(PUBLIC_ROOT, "peach-star-pig");
const CANVAS = { width: 512, height: 768 };
const LEVEL_HEIGHTS = [299, 396, 513, 588, 676];
const STAGES = ["baby", "little", "teen", "adult", "legendary"];
const SIZES = ["XS", "S", "M", "L", "XL"];

const pets = [
  {
    id: "peach-star-pig",
    nameTh: "พีชสตาร์",
    nameEn: "Peach Star Pig",
    species: "pig",
    descriptionTh: "หมูน้อยดาวทองใจดี เพื่อนตัวแรกของผู้เล่น",
    starter: true,
    unlockPrice: 0,
    sourceType: "files",
    sourceFiles: [
      "pets/level-1-baby.png",
      "pets/level-2-toddler.png",
      "pets/level-3-teen.png",
      "pets/level-4-adult.png",
      "pets/level-5-super.png",
    ],
    incompatibleItems: [],
  },
  {
    id: "skyflare-dragon",
    nameTh: "สกายแฟลร์",
    nameEn: "Skyflare Dragon",
    species: "dragon",
    descriptionTh: "มังกรคอรัลปีกไพลิน ผู้รักการผจญภัยบนท้องฟ้า",
    starter: false,
    unlockPrice: 2200,
    sourceType: "master",
    master: "concepts/evolution-master.png",
    incompatibleItems: [
      "hair-bow-sky-blue",
      "cat-ears-cream-coral",
      "wings-fantasy-gold",
      "tail-decorative-sky-blue",
    ],
  },
  {
    id: "moonwhisker-cat",
    nameTh: "มูนวิสเกอร์",
    nameEn: "Moonwhisker Magic Cat",
    species: "magic-cat",
    descriptionTh: "แมวเวทมนตร์สีลาเวนเดอร์ ผู้สะสมแสงจันทร์",
    starter: false,
    unlockPrice: 1800,
    sourceType: "master",
    master: "concepts/evolution-master.png",
    incompatibleItems: [
      "cat-ears-cream-coral",
      "tail-decorative-sky-blue",
    ],
  },
];

const slotProfiles = {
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
    lower: [1.12, 1.10, 256, 565], upper: [1.10, 1.10, 256, 390], full: [1.10, 1.10, 256, 430],
    neck: [1.08, 1.08, 256, 330], face: [1.05, 1.05, 256, 215], head: [1.05, 1.00, 256, 100], feet: [1.10, 1.05, 256, 690],
  },
};

const manifest = JSON.parse(await fs.readFile(path.join(SOURCE_PIG, "manifest.json"), "utf8"));

function assetUrl(...parts) {
  return `/assets/virtual-pet/${parts.join("/")}`;
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function alphaBounds(input, alphaThreshold = 16) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let minX = info.width;
  let minY = info.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      if (data[(y * info.width + x) * 4 + 3] <= alphaThreshold) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  if (maxX < 0) throw new Error(`No visible pixels: ${input}`);
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1, right: maxX, bottom: maxY };
}

async function fiveMainComponents(input, alphaThreshold = 100) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const total = info.width * info.height;
  const seen = new Uint8Array(total);
  const queue = new Int32Array(total);
  const components = [];
  for (let start = 0; start < total; start += 1) {
    if (seen[start] || data[start * 4 + 3] < alphaThreshold) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    let count = 0;
    let minX = info.width;
    let minY = info.height;
    let maxX = 0;
    let maxY = 0;
    while (head < tail) {
      const point = queue[head++];
      const x = point % info.width;
      const y = Math.floor(point / info.width);
      count += 1;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      const neighbors = [point - 1, point + 1, point - info.width, point + info.width];
      for (const next of neighbors) {
        if (next < 0 || next >= total || seen[next]) continue;
        const nx = next % info.width;
        const ny = Math.floor(next / info.width);
        if (Math.abs(nx - x) + Math.abs(ny - y) !== 1) continue;
        if (data[next * 4 + 3] < alphaThreshold) continue;
        seen[next] = 1;
        queue[tail++] = next;
      }
    }
    if (count > 10_000) components.push({ count, minX, minY, maxX, maxY });
  }
  return components.sort((a, b) => b.count - a.count).slice(0, 5).sort((a, b) => a.minX - b.minX);
}

async function normalizePet(source, destination, targetHeight) {
  const bounds = await alphaBounds(source, 8);
  let width = Math.round((bounds.width / bounds.height) * targetHeight);
  let height = targetHeight;
  if (width > 500) {
    height = Math.round((height * 500) / width);
    width = 500;
  }
  const pet = await sharp(source)
    .extract({ left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height })
    .resize(width, height, { fit: "fill", kernel: sharp.kernel.lanczos3 })
    .png()
    .toBuffer();
  await sharp({ create: { ...CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: pet, left: Math.round((CANVAS.width - width) / 2), top: 706 - height }])
    .png()
    .toFile(destination);
}

async function buildPetLevels(pet) {
  const petRoot = path.join(PUBLIC_ROOT, pet.id);
  const levelSources = [];
  if (pet.sourceType === "files") {
    for (const file of pet.sourceFiles) levelSources.push(path.join(petRoot, file));
  } else {
    const master = path.join(petRoot, pet.master);
    const metadata = await sharp(master).metadata();
    const components = await fiveMainComponents(master);
    if (components.length !== 5) throw new Error(`Expected five stages in ${master}`);
    const cuts = [0];
    for (let i = 0; i < 4; i += 1) cuts.push(Math.floor((components[i].maxX + components[i + 1].minX) / 2));
    cuts.push(metadata.width);
    const extractedDir = path.join(petRoot, "source-stages");
    await ensureDir(extractedDir);
    for (let i = 0; i < 5; i += 1) {
      const left = cuts[i];
      const width = cuts[i + 1] - left;
      const source = path.join(extractedDir, `level-${i + 1}.png`);
      await sharp(master).extract({ left, top: 0, width, height: metadata.height }).png().toFile(source);
      levelSources.push(source);
    }
  }

  for (let i = 0; i < 5; i += 1) {
    const levelDir = path.join(petRoot, "runtime", `level-${i + 1}`);
    await ensureDir(path.join(levelDir, "overlays"));
    await normalizePet(levelSources[i], path.join(levelDir, "pet.png"), LEVEL_HEIGHTS[i]);
  }
}

async function makeOverlay(source, destination, slot, level) {
  if (level === 4) {
    await sharp(source).png().toFile(destination);
    return;
  }
  const bounds = await alphaBounds(source);
  const [scaleX, scaleY, centerX, centerY] = slotProfiles[level][slot];
  let width = Math.max(1, Math.round(bounds.width * scaleX));
  let height = Math.max(1, Math.round(bounds.height * scaleY));
  if (width > 504) {
    height = Math.round((height * 504) / width);
    width = 504;
  }
  const piece = await sharp(source)
    .extract({ left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height })
    .resize(width, height, { fit: "fill", kernel: sharp.kernel.lanczos3 })
    .png()
    .toBuffer();
  const left = Math.max(0, Math.min(CANVAS.width - width, Math.round(centerX - width / 2)));
  const top = Math.max(0, Math.min(CANVAS.height - height, Math.round(centerY - height / 2)));
  await sharp({ create: { ...CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: piece, left, top }])
    .png()
    .toFile(destination);
}

function itemPrice(item, index) {
  const base = { upper: 180, lower: 160, full: 320, head: 130, face: 110, neck: 140, back: 360, tail: 190, aura: 420, feet: 190 }[item.slot] ?? 150;
  return base + (index % 4) * 30;
}

async function buildOverlays() {
  for (const pet of pets) {
    for (const item of manifest.items) {
      if (pet.incompatibleItems.includes(item.id)) continue;
      const source = path.join(SOURCE_PIG, item.overlay);
      for (let level = 1; level <= 5; level += 1) {
        const destination = path.join(PUBLIC_ROOT, pet.id, "runtime", `level-${level}`, "overlays", `${item.id}.png`);
        await makeOverlay(source, destination, item.slot, level);
      }
    }
  }
}

async function buildCatalog() {
  const items = manifest.items.map((item, index) => {
    const supportedPets = pets.filter((pet) => !pet.incompatibleItems.includes(item.id)).map((pet) => pet.id);
    const dressUp = dressUpRuleForItem(item);
    return {
      id: item.id,
      nameTh: item.nameTh,
      category: item.category,
      ...dressUp,
      unlockPrice: itemPrice(item, index),
      icon: assetUrl("peach-star-pig", item.icon),
      supportedPets,
      supportedLevels: [1, 2, 3, 4, 5],
      assetPattern: "/assets/virtual-pet/{petId}/runtime/level-{level}/overlays/{itemId}.png",
    };
  });

  const catalog = {
    version: 4,
    canvas: CANVAS,
    renderOrder: RENDER_ORDER,
    levelThresholds: [0, 80, 200, 380, 620],
    pets: pets.map((pet) => ({
      id: pet.id,
      nameTh: pet.nameTh,
      nameEn: pet.nameEn,
      species: pet.species,
      descriptionTh: pet.descriptionTh,
      starter: pet.starter,
      unlockPrice: pet.unlockPrice,
      incompatibleItems: pet.incompatibleItems,
      levels: STAGES.map((stage, index) => ({
        level: index + 1,
        stage,
        size: SIZES[index],
        petAsset: assetUrl(pet.id, "runtime", `level-${index + 1}`, "pet.png"),
        overlayRoot: assetUrl(pet.id, "runtime", `level-${index + 1}`, "overlays"),
        attachmentPoints: buildAttachmentPoints(slotProfiles[index + 1], pet.id),
      })),
    })),
    items,
  };
  await fs.writeFile(path.join(PUBLIC_ROOT, "catalog.json"), `${JSON.stringify(catalog, null, 2)}\n`);
  return catalog;
}

async function makeQaBoard(catalog) {
  const qaRoot = path.join(PUBLIC_ROOT, "qa");
  await ensureDir(qaRoot);
  const cellWidth = 260;
  const cellHeight = 390;
  const boardWidth = cellWidth * 5;
  const boardHeight = cellHeight * pets.length;
  const board = sharp({ create: { width: boardWidth, height: boardHeight, channels: 4, background: "#fff7ee" } });
  const layers = [];
  for (let row = 0; row < pets.length; row += 1) {
    const pet = pets[row];
    for (let level = 1; level <= 5; level += 1) {
      const levelRoot = path.join(PUBLIC_ROOT, pet.id, "runtime", `level-${level}`);
      const supported = new Set(catalog.items.filter((item) => item.supportedPets.includes(pet.id)).map((item) => item.id));
      const outfit = ["wings-fantasy-gold", "shorts-denim", "tshirt-sky-blue", "glasses-round-gold", "cap-coral", "sneakers-coral-white"].filter((id) => supported.has(id));
      const back = outfit.filter((id) => catalog.items.find((item) => item.id === id)?.renderLayer.endsWith("Back"));
      const front = outfit.filter((id) => !back.includes(id));
      const composites = [
        ...back.map((id) => ({ input: path.join(levelRoot, "overlays", `${id}.png`), left: 0, top: 0 })),
        { input: path.join(levelRoot, "pet.png"), left: 0, top: 0 },
        ...front.map((id) => ({ input: path.join(levelRoot, "overlays", `${id}.png`), left: 0, top: 0 })),
      ];
      const previewPath = path.join(qaRoot, `${pet.id}-level-${level}.png`);
      await sharp({ create: { ...CANVAS, channels: 4, background: { r: 255, g: 250, b: 245, alpha: 1 } } })
        .composite(composites)
        .png()
        .toFile(previewPath);
      const preview = await sharp(previewPath).resize(220, 330, { fit: "contain" }).png().toBuffer();
      const label = Buffer.from(`<svg width="${cellWidth}" height="${cellHeight}" xmlns="http://www.w3.org/2000/svg"><rect x="8" y="8" width="244" height="374" rx="24" fill="#ffffff" stroke="#f1d7c4" stroke-width="3"/><text x="130" y="34" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="16" fill="#74462f">${pet.nameEn} · L${level} ${SIZES[level - 1]}</text></svg>`);
      layers.push({ input: label, left: (level - 1) * cellWidth, top: row * cellHeight });
      layers.push({ input: preview, left: (level - 1) * cellWidth + 20, top: row * cellHeight + 44 });
    }
  }
  await board.composite(layers).png().toFile(path.join(qaRoot, "level-fit-board.png"));
}

for (const pet of pets) await buildPetLevels(pet);
await buildOverlays();
const catalog = await buildCatalog();
await makeQaBoard(catalog);

console.log(`Built ${pets.length} pets × 5 levels and ${catalog.items.length} wardrobe items.`);

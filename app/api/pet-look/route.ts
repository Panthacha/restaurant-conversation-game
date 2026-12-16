import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import {
  isItemCompatible,
  itemById,
  petById,
  virtualPetCatalog,
  wornPetAsset,
  renderedPetLookAsset,
  completeLookAsset,
  wardrobeLayerSlots,
  wardrobeLayerAsset,
  type PetEquipSlot,
  type WardrobeItem,
} from "@/lib/virtualPetCatalog";
import { sanitizeOutfit } from "@/lib/virtualPetDressUp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CANVAS = virtualPetCatalog.canvas;
const PUBLIC_ROOT = path.join(process.cwd(), "public");
const PET_LAYER_INDEX = virtualPetCatalog.renderOrder.indexOf("pet");
const BODY_FOREGROUND_INDEX = virtualPetCatalog.renderOrder.indexOf("bodyForeground");

function publicFile(assetUrl: string) {
  return path.join(PUBLIC_ROOT, assetUrl.replace(/^\/+/, ""));
}

function overlayFile(petId: string, level: number, itemId: string) {
  const levelAsset = petById[petId].levels[level - 1];
  return publicFile(`${levelAsset.overlayRoot}/${itemId}.png`);
}

function layerIndex(item: WardrobeItem) {
  return virtualPetCatalog.renderOrder.indexOf(item.renderLayer);
}

async function clippedBodyPatch(body: string, svg: string) {
  const mask = Buffer.from(svg);
  return sharp(body)
    .ensureAlpha()
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
}

async function bodyPatchFromMask(body: string, maskAsset: string) {
  return sharp(body)
    .ensureAlpha()
    .composite([{ input: maskAsset, blend: "dest-in" }])
    .png()
    .toBuffer();
}

async function chinOcclusion(body: string, petId: string, level: number) {
  const anchor = petById[petId].levels[level - 1].attachmentPoints.neck;
  const rx = Math.max(32, 74 * anchor.scaleX);
  const ry = Math.max(16, 31 * anchor.scaleY);
  const cy = anchor.y - Math.max(16, 33 * anchor.scaleY);
  return clippedBodyPatch(
    body,
    `<svg width="${CANVAS.width}" height="${CANVAS.height}" xmlns="http://www.w3.org/2000/svg"><ellipse cx="${anchor.x}" cy="${cy}" rx="${rx}" ry="${ry}" fill="white"/></svg>`,
  );
}

async function headFeatureOcclusion(body: string, petId: string, level: number, includeFringe: boolean) {
  const eyes = petById[petId].levels[level - 1].attachmentPoints.eyes;
  const featureOffsetX = Math.max(42, 111 * eyes.scaleX);
  const featureOffsetY = petId === "skyflare-dragon"
    ? Math.max(54, 128 * eyes.scaleY)
    : Math.max(45, 101 * eyes.scaleY);
  const featureRx = Math.max(26, (petId === "skyflare-dragon" ? 54 : 60) * eyes.scaleX);
  const featureRy = Math.max(34, (petId === "skyflare-dragon" ? 100 : 78) * eyes.scaleY);
  const fringe = includeFringe
    ? `<ellipse cx="${eyes.x}" cy="${eyes.y - Math.max(34, 72 * eyes.scaleY)}" rx="${Math.max(18, 31 * eyes.scaleX)}" ry="${Math.max(22, 40 * eyes.scaleY)}" fill="white"/>`
    : "";
  return clippedBodyPatch(
    body,
    `<svg width="${CANVAS.width}" height="${CANVAS.height}" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="${eyes.x - featureOffsetX}" cy="${eyes.y - featureOffsetY}" rx="${featureRx}" ry="${featureRy}" fill="white"/>
      <ellipse cx="${eyes.x + featureOffsetX}" cy="${eyes.y - featureOffsetY}" rx="${featureRx}" ry="${featureRy}" fill="white"/>
      ${fringe}
    </svg>`,
  );
}

async function footwearCutoutMask(footwearAsset: string) {
  const { data, info } = await sharp(footwearAsset)
    .ensureAlpha()
    .extractChannel(3)
    .dilate(30)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgba = Buffer.alloc(info.width * info.height * 4, 255);
  for (let pixel = 0; pixel < info.width * info.height; pixel += 1) {
    rgba[pixel * 4 + 3] = data[pixel];
  }
  return sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

async function headOcclusion(body: string, petId: string, level: number) {
  const eyes = petById[petId].levels[level - 1].attachmentPoints.eyes;
  const rx = Math.max(70, 150 * eyes.scaleX);
  const ry = Math.max(62, 126 * eyes.scaleY);
  const cy = eyes.y + Math.max(8, 18 * eyes.scaleY);
  return clippedBodyPatch(
    body,
    `<svg width="${CANVAS.width}" height="${CANVAS.height}" xmlns="http://www.w3.org/2000/svg"><ellipse cx="${eyes.x}" cy="${cy}" rx="${rx}" ry="${ry}" fill="white"/></svg>`,
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const petId = url.searchParams.get("pet") ?? "";
  const level = Number(url.searchParams.get("level"));
  const pet = petById[petId];

  if (!pet || !Number.isInteger(level) || level < 1 || level > 5) {
    return Response.json({ error: "Invalid pet or level" }, { status: 400 });
  }

  const requestedIds = (url.searchParams.get("items") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const requestedItems = requestedIds
    .map((id) => itemById[id])
    .filter((item): item is WardrobeItem => Boolean(item) && isItemCompatible(item, petId, level));
  const requestedOutfit = Object.fromEntries(
    requestedItems.map((item) => [item.equipSlot, item.id]),
  ) as Partial<Record<PetEquipSlot, string>>;
  const equipped = sanitizeOutfit(requestedOutfit, petId, level);
  const items = Object.values(equipped)
    .map((id) => itemById[id])
    .filter((item): item is WardrobeItem => Boolean(item))
    .sort((a, b) => layerIndex(a) - layerIndex(b));

  if (items.every(item => item.outfitSet)) {
    const body = publicFile(renderedPetLookAsset(petId, level, equipped).split("?")[0]);
    const layers: OverlayOptions[] = [];
    for (const slot of completeLookAsset(petId,level,equipped) ? [] : wardrobeLayerSlots) {
      const id = equipped[slot];
      const asset = id && wardrobeLayerAsset(itemById[id], petId, level);
      if (asset) layers.push({input: await sharp(publicFile(asset.split("?")[0])).resize(1024,1536).png().toBuffer()});
    }
    const bytes = await sharp(body).composite(layers).png().toBuffer();
    return new Response(new Uint8Array(bytes), {headers:{"Content-Type":"image/png"}});
  }

  const behind = items.filter((item) => layerIndex(item) < PET_LAYER_INDEX);
  const accessories = items.filter((item) => layerIndex(item) > BODY_FOREGROUND_INDEX);
  const bodyUrl = wornPetAsset(petId, level, equipped);
  const bodyFile = publicFile(bodyUrl);
  const composites: OverlayOptions[] = [
    ...behind.map((item) => ({ input: overlayFile(petId, level, item.id) })),
    { input: bodyFile },
  ];

  const beforeFootwear = accessories.filter((item) => ["bag", "neckwear"].includes(item.equipSlot));
  const footwear = accessories.filter((item) => item.equipSlot === "footwear");
  const eyewear = accessories.filter((item) => item.equipSlot === "eyewear");
  const head = accessories.filter((item) => ["earAccessory", "headwear"].includes(item.equipSlot));

  composites.push(...beforeFootwear.map((item) => ({ input: overlayFile(petId, level, item.id) })));
  if (beforeFootwear.some((item) => item.id === "scarf-winter-cream-blue")) {
    composites.push({ input: await chinOcclusion(bodyFile, petId, level) });
  }
  if (beforeFootwear.some((item) => item.equipSlot === "bag")) {
    composites.push({
      input: await bodyPatchFromMask(bodyFile, publicFile(pet.levels[level - 1].foregroundAsset!)),
    });
    composites.push({ input: await headOcclusion(bodyFile, petId, level) });
  }
  for (const item of footwear) {
    const footwearAsset = overlayFile(petId, level, item.id);
    composites.push({ input: await footwearCutoutMask(footwearAsset), blend: "dest-out" });
    composites.push({ input: footwearAsset });
  }
  composites.push(...eyewear.map((item) => ({ input: overlayFile(petId, level, item.id) })));
  composites.push(...head.map((item) => ({ input: overlayFile(petId, level, item.id) })));
  const headwear = head.find((item) => item.equipSlot === "headwear");
  if (headwear && headwear.id !== "cat-ears-cream-coral") {
    const showsFringe = ["cap-coral", "crown-gold", "headband-lavender-star"].includes(headwear.id);
    composites.push({ input: await headFeatureOcclusion(bodyFile, petId, level, showsFringe) });
  }

  const png = await sharp({
    create: { ...CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(composites)
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer();

  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      "X-Pet-Render": "fitted-composite-v2",
    },
  });
}

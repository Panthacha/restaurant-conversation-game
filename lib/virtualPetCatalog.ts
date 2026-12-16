import catalogJson from "@/public/assets/virtual-pet/catalog.json";
import tailoredSets from "./tailoredOutfits.json";

export type PetFitSlot = "aura" | "back" | "tail" | "lower" | "upper" | "full" | "neck" | "face" | "head" | "feet";
export type PetAttachmentPoint = "head" | "eyes" | "ears" | "neck" | "upperBody" | "waist" | "lowerBody" | "legs" | "feet" | "back" | "wings" | "tail" | "aura";
export type PetEquipSlot = "headwear" | "earAccessory" | "eyewear" | "neckwear" | "upper" | "lower" | "full" | "footwear" | "bag" | "back" | "wings" | "tail" | "aura";
export type PetRenderLayer = "auraBack" | "tailBack" | "wingsBack" | "backAccessory" | "pet" | "lowerClothing" | "upperClothing" | "fullClothing" | "bodyForeground" | "bagFront" | "neckAccessory" | "footwear" | "eyewear" | "earAccessory" | "headwear";
export type NewWardrobePiece = "top" | "bottom" | "shoes" | "hat" | "glasses" | "bag";

export interface PetAttachment {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
}

export interface PetLevelAsset {
  level: number;
  stage: string;
  size: string;
  petAsset: string;
  overlayRoot: string;
  foregroundAsset?: string;
  compositeRoot: string;
  aiWornRoot: string;
  attachmentPoints: Record<PetAttachmentPoint, PetAttachment>;
}

export interface PetCatalogEntry {
  id: string;
  nameTh: string;
  nameEn: string;
  species: string;
  descriptionTh: string;
  starter: boolean;
  unlockPrice: number;
  incompatibleItems: string[];
  levels: PetLevelAsset[];
}

export interface WardrobeItem {
  id: string;
  nameTh: string;
  category: "clothing" | "accessory";
  shopCategory: string;
  fitSlot: PetFitSlot;
  equipSlot: PetEquipSlot;
  attachmentPoint: PetAttachmentPoint;
  renderLayer: PetRenderLayer;
  unlockPrice: number;
  icon: string;
  supportedPets: string[];
  supportedLevels: number[];
  conflictsWithSlots: PetEquipSlot[];
  assetPattern: string;
  outfitSet?: string;
  outfitPiece?: NewWardrobePiece;
}

export interface VirtualPetCatalog {
  version: number;
  canvas: { width: number; height: number };
  renderOrder: PetRenderLayer[];
  levelThresholds: number[];
  pets: PetCatalogEntry[];
  items: WardrobeItem[];
}

export const virtualPetCatalog = catalogJson as VirtualPetCatalog;

export const petById = Object.fromEntries(virtualPetCatalog.pets.map((pet) => [pet.id, pet])) as Record<string, PetCatalogEntry>;
export const itemById = Object.fromEntries(virtualPetCatalog.items.map((item) => [item.id, item])) as Record<string, WardrobeItem>;
const NEW_WARDROBE_ASSET_VERSION = "color-2";

export function overlayAsset(itemId: string, petId: string, level: number) {
  const levelAsset = petById[petId]?.levels.find((asset) => asset.level === level);
  const root = levelAsset?.overlayRoot ?? `/assets/virtual-pet/${petId}/runtime/level-${level}/overlays`;
  return `${root}/${itemId}.png`;
}

export function wornPetAsset(
  petId: string,
  level: number,
  equipped: Partial<Record<PetEquipSlot, string>>,
) {
  const levelAsset = petById[petId]?.levels.find((asset) => asset.level === level);
  if (!levelAsset) return "";

  const full = equipped.full;
  if (full) return `${levelAsset.aiWornRoot}/full/${full}.png`;

  const upper = equipped.upper;
  const lower = equipped.lower;
  if (upper && lower) return `${levelAsset.aiWornRoot}/upper-lower/${upper}--${lower}.png`;
  if (upper) return `${levelAsset.aiWornRoot}/upper/${upper}.png`;
  if (lower) return `${levelAsset.aiWornRoot}/lower/${lower}.png`;
  return `/assets/virtual-pet/new-wardrobe/${petId}/level-${level}/looks/base.webp?v=base-1`;
}

export const tailoredOutfits: Record<string, string[]> = tailoredSets;

export function completeLookAsset(petId: string, level: number, equipped: Partial<Record<PetEquipSlot,string>>) {
  const key = `${petId}-l${level}`;
  const ids = Object.values(equipped).filter(Boolean);
  if (ids.length !== 6) return null;
  if (tailoredOutfits[key]?.every(id => equipped[itemById[id].equipSlot] === id)) {
    return `/assets/virtual-pet/tailored-outfits/${key}.webp`;
  }
  if (ids.every(id => itemById[id]?.outfitSet === key)) {
    return `/assets/virtual-pet/new-wardrobe/${petId}/level-${level}/looks/top-bottom-shoes-hat-glasses-bag.webp`;
  }
  return null;
}

export function renderedPetLookAsset(
  petId: string,
  level: number,
  equipped: Partial<Record<PetEquipSlot, string>>,
) {
  const complete = completeLookAsset(petId,level,equipped);
  if (complete) return complete;
  const newWardrobeItems = Object.values(equipped)
    .map((itemId) => itemById[itemId])
    .filter((item): item is WardrobeItem => Boolean(item?.outfitSet));
  if (newWardrobeItems.length > 0) {
    const has = (piece: NewWardrobePiece) => newWardrobeItems.some((item) => item.outfitPiece === piece && item.outfitSet === `${petId}-l${level}`);
    const top = has("top");
    const bottom = has("bottom");
    const state = top && bottom ? "top-bottom" : top ? "top" : bottom ? "bottom" : "base";
    return `/assets/virtual-pet/new-wardrobe/${petId}/level-${level}/looks/${state}.webp?v=${NEW_WARDROBE_ASSET_VERSION}`;
  }

  const itemIds = Object.values(equipped).filter(Boolean).sort();
  if (itemIds.length === 0) {
    return `/assets/virtual-pet/new-wardrobe/${petId}/level-${level}/looks/base.webp?v=base-1`;
  }
  const search = new URLSearchParams({ pet: petId, level: String(level) });
  if (itemIds.length > 0) search.set("items", itemIds.join(","));
  return `/api/pet-look?${search.toString()}`;
}

export function isItemCompatible(item: WardrobeItem, petId: string, level: number) {
  return item.supportedPets.includes(petId) && item.supportedLevels.includes(level);
}

export const wardrobeLayerSlots = ["lower", "upper", "footwear", "bag", "headwear", "eyewear"] as const;

export function wardrobeLayerAsset(item: WardrobeItem, petId: string, level: number) {
  if (item.outfitSet !== `${petId}-l${level}`) {
    return `/assets/virtual-pet/cross-fit/${petId}/l${level}/${item.id}.webp?v=fitted-4`;
  }
  if (item.outfitPiece === "top" || item.outfitPiece === "bottom") return null;
  return `/assets/virtual-pet/wearables/${item.id}.webp?v=fitted-2`;
}

export function itemCompatibilityReason(item: WardrobeItem, petId: string, level: number) {
  if (!item.supportedPets.includes(petId)) return "รูปทรงของสัตว์เลี้ยงสายพันธุ์นี้ไม่รองรับไอเทม";
  if (!item.supportedLevels.includes(level)) return `ไอเทมนี้ยังไม่มี Asset สำหรับ Level ${level}`;
  return "";
}

export function levelForXp(xp: number) {
  let level = 1;
  virtualPetCatalog.levelThresholds.forEach((threshold, index) => {
    if (xp >= threshold) level = index + 1;
  });
  return Math.min(5, level);
}

// Grouped shop tabs: several raw shopCategory values that read as "the same kind of thing" to a
// shopper (a dress vs. a full outfit, pants vs. a skirt) share one tab instead of each getting its
// own, so the filter bar stays short.
export const shopTabGroups: Record<string, string[]> = {
  tops: ["tops"],
  bottoms: ["pants"],
  shoes: ["shoes"],
  hats: ["hats"],
  glasses: ["glasses"],
  bags: ["bags"],
};

export const shopTabLabels: Record<string, string> = {
  all: "ทั้งหมด",
  tops: "เสื้อ",
  bottoms: "กางเกง/กระโปรง",
  shoes: "รองเท้า",
  hats: "หมวก",
  glasses: "แว่น",
  bags: "กระเป๋า",
};

export const equipSlotLabels: Record<PetEquipSlot, string> = {
  headwear: "หมวกและศีรษะ",
  earAccessory: "หูและโบว์ผม",
  eyewear: "แว่นตา",
  neckwear: "คอ",
  upper: "เสื้อ",
  lower: "กางเกงหรือกระโปรง",
  full: "เดรสหรือชุดเต็มตัว",
  footwear: "รองเท้า",
  bag: "กระเป๋า",
  back: "อุปกรณ์ด้านหลัง",
  wings: "ปีก",
  tail: "หาง",
  aura: "เอฟเฟกต์เวทมนตร์",
};

export const attachmentPointLabels: Record<PetAttachmentPoint, string> = {
  head: "ศีรษะ",
  eyes: "ดวงตา",
  ears: "หู",
  neck: "คอ",
  upperBody: "ลำตัวส่วนบน",
  waist: "เอว",
  lowerBody: "ลำตัวส่วนล่าง",
  legs: "ขา",
  feet: "เท้า",
  back: "หลัง",
  wings: "ตำแหน่งปีก",
  tail: "หาง",
  aura: "รอบตัว",
};

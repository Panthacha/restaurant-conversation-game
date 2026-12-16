export const ATTACHMENT_POINTS = [
  "head",
  "eyes",
  "ears",
  "neck",
  "upperBody",
  "waist",
  "lowerBody",
  "legs",
  "feet",
  "back",
  "wings",
  "tail",
  "aura",
];

export const EQUIP_SLOTS = [
  "headwear",
  "earAccessory",
  "eyewear",
  "neckwear",
  "upper",
  "lower",
  "full",
  "footwear",
  "bag",
  "back",
  "wings",
  "tail",
  "aura",
];

// The pet and bodyForeground entries are fixed render boundaries. Wearables before pet are
// behind the character, clothing is between pet and bodyForeground, and accessories after it
// sit naturally above paws/claws and clothing.
export const RENDER_ORDER = [
  "auraBack",
  "tailBack",
  "wingsBack",
  "backAccessory",
  "pet",
  "lowerClothing",
  "upperClothing",
  "fullClothing",
  "bodyForeground",
  "bagFront",
  "neckAccessory",
  "footwear",
  "eyewear",
  "earAccessory",
  "headwear",
];

const speciesTuning = {
  "peach-star-pig": {},
  "skyflare-dragon": {
    head: [0, 0, 0.84, 0.90], eyes: [0, 0, 0.84, 0.92], ears: [0, 0, 0.84, 0.90],
    neck: [0, 9, 0.85, 0.92], upperBody: [0, 9, 0.84, 0.90], waist: [0, 7, 0.86, 0.94],
    lowerBody: [0, 7, 0.86, 0.94], legs: [0, 7, 0.84, 0.94], feet: [0, 0, 0.82, 0.92],
    back: [0, 0, 0.92, 0.94], wings: [0, 0, 0.92, 0.94], tail: [0, 0, 0.90, 0.94], aura: [0, 0, 0.95, 0.96],
  },
  "moonwhisker-cat": {
    head: [0, 0, 0.88, 0.90], eyes: [0, 0, 0.90, 0.95], ears: [0, 0, 0.88, 0.90],
    neck: [0, 8, 0.90, 0.94], upperBody: [0, 9, 0.90, 0.92], waist: [0, 8, 0.92, 0.95],
    lowerBody: [0, 8, 0.92, 0.95], legs: [0, 8, 0.90, 0.95], feet: [0, 0, 0.88, 0.94],
    back: [0, 0, 0.96, 0.96], wings: [0, 0, 0.96, 0.96], tail: [0, 0, 0.94, 0.96], aura: [0, 0, 0.96, 0.97],
  },
};

export function shopCategoryForItem(item) {
  if (item.slot === "upper") return "tops";
  if (item.slot === "lower") return item.id.includes("skirt") ? "skirts" : "pants";
  if (item.slot === "full") return item.id.includes("dress") ? "dresses" : "outfits";
  if (item.slot === "head") return "hats";
  if (item.slot === "face") return "glasses";
  if (item.slot === "neck") return item.id.includes("bag") ? "bags" : "neckwear";
  if (item.slot === "feet") return "shoes";
  if (item.slot === "back") return "back";
  return item.slot;
}

export function dressUpRuleForItem(item) {
  const shopCategory = shopCategoryForItem(item);
  if (item.slot === "upper") {
    return { shopCategory, fitSlot: "upper", equipSlot: "upper", attachmentPoint: "upperBody", renderLayer: "upperClothing", conflictsWithSlots: ["full"] };
  }
  if (item.slot === "lower") {
    const attachmentPoint = item.id.includes("skirt") ? "waist" : item.id.includes("trousers") ? "legs" : "lowerBody";
    return { shopCategory, fitSlot: "lower", equipSlot: "lower", attachmentPoint, renderLayer: "lowerClothing", conflictsWithSlots: ["full"] };
  }
  if (item.slot === "full") {
    return { shopCategory, fitSlot: "full", equipSlot: "full", attachmentPoint: "upperBody", renderLayer: "fullClothing", conflictsWithSlots: ["upper", "lower"] };
  }
  if (item.slot === "face") {
    return { shopCategory, fitSlot: "face", equipSlot: "eyewear", attachmentPoint: "eyes", renderLayer: "eyewear", conflictsWithSlots: [] };
  }
  if (item.slot === "head") {
    if (item.id === "hair-bow-sky-blue") {
      return { shopCategory, fitSlot: "head", equipSlot: "earAccessory", attachmentPoint: "ears", renderLayer: "earAccessory", conflictsWithSlots: ["headwear"] };
    }
    return {
      shopCategory,
      fitSlot: "head",
      equipSlot: "headwear",
      attachmentPoint: item.id.includes("ears") ? "ears" : "head",
      renderLayer: "headwear",
      conflictsWithSlots: ["earAccessory"],
    };
  }
  if (item.slot === "neck") {
    if (item.id.includes("bag")) {
      return { shopCategory, fitSlot: "neck", equipSlot: "bag", attachmentPoint: "upperBody", renderLayer: "bagFront", conflictsWithSlots: [] };
    }
    return { shopCategory, fitSlot: "neck", equipSlot: "neckwear", attachmentPoint: "neck", renderLayer: "neckAccessory", conflictsWithSlots: [] };
  }
  if (item.slot === "feet") {
    return { shopCategory, fitSlot: "feet", equipSlot: "footwear", attachmentPoint: "feet", renderLayer: "footwear", conflictsWithSlots: [] };
  }
  if (item.slot === "back") {
    return { shopCategory, fitSlot: "back", equipSlot: "wings", attachmentPoint: "wings", renderLayer: "wingsBack", conflictsWithSlots: ["back"] };
  }
  if (item.slot === "tail") {
    return { shopCategory, fitSlot: "tail", equipSlot: "tail", attachmentPoint: "tail", renderLayer: "tailBack", conflictsWithSlots: [] };
  }
  if (item.slot === "aura") {
    return { shopCategory, fitSlot: "aura", equipSlot: "aura", attachmentPoint: "aura", renderLayer: "auraBack", conflictsWithSlots: [] };
  }
  return { shopCategory, fitSlot: item.slot, equipSlot: "back", attachmentPoint: "back", renderLayer: "backAccessory", conflictsWithSlots: ["wings"] };
}

function point(profile, dy = 0) {
  return { x: profile[2], y: profile[3] + dy, scaleX: profile[0], scaleY: profile[1] };
}

export function buildAttachmentPoints(levelProfile, petId) {
  const points = {
    head: point(levelProfile.head),
    eyes: point(levelProfile.face),
    ears: point(levelProfile.head, 24),
    neck: point(levelProfile.neck),
    upperBody: point(levelProfile.upper),
    waist: point(levelProfile.lower, -28),
    lowerBody: point(levelProfile.lower),
    legs: point(levelProfile.lower, 38),
    feet: point(levelProfile.feet),
    back: point(levelProfile.back),
    wings: point(levelProfile.back),
    tail: point(levelProfile.tail),
    aura: point(levelProfile.aura),
  };
  const tuning = speciesTuning[petId] ?? {};
  for (const [name, value] of Object.entries(points)) {
    const [dx = 0, dy = 0, scaleX = 1, scaleY = 1] = tuning[name] ?? [];
    value.x += dx;
    value.y += dy;
    value.scaleX = Number((value.scaleX * scaleX).toFixed(4));
    value.scaleY = Number((value.scaleY * scaleY).toFixed(4));
  }
  return points;
}

import { readFile, writeFile } from "node:fs/promises";

const catalogPath = new URL("../public/assets/virtual-pet/catalog.json", import.meta.url);
const catalog = JSON.parse(await readFile(catalogPath, "utf8"));
const assetVersion = "color-2";

const styles = {
  "peach-star-pig": [
    "สกายคอรัลแคชชวล",
    "โรสเซเลอร์",
    "พีชวินเทอร์เอ็กซ์พลอเรอร์",
    "โรสโกลด์เอวิเอเตอร์",
    "สตาร์ไลต์พรินเซส",
  ],
  "skyflare-dragon": [
    "สกายสปอร์ต",
    "คลาวด์ไพล็อต",
    "สตาร์สตรีตฮีโร่",
    "โกลเดนเอ็กซ์พลอเรอร์",
    "แอสทรัลการ์เดียน",
  ],
  "moonwhisker-cat": [
    "มูนแคชชวล",
    "ลาเวนเดอร์วินเทอร์",
    "ลูนาร์อะคาเดมี",
    "มูนวิซาร์ด",
    "เซเลสเชียลพรินเซส",
  ],
};

const priceByPiece = {
  top: [120, 160, 220, 300, 420],
  bottom: [140, 180, 240, 320, 440],
  shoes: [180, 220, 280, 360, 480],
  hat: [150, 190, 250, 330, 450],
  glasses: [120, 160, 210, 280, 380],
  bag: [200, 250, 320, 420, 560],
};

const pieces = {
  top: {
    label: "เสื้อ",
    category: "clothing",
    shopCategory: "tops",
    fitSlot: "upper",
    equipSlot: "upper",
    attachmentPoint: "upperBody",
    renderLayer: "upperClothing",
    iconState: "top",
  },
  bottom: {
    label: "กางเกง/กระโปรง",
    category: "clothing",
    shopCategory: "pants",
    fitSlot: "lower",
    equipSlot: "lower",
    attachmentPoint: "lowerBody",
    renderLayer: "lowerClothing",
    iconState: "bottom",
  },
  shoes: {
    label: "รองเท้า",
    category: "clothing",
    shopCategory: "shoes",
    fitSlot: "feet",
    equipSlot: "footwear",
    attachmentPoint: "feet",
    renderLayer: "footwear",
    iconState: "top-bottom-shoes",
  },
  hat: {
    label: "หมวก",
    category: "accessory",
    shopCategory: "hats",
    fitSlot: "head",
    equipSlot: "headwear",
    attachmentPoint: "head",
    renderLayer: "headwear",
    iconState: "top-bottom-shoes-hat",
  },
  glasses: {
    label: "แว่น",
    category: "accessory",
    shopCategory: "glasses",
    fitSlot: "face",
    equipSlot: "eyewear",
    attachmentPoint: "eyes",
    renderLayer: "eyewear",
    iconState: "top-bottom-shoes-hat-glasses",
  },
  bag: {
    label: "กระเป๋า",
    category: "accessory",
    shopCategory: "bags",
    fitSlot: "upper",
    equipSlot: "bag",
    attachmentPoint: "upperBody",
    renderLayer: "bagFront",
    iconState: "top-bottom-shoes-hat-glasses-bag",
  },
};

const items = [];
for (const [petId, levelStyles] of Object.entries(styles)) {
  for (const [levelIndex, styleName] of levelStyles.entries()) {
    const level = levelIndex + 1;
    const outfitSet = `${petId}-l${level}`;
    const root = `/assets/virtual-pet/new-wardrobe/${petId}/level-${level}/looks`;
    for (const [pieceId, piece] of Object.entries(pieces)) {
      const id = `${outfitSet}-${pieceId}`;
      const icon = `/assets/virtual-pet/catalog-cards-v2/${id}.webp`;
      items.push({
        id,
        nameTh: `${piece.label} · ${styleName}`,
        category: piece.category,
        shopCategory: piece.shopCategory,
        fitSlot: piece.fitSlot,
        equipSlot: piece.equipSlot,
        attachmentPoint: piece.attachmentPoint,
        renderLayer: piece.renderLayer,
        unlockPrice: priceByPiece[pieceId][levelIndex],
        icon,
        supportedPets: Object.keys(styles),
        supportedLevels: [1, 2, 3, 4, 5],
        conflictsWithSlots: [],
        assetPattern: `${root}/${piece.iconState}.png?v=${assetVersion}`,
        outfitSet,
        outfitPiece: pieceId,
      });
    }
  }
}

catalog.version = 9;
catalog.items = items;
await writeFile(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`Catalog v${catalog.version}: ${items.length} new wardrobe items`);

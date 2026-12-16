// Makes WebP copies of the virtual-pet pictures the game loads at run time, so the deployed
// site can leave out the large PNG masters (about 1 GB) that only the authoring scripts need.
//   * new-wardrobe/<pet>/level-<n>/looks/<state>.png  (the dressed-up pet, also read by /api/pet-look)
//   * <pet>/runtime/level-<n>/pet.png                 (the pet's portrait in the adoption list)
// The PNGs are left in place. It also points catalog.json's petAsset entries at the WebP copies, so
// it is the one step to run after any build-pet-* script: npm run build-pet-web-assets
import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.join(process.cwd(), "public/assets/virtual-pet");
// The states lib/virtualPetCatalog.ts asks for: renderedPetLookAsset, wornPetAsset, completeLookAsset.
const LOOKS = ["base", "top", "bottom", "top-bottom", "top-bottom-shoes-hat-glasses-bag"];
const CATALOG = path.join(ROOT, "catalog.json");
const catalogText = await readFile(CATALOG, "utf8");
const catalog = JSON.parse(catalogText);

const sources = [];
for (const pet of catalog.pets) {
  for (const level of pet.levels) {
    for (const look of LOOKS) sources.push(path.join(ROOT, "new-wardrobe", pet.id, `level-${level.level}`, "looks", `${look}.png`));
    sources.push(path.join(process.cwd(), "public", level.petAsset.replace(/\.webp$/, ".png")));
  }
}

let before = 0;
let after = 0;
let made = 0;
for (const source of sources) {
  const target = source.replace(/\.png$/, ".webp");
  const [src, dst] = await Promise.all([stat(source), stat(target).catch(() => null)]);
  before += src.size;
  if (!dst || dst.mtimeMs < src.mtimeMs) {
    await sharp(source).webp({ quality: 90, alphaQuality: 100, effort: 5 }).toFile(target);
    made += 1;
  }
  after += (await stat(target)).size;
}
let repointed = 0;
for (const pet of catalog.pets) {
  for (const level of pet.levels) {
    if (level.petAsset.endsWith(".png")) {
      level.petAsset = level.petAsset.replace(/\.png$/, ".webp");
      repointed += 1;
    }
  }
}
if (repointed) {
  const indent = catalogText.match(/\n( +)"/)?.[1] ?? "  ";
  await writeFile(CATALOG, JSON.stringify(catalog, null, indent) + (catalogText.endsWith("\n") ? "\n" : ""));
  console.log(`catalog.json: ${repointed} petAsset entries now point at .webp`);
}
console.log(`${sources.length} pictures (${made} converted): ${(before / 1e6).toFixed(1)} MB PNG → ${(after / 1e6).toFixed(1)} MB WebP`);

import { access } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const pets = ["peach-star-pig", "skyflare-dragon", "moonwhisker-cat"];
const states = [
  "top",
  "bottom",
  "top-bottom",
  "top-bottom-shoes",
  "top-bottom-shoes-hat",
  "top-bottom-shoes-hat-glasses",
  "top-bottom-shoes-hat-glasses-bag",
];

function processAsset(input, output) {
  return new Promise((resolve, reject) => {
    const child = spawn("node", ["scripts/process_new_wardrobe_asset.mjs", input, output], {
      cwd: root,
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`Asset processing exited with ${code}`)));
  });
}

let processed = 0;
for (const petId of pets) {
  for (let level = 1; level <= 5; level += 1) {
    for (const state of states) {
      const input = path.join(root, `public/assets/virtual-pet/new-wardrobe/${petId}/level-${level}/source/${state}-chroma.png`);
      const output = path.join(root, `public/assets/virtual-pet/new-wardrobe/${petId}/level-${level}/looks/${state}.png`);
      await access(input);
      await processAsset(input, output);
      processed += 1;
    }
  }
}

console.log(`Reprocessed ${processed} wardrobe looks with stronger opacity and color.`);

import { spawn } from "node:child_process";
import { mkdir, rename, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const [inputArg, outputArg] = process.argv.slice(2);
if (!inputArg || !outputArg) {
  console.error("Usage: node scripts/process_new_wardrobe_asset.mjs <input.png> <output.png>");
  process.exit(1);
}

const input = path.resolve(inputArg);
const output = path.resolve(outputArg);
const matte = `${output}.matte.png`;
const normalized = `${output}.normalized.png`;
const helper = "/Users/panthacha/.codex/skills/.system/imagegen/scripts/remove_chroma_key.py";

await mkdir(path.dirname(output), { recursive: true });

const sourceImage = sharp(input).ensureAlpha();
const { data: sourcePixels } = await sourceImage.clone().raw().toBuffer({ resolveWithObject: true });
let transparentPixels = 0;
for (let index = 3; index < sourcePixels.length; index += 4) {
  if (sourcePixels[index] < 8) transparentPixels += 1;
}
const sourceHasTransparentBackground = transparentPixels / (sourcePixels.length / 4) > 0.08;

let preparedInput = input;
if (!sourceHasTransparentBackground) {
  await new Promise((resolve, reject) => {
    const child = spawn("python3", [
      helper,
      "--input", input,
      "--out", matte,
      "--auto-key", "border",
      "--soft-matte",
      "--transparent-threshold", "12",
      "--opaque-threshold", "220",
      "--despill",
      "--edge-contract", "1",
    ], { stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`Background removal exited with ${code}`)));
  });
  preparedInput = matte;
}

const { data, info } = await sharp(preparedInput)
  .ensureAlpha()
  .modulate({ brightness: 0.99, saturation: 1.14 })
  .linear(1.035, -3)
  .resize({ width: 1024, height: 1536, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .raw()
  .toBuffer({ resolveWithObject: true });

for (let index = 3; index < data.length; index += 4) {
  const alpha = data[index];
  data[index] = alpha <= 8 ? 0 : Math.min(255, Math.round((alpha - 8) * 1.12));
}

await sharp(data, { raw: info }).png().toFile(normalized);

await rename(normalized, output);
if (!sourceHasTransparentBackground) await unlink(matte);
console.log(`Prepared ${output} · ${sourceHasTransparentBackground ? "preserved native alpha" : "removed chroma key"} · color strengthened`);

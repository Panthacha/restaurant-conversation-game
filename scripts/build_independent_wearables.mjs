import { mkdir } from "node:fs/promises";
import sharp from "sharp";

// Landmarks in the 160 x 240 preview of each registered 1024 x 1536 look:
// face centre, pupil line, ankle/cuff line, shirt neckline and shoulder span.
const forms = {
  "peach-star-pig": [[84,102,190,132,38],[81,81,188,111,42],[79,76,181,106,45],[79,76,181,106,45],[81,75,191,106,45]],
  "skyflare-dragon": [[84,89,188,115,39],[81,79,188,107,44],[80,76,185,101,47],[80,76,183,101,47],[81,75,180,101,48]],
  "moonwhisker-cat": [[84,101,191,129,38],[81,89,190,119,41],[79,85,185,114,43],[80,85,185,114,43],[81,85,189,114,45]],
};
const source = "public/assets/virtual-pet/new-wardrobe";
const output = "public/assets/virtual-pet/wearables";
await mkdir(output, { recursive: true });
const px = n => Math.round(n * 6.4);
const atlas = "art/generated/shop/worn-crossbody-bags.png";
const {width, height} = await sharp(atlas).metadata();
const clamp = n => Math.max(0, Math.min(1, n));

for (const [row, [pet, levels]] of Object.entries(forms).entries()) {
  for (const [i, [cx, eye, ankle, shoulder, span]] of levels.entries()) {
    const id = `${pet}-l${i+1}`;
    const looks = `${source}/${pet}/level-${i+1}/looks`;
    for (const [piece, state] of Object.entries({
      hat: "top-bottom-shoes-hat", glasses: "top-bottom-shoes-hat-glasses", shoes: "top-bottom-shoes",
    })) {
      // Use the worn render at its original coordinates. The visible patch retains the
      // real contact edge, including fur crossing the brim and feet entering the shoe.
      const {data, info} = await sharp(`${looks}/${state}.png`).ensureAlpha().raw().toBuffer({resolveWithObject:true});
      for (let y=0; y<info.height; y++) {
        const v=y/6.4;
        for (let x=0; x<info.width; x++) {
          const u=Math.abs(x/6.4-cx);
          let mask;
          if (piece === "hat") {
            mask=clamp((eye-9-v)/4);
          } else if (piece === "glasses") {
            mask=clamp((13-Math.abs(v-eye))/2)*clamp((37-u)/3);
          } else {
            mask=clamp((v-ankle+1)/2)*clamp((39-u)/3);
            // Legendary skirts overlap the outer edges of the boot cuffs.
            // Follow each cuff separately so the hem never travels with the shoes.
            if (i === 4) {
              const [leftFoot, rightFoot, cuff, radius] = [
                [63,102,187,13.5], [64,105,181,13.5], [67,98,193,11.2],
              ][row];
              const distance=Math.min(Math.abs(x/6.4-leftFoot), Math.abs(x/6.4-rightFoot));
              mask=clamp((v-cuff+1)/1.2)*clamp((radius-distance)/1.1);
            }
          }
          data[(y*info.width+x)*4+3]*=mask;
        }
      }
      await sharp(data,{raw:info}).webp({quality:95}).toFile(`${output}/${id}-${piece}.webp`);
    }
    const left=Math.round(width*i/5), top=Math.round(height*row/3);
    const cell=await sharp(atlas).extract({left,top,width:Math.round(width*(i+1)/5)-left,height:Math.round(height*(row+1)/3)-top}).png().toBuffer();
    await sharp(cell).trim({background:"#00000000",threshold:12})
      .resize(250,250,{fit:"contain",background:"#ffffff"}).flatten({background:"#ffffff"})
      .extend({top:12,bottom:12,left:12,right:12,background:"#ffffff"}).webp({quality:94})
      .toFile(`public/assets/virtual-pet/item-icons/${id}-bag.webp`);
    const sprite=await sharp(cell).trim({background:"#00000000",threshold:12})
      .resize(px(span),px(span*1.12),{fit:"fill"}).png().toBuffer();
    await sharp({create:{width:1024,height:1536,channels:4,background:"#00000000"}})
      .composite([{input:sprite,left:px(cx-span*.38),top:px(shoulder)}])
      .webp({quality:95}).toFile(`${output}/${id}-bag.webp`);
  }
}

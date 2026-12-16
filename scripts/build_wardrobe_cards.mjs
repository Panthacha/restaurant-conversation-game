import sharp from "sharp";
import { mkdir, readFile } from "node:fs/promises";

const root = "public/assets/virtual-pet";
const catalog = JSON.parse(await readFile(root + "/catalog.json", "utf8"));
const output = root + "/catalog-cards-v2";
const columns = ["top", "bottom", "shoes", "hat", "glasses", "bag"];

function gutters(projection, count) {
  const step = projection.length / count;
  const cuts = [0];
  for (let i = 1; i < count; i++) {
    const centre = i * step;
    let best = Math.round(centre);
    const cost = index => projection[index] + Math.abs(index-centre)*0.18;
    for (let x=Math.round(centre-step*.2);x<=Math.round(centre+step*.2);x++) {
      if (cost(x)<cost(best)) best=x;
    }
    cuts.push(best);
  }
  return [...cuts,projection.length];
}

await mkdir(output,{recursive:true});
for (const pet of catalog.pets) {
  const atlas = `art/generated/shop/catalog-cards-v2/${pet.id}.png`;
  const {data,info} = await sharp(atlas).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const xScores = new Uint32Array(info.width);
  const yScores = new Uint32Array(info.height);
  for (let y=0;y<info.height;y++) for (let x=0;x<info.width;x++) {
    if (data[(y*info.width+x)*4+3]>45) { xScores[x]++; yScores[y]++; }
  }
  const x = gutters(xScores,6);
  const y = gutters(yScores,5);
  for(let row=0;row<5;row++){
    const set = `${pet.id}-l${row+1}`;
    const cards = new Map();
    for(const [col,piece] of columns.entries()){
      const cell = await sharp(atlas)
        .extract({left:x[col],top:y[row],width:x[col+1]-x[col],height:y[row+1]-y[row]})
        .png().toBuffer();
      const content = await sharp(cell).trim({background:"#00000000",threshold:14}).png().toBuffer();
      const {width,height}=await sharp(content).metadata();
      if(width<35 || height<18) throw new Error(`Empty product cell ${set}-${piece}`);
      const card = await sharp(content).resize(260,260,{fit:"contain",background:"#00000000"})
        .extend({top:14,bottom:14,left:14,right:14,background:"#00000000"})
        .webp({quality:94}).toBuffer();
      await sharp(card).toFile(`${output}/${set}-${piece}.webp`);
      cards.set(piece, content);
    }
    const top = await sharp(cards.get("top")).resize(245,240,{fit:"contain",background:"#00000000"}).png().toBuffer();
    const bottom = await sharp(cards.get("bottom")).resize(224,205,{fit:"contain",background:"#00000000"}).png().toBuffer();
    await sharp({create:{width:520,height:300,channels:4,background:"#00000000"}})
      .composite([{input:top,left:20,top:30},{input:bottom,left:275,top:48}])
      .webp({quality:95}).toFile(`${output}/${set}-top-bottom.webp`);
  }
  console.log(pet.id, "30 single + 5 pair images");
}

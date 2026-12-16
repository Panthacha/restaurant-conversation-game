import sharp from "sharp";
import { mkdir, readFile } from "node:fs/promises";

const root = "public/assets/virtual-pet";
const catalog = JSON.parse(await readFile(root + "/catalog.json"));
// Measured in the same 160 × 240 coordinate space across the registered pet renders.
// centre, pupil line, collar, waist, floor, shoulder span, distance between feet.
const silhouettes = {
  "peach-star-pig": [[84,102,132,168,210,64,29],[81,82,112,161,214,73,34],[79,76,105,161,216,79,39],[79,76,105,161,216,79,39],[81,75,105,161,216,79,39]],
  "skyflare-dragon": [[84,89,114,165,214,61,34],[81,79,105,162,214,66,39],[80,76,101,162,215,70,40],[80,76,101,162,215,70,40],[81,75,101,162,215,73,41]],
  "moonwhisker-cat": [[84,101,129,169,215,62,29],[81,89,119,166,216,67,32],[79,85,114,164,216,71,33],[80,85,114,164,217,72,33],[81,85,114,164,217,74,35]],
};
const scale = 4;
const px = v => Math.round(v * scale);
// Soles and toes measured from the opaque silhouette four pixels above the floor.
// Left and right are independent; the face centre isn't the centre of the stance.
const feet = {
  "peach-star-pig": [[60,77,89,105,209],[52,74,85,107,212],[47,69,86,109,215],[47,71,85,108,215],[50,70,89,109,214]],
  "skyflare-dragon": [[55,76,89,110,212],[50,72,87,109,212],[45,70,86,111,214],[44,68,87,111,213],[48,73,87,112,215]],
  "moonwhisker-cat": [[57,79,87,109,213],[53,74,85,106,215],[50,71,83,104,214],[52,74,84,106,216],[53,74,83,105,215]],
};
async function splitPair(src) {
  const {data,info} = await sharp(src).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let split = Math.round(info.width/2), lowest = Infinity;
  for(let x=Math.floor(info.width*.43);x<info.width*.57;x++){
    let opacity=0;
    for(let y=0;y<info.height;y++) opacity+=data[(y*info.width+x)*4+3]/255;
    const cost=opacity+Math.abs(x-info.width/2)*.3;
    if(cost<lowest){split=x;lowest=cost;}
  }
  return Promise.all([[0,split],[split,info.width-split]].map(async ([left,width])=>{
    const part=await sharp(src).extract({left,top:0,width,height:info.height}).png().toBuffer();
    return sharp(part).trim({background:"#00000000",threshold:10}).png().toBuffer({resolveWithObject:true});
  }));
}

async function fittedFeet(pair, landmarks) {
  const floor=landmarks[4];
  return Promise.all(pair.map(async (shoe,i)=>{
    const [left,right]=landmarks.slice(i*2,i*2+2);
    const w=right-left+6;
    const h=Math.min(33, Math.max(13,w*shoe.info.height/shoe.info.width));
    return {input:await sharp(shoe.data).resize(px(w),px(h),{fit:"fill"}).png().toBuffer(),
      left:px((left+right-w)/2),top:px(floor+2-h)};
  }));
}

// Measure the actual iris centres on this pet's artwork, accounting for asymmetry.
async function pupilCentres(base,cx,eye) {
  const rgba=await sharp(base).resize(160,240).ensureAlpha().raw().toBuffer();
  return [-1,1].map(sign=>{
    let sumX=0,sumY=0,n=0;
    for(let y=eye-8;y<=eye+8;y++) for(let d=7;d<=27;d++){
      const x=cx+sign*d, k=(y*160+x)*4;
      if(rgba[k+3]>200 && rgba[k+2]>rgba[k]+40 && rgba[k+1]>rgba[k]+15){
        sumX+=x;sumY+=y;n++;
      }
    }
    return n>5 ? [sumX/n,sumY/n] : [cx+sign*16,eye];
  });
}
const readySprites = {
  top: "art/generated/shop/fitted-tops.png",
  glasses: "art/generated/shop/fitted-glasses.png",
};

async function cutout(item) {
  if (readySprites[item.outfitPiece]) {
    const atlas = readySprites[item.outfitPiece];
    const cardDir = root + "/fitted-" + item.outfitPiece + "-cards";
    await mkdir(cardDir, {recursive:true});
    const {width:atlasWidth,height:atlasHeight} = await sharp(atlas).metadata();
    const row = catalog.pets.findIndex(pet => item.outfitSet.startsWith(pet.id + "-l"));
    const column = Number(item.outfitSet.split("-l").pop()) - 1;
    const left = Math.round(column * atlasWidth / 5), top = Math.round(row * atlasHeight / 3);
    const cell = await sharp(atlas).extract({
      left, top, width: Math.round((column+1)*atlasWidth/5)-left,
      height: Math.round((row+1)*atlasHeight/3)-top,
    }).png().toBuffer();
    const garment = await sharp(cell).trim({background:"#00000000",threshold:12}).png().toBuffer();
    await sharp(garment).resize(250,250,{fit:"contain",background:"white"}).flatten({background:"white"})
      .extend({top:12,bottom:12,left:12,right:12,background:"white"}).webp({quality:94})
      .toFile(cardDir+"/"+item.id+".webp");
    return garment;
  }
  if (item.outfitPiece === "bag") {
    return sharp(root + "/wearables/" + item.id + ".webp").trim({background:"#00000000"}).png().toBuffer();
  }
  const original = root + "/item-icons/" + item.id + ".webp";
  const {data,info} = await sharp(original).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const n = info.width * info.height;
  const queue = new Int32Array(n);
  let used = 0;
  function visit(p) {
    const k = p*4;
    if (data[k+3] && Math.min(data[k],data[k+1],data[k+2]) >= 245) {
      data[k+3] = 0;
      queue[used++] = p;
    }
  }
  for(let p=0;p<n;p++) {
    if(item.outfitPiece==="glasses" || p<info.width || p>=n-info.width || p%info.width===0 || p%info.width===info.width-1) visit(p);
  }
  for(let i=0;i<used;i++){
    const p=queue[i], x=p%info.width;
    if(x) visit(p-1);
    if(x+1<info.width) visit(p+1);
    if(p>=info.width) visit(p-info.width);
    if(p+info.width<n) visit(p+info.width);
  }
  let isolated = await sharp(data,{raw:info}).png().toBuffer();
  if (item.outfitPiece==="hat" && item.outfitSet.startsWith("skyflare-dragon-")) {
    // Trace the garment boundary on the original shop artwork (180 × 180).
    // Horns, forelocks and cheek fins belong to the donor, never the garment.
    const contours=[
      "M15 150 Q15 125 27 101 Q43 74 80 67 Q81 60 91 60 Q102 60 104 68 Q140 76 154 108 Q170 134 168 152 L159 158 L18 158Z",
      "M33 140 Q27 128 36 102 Q35 88 49 76 Q62 66 79 72 Q87 68 99 71 Q112 66 130 78 Q149 83 149 102 L148 134 L140 146 L121 127 Q92 94 58 122 L40 146Z",
      "M39 136 Q33 112 42 97 Q52 82 84 81 Q111 78 131 86 Q144 94 143 112 L140 140 L128 136 Q115 109 87 111 Q63 110 48 133Z",
      "M35 139 Q30 120 36 98 Q36 82 50 74 Q68 68 81 73 Q91 68 103 73 Q118 67 134 79 Q147 89 148 106 L146 138 L137 149 Q125 118 94 114 Q61 109 42 147Z",
      "M43 124 L40 91 L42 75 Q35 70 40 60 Q47 53 54 64 L59 75 L81 50 Q77 40 84 34 Q96 27 102 38 Q107 47 97 54 L118 71 L126 64 Q128 54 136 57 Q146 61 141 70 L136 77 L135 119 L140 133 Q91 105 41 136Z",
    ];
    const index=Number(item.outfitSet.slice(-1))-1;
    const mask=Buffer.from(`<svg width="${info.width}" height="${info.height}" viewBox="0 0 180 180"><path fill="white" d="${contours[index]}"/></svg>`);
    isolated=await sharp(isolated).composite([{input:mask,blend:"dest-in"}]).png().toBuffer();
  }
  return sharp(isolated).trim({background:"#00000000",threshold:12}).png().toBuffer();
}

const sources = new Map();
for (const item of catalog.items) sources.set(item.id,await cutout(item));
const pairs = new Map();
for(const item of catalog.items.filter(item=>item.outfitPiece==="shoes")) pairs.set(item.id,await splitPair(sources.get(item.id)));
await mkdir(root+"/shared-hats",{recursive:true});
for(const item of catalog.items.filter(i=>i.outfitPiece==="hat" && i.outfitSet.startsWith("skyflare-dragon-"))) {
  await sharp(sources.get(item.id)).resize(250,250,{fit:"contain",background:"white"}).flatten({background:"white"})
    .extend({top:12,bottom:12,left:12,right:12,background:"white"}).webp({quality:94}).toFile(root+"/shared-hats/"+item.id+".webp");
}
for (const [pet,forms] of Object.entries(silhouettes)) {
  for(const [index,[cx,eye,neck,waist,floor,shoulders]] of forms.entries()) {
    const level=index+1;
    const dir=`${root}/cross-fit/${pet}/l${level}`;
    await mkdir(dir,{recursive:true});
    const base=root+"/new-wardrobe/"+pet+"/level-"+level+"/looks/base.png";
    const [le,re]=await pupilCentres(base,cx,eye);
    const faceX=(le[0]+re[0])/2, faceY=(le[1]+re[1])/2;
    const lensWidth=(re[0]-le[0])*1.95;
    for(const item of catalog.items) {
      if(item.outfitSet===`${pet}-l${level}`) continue;
      const canvas=sharp({create:{width:px(160),height:px(240),channels:4,background:"#00000000"}});
      const destination=dir+"/"+item.id+".webp";
      if (item.outfitPiece === "shoes") {
        const shoes=await fittedFeet(pairs.get(item.id),feet[pet][index]);
        await canvas.composite(shoes).webp({quality:92}).toFile(destination);
        continue;
      }
      const src=sources.get(item.id);
      const {width:sw,height:sh}=await sharp(src).metadata();
      const hatWidth=(re[0]-le[0])*(pet==="skyflare-dragon"?1.63:1.95);
      const hatHeight=Math.min(49,hatWidth*sh/sw);
      // Frames are centre-X, top, width, height. Anchor headwear on its brim
      // and shoes on the floor, independently of each source item's aspect ratio.
      const frames={
        hat:[faceX,faceY-(re[0]-le[0])*.46-hatHeight,hatWidth,hatHeight],
        glasses:[faceX,faceY-lensWidth*.20,lensWidth,lensWidth*.40],
        bag:[cx+shoulders*.04,neck-1,shoulders*.65,(waist-neck)*1.02],
        top:[cx,neck-4,shoulders*1.13,waist-neck+10],
        bottom:[cx,waist-6,shoulders*.83,Math.min(floor-waist-5,shoulders*.83*sh/sw)],
      };
      const [x,y,w,h]=frames[item.outfitPiece];
      const input=await sharp(src).resize(px(w),px(h),{fit:"fill"}).png().toBuffer();
      await canvas.composite([{input,left:px(x-w/2),top:Math.max(0,px(y))}]).webp({quality:92}).toFile(destination);
    }
    console.log(pet,level);
  }
}

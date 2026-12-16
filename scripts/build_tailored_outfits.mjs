import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const root = "public/assets/virtual-pet";
const out = root + "/tailored-outfits";
await mkdir(out,{recursive:true});
for (const pet of ["peach-star-pig","skyflare-dragon","moonwhisker-cat"]) {
  const sheet = "art/generated/shop/tailored/"+pet+".png";
  const {data,info} = await sharp(sheet).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const occupancy = new Uint32Array(info.width);
  for(let y=0;y<info.height;y++) for(let x=0;x<info.width;x++) {
    if(data[(y*info.width+x)*4+3]>50) occupancy[x]++;
  }
  const cuts=[0];
  for(let i=1;i<5;i++) {
    const centre=Math.round(info.width*i/5);
    let best=centre;
    for(let x=centre-Math.floor(info.width/24);x<=centre+Math.floor(info.width/24);x++) {
      if(occupancy[x]+Math.abs(x-centre)*0.01<occupancy[best]+Math.abs(best-centre)*0.01) best=x;
    }
    cuts.push(best);
  }
  cuts.push(info.width);
  for(let i=0;i<5;i++) {
    const level=i+1;
    const cell=await sharp(sheet).extract({left:cuts[i],top:0,width:cuts[i+1]-cuts[i],height:info.height}).png().toBuffer();
    const body=await sharp(cell).trim({threshold:10,background:"#00000000"}).png().toBuffer();
    const original=await sharp(`${root}/new-wardrobe/${pet}/level-${level}/looks/top-bottom-shoes-hat-glasses-bag.png`)
      .trim({threshold:10,background:"#00000000"}).png().toBuffer({resolveWithObject:true});
    const sprite=await sharp(body).resize({width:970,height:original.info.height,fit:"inside"}).png().toBuffer({resolveWithObject:true});
    const feet=-original.info.trimOffsetTop+original.info.height;
    await sharp({create:{width:1024,height:1536,channels:4,background:"#00000000"}})
      .composite([{input:sprite.data,left:Math.round((1024-sprite.info.width)/2),top:Math.max(0,feet-sprite.info.height)}])
      .webp({quality:95}).toFile(out+"/"+pet+"-l"+level+".webp");
  }
}

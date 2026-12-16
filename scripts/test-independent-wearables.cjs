const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const sharp = require('sharp');
const assert = require('node:assert/strict');
const path = require('node:path');
const catalog = require('../public/assets/virtual-pet/catalog.json');
const fullOutfit = process.argv.includes('--full-outfit');
const crossFit = process.argv.includes('--cross-fit');
const foreignSingles = process.argv.includes('--foreign-singles');
const everyCard = process.argv.includes('--every-card');
const qa = path.resolve('public/assets/virtual-pet/qa');
const rows = ['top','bottom','hat','glasses','shoes','bag'];

async function sheet(cells, width, height, name, background = '#fff') {
  await sharp({create:{width,height,channels:3,background}}).composite(cells).png().toFile(path.join(qa,name));
}

async function screenshot(stage, width, height, left, top) {
  const shot = await stage.screenshot({animations:'disabled'});
  return {input:await sharp(shot).resize(width,height,{fit:'contain',background:'#fff'}).png().toBuffer(),left,top};
}

async function checkFullOutfit(stage, button, items, level, species, overview, sequence) {
  const ordered = ['top','bottom','shoes','hat','glasses','bag'].map(piece => items.find(i => i.outfitPiece === piece));
  for (const item of ordered) await button(item).click();
  const remaining = new Set(ordered);
  const removal = [ordered[0], ordered[1], ordered[3], ordered[4], ordered[2], ordered[5]];
  for (let step = 0; step <= removal.length; step++) {
    if (step) {
      const item = removal[step-1];
      await button(item).click();
      remaining.delete(item);
    }
    for (const item of ordered) assert.equal(await button(item).getAttribute('aria-pressed'), String(remaining.has(item)));
    const images = await stage.locator('img').evaluateAll(async imgs => {
      await Promise.all(imgs.map(img => img.decode()));
      const bounds = imgs[0].getBoundingClientRect();
      return imgs.map(img => {
        const rect = img.getBoundingClientRect();
        return {src: img.getAttribute('src'), id: img.dataset.itemId, aligned:
          ['left','top','width','height'].every(k => Math.abs(rect[k]-bounds[k]) < 0.1)};
      });
    });
    const body = step === 0 ? 'top-bottom-shoes-hat-glasses-bag' : ['top','bottom'].filter((_,i) => remaining.has(ordered[i])).join('-') || 'base';
    assert.ok(images[0].src.includes('/looks/' + body + '.png'));
    const accessories = step === 0 ? [] : [...remaining].filter(i => !['top','bottom'].includes(i.outfitPiece));
    assert.deepEqual(images.slice(1).map(img => img.id).sort(), accessories.map(i=>i.id).sort());
    assert.ok(images.every(img => img.aligned));
    sequence.push(await screenshot(stage,180,196,step*180,(level-1)*196));
    if (!step) overview.push(await screenshot(stage,220,240,(level-1)*220,species*240));
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const pictures = [];
    for (const [species, pet] of catalog.pets.entries()) {
      const sequence = [];
      for (let level = 1; level <= 5; level++) {
        const items = crossFit || foreignSingles || everyCard ? catalog.items : catalog.items.filter(i => i.outfitSet === pet.id + '-l' + level);
        const page = await browser.newPage({ viewport: { width: 1360, height: 1000 }, reducedMotion: 'reduce' });
        await page.addInitScript(({ pet, level, items }) => {
          localStorage.setItem('restaurant-game-virtual-pet-v2', JSON.stringify({ version: 4, state: {
            selectedPetId: pet.id, ownedPetIds: [pet.id], inventoryItemIds: items.map(i => i.id),
            equippedByPet: {}, pets: { [pet.id]: { customName: pet.nameTh, level, xp: 0, hunger: 80, happiness: 80, energy: 80 } }
          } }));
        }, { pet, level, items });
        await page.goto((process.env.TEST_ORIGIN || 'http://localhost:3000') + '/pet');
        const stage = page.locator('[data-pet-stage]');
        const button = (item) => page.locator('article[data-item-id="' + item.id + '"] button');
        if (everyCard || foreignSingles) {
          const singles = everyCard ? items : rows.map((piece,column) => {
            const donor = catalog.pets[(species + 1 + column % 2) % 3];
            const donorLevel = (level - 1 + 1 + column % 4) % 5 + 1;
            return items.find(item => item.id === donor.id + '-l' + donorLevel + '-' + piece);
          });
          const cells = [];
          await stage.waitFor();
          for (const [index,item] of singles.entries()) {
            const toggle=button(item);
            if (everyCard) await toggle.dispatchEvent('click'); else await toggle.click();
            assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
            const native = item.outfitSet === pet.id+'-l'+level;
            const baked = native && ['top','bottom'].includes(item.outfitPiece);
            const result = await stage.locator('img').evaluateAll(async imgs=>{
              await Promise.all(imgs.map(img=>img.decode()));
              const canvas=document.createElement('canvas');
              canvas.width=112; canvas.height=168;
              const ctx=canvas.getContext('2d');
              for(const img of imgs) ctx.drawImage(img,0,0,112,168);
              return {image:canvas.toDataURL(),paths:imgs.map(img=>new URL(img.src).pathname)};
            });
            const base='/assets/virtual-pet/new-wardrobe/'+pet.id+'/level-'+level+'/looks/';
            assert.equal(result.paths[0],base+(baked?item.outfitPiece:'base')+'.png');
            assert.equal(result.paths.length,baked?1:2);
            if(!baked) assert.equal(result.paths[1],native?'/assets/virtual-pet/wearables/'+item.id+'.webp':
              '/assets/virtual-pet/cross-fit/'+pet.id+'/l'+level+'/'+item.id+'.webp');
            if (everyCard) cells.push({input:Buffer.from(result.image.split(',')[1],'base64'),left:Math.floor(index/6)*112,top:rows.indexOf(item.outfitPiece)*168});
            else sequence.push(await screenshot(stage,180,196,index*180,(level-1)*196));
            if (everyCard) await toggle.dispatchEvent('click'); else await toggle.click();
            assert.equal(await toggle.getAttribute('aria-pressed'),'false');
            assert.equal(await stage.locator('img').count(),1);
            assert.ok((await stage.locator('img').getAttribute('src')).includes('/looks/base.png'));
          }
          if (everyCard) await sheet(cells,1680,1008,pet.id+'-l'+level+'-all-cards.png','#fff3e9');
        } else if (crossFit) {
          await page.locator('article[data-item-id]').first().waitFor();
          assert.equal(await page.locator('article[data-item-id]').count(), 90);
          const slots = ['top','bottom','shoes','bag','hat','glasses'];
          const worn = [];
          for(const [i,slot] of slots.entries()){
            const donor = catalog.pets[(species + 1 + (i%2)) % 3];
            const donorLevel = level===1 && slot==='top' ? 5 : pet.id==='skyflare-dragon' && level===1 && slot==='hat' ? 4 : (level+i)%5+1;
            const item = items.find(it=>it.id===donor.id+'-l'+donorLevel+'-'+slot);
            await button(item).click();
            worn.push(item);
            if (worn.length === slots.length) break;
            const layer=stage.locator('img[data-item-id="'+item.id+'"]');
            await layer.evaluate(img=>img.decode());
            assert.equal((await layer.getAttribute('src')).split('?')[0], '/assets/virtual-pet/cross-fit/'+pet.id+'/l'+level+'/'+item.id+'.webp');
          }
          const full = stage.locator('img').first();
          await full.evaluate(img => img.decode());
          assert.equal(await full.getAttribute('src'), '/assets/virtual-pet/tailored-outfits/'+pet.id+'-l'+level+'.webp');
          assert.equal(await stage.locator('img').count(), 1);
          pictures.push(await screenshot(stage,240,260,(level-1)*240,species*260));
          for(const item of [...worn].reverse()) {
            await button(item).click();
            worn.pop();
            assert.deepEqual((await stage.locator('img[data-item-id]').evaluateAll(imgs=>imgs.map(i=>i.dataset.itemId))).sort(),worn.map(i=>i.id).sort());
          }
        } else if (fullOutfit) {
          await checkFullOutfit(stage, button, items, level, species, pictures, sequence);
        } else {
          const accessories = items.filter(i => ['hat','glasses','shoes','bag'].includes(i.outfitPiece));
          for (const [column,item] of accessories.entries()) {
            await button(item).click();
            const sprite = stage.locator('img[data-item-id="' + item.id + '"]');
            await sprite.evaluate(img => img.decode());
            assert.equal(await sprite.getAttribute('src'), '/assets/virtual-pet/wearables/' + item.id + '.webp?v=fitted-2');
            assert.equal(await stage.locator('img[data-item-id]').count(), 1);
            assert.match(await stage.locator('img').first().getAttribute('src'), /looks\/base\.png/);
            pictures.push(await screenshot(stage,100,112,((level-1)*4+column)*100,species*112));
            await button(item).click();
            assert.equal(await stage.locator('img[data-item-id]').count(), 0);
          }
          for (const item of accessories) await button(item).click();
          const top = items.find(i => i.outfitPiece === 'top');
          await button(top).click();
          await button(top).click();
          assert.equal(await stage.locator('img[data-item-id]').count(), 4);
        }
        console.log(pet.id, level, 'OK');
        await page.close();
      }
      if (foreignSingles) await sheet(sequence,1080,980,pet.id+'-foreign-singles.png');
      if (fullOutfit) await sheet(sequence,1260,980,pet.id+'-unequip.png');
    }
    if (foreignSingles || everyCard) return;
    if (crossFit) return await sheet(pictures,1200,780,'cross-fit-live.png');
    if (fullOutfit) return await sheet(pictures,1100,720,'all-full-outfits.png');
    await sharp({create:{width:2000,height:336,channels:3,background:'#fff'}}).composite(pictures).png()
      .toFile(path.resolve(process.env.QA_IMAGE || 'public/assets/virtual-pet/qa/independent-accessories.png'));
  } finally { await browser.close(); }
}
main().catch(err => { console.error(err);process.exitCode=1; });

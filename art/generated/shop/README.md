# shop art v1 — pet & accessories

Generated with Codex's built-in image tool (`image_gen.imagegen`), matching the mockup in the "Shop and Pet Mockup" design artifact (`Main.dc.html` pet/coins bar + `Shop.dc.html` shop screen). Style reference: `pet-porky.png` (the first generated image; every later prompt attached it with `-i` so the set stays one family). Flat 2D cel-shaded mascot/icon style, thick dark-brown outline, transparent background, 512×512 PNG.

Review set; not wired into the game yet (no Shop screen exists in `app/` or `data/` — the mockup is UI only). Each accessory is a standalone item icon sized to sit on top of the pet, not pre-composited, so the real implementation can layer it the same way `assembly.json` layers plate ingredients.

## Files

| File | Matches mockup item | Notes |
| --- | --- | --- |
| `pet-porky.png` | Porky (ลูกไก่ / chick) — default pet, owned free | |
| `pet-mochi.png` | Mochi (แมว / cat) — 200 coins | |
| `pet-dumpling.png` | Dumpling (หมา / dog) — 250 coins | |
| `acc-bandana.png` | ผ้าพันคอส้ม (bandana) — owned free, default equipped | |
| `acc-chef-hat.png` | หมวกเชฟ (chef hat) — 40 coins | drawn as a classic white toque, matching `public/assets/avatars` chef art, not the mockup's placeholder dark cap shape |
| `acc-bow-tie.png` | โบว์ไท (bow tie) — 50 coins | |
| `acc-apron.png` | ผ้ากันเปื้อนลายดาว (starred apron) — 80 coins | |
| `acc-sunglasses.png` | แว่นกันแดด (sunglasses) — 60 coins | |
| `acc-crown.png` | มงกุฎทอง (gold crown) — 150 coins | |

Exact generation prompts are saved in `prompts.txt`.

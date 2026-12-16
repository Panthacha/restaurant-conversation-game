# Moonwhisker Magic Cat — wardrobe generation prompts

Use the same "built-in image generation tool" used for the evolution stages. Attach
`runtime/level-4/pet.png` (the Adult stage, front-facing) as the reference image for both
prompts below, so proportions match exactly — this is the same stage the pig's garment and
accessory sheets were fitted to (`outfitScale: 1` / level 4 in `manifest.json`).

## 1. Garment sheet (16 items, 4×4 grid)

> Using the attached Moonwhisker Magic Cat (Adult stage) as an exact proportion and pose
> reference, create sixteen hollow, standalone garments in a strict 4×4 grid — empty clothing
> shapes only, no cat, no head, no limbs, no face inside any of them — each cut and fitted to
> drape correctly over this exact cat's neck, chest, and belly, leaving its ears and tail free
> and uncovered. Premium 3D cute cartoon / kawaii mobile-game rendering, consistent front camera
> and lighting, isolated objects on a flat plain background, no text, no shadow, no watermark.
> The sixteen garments, in reading order:
> 1. Sky-blue T-shirt
> 2. Coral-striped long-sleeve top
> 3. White and navy collared shirt
> 4. Lavender hoodie
> 5. Icy-blue winter jacket
> 6. Navy and coral varsity jacket
> 7. Sunny-yellow dress (full outfit, covers chest and belly, tail free through the hem)
> 8. Black and gold luxury coat (full outfit, tail free)
> 9. Coral short skirt-style wrap (covers belly/hips only, tail free)
> 10. Lilac long skirt-style wrap (covers belly/hips only, tail free)
> 11. Denim shorts (fits hips/upper legs, tail free)
> 12. Charcoal trousers (fits hips/legs, tail free)
> 13. Denim overalls (full outfit, tail free through the back)
> 14. Fantasy star tunic (full outfit)
> 15. Red and white sport jersey
> 16. Navy school blazer

## 2. Accessory sheet (13 items, loose grid)

> Using the attached Moonwhisker Magic Cat (Adult stage) as an exact proportion and pose
> reference, create thirteen standalone accessories in a neat evenly-spaced grid — empty
> standalone objects only, no cat included — each sized to fit this exact cat (do NOT include
> any hats, cat ears, or tails — this cat already has its own ears and tail; wings ARE wanted,
> as a fantasy add-on). Premium 3D cute cartoon / kawaii mobile-game rendering, consistent front
> camera and lighting, isolated objects on a flat plain background, no text, no shadow, no
> watermark. The thirteen accessories:
> 1. Sky-blue hair bow (sized to clip onto one of this cat's ears)
> 2. Round gold glasses (sized for this cat's eye spacing)
> 3. Black sunglasses (sized for this cat's eye spacing)
> 4. Red heart-shaped glasses
> 5. Lavender fashion glasses
> 6. Gold star necklace (fits around this cat's neck/chest)
> 7. Navy and coral neck bow (fits around this cat's neck)
> 8. Cream and blue winter scarf (fits around this cat's neck)
> 9. Sky-blue crossbody bag (strap fits across the chest)
> 10. Gold fantasy wings (sized to attach at this cat's shoulder blades)
> 11. Gold star aura (a glow/particle effect sized to surround this cat's whole body)
> 12. Coral and white sneakers (sized for this cat's feet)
> 13. Navy winter boots (sized for this cat's feet)

## After generating

Save the two output images as:
- `sheets/clothing-sheet.png`
- `sheets/accessory-sheet.png`

(inside `public/assets/virtual-pet/moonwhisker-cat/`, alongside the pig's equivalent files for
reference). Bring both files back and I'll slice each grid into the 29 individual overlay/icon
files and wire them into the build pipeline, the same way peach-star-pig's sheets were turned
into its `overlays/` and `items/` folders.

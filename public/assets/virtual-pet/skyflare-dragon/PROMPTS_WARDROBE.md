# Skyflare Dragon — wardrobe generation prompts

Use the same "built-in image generation tool" used for the evolution stages. Attach
`runtime/level-4/pet.png` (the Adult stage, front-facing) as the reference image for both
prompts below, so proportions match exactly — this is the same stage the pig's garment and
accessory sheets were fitted to (`outfitScale: 1` / level 4 in `manifest.json`).

## 1. Garment sheet (16 items, 4×4 grid)

> Using the attached Skyflare Dragon (Adult stage) as an exact proportion and pose reference,
> create sixteen hollow, standalone garments in a strict 4×4 grid — empty clothing shapes only,
> no dragon, no head, no limbs, no face inside any of them — each cut and fitted to drape
> correctly over this exact dragon's neck, chest, belly, and the base of its wings and arms,
> leaving its wings, horns, and tail free and uncovered. Premium 3D cute cartoon / kawaii mobile-game
> rendering, consistent front camera and lighting, isolated objects on a flat plain background,
> no text, no shadow, no watermark. The sixteen garments, in reading order:
> 1. Sky-blue T-shirt
> 2. Coral-striped long-sleeve top
> 3. White and navy collared shirt
> 4. Lavender hoodie
> 5. Icy-blue winter jacket
> 6. Navy and coral varsity jacket
> 7. Sunny-yellow dress (full outfit, covers chest and belly)
> 8. Black and gold luxury coat (full outfit)
> 9. Coral short skirt-style wrap (covers belly/hips only, fits around a dragon tail base)
> 10. Lilac long skirt-style wrap (covers belly/hips only, fits around a dragon tail base)
> 11. Denim shorts (fits hips/upper legs, tail free)
> 12. Charcoal trousers (fits hips/legs, tail free)
> 13. Denim overalls (full outfit, straps over the wing bases)
> 14. Fantasy star tunic (full outfit)
> 15. Red and white sport jersey
> 16. Navy school blazer

## 2. Accessory sheet (11 items, loose grid)

> Using the attached Skyflare Dragon (Adult stage) as an exact proportion and pose reference,
> create eleven standalone accessories in a neat evenly-spaced grid — empty standalone objects
> only, no dragon included — each sized to fit this exact dragon (do NOT include any hats, ears,
> wings, or tails — this dragon already has its own horns, wings and tail). Premium 3D cute
> cartoon / kawaii mobile-game rendering, consistent front camera and lighting, isolated objects
> on a flat plain background, no text, no shadow, no watermark. The eleven accessories:
> 1. Round gold glasses (sized for this dragon's eye spacing)
> 2. Black sunglasses (sized for this dragon's eye spacing)
> 3. Red heart-shaped glasses
> 4. Lavender fashion glasses
> 5. Gold star necklace (fits around this dragon's neck/chest)
> 6. Navy and coral neck bow (fits around this dragon's neck)
> 7. Cream and blue winter scarf (fits around this dragon's neck)
> 8. Sky-blue crossbody bag (strap fits over one wing base, across the chest)
> 9. Gold star aura (a glow/particle effect sized to surround this dragon's whole body)
> 10. Coral and white sneakers (sized for this dragon's feet)
> 11. Navy winter boots (sized for this dragon's feet)

## After generating

Save the two output images as:
- `sheets/clothing-sheet.png`
- `sheets/accessory-sheet.png`

(inside `public/assets/virtual-pet/skyflare-dragon/`, alongside the pig's equivalent files for
reference). Bring both files back and I'll slice each grid into the 27 individual overlay/icon
files and wire them into the build pipeline, the same way peach-star-pig's sheets were turned
into its `overlays/` and `items/` folders.

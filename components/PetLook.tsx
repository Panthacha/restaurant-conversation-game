import Image from "next/image";
import {
  completeLookAsset, isItemCompatible, itemById, renderedPetLookAsset,
  wardrobeLayerAsset, wardrobeLayerSlots, type WardrobeItem,
} from "@/lib/virtualPetCatalog";
import { equippedWardrobeItems, type EquippedSlots } from "@/lib/virtualPetDressUp";

// Render the same full-body art and fitted layers in the wardrobe and the companion UI.
export default function PetLook({ petId, level, equipped, name, sizes, decorative = false, eager = false, depth = false }: {
  petId: string; level: number; equipped: EquippedSlots; name: string; sizes: string;
  decorative?: boolean; eager?: boolean; depth?: boolean;
}) {
  const items = equippedWardrobeItems(equipped);
  const src = renderedPetLookAsset(petId, level, equipped);
  const alt = decorative ? "" : `${name} Level ${level}${items.length ? ` สวม ${items.map(item => item.nameTh).join(" และ ")}` : ""}`;
  return <>
    <Image
      key={src}
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      loading={eager ? "eager" : undefined}
      unoptimized
      className={`object-contain ${depth ? "drop-shadow-[0_10px_8px_rgba(91,48,43,0.14)]" : ""}`}
      data-outfit-item-ids={items.length ? items.map(item => item.id).join(",") : undefined}
    />
    {!completeLookAsset(petId, level, equipped) && wardrobeLayerSlots.map(slot => {
      const id = equipped[slot];
      const item: WardrobeItem | undefined = id ? itemById[id] : undefined;
      const layer = item && isItemCompatible(item, petId, level) && wardrobeLayerAsset(item, petId, level);
      return item && layer ? (
        <Image key={id} src={layer} alt="" fill sizes={sizes} loading={eager ? "eager" : undefined} unoptimized
          className="object-contain" data-item-id={id} data-equip-slot={item.equipSlot}
          data-attachment-point={item.attachmentPoint} data-render-layer={item.renderLayer}/>
      ) : null;
    })}
  </>;
}

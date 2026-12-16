import { isItemCompatible, itemById, type PetEquipSlot, type WardrobeItem } from "./virtualPetCatalog";

export type EquippedSlots = Partial<Record<PetEquipSlot, string>>;

export interface OutfitResolution {
  next: EquippedSlots;
  removedItemIds: string[];
}

export function removeOutfitSlot(equipped: EquippedSlots, slot: PetEquipSlot) {
  const next = { ...equipped };
  delete next[slot];
  return next;
}

export function resolveOutfitChange(equipped: EquippedSlots, item: WardrobeItem): OutfitResolution {
  const next = { ...equipped };
  const removed = new Set<string>();

  for (const [slot, equippedItemId] of Object.entries(next) as Array<[PetEquipSlot, string]>) {
    const equippedItem = itemById[equippedItemId];
    const sharesSlot = slot === item.equipSlot;
    const itemBlocksEquipped = item.conflictsWithSlots.includes(slot);
    const equippedBlocksItem = equippedItem?.conflictsWithSlots.includes(item.equipSlot) ?? false;
    if (!sharesSlot && !itemBlocksEquipped && !equippedBlocksItem) continue;
    if (equippedItemId !== item.id) removed.add(equippedItemId);
    delete next[slot];
  }

  next[item.equipSlot] = item.id;
  return { next, removedItemIds: [...removed] };
}

export function sanitizeOutfit(equipped: Record<string, string> | undefined, petId: string, level: number): EquippedSlots {
  let next: EquippedSlots = {};
  for (const itemId of Object.values(equipped ?? {})) {
    const item = itemById[itemId];
    if (!item || !isItemCompatible(item, petId, level)) continue;
    next = resolveOutfitChange(next, item).next;
  }
  return next;
}

export function equippedWardrobeItems(equipped: EquippedSlots) {
  return Object.values(equipped).map((itemId) => itemById[itemId]).filter((item): item is WardrobeItem => Boolean(item));
}

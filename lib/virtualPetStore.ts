"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { itemById, levelForXp, petById, virtualPetCatalog, type PetEquipSlot } from "./virtualPetCatalog";
import {
  removeOutfitSlot,
  resolveOutfitChange,
  sanitizeOutfit,
  type EquippedSlots,
} from "./virtualPetDressUp";

export type PetActivity = "feed" | "play" | "groom" | "rest" | "minigame";
export const PET_REST_MS = 12_000;
export const PET_WASTE_DELAY_MS = 20_000;
export const PET_WASTE_SLOTS = 8;

export interface OwnedPetState {
  customName: string;
  xp: number;
  level: number;
  hunger: number;
  happiness: number;
  energy: number;
  restingUntil?: number;
  wasteAt?: number;
  wasteDrops?: { readyAt: number; slot: number }[];
  lastCareAt?: Partial<Record<PetActivity, number>>;
}

export function petWasteDrops(pet?: OwnedPetState) {
  return pet?.wasteDrops ?? (pet?.wasteAt ? [{ readyAt: pet.wasteAt, slot: 0 }] : []);
}

interface ActivityReward {
  label: string;
  xp: number;
  coins: number;
  hunger: number;
  happiness: number;
  energy: number;
}

const rewards: Record<PetActivity, ActivityReward> = {
  feed: { label: "ให้อาหาร", xp: 18, coins: 14, hunger: 24, happiness: 3, energy: 2 },
  play: { label: "เล่นด้วยกัน", xp: 24, coins: 22, hunger: -6, happiness: 22, energy: -10 },
  groom: { label: "แปรงขน", xp: 16, coins: 18, hunger: 0, happiness: 15, energy: 1 },
  rest: { label: "พักผ่อน", xp: 10, coins: 10, hunger: -3, happiness: 4, energy: 28 },
  minigame: { label: "ล่าดาว", xp: 30, coins: 38, hunger: -8, happiness: 12, energy: -14 },
};

const clampStat = (value: number) => Math.max(0, Math.min(100, value));

function freshPet(petId: string): OwnedPetState {
  return {
    customName: petById[petId]?.nameTh ?? "สัตว์เลี้ยง",
    xp: 0,
    level: 1,
    hunger: 82,
    happiness: 78,
    energy: 76,
  };
}

function todayKey() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
}

export interface PetProgress {
  coins: number;
  selectedPetId: string;
  ownedPetIds: string[];
  pets: Record<string, OwnedPetState>;
  inventoryItemIds: string[];
  equippedByPet: Record<string, EquippedSlots>;
  lastDailyClaim: string | null;
}

export interface VirtualPetState extends PetProgress {
  ownerId?: string | null;
  progressByOwner: Record<string, PetProgress>;
  cloudCheckpoints: Record<string, { revision: number; fingerprint: string }>;
  cloudBackups: Record<string, PetProgress>;
  cloudStatus: "local" | "loading" | "saving" | "saved" | "offline" | "conflict";
  notice: string;
  switchOwner: (ownerId: string | null, legacyOwnerId: string | null) => void;
  renamePet: (name: string) => void;
  performActivity: (activity: PetActivity) => boolean;
  startRest: () => void;
  finishRest: () => void;
  spawnWaste: () => void;
  cleanWaste: (slot: number) => boolean;
  claimDailyReward: () => void;
  purchasePet: (petId: string) => void;
  selectPet: (petId: string, testerAccess?: boolean) => void;
  purchaseItem: (itemId: string) => void;
  equipItem: (itemId: string, levelOverride?: number, testerAccess?: boolean) => void;
  unequipSlot: (slot: PetEquipSlot) => void;
  clearOutfit: () => void;
  clearNotice: () => void;
}

const STARTER_ID = virtualPetCatalog.pets.find((pet) => pet.starter)?.id ?? "peach-star-pig";

export function freshPetProgress(): PetProgress {
  return {
    coins: 1250,
    selectedPetId: STARTER_ID,
    ownedPetIds: [STARTER_ID],
    pets: { [STARTER_ID]: freshPet(STARTER_ID) },
    inventoryItemIds: [],
    equippedByPet: { [STARTER_ID]: {} },
    lastDailyClaim: null,
  };
}

export function snapshotPetProgress({ coins, selectedPetId, ownedPetIds, pets, inventoryItemIds, equippedByPet, lastDailyClaim }: PetProgress): PetProgress {
  return { coins, selectedPetId, ownedPetIds, pets, inventoryItemIds, equippedByPet, lastDailyClaim };
}

const ownerSlot = (id: string | null) => id === null ? "guest" : `user:${id}`;

export const useVirtualPetStore = create<VirtualPetState>()(
  persist(
    (set, get) => ({
      ...freshPetProgress(),
      progressByOwner: {},
      cloudCheckpoints: {},
      cloudBackups: {},
      cloudStatus: "local",
      notice: "ยินดีต้อนรับ! ตั้งชื่อและดูแลเพื่อนตัวแรกของคุณได้เลย",

      switchOwner: (ownerId, legacyOwnerId) => set((state) => {
        if (state.ownerId === ownerId) return state;
        // Older saves were shared in this browser. Keep the old progress with its
        // previous game account, or with the guest if no account was recorded.
        const previousOwner = state.ownerId === undefined ? legacyOwnerId : state.ownerId;
        if (previousOwner === ownerId) return { ownerId };
        const progressByOwner = {
          ...state.progressByOwner,
          [ownerSlot(previousOwner)]: snapshotPetProgress(state),
        };
        const next = progressByOwner[ownerSlot(ownerId)];
        delete progressByOwner[ownerSlot(ownerId)];
        return { ...(next ?? freshPetProgress()), ownerId, progressByOwner, cloudStatus: "local", notice: "" };
      }),

      renamePet: (name) => {
        const cleanName = name.trim().slice(0, 18);
        if (!cleanName) return;
        set((state) => ({
          pets: {
            ...state.pets,
            [state.selectedPetId]: { ...state.pets[state.selectedPetId], customName: cleanName },
          },
          notice: `เปลี่ยนชื่อเป็น ${cleanName} แล้ว`,
        }));
      },

      performActivity: (activity) => {
        const reward = rewards[activity];
        const now = Date.now();
        let applied = false;
        set((state) => {
          const current = state.pets[state.selectedPetId];
          if (!current) return state;
          if (activity === "rest" && (!current.restingUntil || current.restingUntil > now)) return state;
          if (activity !== "rest" && current.restingUntil) return { notice: "รอให้สัตว์เลี้ยงตื่นก่อนนะ" };
          if ((activity === "play" || activity === "minigame") && current.energy < -reward.energy) return { notice: "พลังงานไม่พอ พักผ่อนก่อนนะ" };
          if (now - (current.lastCareAt?.[activity] ?? 0) < (activity === "minigame" ? 20_000 : 4_000)) return { notice: "เพิ่งทำกิจกรรมนี้ไป ลองกิจกรรมอื่นก่อนนะ" };
          const drops = petWasteDrops(current);
          const slot = [...Array(PET_WASTE_SLOTS).keys()].find(index => !drops.some(drop => drop.slot === index));
          applied = true;
          const xp = current.xp + reward.xp;
          const nextLevel = levelForXp(xp);
          const grew = nextLevel > current.level;
          return {
            coins: state.coins + reward.coins,
            pets: {
              ...state.pets,
              [state.selectedPetId]: {
                ...current,
                xp,
                level: nextLevel,
                hunger: clampStat(current.hunger + reward.hunger),
                happiness: clampStat(current.happiness + reward.happiness),
                energy: clampStat(current.energy + reward.energy),
                restingUntil: activity === "rest" ? undefined : current.restingUntil,
                wasteAt: undefined,
                wasteDrops: activity === "feed" && slot !== undefined
                  ? [...drops, { readyAt: now + PET_WASTE_DELAY_MS, slot }]
                  : drops,
                lastCareAt: { ...current.lastCareAt, [activity]: now },
              },
            },
            equippedByPet: grew
              ? {
                  ...state.equippedByPet,
                  [state.selectedPetId]: sanitizeOutfit(state.equippedByPet[state.selectedPetId], state.selectedPetId, nextLevel),
                }
              : state.equippedByPet,
            notice: grew
              ? `${current.customName} เติบโตเป็น Level ${nextLevel}! ชุดเปลี่ยนเป็นไซซ์ ${["XS", "S", "M", "L", "XL"][nextLevel - 1]} อัตโนมัติ`
              : `${reward.label}สำเร็จ +${reward.coins} เหรียญ +${reward.xp} XP`,
          };
        });
        return applied;
      },

      startRest: () => set(state => {
        const pet = state.pets[state.selectedPetId];
        if (!pet || pet.restingUntil) return state;
        return { pets: { ...state.pets, [state.selectedPetId]: { ...pet, restingUntil: Date.now() + PET_REST_MS } } };
      }),

      finishRest: () => { get().performActivity("rest"); },

      spawnWaste: () => set(state => {
        const pet = state.pets[state.selectedPetId];
        if (!pet || pet.restingUntil) return state;
        const drops = petWasteDrops(pet);
        const available = Array.from({ length: PET_WASTE_SLOTS }, (_, slot) => slot)
          .filter(slot => !drops.some(drop => drop.slot === slot));
        if (!available.length) return state;
        const slot = available[Math.floor(Math.random() * available.length)];
        return {
          pets: { ...state.pets, [state.selectedPetId]: { ...pet, wasteAt: undefined, wasteDrops: [...drops, { readyAt: Date.now(), slot }] } },
        };
      }),

      cleanWaste: slot => {
        let collected = false;
        set(state => {
          const pet = state.pets[state.selectedPetId];
          const drops = petWasteDrops(pet);
          if (!pet || !drops.some(drop => drop.slot === slot && drop.readyAt <= Date.now())) return state;
          collected = true;
          return {
            pets: { ...state.pets, [state.selectedPetId]: { ...pet, wasteAt: undefined, wasteDrops: drops.filter(drop => drop.slot !== slot), happiness: clampStat(pet.happiness + 1) } },
          };
        });
        return collected;
      },

      claimDailyReward: () => {
        const today = todayKey();
        if (get().lastDailyClaim === today) {
          set({ notice: "รับรางวัลประจำวันแล้ว กลับมาใหม่พรุ่งนี้นะ" });
          return;
        }
        set((state) => ({ coins: state.coins + 120, lastDailyClaim: today, notice: "ภารกิจประจำวันสำเร็จ +120 เหรียญ" }));
      },

      purchasePet: (petId) => {
        const pet = petById[petId];
        const state = get();
        if (!pet || state.ownedPetIds.includes(petId)) return;
        if (state.coins < pet.unlockPrice) {
          set({ notice: `เหรียญยังไม่พอ ต้องใช้ ${pet.unlockPrice.toLocaleString()} เหรียญ` });
          return;
        }
        set((current) => ({
          coins: current.coins - pet.unlockPrice,
          selectedPetId: petId,
          ownedPetIds: [...current.ownedPetIds, petId],
          pets: { ...current.pets, [petId]: freshPet(petId) },
          equippedByPet: { ...current.equippedByPet, [petId]: {} },
          notice: `ปลดล็อก ${pet.nameTh} แล้ว! เริ่มต้นที่ Level 1 โดยยังไม่สวมชุด`,
        }));
      },

      selectPet: (petId, testerAccess = false) => {
        const state = get();
        if (!petById[petId] || (!testerAccess && !state.ownedPetIds.includes(petId))) return;
        const petState = state.pets[petId] ?? freshPet(petId);
        set((current) => ({
          selectedPetId: petId,
          pets: { ...current.pets, [petId]: petState },
          equippedByPet: { ...current.equippedByPet, [petId]: current.equippedByPet[petId] ?? {} },
          notice: `เลือก ${petState.customName} แล้ว${testerAccess ? " · Tester Mode" : ""}`,
        }));
      },

      purchaseItem: (itemId) => {
        const item = itemById[itemId];
        const state = get();
        if (!item || state.inventoryItemIds.includes(itemId)) return;
        if (state.coins < item.unlockPrice) {
          set({ notice: `เหรียญยังไม่พอ ต้องใช้ ${item.unlockPrice.toLocaleString()} เหรียญ` });
          return;
        }
        set((current) => ({
          coins: current.coins - item.unlockPrice,
          inventoryItemIds: [...current.inventoryItemIds, itemId],
          notice: `ซื้อ ${item.nameTh} แล้ว เพิ่มเข้าตู้เสื้อผ้าเรียบร้อย`,
        }));
      },

      equipItem: (itemId, levelOverride, testerAccess = false) => {
        const item = itemById[itemId];
        const state = get();
        const pet = state.pets[state.selectedPetId];
        const fittingLevel = levelOverride ?? pet?.level ?? 1;
        if (!item || (!testerAccess && !state.inventoryItemIds.includes(itemId))) {
          set({ notice: "ต้องซื้อไอเทมก่อนจึงจะสวมใส่ได้" });
          return;
        }
        if (!item.supportedPets.includes(state.selectedPetId) || !item.supportedLevels.includes(fittingLevel)) {
          set({ notice: "ไอเทมนี้ไม่รองรับรูปร่างหรือ Level ของสัตว์เลี้ยงตัวนี้" });
          return;
        }
        set((current) => {
          const resolution = resolveOutfitChange(current.equippedByPet[current.selectedPetId] ?? {}, item);
          const removedNames = resolution.removedItemIds.map((id) => itemById[id]?.nameTh).filter(Boolean);
          return {
            equippedByPet: { ...current.equippedByPet, [current.selectedPetId]: resolution.next },
            notice: removedNames.length > 0
              ? `สวม ${item.nameTh} แล้ว · ถอด ${removedNames.join(", ")} อัตโนมัติเพราะตำแหน่งซ้อนกัน`
              : `สวม ${item.nameTh} แล้ว`,
          };
        });
      },

      unequipSlot: (slot) => set((state) => {
        const equipped = removeOutfitSlot(state.equippedByPet[state.selectedPetId] ?? {}, slot);
        return { equippedByPet: { ...state.equippedByPet, [state.selectedPetId]: equipped }, notice: "ถอดไอเทมแล้ว" };
      }),

      clearOutfit: () => set((state) => ({
        equippedByPet: { ...state.equippedByPet, [state.selectedPetId]: {} },
        notice: "ถอดชุดทั้งหมดแล้ว",
      })),

      clearNotice: () => set({ notice: "" }),
    }),
    {
      name: "restaurant-game-virtual-pet-v2",
      version: 4,
      partialize: ({ ownerId, progressByOwner, cloudCheckpoints, cloudBackups, ...state }) => ({
        ...snapshotPetProgress(state), ownerId, progressByOwner, cloudCheckpoints, cloudBackups,
      }),
      migrate: (persistedState) => {
        const state = persistedState as Partial<VirtualPetState>;
        const equippedByPet = Object.fromEntries(
          Object.entries(state.equippedByPet ?? {}).map(([petId, equipped]) => [
            petId,
            sanitizeOutfit(equipped as Record<string, string>, petId, state.pets?.[petId]?.level ?? 1),
          ]),
        );
        return {
          ...freshPetProgress(), ...state, equippedByPet, ownerId: state.ownerId,
          progressByOwner: state.progressByOwner ?? {},
          cloudCheckpoints: state.cloudCheckpoints ?? {},
          cloudBackups: state.cloudBackups ?? {},
        };
      },
    },
  ),
);

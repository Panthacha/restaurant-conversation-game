"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  Ban,
  Check,
  Coins,
  Heart,
  Lock,
  PackageOpen,
  PawPrint,
  RotateCcw,
  Shirt,
  ShoppingBag,
  Sparkles,
  Star,
  Utensils,
  X,
  Zap,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PetLook from "@/components/PetLook";
import { useAuth } from "@/lib/auth";
import { useHydrated } from "@/lib/useHydrated";
import {
  attachmentPointLabels,
  equipSlotLabels,
  isItemCompatible,
  itemById,
  itemCompatibilityReason,
  petById,
  tailoredOutfits,
  shopTabGroups,
  shopTabLabels,
  virtualPetCatalog,
  type PetCatalogEntry,
  type WardrobeItem,
} from "@/lib/virtualPetCatalog";
import { useVirtualPetStore } from "@/lib/virtualPetStore";
import { usePetCare } from "./PetCare";
import PetRestPose from "./PetRestPose";
import styles from "./wardrobe.module.css";

type PanelTab = "wardrobe" | "shop" | "pets";
const skirtSets = new Set(["peach-star-pig-l2", "peach-star-pig-l5", "skyflare-dragon-l5",
  "moonwhisker-cat-l3", "moonwhisker-cat-l4", "moonwhisker-cat-l5"]);

// Each generated pet family occupies a different amount of its transparent
// canvas. These values normalize that artwork while still making XS → XL
// visibly grow, and leave enough headroom for hats and footwear.
const petStageScaleByPet: Record<string, readonly number[]> = {
  "peach-star-pig": [0.95, 0.89, 0.92, 1, 1.04],
  "skyflare-dragon": [0.88, 0.89, 0.93, 1, 1.07],
  "moonwhisker-cat": [0.93, 0.88, 0.98, 1, 1.08],
};

export default function VirtualPetPage() {
  const hydrated = useHydrated();
  const { ready, user } = useAuth();
  if (!hydrated || !ready) return <div className="min-h-screen bg-[#fff3e9]" aria-busy="true" />;
  return <PetWorld key={user?.id ?? "guest"} />;
}

function PetWorld() {
  const { isTester, user } = useAuth();
  const store = useVirtualPetStore();
  const [tab, setTab] = useState<PanelTab>("wardrobe");
  const [category, setCategory] = useState("all");
  const [previewLevel, setPreviewLevel] = useState<number | null>(null);

  const catalogPet = petById[store.selectedPetId] ?? virtualPetCatalog.pets[0];
  const petState = store.pets[store.selectedPetId];
  const actualLevel = petState?.level ?? 1;
  const level = isTester && previewLevel !== null ? previewLevel : actualLevel;
  const careCanvas = useRef<HTMLDivElement>(null);
  const care = usePetCare(level, careCanvas);
  const levelAsset = catalogPet.levels[level - 1];
  const equipped = useMemo(
    () => store.equippedByPet[store.selectedPetId] ?? {},
    [store.equippedByPet, store.selectedPetId],
  );
  const equippedItems = Object.values(equipped).map((id) => itemById[id]).filter(Boolean);
  const featuredItems = tailoredOutfits[`${catalogPet.id}-l${level}`];
  const petStageScale = petStageScaleByPet[catalogPet.id]?.[level - 1] ?? 1;

  const ownedItems = useMemo(
    () => isTester ? virtualPetCatalog.items : virtualPetCatalog.items.filter((item) => store.inventoryItemIds.includes(item.id)),
    [isTester, store.inventoryItemIds],
  );
  const visibleItems = (tab === "wardrobe" ? ownedItems : virtualPetCatalog.items)
    .filter((item) => isItemCompatible(item, catalogPet.id, level))
    .filter((item) => category === "all" || shopTabGroups[category]?.includes(item.shopCategory));
  const categories = ["all", ...Object.keys(shopTabGroups)];
  const wardrobeOpen = tab === "wardrobe";
  const showPairs = category === "pairs";
  const pairs = useMemo(() => {
    const available = new Set(ownedItems.map(item => item.id));
    return virtualPetCatalog.items.flatMap(top => {
      if (top.outfitPiece !== "top" || !top.outfitSet) return [];
      const bottom = itemById[`${top.outfitSet}-bottom`];
      if (!bottom || !isItemCompatible(top,catalogPet.id,level) || !isItemCompatible(bottom,catalogPet.id,level)) return [];
      return [{
        id:top.outfitSet, top, bottom,
        owned:available.has(top.id) && available.has(bottom.id),
        label:skirtSets.has(top.outfitSet) ? "เสื้อ + กระโปรง" : "เสื้อ + กางเกง",
      }];
    });
  }, [ownedItems,catalogPet.id,level]);

  useEffect(() => {
    if (!store.notice) return;
    const timeout = window.setTimeout(store.clearNotice, 4200);
    return () => window.clearTimeout(timeout);
  }, [store.notice, store.clearNotice]);

  useEffect(() => {
    const containsWrongFit = Object.values(equipped).some((itemId) => {
      const item = itemById[itemId];
      return !item || !isItemCompatible(item, catalogPet.id, level);
    });
    if (containsWrongFit) {
      store.clearOutfit();
      return;
    }
    if (isTester) return;
    if (!store.ownedPetIds.includes(store.selectedPetId)) {
      const fallbackPetId = store.ownedPetIds[0];
      if (fallbackPetId) store.selectPet(fallbackPetId);
      return;
    }
    if (Object.values(equipped).some((itemId) => !store.inventoryItemIds.includes(itemId))) {
      store.clearOutfit();
    }
  }, [catalogPet.id, equipped, isTester, level, store]);

  if (!petState) return <div className="min-h-screen bg-[#fff3e9]" />;

  const thresholds = virtualPetCatalog.levelThresholds;
  const currentFloor = thresholds[level - 1];
  const nextTarget = thresholds[level] ?? thresholds[level - 1];
  const isPreviewingLevel = isTester && previewLevel !== null;
  const levelProgress = isPreviewingLevel ? 100 : level === 5 ? 100 : Math.round(((petState.xp - currentFloor) / (nextTarget - currentFloor)) * 100);

  return (
    <AppShell title="FANTASY PET WORLD" th="ดูแล เติบโต สะสม และแต่งตัวเพื่อนแฟนตาซีของคุณ" wide className={styles.scene}>
      {user && <p role="status" className="mb-4 rounded-2xl bg-white/90 px-4 py-2 font-mitr text-sm text-stone-700">
        {store.cloudStatus === "saved" ? "บันทึกสัตว์เลี้ยงไว้กับบัญชีแล้ว · เล่นต่อได้จากเครื่องอื่น"
          : store.cloudStatus === "offline" ? "ยังส่งเซฟออนไลน์ไม่ได้ · เก็บไว้ในเครื่องนี้ก่อน"
          : store.cloudStatus === "conflict" ? "โหลดเซฟออนไลน์ล่าสุดแล้ว · เก็บสำเนาการเปลี่ยนแปลงจากเครื่องนี้ไว้"
          : "กำลังซิงก์เซฟสัตว์เลี้ยงกับบัญชี…"}
      </p>}
      {isTester && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-violet-200 bg-violet-50 px-4 py-3 text-violet-800">
          <div>
            <p className="font-mitr text-sm font-bold">Tester Mode · ปลดล็อกสัตว์และไอเทมทั้งหมด</p>
            <p className="font-mitr text-xs text-violet-600">การเลือก Level ด้านล่างเป็นภาพ Preview เท่านั้น ไม่เปลี่ยน XP หรือความคืบหน้าจริง</p>
          </div>
          {previewLevel !== null && (
            <button onClick={() => setPreviewLevel(null)} className="rounded-xl bg-white px-3 py-2 font-mitr text-xs font-bold text-violet-700 shadow-sm hover:bg-violet-100">
              กลับ Level จริง ({actualLevel})
            </button>
          )}
        </div>
      )}

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <ResourceCard icon={Coins} label="เหรียญของฉัน" value={store.coins.toLocaleString()} tone="from-amber-400 to-orange-500" />
        <ResourceCard icon={Star} label={`Level ${level} · ${levelAsset.size}`} value={levelAsset.stage.toUpperCase()} tone="from-violet-500 to-fuchsia-500" />
        <ResourceCard icon={PawPrint} label="คอลเลกชัน" value={`${isTester ? virtualPetCatalog.pets.length : store.ownedPetIds.length}/${virtualPetCatalog.pets.length} ตัว`} tone="from-sky-500 to-cyan-500" />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,.96fr)_minmax(470px,1.04fr)]">
        <section className={`${styles.room} overflow-hidden rounded-[2rem] border-4 border-white`}>
          <div className="relative overflow-hidden bg-gradient-to-b from-[#ffd8df] via-[#ffe8cf] to-[#fff7e9] p-2.5 sm:p-4">
            <div className="pointer-events-none absolute -left-14 top-8 h-44 w-44 rounded-full bg-white/40 blur-2xl" />
            <div className="pointer-events-none absolute -right-8 top-20 h-48 w-48 rounded-full bg-violet-300/30 blur-3xl" />
            <div className="relative z-10 flex flex-col items-stretch justify-between gap-2 sm:flex-row sm:items-center sm:gap-3">
              <form
                className="flex min-w-0 flex-1 items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  store.renamePet(String(form.get("petName") ?? ""));
                }}
              >
                <input
                  key={`${store.selectedPetId}-${petState.customName}`}
                  name="petName"
                  defaultValue={petState.customName}
                  maxLength={18}
                  aria-label="ชื่อสัตว์เลี้ยง"
                  className="min-w-0 flex-1 rounded-2xl border-2 border-white/90 bg-white/75 px-4 py-2 font-mitr text-base font-bold text-stone-700 outline-none focus:border-rose-300 sm:max-w-64 sm:text-lg"
                />
                <button type="submit" className="rounded-xl bg-stone-800 px-3 py-2 font-mitr text-xs font-bold text-white hover:bg-stone-700">บันทึกชื่อ</button>
              </form>
              <span className="self-start rounded-full bg-white/80 px-3 py-1.5 font-mitr text-xs font-bold text-rose-600 sm:self-auto">
                {catalogPet.nameEn}
              </span>
            </div>

            <div className={styles.playArea}>
            <div className={styles.playHeading}>
              <h2>ดูแลคู่หู้</h2>
              <a href="#pet-wardrobe" onClick={() => setTab("wardrobe")} className={styles.dressShortcut}>
                <Shirt size={16} aria-hidden="true"/> แต่งตัว
              </a>
            </div>
            <div className={styles.playLayout} data-pet-room-scene data-care-mode={care.mode}>
              {care.toolDock}
            <div
              data-pet-stage
              data-pet-stage-scale={petStageScale}
              onClick={care.onStageClick}
              className={styles.stage}
            >
              <div className={`${styles.floorLight} pointer-events-none absolute inset-x-[12%] bottom-4 h-20 rounded-[100%] bg-gradient-to-t from-white/45 to-transparent blur-xl`} />
              <div className="absolute bottom-[7%] left-1/2 h-[6%] w-[50%] -translate-x-1/2 rounded-[100%] bg-rose-950/15 blur-lg" />
              <PetRestPose key={catalogPet.id} petId={catalogPet.id} name={petState.customName} resting={care.resting}>
                <motion.div
                  key={`${store.selectedPetId}-${level}`}
                  initial={{ opacity: 0, scale: 0.86, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: care.resting ? 0 : care.activity ? [0, -12, 0] : [0, -5, 0] }}
                  transition={{ opacity: { duration: 0.3 }, scale: { duration: 0.35 }, y: care.activity || care.resting ? { duration: .45 } : { delay: 0.4, duration: 3.5, repeat: Infinity } }}
                  className="absolute inset-0"
                >
                  <div
                    ref={careCanvas}
                    data-pet-care-canvas
                    className="absolute inset-0 will-change-transform"
                    style={{ transform: `scale(${petStageScale})`, transformOrigin: "50% 92%" }}
                  >
                    <PetLook petId={catalogPet.id} level={level} name={petState.customName} equipped={equipped}
                      sizes="(max-width: 1024px) 80vw, 390px" eager depth />
                  </div>
                </motion.div>
              </PetRestPose>
              {care.effects}
            </div>
            </div>
            {care.guidance}
            <div role="status">
              <AnimatePresence initial={false}>
                {store.notice && <motion.div className={styles.roomNotice} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <Sparkles size={16} aria-hidden="true"/>
                  <span>{store.notice}</span>
                  <button type="button" onClick={store.clearNotice} aria-label="ปิดข้อความ"><X size={16} aria-hidden="true"/></button>
                </motion.div>}
              </AnimatePresence>
            </div>
            </div>

            <div className="relative z-10 mt-3 grid grid-cols-3 gap-1.5">
              <StatBar label="อิ่ม" value={petState.hunger} icon={Utensils} color="bg-orange-400" />
              <StatBar label="ความสุข" value={petState.happiness} icon={Heart} color="bg-rose-400" />
              <StatBar label="พลังงาน" value={petState.energy} icon={Zap} color="bg-sky-400" />
            </div>

            <div className="relative z-10 mt-3 rounded-2xl border-2 border-white bg-white/80 p-3 shadow-sm backdrop-blur-sm">
              <div className="mb-2 flex items-center justify-between font-mitr text-xs font-bold text-stone-600">
                <span>{isPreviewingLevel ? `Preview Level ${level}` : `การเติบโต · ${petState.xp} XP`}</span>
                <span>{isPreviewingLevel ? `Level จริง ${actualLevel}` : level === 5 ? "Legendary สูงสุด" : `${nextTarget - petState.xp} XP ถึง Level ${level + 1}`}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-stone-200">
                <motion.div initial={false} animate={{ width: `${levelProgress}%` }} className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" />
              </div>
              <div className="mt-2 grid grid-cols-5 text-center font-mitr text-[10px] font-bold text-stone-400">
                {["L1 XS", "L2 S", "L3 M", "L4 L", "L5 XL"].map((label, index) => isTester ? (
                  <button
                    key={label}
                    type="button"
                    aria-label={`ดูสัตว์ Level ${index + 1}`}
                    aria-pressed={level === index + 1}
                    onClick={() => setPreviewLevel(index + 1)}
                    className={`rounded-lg py-1 transition-colors ${level === index + 1 ? "bg-violet-600 text-white" : "text-violet-500 hover:bg-violet-100"}`}
                  >
                    {label}
                  </button>
                ) : (
                  <span key={label} className={index + 1 <= level ? "text-violet-600" : ""}>{label}</span>
                ))}
              </div>
            </div>
          </div>

          <div className="px-3 pb-3 sm:px-4 sm:pb-4">
            <button onClick={store.claimDailyReward} className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 px-4 py-3 font-mitr text-sm font-bold text-amber-800 hover:bg-amber-100">
              <Star size={18} className="fill-amber-400 text-amber-500" /> ภารกิจประจำวัน · รับ 120 เหรียญ
            </button>
          </div>
        </section>

        <section id="pet-wardrobe" className={`${styles.closet} min-w-0 scroll-mt-3 overflow-hidden rounded-[2rem] border-4 border-white`}>
          <div role="group" aria-label="เมนูสัตว์เลี้ยง" className={`${styles.tabBar} grid grid-cols-3 gap-2 p-3`}>
            <TabButton active={tab === "wardrobe"} onClick={() => { setTab("wardrobe"); setCategory("all"); }} icon={Shirt} label="ตู้เสื้อผ้า" />
            <TabButton active={tab === "shop"} onClick={() => { setTab("shop"); setCategory("all"); }} icon={ShoppingBag} label="ร้านค้า" />
            <TabButton active={tab === "pets"} onClick={() => { setTab("pets"); setCategory("all"); }} icon={PawPrint} label="สัตว์เลี้ยง" />
          </div>

          {tab !== "pets" && (
            <>
              {wardrobeOpen && (
                <header className={`${styles.plaque} m-3 mb-1 flex flex-wrap items-center gap-2 px-4 py-3`}>
                  <h2 className="mr-auto flex items-center gap-2 font-mitr text-lg font-bold"><Shirt size={21} /> ตู้เสื้อผ้า</h2>
                  <span className="rounded-full bg-white/80 px-3 py-1 font-mitr text-xs font-bold">L{level} · {levelAsset.size}</span>
                  {featuredItems?.every(id => isTester || store.inventoryItemIds.includes(id)) && (
                    <button type="button" className={`${styles.recommended} flex items-center gap-1 rounded-full px-3 py-2 font-mitr text-xs font-bold text-white`} onClick={() => featuredItems.forEach(id => store.equipItem(id, level, isTester))}><Sparkles size={14}/> สวมชุดแนะนำ</button>
                  )}
                </header>
              )}
              <div role="group" aria-label="หมวดไอเทม" className={wardrobeOpen ? styles.categories : "flex gap-2 overflow-x-auto px-4 pb-2 pt-4 custom-scrollbar"}>
                {categories.map((id) => (
                  <button key={id} aria-pressed={category === id} onClick={() => setCategory(id)} className={wardrobeOpen
                    ? styles.category
                    : `shrink-0 rounded-full px-3 py-1.5 font-mitr text-xs font-bold transition-colors ${category === id ? "bg-stone-800 text-white" : "bg-stone-100 text-stone-500 hover:bg-stone-200"}`}>
                    {wardrobeOpen && (id === "all" ? <Shirt size={25} aria-hidden="true"/> : <Image src={`/assets/virtual-pet/wardrobe-category-${id}.webp`} alt="" width={70} height={54} className="h-9 w-11 rounded-lg object-contain mix-blend-multiply" />)}
                    {shopTabLabels[id] ?? id}
                  </button>
                ))}
              </div>
              {wardrobeOpen && (
                <div className="flex flex-wrap gap-2 px-4 pb-2">
                  <button type="button" aria-pressed={showPairs} onClick={() => setCategory(showPairs ? "all" : "pairs")} className={`rounded-full border-2 px-3 py-1.5 font-mitr text-xs font-bold ${showPairs ? "border-rose-400 bg-rose-100 text-rose-900" : "border-rose-200 bg-white text-rose-900"}`}>
                    ดูชุดคู่ เสื้อ + กางเกง/กระโปรง
                  </button>
                </div>
              )}
              <div className="flex items-center justify-between px-4 py-2">
                <div>
                  <h2 className="flex items-center gap-2 font-mitr text-lg font-bold text-[#672f36]">{wardrobeOpen && <Star size={19} className="fill-amber-300 text-amber-600"/>}{showPairs ? "ชุดคู่จากคอลเลกชัน" : wardrobeOpen ? "ไอเทมที่เป็นเจ้าของ" : "Fashion Shop"}</h2>
                  <p className="font-mitr text-xs text-stone-600">{showPairs ? `${pairs.length} ชุด · สวมคู่ได้เมื่อมีทั้งสองชิ้น` : `${visibleItems.length} ชิ้น · ไซซ์ที่สวม ${levelAsset.size}`}</p>
                </div>
                {tab === "wardrobe" && equippedItems.length > 0 && (
                  <button onClick={store.clearOutfit} className="flex items-center gap-1 rounded-xl bg-stone-100 px-3 py-2 font-mitr text-xs font-bold text-stone-600 hover:bg-stone-200">
                    <RotateCcw size={14} /> ถอดทั้งหมด
                  </button>
                )}
              </div>

              <div className={`${styles.inventory} grid max-h-[610px] grid-cols-2 gap-3 overflow-y-auto p-3 custom-scrollbar sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3`}>
                {showPairs ? pairs.map(({id,top,bottom,label,owned}) => {
                  const worn = equipped.upper === top.id && equipped.lower === bottom.id;
                  return (
                    <article key={id} data-outfit-pair={id} className={`${styles.item} relative flex min-w-0 flex-col overflow-hidden rounded-2xl border-2 p-2.5 ${worn ? styles.equipped : ""}`}>
                      <div className={`${styles.itemImage} relative overflow-hidden rounded-xl`}>
                        <Image src={`/assets/virtual-pet/catalog-cards-v2/${id}-top-bottom.webp`} alt={label} fill sizes="175px" className="object-contain p-1" unoptimized />
                      </div>
                      <h3 className="mt-2 font-mitr text-xs font-bold text-stone-700">{label}</h3>
                      <p className="mb-2 font-mitr text-[10px] text-stone-600">{top.nameTh.split(" · ")[1] ?? top.nameTh}</p>
                      <button type="button" disabled={!owned || worn} onClick={() => {
                        store.equipItem(top.id,level,isTester);
                        store.equipItem(bottom.id,level,isTester);
                      }} className={`${styles.equip} mt-auto w-full rounded-full px-2 py-2 font-mitr text-[11px] font-bold`}>
                        {worn ? "สวมคู่นี้อยู่" : owned ? "สวมคู่" : "ต้องมีไอเทมทั้งสองชิ้น"}
                      </button>
                    </article>
                  );
                }) : visibleItems.length > 0 ? visibleItems.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    mode={tab}
                    petId={catalogPet.id}
                    level={level}
                    owned={isTester || store.inventoryItemIds.includes(item.id)}
                    equipped={equipped[item.equipSlot] === item.id}
                    onBuy={() => store.purchaseItem(item.id)}
                    onEquip={() => store.equipItem(item.id, level, isTester)}
                    onUnequip={() => store.unequipSlot(item.equipSlot)}
                  />
                )) : (
                  <div className="col-span-full flex min-h-64 flex-col items-center justify-center rounded-3xl border-2 border-dashed border-stone-200 bg-stone-50 px-6 text-center">
                    <PackageOpen size={38} className="text-stone-300" />
                    <p className="mt-3 font-mitr font-bold text-stone-600">ตู้เสื้อผ้ายังว่างอยู่</p>
                    <p className="mt-1 font-mitr text-xs text-stone-400">ไปที่ร้านค้า ซื้อไอเทม แล้วไอเทมจะมาอยู่ที่นี่</p>
                    <button onClick={() => setTab("shop")} className="mt-4 rounded-xl bg-rose-500 px-4 py-2 font-mitr text-sm font-bold text-white">เปิดร้านค้า</button>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === "pets" && (
            <div className="p-4">
              <div className="mb-4">
                <h2 className="font-mitr text-lg font-bold text-stone-800">Pet Collection</h2>
                <p className="font-mitr text-xs text-stone-400">สัตว์ใหม่เริ่ม Level 1 โดยไม่มีเสื้อผ้า แล้วใช้ตู้เสื้อผ้าร่วมกันตามความเข้ากันได้</p>
              </div>
              <div className="grid max-h-[650px] gap-3 overflow-y-auto custom-scrollbar sm:grid-cols-2">
                {virtualPetCatalog.pets.map((pet) => (
                  <PetCard
                    key={pet.id}
                    pet={pet}
                    owned={isTester || store.ownedPetIds.includes(pet.id)}
                    selected={store.selectedPetId === pet.id}
                    coins={store.coins}
                    testerAccess={isTester}
                    onSelect={() => store.selectPet(pet.id, isTester)}
                    onBuy={() => store.purchasePet(pet.id)}
                  />
                ))}
              </div>
            </div>
          )}

          {tab === "wardrobe" && equippedItems.length > 0 && (
            <div className="border-t-2 border-stone-100 px-4 py-3">
              <p className="mb-2 font-mitr text-xs font-bold text-stone-500">กำลังสวมใส่ · ใส่พร้อมกันได้เมื่ออยู่คนละตำแหน่ง</p>
              <div className="flex flex-wrap gap-2">
                {equippedItems.map((item) => (
                  <button key={item.id} onClick={() => store.unequipSlot(item.equipSlot)} className="flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1.5 font-mitr text-[11px] font-bold text-rose-700 hover:bg-rose-100">
                    {equipSlotLabels[item.equipSlot]}: {item.nameTh} <X size={12} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

function ResourceCard({ icon: Icon, label, value, tone }: { icon: typeof Coins; label: string; value: string; tone: string }) {
  return (
    <div className={`${styles.resource} flex items-center gap-3 rounded-2xl bg-gradient-to-br ${tone} p-3 text-white`}>
      <div className="rounded-xl bg-white/20 p-2.5"><Icon size={24} /></div>
      <div>
        <p className="font-mitr text-[11px] text-white/75">{label}</p>
        <p className="font-mitr text-lg font-bold leading-tight">{value}</p>
      </div>
    </div>
  );
}

function StatBar({ label, value, icon: Icon, color }: { label: string; value: number; icon: typeof Heart; color: string }) {
  return (
    <div className="rounded-xl bg-stone-50 p-2.5">
      <div className="mb-1.5 flex items-center justify-between font-mitr text-[10px] font-bold text-stone-500">
        <span className="flex items-center gap-1"><Icon size={12} /> {label}</span><span>{value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-stone-200"><div className={`h-full rounded-full ${color}`} style={{ width: `${value}%` }} /></div>
    </div>
  );
}

function TabButton({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: typeof Shirt; label: string }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={styles.tab}>
      <Icon size={18} className="shrink-0" /> {label}
    </button>
  );
}

function ItemCard({ item, mode, petId, level, owned, equipped, onBuy, onEquip, onUnequip }: {
  item: WardrobeItem;
  mode: "wardrobe" | "shop";
  petId: string;
  level: number;
  owned: boolean;
  equipped: boolean;
  onBuy: () => void;
  onEquip: () => void;
  onUnequip: () => void;
}) {
  const compatible = isItemCompatible(item, petId, level);
  const incompatibility = itemCompatibilityReason(item, petId, level);
  return (
    <article
      data-item-id={item.id}
      data-equip-slot={item.equipSlot}
      data-attachment-point={item.attachmentPoint}
      data-render-layer={item.renderLayer}
      className={`${styles.item} relative flex flex-col overflow-hidden rounded-2xl border-2 p-2.5 ${equipped ? styles.equipped : ""}`}
    >
      <div className={`${styles.itemImage} relative overflow-hidden rounded-xl`}>
        <Image src={item.icon} alt={item.nameTh} fill sizes="160px" className={`object-contain p-1 mix-blend-multiply ${compatible ? "" : "grayscale opacity-50"}`} unoptimized />
        {equipped && <span className="absolute right-1.5 top-1.5 rounded-full bg-green-700 p-1 text-white"><Check size={13} /></span>}
        {!compatible && <span title={incompatibility} className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1 rounded-lg bg-stone-800/90 px-2 py-1 font-mitr text-[9px] font-bold text-white"><Ban size={11} /> ไม่รองรับตัวนี้</span>}
      </div>
      <h3 className="mt-2 line-clamp-2 min-h-9 font-mitr text-xs font-bold leading-snug text-stone-700">{item.nameTh}</h3>
      <p className="font-mitr text-[9px] text-stone-400">{equipSlotLabels[item.equipSlot]} · ยึดที่{attachmentPointLabels[item.attachmentPoint]}</p>
      {mode === "shop" ? (
        owned ? (
          <button aria-pressed={equipped} onClick={compatible ? (equipped ? onUnequip : onEquip) : undefined} disabled={!compatible} className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl bg-emerald-100 px-2 py-2 font-mitr text-[11px] font-bold text-emerald-700 disabled:bg-stone-200 disabled:text-stone-400">
            <Check size={13} /> {equipped ? "ถอด" : compatible ? "มีแล้ว · สวม" : "มีแล้ว"}
          </button>
        ) : (
          <button onClick={onBuy} className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl bg-amber-400 px-2 py-2 font-mitr text-[11px] font-bold text-amber-950 hover:bg-amber-300">
            <Coins size={13} /> {item.unlockPrice.toLocaleString()}
          </button>
        )
      ) : (
        <button aria-pressed={equipped} onClick={equipped ? onUnequip : onEquip} disabled={!compatible} className={`${styles.equip} mt-2 w-full rounded-full px-2 py-2 font-mitr text-[11px] font-bold`}>
          {equipped ? "ถอดออก" : compatible ? "สวมใส่" : "ไม่รองรับ"}
        </button>
      )}
    </article>
  );
}

function PetCard({ pet, owned, selected, coins, testerAccess = false, onSelect, onBuy }: {
  pet: PetCatalogEntry;
  owned: boolean;
  selected: boolean;
  coins: number;
  testerAccess?: boolean;
  onSelect: () => void;
  onBuy: () => void;
}) {
  const supported = virtualPetCatalog.items.filter((item) => item.supportedPets.includes(pet.id)).length;
  return (
    <article data-pet-id={pet.id} className={`overflow-hidden rounded-3xl border-2 ${selected ? "border-violet-400 bg-violet-50" : "border-stone-100 bg-white"}`}>
      <div className="relative h-52 bg-gradient-to-b from-rose-50 to-amber-50">
        <Image src={pet.levels[0].petAsset} alt={pet.nameEn} fill sizes="280px" className="object-contain p-2" unoptimized />
        <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 font-mitr text-[10px] font-bold ${testerAccess ? "bg-violet-600 text-white" : pet.starter ? "bg-emerald-500 text-white" : "bg-white/90 text-stone-600"}`}>
          {testerAccess ? "Tester · ใช้ได้ทันที" : pet.starter ? "Starter Pet ฟรี" : `${pet.unlockPrice.toLocaleString()} เหรียญ`}
        </span>
        {!owned && <div className="absolute right-3 top-3 rounded-full bg-stone-900/80 p-2 text-white"><Lock size={15} /></div>}
      </div>
      <div className="p-3">
        <h3 className="font-mitr font-bold text-stone-800">{pet.nameTh}</h3>
        <p className="mt-1 min-h-10 font-mitr text-[11px] leading-relaxed text-stone-500">{pet.descriptionTh}</p>
        <p className="mt-2 font-mitr text-[10px] text-violet-600">5 Level · รองรับ {supported}/{virtualPetCatalog.items.length} ไอเทม</p>
        {owned ? (
          <button onClick={onSelect} disabled={selected} className="mt-3 w-full rounded-xl bg-violet-600 px-3 py-2 font-mitr text-xs font-bold text-white hover:bg-violet-500 disabled:bg-emerald-100 disabled:text-emerald-700">
            {selected ? "กำลังเลือกอยู่" : "เลือกสัตว์เลี้ยง"}
          </button>
        ) : (
          <button onClick={onBuy} className="mt-3 flex w-full items-center justify-center gap-1 rounded-xl bg-amber-400 px-3 py-2 font-mitr text-xs font-bold text-amber-950 hover:bg-amber-300">
            <Coins size={14} /> {coins >= pet.unlockPrice ? "ปลดล็อกตอนนี้" : `ขาด ${(pet.unlockPrice - coins).toLocaleString()} เหรียญ`}
          </button>
        )}
      </div>
    </article>
  );
}

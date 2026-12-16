"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, X } from "lucide-react";
import PetLook from "@/components/PetLook";
import { useAuth } from "@/lib/auth";
import { useHydrated } from "@/lib/useHydrated";
import { LEVEL_ORDER, useGameStore } from "@/lib/store";
import { useGameplayStore } from "@/lib/gameplayStore";
import { petById, virtualPetCatalog } from "@/lib/virtualPetCatalog";
import { sanitizeOutfit } from "@/lib/virtualPetDressUp";
import { useVirtualPetStore } from "@/lib/virtualPetStore";
import styles from "./pet-companion.module.css";

type Hint = { phrase: string; tip: string };

const pageHints: Record<string, Hint> = {
  menu: { phrase: "Hi, Chef!", tip: "เลือกบทเรียน แบบฝึก หรือเข้าเล่นเกมร้านอาหารได้เลย" },
  learn: { phrase: "Let’s learn!", tip: "เลือกบทเรียนตามร้าน หรือเลื่อนลงไปเลือกหมวดคำศัพท์" },
  select: { phrase: "Where to, Chef?", tip: "เลือกร้านที่ปลดล็อก แล้วเข้าไปฝึกรับออเดอร์" },
  practice: { phrase: "Ready to practice?", tip: "เลือกร้าน แล้วเลือกฝึกคำศัพท์ ฟัง หรือตอบบทสนทนา" },
  dashboard: { phrase: "Look how far you’ve come!", tip: "ดูคะแนนและทักษะที่อยากฝึกเพิ่มได้ที่นี่" },
  ranking: { phrase: "Nice work, Chef!", tip: "ดูอันดับจากคะแนนที่ส่งเข้าระบบ" },
  profile: { phrase: "Hello, Chef!", tip: "ตั้งชื่อและปรับโปรไฟล์เชฟของคุณได้ที่นี่" },
};

function getHint(pathname: string, canPlay: boolean, canPostTest: boolean) {
  const [, page, detail] = pathname.split("/");
  if (page === "learn" && detail) return { phrase: "Let’s warm up!", tip: "ลองทำก่อนเรียน ฟังตัวอย่าง แล้วกลับมาทำหลังเรียน" };
  if (page === "play" && LEVEL_ORDER.some(id => id === detail)) {
    if (!canPlay) return { phrase: "One step at a time!", tip: "ผ่านร้านก่อนหน้าก่อน แล้วค่อยกลับมาร้านนี้นะ" };
    return detail === "r1"
      ? { phrase: "Let’s take an order!", tip: "ฟังลูกค้า เลือกคำตอบ แล้วทำอาหารตามออเดอร์" }
      : { phrase: "Your turn, Chef!", tip: "ฟังลูกค้าแล้วลองพูดตอบ ขอดูตัวช่วยได้ถ้าติดขัด" };
  }
  if (page === "test" && detail === "pre") return { phrase: "Ready to start?", tip: "ลองทำแบบทดสอบก่อนเรียน เพื่อดูว่ารู้อะไรแล้วบ้าง" };
  if (page === "test" && detail === "post") return canPostTest
    ? { phrase: "You’ve got this!", tip: "ทำแบบทดสอบหลังเรียน แล้วเปรียบเทียบกับคะแนนก่อนเรียน" }
    : { phrase: "Almost there!", tip: "ผ่านเกมให้ครบ 5 ร้านเพื่อเปิดแบบทดสอบหลังเรียน" };
  return Object.hasOwn(pageHints, page) ? pageHints[page] : null;
}

export function usePetCompanion() {
  const hydrated = useHydrated();
  const { ready, isTester } = useAuth();
  const petId = useVirtualPetStore(s => isTester || s.ownedPetIds.includes(s.selectedPetId)
    ? s.selectedPetId : s.ownedPetIds[0]);
  const pet = useVirtualPetStore(s => s.pets[petId]);
  const outfit = useVirtualPetStore(s => s.equippedByPet[petId]);
  const inventory = useVirtualPetStore(s => s.inventoryItemIds);
  const level = pet?.level ?? 1;
  const equipped = useMemo(() => {
    const available = isTester ? outfit : Object.fromEntries(Object.entries(outfit ?? {}).filter(([, id]) => inventory.includes(id)));
    return sanitizeOutfit(available, petId, level);
  }, [inventory, isTester, level, outfit, petId]);
  if (!hydrated || !ready || !pet || !petById[petId]) return null;

  const floors = virtualPetCatalog.levelThresholds;
  const floor = floors[level - 1] ?? 0;
  const target = floors[level] ?? null;
  return { petId, level, equipped, name: pet.customName, xp: pet.xp, target,
    progress: target !== null ? Math.min(target - floor, Math.max(0, pet.xp - floor)) : 1,
    range: target !== null ? target - floor : 1 };
}

export default function PetCompanion({ profileClassName }: { profileClassName?: string } = {}) {
  const pathname = usePathname();
  if (pathname === "/select") return null;
  if ((pathname === "/profile") !== Boolean(profileClassName)) return null;
  if (!getHint(pathname, false, false)) return null;
  return <FloatingCompanion key={pathname} pathname={pathname} className={profileClassName}/>;
}

export function LevelSelectCompanion({ className }: { className: string }) {
  return <FloatingCompanion pathname="/select" className={className}/>;
}

function FloatingCompanion({ pathname, className = "" }: { pathname: string; className?: string }) {
  const pet = usePetCompanion();
  const { isTester } = useAuth();
  const inGame = pathname.startsWith("/play/");
  const levelId = pathname.split("/")[2];
  const gamePhase = useGameplayStore(state => inGame && state.currentRestaurantId === levelId ? state.phase : undefined);
  const canPlay = useGameStore(state => state.progress[levelId]?.unlocked ?? false) || isTester;
  const canPostTest = useGameStore(state => LEVEL_ORDER.every(id => (state.progress[id]?.stars ?? 0) > 0)) || isTester;
  const hint = getHint(pathname, canPlay, canPostTest);
  const [open, setOpen] = useState(false);
  const [hintExpired, setHintExpired] = useState(false);
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const readyToShow = Boolean(pet && hint);

  useEffect(() => {
    if (!readyToShow) return;
    const timeout = window.setTimeout(() => setHintExpired(true), 7500);
    return () => window.clearTimeout(timeout);
  }, [readyToShow]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (root.current?.contains(document.activeElement)) toggle.current?.focus();
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!pet || !hint || gamePhase === "cooking") return null;

  return (
    <aside ref={root} className={`${styles.companion} ${inGame ? styles.inGame : ""} ${className}`} data-pet-companion data-pet-phase={gamePhase} aria-label="คู่หูสัตว์เลี้ยง">
      <div className={styles.stage}>
        <span className={styles.shadow} aria-hidden="true" />
        <span className={styles.sprite} aria-hidden="true">
          <span className={`${styles.canvas} ${pet.level === 1 && pet.petId !== "skyflare-dragon" ? styles.babyCanvas : ""}`} data-pet-canvas>
            <PetLook {...pet} sizes={inGame ? "(max-width: 767px) 118px, 176px" : "(max-width: 639px) 152px, 224px"} decorative eager />
          </span>
        </span>
        {!open && !hintExpired && <div className={styles.bubble} data-pet-hint>
          <strong lang="en">{hint.phrase}</strong>
          <span lang="th">{hint.tip}</span>
        </div>}
        <button ref={toggle} type="button" className={styles.trigger} onClick={() => setOpen(value => !value)}
          aria-label={`ดูความคืบหน้าของ ${pet.name} เลเวล ${pet.level}`} aria-controls={panelId} aria-expanded={open}>
          <span className={styles.level} aria-hidden="true">Lv. {pet.level}</span>
        </button>
      </div>
      <div id={panelId} className={styles.panel} data-pet-panel hidden={!open}>
        <div className={styles.heading}>
          <div className={styles.identity}>
            <span className={styles.eyebrow}>คู่หูของฉัน</span>
            <strong>{pet.name}</strong>
          </div>
          <button type="button" className={styles.close} aria-label="ปิดความคืบหน้าสัตว์เลี้ยง"
            onClick={() => { setOpen(false); toggle.current?.focus(); }}>
            <X size={16} aria-hidden="true"/>
          </button>
        </div>
        <div className={styles.growth}>
          <div className={styles.numbers}>
            <b>Lv. {pet.level}</b>
            <span>{pet.target !== null ? `${pet.xp.toLocaleString("th-TH")} / ${pet.target.toLocaleString("th-TH")} XP` : `เลเวลสูงสุด · ${pet.xp.toLocaleString("th-TH")} XP`}</span>
          </div>
          <progress aria-label="ความคืบหน้าสู่เลเวลถัดไป" aria-valuetext={pet.target !== null
            ? `${pet.xp} จาก ${pet.target} XP` : `เลเวลสูงสุด · ${pet.xp} XP`}
            value={pet.progress} max={pet.range}/>
        </div>
        <p className={styles.panelHint}>
          <strong lang="en">{hint.phrase}</strong>
          <span lang="th">{hint.tip}</span>
        </p>
        {!inGame && <Link href="/pet" className={styles.open} aria-label="เปิด Pet World">
          <span>Pet World</span><ChevronRight size={18} aria-hidden="true"/>
        </Link>}
      </div>
    </aside>
  );
}

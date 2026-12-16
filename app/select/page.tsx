"use client";

import { useEffect } from "react";
import Image from "next/image";
import PlayerChip from "@/components/PlayerChip";
import { LevelSelectCompanion } from "@/components/PetCompanion";
import Link from "next/link";
import { ArrowLeft, ChefHat, Check, Coins, Lock, Mic, MousePointerClick, Play, RotateCcw, Star, Store, Target } from "lucide-react";
import { useGameStore } from "@/lib/store";
import { useVirtualPetStore } from "@/lib/virtualPetStore";
import { prefetchLevels } from "@/lib/preload";
import { useHydrated } from "@/lib/useHydrated";
import { useAuth } from "@/lib/auth";
import { PRACTICE_KINDS } from "@/lib/quiz";
import restaurantsData from "@/data/restaurants.json";
import styles from "./select.module.css";

const SHOP_MARKS: Record<string, string> = { r1: "🌸", r2: "🍅", r3: "🌶️", r4: "🥐", r5: "⭐" };

export default function SelectScreen() {
  const { profile, progress } = useGameStore();
  const coins = useVirtualPetStore(state => state.coins);
  const mounted = useHydrated();
  const { isTester } = useAuth();

  useEffect(() => {
    prefetchLevels(restaurantsData.filter(restaurant => isTester || progress[restaurant.id]?.unlocked).map(restaurant => restaurant.id));
  }, [isTester, progress]);

  if (!mounted) return <main className={styles.scene} aria-busy="true" />;

  const stars = restaurantsData.reduce((sum, restaurant) => sum + (progress[restaurant.id]?.stars ?? 0), 0);
  const completed = restaurantsData.filter(restaurant => (progress[restaurant.id]?.stars ?? 0) > 0).length;
  const next = restaurantsData.find(restaurant => progress[restaurant.id]?.unlocked && !progress[restaurant.id]?.stars);
  const avatar = profile.avatar?.face?.startsWith("/") ? profile.avatar.face : "/assets/avatars/avatar1.webp";

  return (
    <main className={styles.scene}>
      <div className={styles.content}>
        <header className={styles.header}>
          <Link href="/menu" className={styles.back}><ArrowLeft size={18}/> เมนูหลัก</Link>
          <div className={styles.sign}>
            <ChefHat size={39} className={styles.hat} aria-hidden="true"/>
            <h1>LEVEL SELECT</h1>
            <p>Where are we cooking today, Chef?</p>
          </div>
          <PlayerChip className={styles.profileSlot}/>
        </header>

        <section className={styles.stats} aria-label="ความคืบหน้า">
          <span><Store size={20} aria-hidden="true"/><b>{completed}/{restaurantsData.length}</b> ร้านที่ผ่าน</span>
          <span className={styles.starStat}><Star size={20} aria-hidden="true"/><progress value={stars} max={restaurantsData.length*3} aria-label="ดาวสะสม"/><b>{stars}/{restaurantsData.length*3} ดาว</b></span>
          <Link href="/pet"><Coins size={22} aria-hidden="true"/><b>{coins.toLocaleString("th-TH")}</b> เหรียญสัตว์เลี้ยง</Link>
        </section>

        <div className={styles.intro}>
          <section className={styles.goals}>
            <h2><Target size={19}/> เป้าหมายการเล่น</h2>
            <ul>
              {[[completed >= 2, "ผ่านอย่างน้อย 2 ร้าน"], [stars >= 6, "สะสมอย่างน้อย 6 ดาว"]].map(([done, label]) => (
                <li key={String(label)}><span className={done ? styles.checked : styles.pending}>{done && <Check size={13}/>}</span>{label}</li>
              ))}
            </ul>
          </section>
          <section className={styles.guide}>
            <Image src={avatar} alt="" width={70} height={70}/>
            <div><h2>วันนี้อยากเปิดร้านไหน?</h2><p>เลือกร้านเพื่อฝึกรับออเดอร์และทำอาหาร สะสมดาวแล้วไปต่อที่ร้านถัดไป</p></div>
          </section>
        </div>

        <section className={styles.grid} aria-label="ร้านอาหารทั้งห้าร้าน">
          {restaurantsData.map((restaurant, index) => {
            const unlocked = isTester || Boolean(progress[restaurant.id]?.unlocked);
            const earned = progress[restaurant.id]?.stars ?? 0;
            const Mode = restaurant.answerMode === "speak" ? Mic : MousePointerClick;
            const Action = !unlocked ? Lock : earned ? RotateCcw : Play;
            const mark = SHOP_MARKS[restaurant.id];
            const body = <>
              <div className={styles.cover}>
                {restaurant.image && <Image src={restaurant.id === "r2" ? "/assets/food/select-italian.webp" : restaurant.image} alt="" fill sizes="(max-width: 540px) 100vw, (max-width: 880px) 50vw, 33vw"/>}
                <span className={styles.cuisine}><b>Lv.{index+1}</b> {restaurant.cuisine}</span>
                {earned > 0 && <span className={styles.passed} aria-label="ผ่านแล้ว" role="img"><Check size={22} aria-hidden="true"/></span>}
              </div>
              <div className={styles.cardBody}>
                <h2><span aria-hidden="true">{mark}</span> {restaurant.name} <span aria-hidden="true">{mark}</span></h2>
                <div className={styles.stars} aria-label={`ได้ ${earned} จาก 3 ดาว`}>
                  {[0,1,2].map(i => <Star key={i} size={24} aria-hidden="true" className={i < earned ? styles.earned : ""}/>)}
                </div>
                <p>{restaurant.description}</p>
                <div className={styles.details}><span><Mode size={13}/>{restaurant.answerMode === "speak" ? "พูดตอบ (มีตัวช่วย)" : "เลือกคำตอบ"}</span><span>{restaurant.cefr} · ยาก {restaurant.difficulty}/5</span></div>
                <span className={`${styles.action} ${earned ? styles.replay : ""}`}><Action size={17}/>{!unlocked ? `ต้องผ่านเลเวล ${index} ก่อน` : earned ? "ทบทวนอีกครั้ง" : "เริ่มเล่น"}</span>
              </div>
            </>;
            const className = `${styles.card} ${next?.id === restaurant.id ? styles.featured : ""} ${earned > 0 ? styles.completed : ""} ${unlocked ? "" : styles.locked}`;
            return unlocked ? <Link key={restaurant.id} href={`/play/${restaurant.id}`} className={className} data-restaurant={restaurant.id}>{body}</Link>
              : <article key={restaurant.id} className={className} data-restaurant={restaurant.id}>{body}</article>;
          })}
          <div className={styles.petCorner}><LevelSelectCompanion className={styles.selectPet}/></div>
          <figure className={styles.boardCorner}>
            <Image src="/assets/level-select-board.webp" alt="" fill sizes="(max-width: 540px) min(46vw, 182px), (max-width: 920px) 220px, 270px" className={styles.boardArt}/>
            <figcaption className={styles.boardCopy} lang="en">
              <span><strong>{restaurantsData.length}</strong> Restaurants</span>
              <span><strong>{PRACTICE_KINDS.length}</strong> Practice Modes</span>
            </figcaption>
          </figure>
        </section>
      </div>
    </main>
  );
}

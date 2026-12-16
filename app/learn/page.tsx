"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowRight, BookOpen, Cake, ChartNoAxesColumnIncreasing, Check, ChefHat, Flame, MessageCircle, Play, Sparkles, Star, Target, Utensils, UtensilsCrossed, Volume2 } from "lucide-react";
import { CefrBadge, PlayerChip } from "@/components/AppShell";
import IngredientPicture from "@/components/IngredientPicture";
import { useAuth } from "@/lib/auth";
import { useHydrated } from "@/lib/useHydrated";
import { useGameStore } from "@/lib/store";
import { speak } from "@/lib/tts";
import { vocab } from "@/lib/quiz";
import grammarData from "@/data/grammar.json";
import { restaurantLessons } from "@/data/restaurant-lessons";
import type { GrammarPoint } from "@/lib/types";
import styles from "./learn.module.css";

const grammar = grammarData as GrammarPoint[];
const categories = [
  { id: "savory", icon: Utensils, label: "ของคาว", description: "คำศัพท์เกี่ยวกับวัตถุดิบของคาว เช่น ปลา ข้าว ผัก และเครื่องปรุง" },
  { id: "dessert", icon: Cake, label: "ของหวาน", description: "คำศัพท์เกี่ยวกับขนมและวัตถุดิบทำของหวาน เช่น มาการอง เบอร์รี และน้ำเชื่อม" },
  { id: "phrases", icon: MessageCircle, label: "บทสนทนา", description: "คำและสำนวนสำหรับต้อนรับลูกค้า แนะนำเมนู และรับออเดอร์" },
  { id: "cooking", icon: ChefHat, label: "การทำอาหาร", description: "คำกริยาที่ใช้เตรียมวัตถุดิบและทำอาหาร" },
  { id: "grammar", icon: BookOpen, label: "ไวยากรณ์", description: "รูปประโยคและตัวอย่างภาษาอังกฤษสำหรับใช้ในร้านอาหาร" },
] as const;
const dessertIngredients = new Set(["macaron_pink", "berries", "batter", "butter", "syrup", "strawberries", "blueberries"]);
const bangkokDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" });
const dayMs = 86_400_000;
const currentDay = () => Math.floor((Date.now() + 7 * 3_600_000) / dayMs) * dayMs;
const serverDay = () => 0;

function subscribeToDay(update: () => void) {
  const interval = window.setInterval(update, 60_000);
  window.addEventListener("focus", update);
  return () => {
    window.clearInterval(interval);
    window.removeEventListener("focus", update);
  };
}

function LearningSidebar({ passed, stars, total }: { passed: number; stars: number; total: number }) {
  const hydrated = useHydrated();
  const records = useGameStore(state => state.records);
  const now = useSyncExternalStore(subscribeToDay, currentDay, serverDay);
  const today = bangkokDay.format(now);
  const tasks = [
    { label: "เล่นเกมร้านอาหาร 1 รอบ", rows: records.attempts },
    { label: "ทำแบบฝึก 1 รอบ", rows: records.practice },
    { label: "ทำแบบทดสอบ 1 ครั้ง", rows: records.tests },
  ].map(task => ({
    label: task.label,
    days: new Set(hydrated ? task.rows.flatMap(row => {
      const time = Date.parse(row.created_at);
      return Number.isFinite(time) ? [bangkokDay.format(time)] : [];
    }) : []),
  }));
  const activeDays = new Set(tasks.flatMap(task => [...task.days]));
  const offset = activeDays.has(today) ? 0 : 1;
  let streak = 0;
  while (activeDays.has(bangkokDay.format(now - (offset + streak) * dayMs))) streak++;

  return <aside className={styles.sidebar} aria-label="กิจกรรมและความคืบหน้า">
    <section className={styles.today}>
      <div className={styles.streak}><Flame size={26} aria-hidden="true"/><div>ต่อเนื่อง<strong>{streak} วัน</strong></div></div>
      <h2><Target size={20} aria-hidden="true"/> เป้าหมายวันนี้</h2>
      <ul>{tasks.map(task => {
        const done = task.days.has(today);
        return <li key={task.label}>
          <span className={done ? styles.done : styles.pending} aria-hidden="true">{done && <Check size={14} strokeWidth={3}/>}</span>
          <span>{task.label}</span><span className="sr-only">{done ? "ทำแล้ว" : "ยังไม่ทำ"}</span>
        </li>;
      })}</ul>
    </section>
    <section className={styles.progressCard}>
      <h2><Star size={20} aria-hidden="true"/> เส้นทางเชฟ</h2>
      <Link href="/dashboard">ดูความก้าวหน้า <ArrowRight size={15} aria-hidden="true"/></Link>
      <div className={styles.medal} aria-hidden="true"><ChefHat size={35}/></div>
      <strong>ผ่านแล้ว {passed} / {total} ร้าน</strong>
      <progress max={total} value={passed} aria-label="จำนวนร้านที่ผ่าน"/>
      <p>สะสม {stars} / {total * 3} ดาว</p>
    </section>
  </aside>;
}

export default function LearnScreen() {
  const [category, setCategory] = useState<(typeof categories)[number]>(categories[0]);
  const hydrated = useHydrated();
  const { isTester } = useAuth();
  const progress = useGameStore(state => state.progress);
  const stages = restaurantLessons.map(lesson => ({
    ...lesson,
    stars: hydrated ? progress[lesson.id]?.stars ?? 0 : 0,
    unlocked: hydrated ? isTester || Boolean(progress[lesson.id]?.unlocked) : lesson.number === 1,
  }));
  const featured = stages.find(stage => stage.unlocked && stage.stars === 0);
  const passed = stages.filter(stage => stage.stars > 0).length;
  const stars = stages.reduce((sum, stage) => sum + stage.stars, 0);
  const words = vocab.filter(word => {
    if (category.id === "phrases") return word.topic === "phrase";
    if (category.id === "cooking") return word.topic === "cooking";
    if (word.topic !== "food" || category.id === "grammar") return false;
    const dessert = dessertIngredients.has(word.ingredient ?? "");
    return category.id === "dessert" ? dessert : !dessert;
  });

  return (
    <main className={styles.scene}>
      <div className={styles.content}>
        <header>
          <div className={styles.topbar}>
            <Link href="/menu" className={styles.back}><ArrowLeft size={17} aria-hidden="true"/> เมนูหลัก</Link>
            <PlayerChip/>
          </div>
          <div className={styles.hero}>
            <div className={styles.sign}>
              <ChefHat className={styles.hat} aria-hidden="true"/>
              <h1 lang="en">LESSONS</h1>
              <p>คำศัพท์ · บทสนทนา · ไวยากรณ์</p>
            </div>
            <div className={styles.welcome}>
              <div>
                <strong>วันนี้อยากฝึกอะไรดี เชฟ?</strong>
                <p>เลือกร้านเพื่อเตรียมตัวก่อนลงครัว หรือเลือกหมวดที่อยากทบทวน</p>
              </div>
              <Image src="/assets/menu-cloche.webp" alt="" width={620} height={653} sizes="130px"/>
            </div>
          </div>
        </header>
        <div className={styles.dashboard}>
        <div className={styles.mainColumn}>
        <section aria-labelledby="restaurant-lessons" className={styles.restaurantPanel}>
          <div className={styles.sectionHeading}>
            <h2 id="restaurant-lessons"><BookOpen size={24} aria-hidden="true"/> บทเรียนประจำด่าน</h2>
            <p>เลือกร้านเพื่อทบทวนคำศัพท์และลองทำแบบฝึกก่อน–หลัง</p>
          </div>
          <div className={styles.restaurantGrid}>
          {stages.map(lesson => {
            const complete = lesson.stars > 0;
            const Action = complete ? Check : lesson.unlocked ? Play : BookOpen;
            const tone = complete ? styles.passed : featured?.id === lesson.id ? styles.featured : "";
            return (
            <Link key={lesson.id} href={`/learn/${lesson.slug}`} className={`${styles.restaurantCard} ${tone}`}>
              <div className={styles.cover}>
                <Image src={lesson.cover} alt="" fill sizes="(min-width: 1180px) 215px, (min-width: 740px) 20vw, (min-width: 520px) 33vw, 50vw" className="object-cover"/>
                <span>ด่าน {lesson.number}</span>
              </div>
              <div className={styles.restaurantBody}>
                <h3 lang="en">{lesson.name}</h3>
                <div className={styles.stars} aria-label={`ดาวจากเกม ${lesson.stars} จาก 3`} role="img">
                  {[0, 1, 2].map(index => <Star key={index} size={17} className={index < lesson.stars ? styles.earned : ""} aria-hidden="true"/>)}
                </div>
                <span className={styles.restaurantAction}><Action size={14} aria-hidden="true"/>
                  {complete ? "ทบทวนบทเรียน" : lesson.unlocked ? "เริ่มเรียน" : "อ่านล่วงหน้า"}
                </span>
              </div>
            </Link>
            );
          })}
          </div>
        </section>
      <section aria-labelledby="lesson-categories" className={styles.categories}>
      <h2 id="lesson-categories"><ChefHat size={26} aria-hidden="true"/> เรียนตามหมวด</h2>
      <div role="group" aria-label="หมวดบทเรียน" className={styles.filters}>
        {categories.map(({ icon: Icon, ...option }) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={option.id === category.id}
            aria-controls="lesson-category-content"
            onClick={() => setCategory({ icon: Icon, ...option })}
          >
            <Icon size={18} aria-hidden="true"/>
            {option.label}
          </button>
        ))}
      </div>
      </section>

      <div className={styles.tip}>
        <Sparkles size={24} aria-hidden="true"/>
        <div><strong>เคล็ดลับจากครัว</strong><p>ลองฟังเสียงตัวอย่าง แล้วพูดตามก่อนเริ่มฝึก</p></div>
        <a href="#lesson-category-content">เริ่มทบทวน <ArrowDown size={16} aria-hidden="true"/></a>
      </div>

      <section id="lesson-category-content" aria-labelledby="category-title" className={styles.library}>
      <div className={styles.libraryHead}>
        <div className={styles.sectionHeading}>
          <h2 id="category-title"><category.icon size={23} aria-hidden="true"/> {category.label}</h2>
          <p>{category.description}</p>
        </div>
        <div className={styles.libraryActions}>
          <Link href="/practice">
            <ChartNoAxesColumnIncreasing size={17} aria-hidden="true"/> ไปที่แบบฝึก
          </Link>
          <Link href="/select">
            <UtensilsCrossed size={17} aria-hidden="true"/> เลือกด่านเล่น
          </Link>
        </div>
      </div>

      {category.id === "grammar" ? (
      <div key={category.id} className={styles.grammarGrid}>
        {grammar.map((g) => (
          <article key={g.id} className={styles.grammarCard}>
            <div className="flex items-start justify-between gap-2 mb-1">
              <p className="font-bold text-lg text-stone-800">{g.title}</p>
              <CefrBadge level={g.cefr} />
            </div>
            <p className="font-mitr text-orange-700 mb-2">{g.th}</p>
            <p className="font-mitr text-sm text-stone-600 leading-relaxed mb-3">{g.explain}</p>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {g.patterns.map((p) => (
                <code key={p} className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-2 py-1">{p}</code>
              ))}
            </div>
            <ul className="space-y-1.5">
              {g.examples.map((ex) => (
                <li key={ex} className="flex items-start gap-2 text-stone-700">
                  <button type="button" onClick={() => speak(ex)} className="shrink-0 mt-0.5 p-1 rounded-full bg-orange-100 text-orange-700 hover:bg-orange-200" aria-label={`ฟังประโยค ${ex}`}>
                    <Volume2 size={14} />
                  </button>
                  <span>{ex}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      ) : (
          <div key={category.id}>
            <p className={styles.count}>{words.length} คำ</p>
            <div className={styles.wordGrid}>
              {words.map((w, i) => (
                <article key={`${w.level}-${w.word}-${i}`} className={styles.word}>
                  {w.ingredient && (
                    <div className={styles.ingredient}>
                      <IngredientPicture id={w.ingredient} className="w-full h-full scale-125" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button type="button" onClick={() => speak(w.word, { rate: 0.8 })} className={styles.wordAudio} lang="en">
                        {w.word} <Volume2 size={15} aria-hidden="true"/>
                      </button>
                      <CefrBadge level={w.cefr} />
                      {w.pos && <span className="text-[10px] text-stone-400">{w.pos}</span>}
                    </div>
                    <p className="font-mitr text-orange-700 text-sm">{w.th}</p>
                    {w.example && category.id === "phrases" && <p className="text-xs text-stone-500 mt-1 line-clamp-2">“{w.example}”</p>}
                  </div>
                </article>
              ))}
            </div>
          </div>
      )}
      </section>
      </div>
      <LearningSidebar passed={passed} stars={stars} total={stages.length}/>
      </div>
    </div>
    </main>
  );
}

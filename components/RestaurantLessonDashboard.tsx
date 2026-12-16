"use client";

import { useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown, ArrowLeft, ArrowRight, BookOpen, Check, ChefHat, ChevronLeft, ChevronRight, ClipboardCheck,
  Gamepad2, Headphones, Lock, MessageCircle, Mic, MousePointerClick, Play, Sparkles, Star, Target, Trophy, Utensils, Volume2,
} from "lucide-react";
import { CefrBadge, PlayerChip } from "@/components/AppShell";
import IngredientPicture from "@/components/IngredientPicture";
import type { RestaurantLesson } from "@/data/restaurant-lessons";
import type { SakuraForm as LessonForm } from "@/data/sakura-lesson";
import { useGameStore } from "@/lib/store";
import { speak } from "@/lib/tts";
import styles from "./restaurant-lesson.module.css";

const prompts: Record<string, readonly string[]> = {
  r1: ["Good evening. Do you have a table for one?", "I’m vegetarian. What would you recommend?", "I’d like one tuna nigiri without wasabi, please."],
  r2: ["What’s your signature dish?", "What’s on the Margherita pizza?", "Could I have spaghetti al dente with extra Parmesan?"],
  r3: ["What’s in Som Tam Poo?", "Can you make it mild?", "I’m allergic to peanuts. Can you check the ingredients?"],
  r4: ["Do you have any seasonal desserts?", "What are your pancakes like?", "What tea would go with the berries?"],
  r5: ["What comes with the cheeseburger?", "Could you hold the lettuce?", "My fries are cold. Could you replace them?"],
};
const goalIcons = [MessageCircle, Utensils, ClipboardCheck];

function Dialogue({ lesson }: { lesson: RestaurantLesson }) {
  const [index, setIndex] = useState(0);
  const count = lesson.goals.length;
  const scene = lesson.goals[index];
  const lines = [
    { text: prompts[lesson.id]?.[index] ?? "What do you recommend?", role: "ลูกค้า", column: lesson.customers[0]?.spriteColumn ?? 1 },
    { text: scene.sample, role: "เชฟ", column: 0 },
  ];
  return <section className={`${styles.panel} ${styles.dialogue}`} aria-labelledby="lesson-dialogue">
    <h2 id="lesson-dialogue"><MessageCircle size={24} aria-hidden="true"/> ตัวอย่างบทสนทนา</h2>
    <div className={styles.bubbles} aria-live="polite">
      {lines.map(line => <div className={styles.speaker} key={line.role}>
        <span className={styles.avatar} style={{ backgroundPosition: `${line.column * 100 / 3}% 0` }} aria-hidden="true"/>
        <button type="button" onClick={() => speak(line.text)} className={styles.bubble}>
          <small>{line.role} <Volume2 size={15} aria-hidden="true"/></small>
          <span lang="en">{line.text}</span>
        </button>
      </div>)}
    </div>
    <div className={styles.dialogueNav}>
      <button type="button" aria-label="บทสนทนาก่อนหน้า" onClick={() => setIndex(i => (i + count - 1) % count)}><ChevronLeft size={20}/></button>
      <div>{lesson.goals.map((goal, i) => <button type="button" key={goal.title} onClick={() => setIndex(i)}
        className={styles.dot} aria-label={`บทสนทนาที่ ${i + 1}`} aria-pressed={index === i}/>)}</div>
      <button type="button" aria-label="บทสนทนาถัดไป" onClick={() => setIndex(i => (i + 1) % count)}><ChevronRight size={20}/></button>
    </div>
  </section>;
}

export default function RestaurantLessonDashboard({ lesson, canPlay, scores, busy, onStart }: {
  lesson: RestaurantLesson;
  canPlay: boolean | null;
  scores: Record<LessonForm, number | null>;
  busy: boolean;
  onStart: (form: LessonForm) => void;
}) {
  const [showWords, setShowWords] = useState(false);
  const progress = useGameStore(state => state.progress[lesson.id]);
  const stars = canPlay === null ? 0 : progress?.stars ?? 0;
  const bestScore = canPlay === null ? 0 : progress?.score ?? 0;
  const Mode = lesson.answerMode === "speak" ? Mic : MousePointerClick;
  const backdrop = { "--lesson-scene": `url('${lesson.scene.dining}')` } as CSSProperties;
  const words = showWords ? lesson.vocabulary : [
    ...lesson.vocabulary.filter(word => word.ingredient),
    ...lesson.vocabulary.filter(word => !word.ingredient),
  ].slice(0, 5);
  const postTotal = lesson.questions.post.length;
  const goals = [
    { label: "ลองทำแบบฝึกก่อนเรียน", done: scores.pre !== null },
    { label: "ทำแบบฝึกหลังเรียนได้อย่างน้อย 80%", done: scores.post !== null && scores.post * 5 >= postTotal * 4 },
    { label: "เล่นด่านและได้อย่างน้อย 1 ดาว", done: stars > 0 },
  ];

  return <main className={styles.scene} data-lesson={lesson.id} style={backdrop}>
    <div className={styles.content}>
      <header className={styles.masthead}>
        <Link href="/learn" className={styles.back}><ArrowLeft size={18} aria-hidden="true"/> บทเรียน</Link>
        <div className={styles.sign}>
          <ChefHat className={styles.signHat} size={35} aria-hidden="true"/>
          <h1 lang="en">{lesson.name.toUpperCase()}</h1>
          <span>บทเรียนประจำด่าน {lesson.number}</span>
        </div>
        <div className={styles.player}><PlayerChip/></div>
      </header>
      <div className={styles.layout}>
        <div className={styles.primary}>
          <section className={styles.hero} aria-labelledby="lesson-intro">
            <div className={styles.heroArt}>
              <Image src={lesson.cover} alt="" fill sizes="(min-width: 1050px) 700px, 100vw" className={styles.food}/>
              <span className={styles.chefArt} aria-hidden="true"/>
              <span className={styles.heroNote}><Sparkles size={18} aria-hidden="true"/> มาฝึกภาษาอังกฤษ<br/>ในร้านนี้กันเถอะ!</span>
            </div>
            <div className={styles.intro}>
              <div className={styles.badges}><span><Star size={14} aria-hidden="true"/> ด่าน {lesson.number}</span><span>{lesson.cuisine} · {lesson.vocabulary.length} คำศัพท์</span></div>
              <h2 id="lesson-intro">{lesson.title}</h2>
              <p><Mode size={18} aria-hidden="true"/> {lesson.answerMode === "speak" ? "เรียนคำศัพท์และฝึกพูดตอบลูกค้า" : "เรียนคำศัพท์และฝึกเลือกคำตอบให้เหมาะกับลูกค้า"}</p>
              <a href="#lesson-checks" className={styles.start}><Play size={17} aria-hidden="true"/> เริ่มเรียน {lesson.name}</a>
            </div>
          </section>
          <nav aria-label="ลำดับการเรียนที่แนะนำ">
            <ol className={styles.steps}>
              <li><a href="#lesson-goals"><b>1</b> จุดประสงค์การเรียน</a></li>
              <li><a href="#lesson-words" onClick={() => setShowWords(true)}><b>2</b> ทบทวนบทเรียน</a></li>
              <li><a href="#lesson-play"><b>3</b> เล่นด่าน</a></li>
              <li><a href="#lesson-post"><b>4</b> ลองทำหลังเรียน</a></li>
            </ol>
          </nav>
          <div className={styles.pair}>
            <section className={`${styles.panel} ${styles.goalPanel}`} aria-labelledby="lesson-goals">
              <h2 id="lesson-goals"><Target size={24} aria-hidden="true"/> จุดประสงค์ของด่านนี้</h2>
              <div className={styles.goals}>
                {lesson.goals.map((goal, index) => {
                  const Icon = goalIcons[index] ?? BookOpen;
                  return <div key={goal.title}><Icon size={27} aria-hidden="true"/><h3>{goal.title}</h3></div>;
                })}
              </div>
            </section>
            <Dialogue lesson={lesson}/>
          </div>
          <section className={styles.panel} aria-labelledby="lesson-checks">
            <div className={styles.sectionHead}>
              <h2 id="lesson-checks"><Gamepad2 size={25} aria-hidden="true"/> แบบฝึกหัดและกิจกรรม</h2>
              <p>มีเฉลยทันที · คะแนนทบทวนเก็บในแท็บนี้</p>
            </div>
            <div className={styles.activities}>
              <button type="button" data-tone="blue" disabled={busy} onClick={() => onStart("pre")}>
                <strong><BookOpen size={24} aria-hidden="true"/> แบบฝึกก่อนเรียน</strong>
                <span>{lesson.questions.pre.length} ข้อ{scores.pre !== null ? ` · ล่าสุด ${scores.pre}/${lesson.questions.pre.length}` : " · ทดสอบความพร้อม"}</span>
              </button>
              <a href="#lesson-words" onClick={() => setShowWords(true)} data-tone="gold">
                <strong><Headphones size={24} aria-hidden="true"/> เรียนคำศัพท์</strong>
                <span>ฟังและทบทวน {lesson.vocabulary.length} คำ</span>
              </a>
              {canPlay ? <Link id="lesson-play" href={`/play/${lesson.id}`} data-tone="lilac" aria-label={`เล่นด่าน ${lesson.name}`}>
                <strong><Utensils size={24} aria-hidden="true"/> ฝึกใช้ในเกม</strong>
                <span>รับออเดอร์ในร้าน</span>
              </Link> : <a id="lesson-play" href="#lesson-play-status" data-tone="lilac">
                <strong><Utensils size={24} aria-hidden="true"/> ฝึกใช้ในเกม</strong>
                <span>ดูเงื่อนไขเข้าเล่น</span>
              </a>}
              <button id="lesson-post" type="button" data-tone="pink" disabled={busy} onClick={() => onStart("post")}>
                <strong><Trophy size={24} aria-hidden="true"/> แบบฝึกหลังเรียน</strong>
                <span>{postTotal} ข้อ{scores.post !== null ? ` · ล่าสุด ${scores.post}/${postTotal}` : " · ทบทวนความเข้าใจ"}</span>
              </button>
            </div>
          </section>
          <section className={styles.panel} aria-labelledby="lesson-words">
            <div className={styles.sectionHead}>
              <h2 id="lesson-words"><BookOpen size={25} aria-hidden="true"/> คำศัพท์หลัก {lesson.vocabulary.length} รายการ</h2>
              <button type="button" className={styles.smallAction} onClick={() => setShowWords(value => !value)}
                aria-expanded={showWords} aria-controls="lesson-word-list">
                {showWords ? "แสดงเฉพาะตัวอย่าง" : `ดูทั้งหมด ${lesson.vocabulary.length} คำ`} <ArrowDown size={15} aria-hidden="true"/>
              </button>
            </div>
            <ul className={styles.words} id="lesson-word-list">
              {words.map(word => (
                <li key={word.word} className={styles.word}>
                  <div className={styles.ingredient}>{word.ingredient
                    ? <IngredientPicture id={word.ingredient} className="h-full w-full"/>
                    : <BookOpen size={23} aria-hidden="true"/>}
                  </div>
                  <div className={styles.wordCopy}>
                    <button type="button" onClick={() => speak(word.word, { rate: 0.8 })} lang="en">
                      {word.word} <Volume2 size={15} aria-hidden="true"/>
                    </button>
                    {word.cefr && <CefrBadge level={word.cefr}/>}
                    <p>{word.th}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <aside className={styles.sidebar} aria-label="เป้าหมายและสถานะด่าน">
          <section className={`${styles.panel} ${styles.goalPanel}`}>
            <h2><Target size={23} aria-hidden="true"/> เป้าหมายด่านนี้</h2>
            <ul className={styles.checklist}>{goals.map(goal => <li key={goal.label}>
              <span data-complete={goal.done} aria-hidden="true">{goal.done && <Check size={15}/>}</span>
              {goal.label}<span className="sr-only"> · {goal.done ? "สำเร็จแล้ว" : "ยังไม่สำเร็จ"}</span>
            </li>)}</ul>
          </section>
          <section className={styles.panel}>
            <h2><Trophy size={23} aria-hidden="true"/> ผลการเล่นด่านนี้</h2>
            <dl className={styles.stats}><div><dt>คะแนนสูงสุด</dt><dd>{bestScore.toLocaleString("th-TH")}</dd></div><div><dt>ดาวสะสม</dt><dd>{stars} / 3</dd></div></dl>
            <Link className={styles.smallAction} href="/ranking">ดูอันดับรวม <ArrowRight size={15} aria-hidden="true"/></Link>
          </section>
          <section id="lesson-play-status" className={`${styles.panel} ${styles.playPanel}`}>
            <h2><Gamepad2 size={23} aria-hidden="true"/> ลงครัวจริง</h2>
            <div className={styles.starMedal} aria-hidden="true"><Star size={42} fill="currentColor"/></div>
            <p>ผ่านด่านเมื่อได้อย่างน้อย 1 ดาว</p>
            {!canPlay && <p className={styles.locked}>{canPlay === null ? "กำลังตรวจสอบสถานะด่าน…" : <>
              <Lock size={16} aria-hidden="true"/> เล่นได้เมื่อผ่านด่าน {lesson.number - 1} · อ่านบทเรียนได้เลย
            </>}</p>}
          </section>
        </aside>
      </div>
    </div>
  </main>;
}

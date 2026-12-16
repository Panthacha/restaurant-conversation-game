"use client";

import { Suspense, useState, useSyncExternalStore, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, BookA, CalendarDays, Check, ChefHat, ClipboardList, Flame, Gamepad2, Image as ImageIcon, Headphones, LayoutGrid, Lightbulb, MessagesSquare, Mic, PenLine, RotateCcw, Star, Sparkles, Store, Target, Volume2 } from "lucide-react";
import AppShell, { PlayerChip } from "@/components/AppShell";
import QuizRunner, { type QuizAnswer } from "@/components/QuizRunner";
import { useContent } from "@/lib/content";
import { useGameStore } from "@/lib/store";
import { useHydrated } from "@/lib/useHydrated";
import { makePractice, PRACTICE_KINDS, type PracticeKind } from "@/lib/quiz";
import { savePractice } from "@/lib/records";
import { sfx } from "@/lib/sfx";
import { speak } from "@/lib/tts";
import { checkGrammar } from "@/lib/grammarCheck";
import { PRACTICE_POINTS_EACH } from "@/lib/scoring";
import restaurantsData from "@/data/restaurants.json";
import type { GrammarCheckResult, Question } from "@/lib/types";
import VoiceCoach from "./VoiceCoach";
import styles from "./practice.module.css";

const ICONS: Record<PracticeKind, typeof BookA> = { meaning: BookA, picture: ImageIcon, listening: Headphones, reply: MessagesSquare, grammar: PenLine };
const POINTS_EACH = PRACTICE_POINTS_EACH;
const DAY_MS = 86_400_000;
const bangkokDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" });
const getDay = () => Math.floor((Date.now() + 7 * 3_600_000) / DAY_MS) * DAY_MS;
const serverDay = () => 0;
function subscribeDay(update: () => void) {
  const interval = window.setInterval(update, 60_000);
  window.addEventListener("focus", update);
  return () => {
    window.clearInterval(interval);
    window.removeEventListener("focus", update);
  };
}

export default function PracticePage() {
  return (
    <Suspense>
      <PracticeRoute />
    </Suspense>
  );
}

function PracticeRoute() {
  const requested = useSearchParams().get("level");
  return <PracticeScreen key={requested ?? "all"} requested={requested}/>;
}

function PracticeScreen({ requested }: { requested: string | null }) {
  const { dialogues, questions, ready } = useContent();
  const hydrated = useHydrated();
  const progress = useGameStore(state => state.progress);
  const [levels, setLevels] = useState<string[]>(() =>
    requested && restaurantsData.some((r) => r.id === requested) ? [requested] : restaurantsData.map((r) => r.id)
  );
  const [session, setSession] = useState<{ kind: PracticeKind; seed: string; levels: string[]; questions: Question[] } | null>(null);
  const [result, setResult] = useState<{ kind: PracticeKind; correct: number; total: number } | null>(null);
  const [empty, setEmpty] = useState("");

  const start = (kind: PracticeKind) => {
    const seed = `${kind}-${Date.now()}`;
    const list = makePractice(kind, levels, dialogues, questions, seed);
    if (list.length < 3) {
      setEmpty("ร้านที่เลือกยังมีโจทย์แบบนี้ไม่พอ ลองเลือกร้านอื่นหรือทุกร้าน");
      return;
    }
    setEmpty("");
    setResult(null);
    setSession({ kind, seed, levels, questions: list });
  };

  const finish = (answers: QuizAnswer[]) => {
    if (!session) return;
    const correct = answers.filter((a) => a.correct).length;
    void savePractice({ kind: session.kind, correct, total: answers.length, points: correct * POINTS_EACH },
      { seed: session.seed, levels: session.levels, choices: answers.map((a) => a.choice) });
    sfx.ding();
    setResult({ kind: session.kind, correct, total: answers.length });
    setSession(null);
  };

  const allSelected = levels.length === restaurantsData.length;
  const restaurant = allSelected ? undefined : restaurantsData.find(item => item.id === levels[0]);
  const theme = {
    "data-practice-restaurant": restaurant?.id ?? "all",
    style: { "--practice-scene": `url('${restaurant?.scene.dining ?? "/assets/menu-restaurant.webp"}')` } as CSSProperties,
  };

  if (session) {
    const info = PRACTICE_KINDS.find((k) => k.kind === session.kind)!;
    return (
      <div className={styles.theme} {...theme}>
        <AppShell title={info.title.toUpperCase()} th={info.th} onBack={() => setSession(null)} backLabel="กลับไปเลือกแบบฝึก" className={styles.scene}>
          <QuizRunner questions={session.questions} seed={session.seed} mode="practice" onFinish={finish} />
        </AppShell>
      </div>
    );
  }

  return (
    <main className={styles.scene} {...theme}>
      <div className={styles.content}>
      <header>
        <div className={styles.topbar}>
          <Link href="/menu" className={styles.back}><ArrowLeft size={18} aria-hidden="true"/> เมนูหลัก</Link>
          <PlayerChip/>
        </div>
        <div className={styles.hero}>
          <div className={styles.sign}>
            <ChefHat className={styles.hat} size={37} aria-hidden="true"/>
            <h1 lang="en">PRACTICE</h1>
            <p>ฝึกคำศัพท์ การฟัง บทสนทนา และไวยากรณ์</p>
          </div>
          <p className={styles.heroNote}><Star size={24} aria-hidden="true"/><span><strong>ตอบถูกข้อละ {POINTS_EACH} คะแนน</strong><br/>ฝึกได้สูงสุด 10 ข้อต่อรอบ</span></p>
        </div>
      </header>
      {result && (
        <section className={styles.result} aria-label="ผลการฝึกรอบล่าสุด">
            <div className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <Star key={i} size={30} aria-hidden="true" className={result.correct / result.total > i / 3 + 0.01 ? "text-amber-600 fill-amber-300" : "text-stone-300 fill-stone-200"} />
              ))}
            </div>
            <div className="flex-1">
              <p className="text-lg font-semibold">ตอบถูก {result.correct}/{result.total} ข้อ</p>
              <p>ได้ {result.correct * POINTS_EACH} คะแนน · {result.correct === result.total ? "เยี่ยมมาก! ถูกทุกข้อ" : "ลองอีกรอบเพื่อทำให้ดีขึ้น"}</p>
            </div>
            <button type="button" onClick={() => start(result.kind)} className={styles.primaryButton}>
              <RotateCcw size={18} aria-hidden="true"/> ฝึกอีกรอบ
            </button>
        </section>
      )}

      <div className={styles.dashboard}>
      <div className={styles.core}>
      <section className={`${styles.panel} ${styles.stepPanel}`} aria-labelledby="practice-restaurants">
      <header className={styles.stepBanner}>
        <h2 id="practice-restaurants"><Store aria-hidden="true"/><span><em>1.</em> เลือกร้าน (บทเรียน)</span></h2>
        <div className={styles.stepTools}>
          <button type="button" aria-pressed={allSelected} className={styles.allButton} disabled={!hydrated}
            onClick={() => { setLevels(restaurantsData.map(r => r.id)); setEmpty(""); }}>
            <span className={styles.allButtonIcon} aria-hidden="true"><LayoutGrid size={18}/></span>
            ทุกร้าน
            <span className={styles.allButtonStatus} aria-hidden="true"><Check size={15}/></span>
          </button>
        </div>
      </header>
      <div className={styles.restaurants} role="group" aria-label="เลือกร้านที่จะฝึก">
        {restaurantsData.map((r, i) => {
          const on = !allSelected && levels.includes(r.id);
          const stars = hydrated ? progress[r.id]?.stars ?? 0 : 0;
          return (
            <button key={r.id} type="button" aria-pressed={on} className={styles.restaurant} disabled={!hydrated}
              onClick={() => { setLevels([r.id]); setEmpty(""); }}>
              <span className={styles.cover}>
                <Image src={r.id === "r2" ? "/assets/food/select-italian.webp" : r.image} alt="" fill sizes="(min-width: 1051px) 220px, (min-width: 720px) 20vw, 50vw" className="object-cover"/>
                {on && <span className={styles.selected}><Check size={19} aria-hidden="true"/></span>}
              </span>
              <strong><span className="sr-only">{i + 1}. </span><span lang="en">{r.name}</span></strong>
              <span className={styles.stars} role="img" aria-label={`ดาวจากเกม ${stars} จาก 3`}>
                {[0, 1, 2].map(index => <Star key={index} size={18} aria-hidden="true" className={index < stars ? styles.earned : ""}/>)}
              </span>
            </button>
          );
        })}
      </div>
      </section>

      <section className={`${styles.panel} ${styles.stepPanel}`} aria-labelledby="practice-types">
      <header className={styles.stepBanner}>
        <h2 id="practice-types"><Gamepad2 aria-hidden="true"/><span><em>2.</em> เลือกแบบฝึก</span></h2>
        <div className={styles.stepTools}>
        <p className={styles.caption} role="status">กำลังฝึกจาก{restaurant ? <> <span lang="en">{restaurant.name}</span></> : "ทุกร้าน"}</p>
        <a href="#practice-speaking" className={styles.voiceJump}><Mic size={17} aria-hidden="true"/> ไปฝึกพูดกับ AI</a>
        </div>
      </header>
      {empty && <p className={styles.error} role="alert">{empty}</p>}
      {!ready && <p role="status">กำลังเตรียมแบบฝึก…</p>}
      <div className={styles.modes}>
        {PRACTICE_KINDS.map(({ kind, title, th }) => {
          const Icon = ICONS[kind];
          return (
            <button key={kind} type="button" data-kind={kind} disabled={!ready} onClick={() => start(kind)} className={styles.mode}>
              <span className={styles.modeIcon}><Icon size={31} aria-hidden="true"/></span>
              <strong lang="en">{title}</strong>
              <span className={styles.modeLabel}>{th}</span>
            </button>
          );
        })}
      </div>
      </section>
      </div>
      <section className={`${styles.speakingPanel} ${styles.writing}`} aria-labelledby="practice-speaking">
        <VoiceCoach key={restaurant?.id ?? "all"} restaurant={restaurant?.id}/>
      </section>
      <AIGrammarCheck/>
      <PracticeGoals/>
      </div>
      </div>
    </main>
  );
}

function PracticeGoals() {
  const day = useSyncExternalStore(subscribeDay, getDay, serverDay);
  const runs = useGameStore(state => state.records.practice);
  const dates = new Map<string, typeof runs>();
  if (day) {
    for (const run of runs) {
      const time = Date.parse(run.created_at);
      if (!Number.isFinite(time)) continue;
      const key = bangkokDate.format(time);
      const existing = dates.get(key) ?? [];
      existing.push(run);
      dates.set(key, existing);
    }
  }
  const today = dates.get(bangkokDate.format(day)) ?? [];
  const count = today.reduce((sum, run) => sum + run.total, 0);
  const kinds = new Set(today.map(run => run.kind)).size;
  const tasks = [
    { label: "ฝึกให้ครบ 10 ข้อ", value: `${Math.min(10, count)}/10`, done: count >= 10 },
    { label: "ลองฝึก 2 รูปแบบ", value: `${Math.min(2, kinds)}/2`, done: kinds >= 2 },
    { label: "ตอบถูกอย่างน้อย 80% ในหนึ่งรอบ", value: "", done: today.some(run => run.total > 0 && run.correct / run.total >= .8) },
  ];
  const finished = tasks.filter(task => task.done).length;
  let streak = 0;
  const offset = today.length ? 0 : 1;
  while (dates.has(bangkokDate.format(day - (streak + offset) * DAY_MS))) streak++;
  return <aside className={styles.sidebar} aria-label="กิจกรรมการฝึก">
    <section className={`${styles.panel} ${styles.missions}`}>
      <h2><Target size={24} aria-hidden="true"/> ภารกิจการฝึกวันนี้</h2>
      <div className={styles.missionProgress}>
        <progress value={finished} max={tasks.length} aria-label="ภารกิจการฝึกวันนี้"/>
        <strong>{finished} / {tasks.length}</strong>
      </div>
      <ul>{tasks.map(task => <li key={task.label}>
        <span className={styles.checkBox} data-done={task.done} aria-hidden="true">{task.done && <Check size={14}/>}</span>
        <span>{task.label}<span className="sr-only"> · {task.done ? "ทำแล้ว" : "ยังไม่ทำ"}</span></span>
        {task.value && <b>{task.value}</b>}
      </li>)}</ul>
    </section>
    <section className={`${styles.panel} ${styles.streak}`}>
      <h2><CalendarDays size={24} aria-hidden="true"/> ฝึกต่อเนื่อง</h2>
      <div className={styles.streakTotal}><Flame size={23} aria-hidden="true"/> {streak} วันต่อเนื่อง</div>
      <ol aria-label="ประวัติการฝึก 5 วันล่าสุด">
        {[4, 3, 2, 1, 0].map(ago => {
          const date = day - ago * DAY_MS;
          const done = dates.has(bangkokDate.format(date));
          return <li key={ago} data-done={done}>
            <span>{ago ? day ? new Date(date).toLocaleDateString("th-TH", { day: "numeric", timeZone: "Asia/Bangkok" }) : "—" : "วันนี้"}</span>
            {done ? <Check size={19} aria-hidden="true"/> : <span aria-hidden="true">·</span>}
            <span className="sr-only">{done ? "ฝึกแล้ว" : "ยังไม่ได้ฝึก"}</span>
          </li>;
        })}
      </ol>
      <Link href="/dashboard">ดูความก้าวหน้า <ArrowRight size={16} aria-hidden="true"/></Link>
    </section>
  </aside>;
}

const examples = [
  { label: "Can I have…?", text: "Can I have a menu, please?" },
  { label: "I’d like…", text: "I'd like a bowl of soup, please." },
  { label: "How much is…?", text: "How much is the lunch set?" },
  { label: "It’s delicious!", text: "It's delicious!" },
];

// Advisor feedback 6.1: a free-text sentence checked by an LLM, instead of a fixed-choice question.
function AIGrammarCheck() {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<GrammarCheckResult | null>(null);
  const [error, setError] = useState("");

  const check = async () => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError("");
    setResult(null);
    const { result: r, error: e } = await checkGrammar(trimmed);
    setLoading(false);
    if (e) setError(e);
    else {
      setResult(r);
      sfx[r?.correct ? "success" : "pop"]();
    }
  };

  return (
    <section className={`${styles.grammarPanel} ${styles.writing}`} aria-labelledby="practice-writing">
      <header className={styles.grammarBanner}>
        <h2 id="practice-writing"><ClipboardList aria-hidden="true"/><span><em>4.</em> หรือลองเขียน<em>ประโยคเอง</em></span></h2>
        <p>ฝึกแต่งประโยค แล้วให้ <strong>AI ตรวจไวยากรณ์</strong></p>
      </header>
    <form className={styles.grammarBox} aria-labelledby="practice-grammar-title" onSubmit={event => { event.preventDefault(); void check(); }}>
      <div className={styles.grammarHeading}>
        <h3 id="practice-grammar-title"><span>AI <Sparkles size={15} aria-hidden="true"/></span> ตรวจประโยค</h3>
        <p id="practice-grammar-description">ลองพิมพ์ประโยคที่ใช้คุยกับลูกค้า แล้วให้ AI ช่วยตรวจไวยากรณ์</p>
      </div>
      <label htmlFor="practice-sentence" className="sr-only">ประโยคภาษาอังกฤษ</label>
      <div className={styles.grammarEditor}>
        <PenLine aria-hidden="true"/>
        <textarea
          id="practice-sentence"
          lang="en"
          aria-describedby="practice-grammar-description"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={300}
          placeholder="e.g. Can I have a menu, please?"
          disabled={loading}
        />
      </div>
      <div className={styles.grammarTools}>
        <div className={styles.examples} role="group" aria-label="ตัวอย่างประโยค">
          <span><Lightbulb size={19} aria-hidden="true"/> ตัวอย่างประโยค:</span>
          {examples.map(example => <button key={example.label} type="button" lang="en" disabled={loading}
            onClick={() => { setText(example.text); setError(""); setResult(null); }}>{example.label}</button>)}
        </div>
        <button type="submit" disabled={!text.trim() || loading} className={styles.grammarSubmit}>
          <Sparkles size={19} aria-hidden="true"/> {loading ? "กำลังตรวจ…" : "ตรวจไวยากรณ์"}
        </button>
      </div>

      {error && <p className={styles.error} role="alert">{error}</p>}

      {result && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mt-4 rounded-2xl border-2 p-4 ${result.correct ? "bg-green-50 border-green-200" : "bg-amber-50 border-amber-200"}`}
          aria-live="polite"
        >
          {result.correct ? (
            <p className="font-mitr text-green-700 font-semibold">ถูกต้องแล้ว เก่งมาก! 🎉</p>
          ) : (
            <>
              <p className="font-mitr text-amber-800 font-semibold mb-2">เจอจุดที่ควรแก้ {result.errors.length} จุด:</p>
              <ul className="space-y-1.5 mb-3">
                {result.errors.map((err, i) => (
                  <li key={i} className="text-sm leading-relaxed">
                    <span className="font-bold text-amber-700">{err.issue}</span>
                    <span className="font-mitr text-stone-600"> — {err.explainTh}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center gap-2 bg-white rounded-xl border border-amber-200 px-3 py-2">
                <p className="flex-1 font-semibold text-stone-700">{result.corrected}</p>
                <button type="button" onClick={() => speak(result.corrected)} className="shrink-0 p-2 rounded-full bg-amber-100 text-amber-700 hover:bg-amber-200" aria-label="ฟังประโยคที่แก้แล้ว">
                  <Volume2 size={16} />
                </button>
              </div>
            </>
          )}
        </motion.div>
      )}
    </form>
    </section>
  );
}

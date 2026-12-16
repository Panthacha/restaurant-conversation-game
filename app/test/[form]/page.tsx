"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft, ArrowRight, Award, BookOpen, CalendarDays, Check, ChefHat, ClipboardCheck,
  Headphones, Lightbulb, Lock, MessageCircle, PenLine, Play, Target, TrendingUp, Volume2, X,
} from "lucide-react";
import { PlayerChip } from "@/components/AppShell";
import IngredientPicture from "@/components/IngredientPicture";
import QuizRunner, { type QuizAnswer } from "@/components/QuizRunner";
import { useContent } from "@/lib/content";
import { useGameStore, LEVEL_ORDER } from "@/lib/store";
import { useHydrated } from "@/lib/useHydrated";
import { useAuth } from "@/lib/auth";
import { saveTest } from "@/lib/records";
import { scoreBySkill, SKILL_LABEL } from "@/lib/quiz";
import { sfx } from "@/lib/sfx";
import { speak } from "@/lib/tts";
import type { Question, Skill, TestForm, TestResult } from "@/lib/types";
import styles from "./assessment.module.css";

const INFO = {
  pre: { title: "PRE-TEST", subtitle: "แบบทดสอบก่อนเรียน", intro: "สำรวจพื้นฐานภาษาอังกฤษก่อนเริ่มฝึกในร้านอาหาร" },
  post: { title: "POST-TEST", subtitle: "แบบทดสอบหลังเรียน", intro: "วัดผลหลังเล่นครบทุกด่าน แล้วเปรียบเทียบกับผลก่อนเรียน" },
};
const SKILLS: Skill[] = ["vocab", "listening", "conversation", "grammar"];
const SKILL_ICONS = { vocab: BookOpen, listening: Headphones, conversation: MessageCircle, grammar: PenLine };
const suggestions: Record<Skill, string> = {
  vocab: "ทบทวนความหมายคำศัพท์ที่ใช้ในร้านอาหาร",
  listening: "ลองโหมดฟังแล้วเลือกคำ และฝึกฟังซ้ำ",
  conversation: "ลองโหมดเลือกคำตอบที่สุภาพที่สุด",
  grammar: "ลองแบบฝึกไวยากรณ์ แล้วอ่านเหตุผลในเฉลย",
};
const percent = (n: number, total: number) => total > 0 ? Math.round(n / total * 100) : 0;
const dateLabel = new Intl.DateTimeFormat("th-TH", { dateStyle: "short", timeZone: "Asia/Bangkok" });

function TestShell({ form, children, onExit }: { form?: TestForm; children: ReactNode; onExit?: () => void }) {
  const info = form ? INFO[form] : null;
  return <main className={styles.scene} data-test-form={form}>
    <div className={styles.content}>
      <header className={styles.masthead}>
        {onExit ? <button type="button" className={styles.back} onClick={onExit}><ArrowLeft size={17} aria-hidden="true"/> กลับหน้าคำแนะนำ</button>
          : <Link href="/menu" className={styles.back}><ArrowLeft size={17} aria-hidden="true"/> เมนูหลัก</Link>}
        <div className={styles.sign}>
          <ChefHat className={styles.hat} size={40} aria-hidden="true"/>
          <h1 lang="en">{info?.title ?? "TEST"}</h1>
          <p>{info?.subtitle ?? "ไม่พบแบบทดสอบนี้"}</p>
        </div>
        <div className={styles.player}><PlayerChip/></div>
      </header>
      {info && <p className={styles.intro}>{info.intro}</p>}
      {children}
    </div>
  </main>;
}

export default function TestScreen() {
  const form = useParams().form;
  if (form !== "pre" && form !== "post") {
    return <TestShell><section className={styles.notice}><h2>ไม่พบแบบทดสอบนี้</h2><Link href="/menu" className={styles.action}>กลับเมนูหลัก</Link></section></TestShell>;
  }
  return <Assessment key={form} form={form}/>;
}

function Assessment({ form }: { form: TestForm }) {
  const hydrated = useHydrated();
  const { isTester, ready: authReady } = useAuth();
  const { questions, ready } = useContent();
  const { records, progress } = useGameStore();
  const [running, setRunning] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  if (!hydrated || !ready || !authReady) return <TestShell form={form}><p className={styles.notice} role="status">กำลังโหลดแบบทดสอบ…</p></TestShell>;

  const items = questions.filter(q => q.form === form);
  const done = records.tests.findLast(t => t.form === form);
  const pre = records.tests.findLast(t => t.form === "pre");
  const levelsDone = LEVEL_ORDER.filter(id => (progress[id]?.stars ?? 0) > 0).length;
  const locked = !isTester && form === "post" && levelsDone < LEVEL_ORDER.length;
  const finish = (answers: QuizAnswer[]) => {
    const correct = answers.map(a => a.correct);
    sfx.success();
    void saveTest({ form, score: correct.filter(Boolean).length, total: items.length, by_skill: scoreBySkill(items, correct), answers });
    setRunning(false);
    setConfirmExit(false);
  };

  if (done) return <TestShell form={form}><Results result={done} questions={items} pre={form === "post" ? pre : undefined}/></TestShell>;
  if (locked) return <TestShell form={form}>
    <section className={styles.notice}>
      <Lock size={44} className={styles.bigIcon} aria-hidden="true"/>
      <h2>แบบทดสอบหลังเรียนยังล็อกอยู่</h2>
      <p>ผ่านเกมร้านอาหารครบ {LEVEL_ORDER.length} ร้านก่อน แล้วกลับมาวัดผลหลังเรียน</p>
      <progress value={levelsDone} max={LEVEL_ORDER.length} aria-label="จำนวนร้านที่ผ่าน"/>
      <p>ผ่านแล้ว {levelsDone}/{LEVEL_ORDER.length} ร้าน</p>
      <Link href="/select" className={styles.action}>ไปเล่นเกมต่อ <ArrowRight size={17} aria-hidden="true"/></Link>
    </section>
  </TestShell>;
  if (running) return <TestShell form={form} onExit={() => setConfirmExit(true)}>
    <section className={styles.quiz}>
      {confirmExit ? <div className={styles.notice}>
        <h2>กลับหน้าคำแนะนำไหม?</h2><p>คำตอบรอบนี้จะไม่ถูกบันทึก เพราะยังส่งไม่ครบ</p>
        <div className={styles.exitChoices}>
          <button type="button" className={styles.back} onClick={() => { setRunning(false); setConfirmExit(false); }}>ออกโดยไม่บันทึก</button>
          <button type="button" className={styles.action} onClick={() => setConfirmExit(false)}>ทำต่อ</button>
        </div>
      </div> : <p className={styles.quizNote}>จะแสดงคะแนนและเฉลยหลังส่งครบทุกข้อ</p>}
      <div inert={confirmExit} hidden={confirmExit}><QuizRunner questions={items} seed={form} mode="test" onFinish={finish} paused={confirmExit}/></div>
    </section>
  </TestShell>;
  return <TestShell form={form}>
    <section className={styles.notice}>
      <ClipboardCheck size={45} className={styles.bigIcon} aria-hidden="true"/>
      <h2>พร้อมเริ่ม{INFO[form].subtitle}ไหม?</h2>
      <p>{items.length} ข้อ · {SKILLS.length} ทักษะ</p>
      <ul className={styles.skillChips}>{SKILLS.map(skill => {
        const Icon = SKILL_ICONS[skill];
        return <li key={skill}><Icon size={18} aria-hidden="true"/>{SKILL_LABEL[skill]} · {items.filter(q => q.skill === skill).length} ข้อ</li>;
      })}</ul>
      <ul className={styles.instructions}>
        <li>ข้อการฟังกดฟังซ้ำได้</li>
        <li>ดูคะแนนและเฉลยได้หลังส่งครบทุกข้อ</li>
        <li>ส่งแบบทดสอบได้ครั้งเดียว</li>
      </ul>
      <button type="button" className={styles.action} disabled={!items.length} onClick={() => setRunning(true)}>
        <Play size={19} aria-hidden="true"/> เริ่มทำแบบทดสอบ
      </button>
    </section>
  </TestShell>;
}

function Results({ result, questions, pre }: { result: TestResult; questions: Question[]; pre?: TestResult }) {
  const post = result.form === "post";
  const pct = percent(result.score, result.total);
  const difference = pre ? pct - percent(pre.score, pre.total) : null;
  const reviewedSkills = SKILLS.filter(skill => Boolean(result.by_skill[skill]?.total));
  const ordered = [...reviewedSkills].sort((a, b) => {
    const x = result.by_skill[a]!;
    const y = result.by_skill[b]!;
    return x.correct / x.total - y.correct / y.total;
  });
  const review = ordered.filter(skill => {
    const score = result.by_skill[skill]!;
    return score.correct < score.total;
  }).slice(0, 3);
  const questionsById = new Map(questions.map(q => [q.id, q]));
  const completedOn = Date.parse(result.created_at);
  return <div className={styles.results}>
    <section className={styles.scoreHero} aria-labelledby="test-score">
      <div className={styles.score}>
        <h2 id="test-score">คะแนนของคุณ</h2>
        <strong>{result.score}/{result.total}</strong>
        <p><CalendarDays size={17} aria-hidden="true"/> {pct}%{Number.isFinite(completedOn) ? ` · ทำเมื่อ ${dateLabel.format(completedOn)}` : ""}</p>
      </div>
      <div className={styles.scoreNote}>
        <Award size={25} aria-hidden="true"/>
        <div><strong>{post ? "ทำแบบทดสอบหลังเรียนแล้ว!" : "รู้พื้นฐานของตัวเองแล้ว!"}</strong><p>{post ? "ลองดูผลต่างและทักษะที่ควรฝึกต่อ" : "นำผลนี้ไปเลือกทักษะที่จะฝึกเป็นอันดับแรก"}</p></div>
      </div>
    </section>
    <div className={styles.resultGrid}>
      <div className={styles.core}>
        <div className={styles.pair}>
          <section className={styles.panel} aria-labelledby="test-skills">
            <h2 id="test-skills"><Target size={24} aria-hidden="true"/> ผลตามทักษะ</h2>
            {pre && <p className={styles.legend}>สีม่วง = ก่อนเรียน · สีเขียว = หลังเรียน</p>}
            <div className={styles.skillRows}>{reviewedSkills.map(skill => {
              const Icon = SKILL_ICONS[skill];
              const score = result.by_skill[skill]!;
              const before = pre?.by_skill[skill];
              return <div key={skill} className={styles.skillRow}>
                <strong><Icon size={19} aria-hidden="true"/> {SKILL_LABEL[skill]}</strong>
                <div>
                  {before && before.total > 0 && <div className={styles.bar} data-before="true"><progress max={before.total} value={before.correct} aria-label={`${SKILL_LABEL[skill]} ก่อนเรียน`}/><span>{before.correct}/{before.total}</span></div>}
                  <div className={styles.bar}><progress max={score.total} value={score.correct} aria-label={`${SKILL_LABEL[skill]} ${post ? "หลังเรียน" : "ก่อนเรียน"}`}/><span>{score.correct}/{score.total}</span></div>
                </div>
              </div>;
            })}</div>
          </section>
          <section className={`${styles.panel} ${styles.insight}`}>
            <h2><TrendingUp size={24} aria-hidden="true"/> {post ? "พัฒนาการของคุณ" : "จุดเริ่มต้นของคุณ"}</h2>
            {pre && difference !== null ? <>
              <p>ก่อนเรียน {pre.score}/{pre.total} → หลังเรียน {result.score}/{result.total}</p>
              <strong className={styles.difference}>{difference > 0 ? "+" : difference < 0 ? "−" : ""}{Math.abs(difference)} จุดเปอร์เซ็นต์</strong>
              <p>เปรียบเทียบจากร้อยละของข้อที่ตอบถูก</p>
            </> : post ? <p>ไม่มีผลก่อนเรียนให้เปรียบเทียบ แต่ยังดูคะแนนและเฉลยหลังเรียนได้</p> : <>
              <p>คะแนนนี้เป็นข้อมูลตั้งต้นของเกม ใช้เทียบกับ Post-test หลังเล่นครบทุกด่าน</p>
              {ordered.length > 0 && <strong className={styles.difference}>{review.length ? `ลองเริ่มฝึก ${SKILL_LABEL[review[0]]}` : "ทำได้ครบทุกทักษะในชุดนี้"}</strong>}
            </>}
          </section>
        </div>
        <section className={styles.panel} aria-labelledby="test-answers">
          <h2 id="test-answers"><ClipboardCheck size={24} aria-hidden="true"/> เฉลยและคำอธิบาย</h2>
          <ol className={styles.answers}>{result.answers.map((answer, i) => {
            const q = questionsById.get(answer.id);
            const Marker = answer.correct ? Check : X;
            return <li className={styles.answer} data-correct={answer.correct} key={`${answer.id}-${i}`}>
              <span className={styles.mark} aria-hidden="true"><Marker size={19}/></span>
              <div>
                <strong>{i + 1}. {q?.prompt ?? "ไม่พบโจทย์นี้ในคลังปัจจุบัน"}</strong>
                {q?.ingredient && <div className={styles.ingredient}><IngredientPicture id={q.ingredient} className="w-full h-full"/></div>}
                <p><span className="sr-only">{answer.correct ? "ถูก · " : "ผิด · "}</span>คุณตอบ: <b>{answer.choice}</b>
                  {!answer.correct && q && <> · คำตอบที่ถูก: <b>{q.choices[q.answer]}</b></>}</p>
                {q?.audio && <p lang="en">Audio: {q.audio}</p>}
                {q?.explain && <p className={styles.explanation}>{q.explain}</p>}
              </div>
              {q?.audio && <button type="button" className={styles.audio} onClick={() => speak(q.audio!)} aria-label={`ฟังเสียงข้อ ${i + 1}`}><Volume2 size={20}/></button>}
            </li>;
          })}</ol>
        </section>
      </div>
      <aside className={styles.sidebar} aria-label="แนะนำการเรียน">
        <section className={`${styles.panel} ${styles.recommend}`}>
          <h2><Lightbulb size={24} aria-hidden="true"/> แนะนำสำหรับคุณ</h2>
          {review.length ? <ul>{review.map(skill => {
            const Icon = SKILL_ICONS[skill];
            return <li key={skill}><Link href="/practice"><Icon size={22} aria-hidden="true"/><span><b>{SKILL_LABEL[skill]}</b><small>{suggestions[skill]}</small></span><ArrowRight size={17} aria-hidden="true"/></Link></li>;
          })}</ul> : <p>{reviewedSkills.length ? "ทำได้ครบทุกทักษะในชุดนี้ ลองรักษาความคล่องด้วยแบบฝึกในเกม" : "ลองทบทวนคำศัพท์และบทสนทนาเพิ่มเติมในหน้าแบบฝึก"}</p>}
        </section>
        <Link href={post ? "/dashboard" : "/learn"} className={styles.action}>{post ? "ดูความก้าวหน้า" : "เริ่มเรียนเลย!"}<ArrowRight size={18} aria-hidden="true"/></Link>
      </aside>
    </div>
    <Image src="/assets/menu-cloche.webp" width={75} height={79} className={styles.footerArt} alt=""/>
  </div>;
}

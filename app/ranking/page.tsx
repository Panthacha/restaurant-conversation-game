"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, Crown, LogIn, Medal, Rocket, School, Star, Store, Target, Trophy } from "lucide-react";
import { PlayerChip } from "@/components/AppShell";
import { useLeaderboard } from "@/components/Leaderboard";
import { useAuth } from "@/lib/auth";
import type { RankRow } from "@/lib/ranking";
import { LEVEL_ORDER, useGameStore } from "@/lib/store";
import { useHydrated } from "@/lib/useHydrated";
import styles from "./ranking.module.css";

const goal = 10;
const number = new Intl.NumberFormat("th-TH");

export default function RankingScreen() {
  const hydrated = useHydrated();
  const { configured, ready, user } = useAuth();
  const classroom = useGameStore(state => state.profile.classroom);
  const savedStars = useGameStore(state => LEVEL_ORDER.reduce((sum, id) => sum + (state.progress[id]?.stars ?? 0), 0));

  return <main className={styles.scene}>
    <div className={styles.content}>
      <header>
        <div className={styles.topbar}>
          <Link href="/menu" className={styles.back}><ArrowLeft size={18} aria-hidden="true"/> เมนูหลัก</Link>
          <PlayerChip/>
        </div>
        <div className={styles.hero}>
          <div className={styles.title}>
            <Crown className={styles.crown} aria-hidden="true"/>
            <h1 lang="en">RANKING</h1>
            <p>จัดอันดับนักเรียนยอดเยี่ยม</p>
          </div>
        </div>
        <p className={styles.rule}>เรียงตามดาว แล้วตามคะแนนรวมจากเกมและแบบฝึก</p>
      </header>
      {hydrated && ready && configured && user
        ? <RankingBoard key={user.id} classroom={classroom} userId={user.id} stars={savedStars}/>
        : <RankingLayout stars={hydrated ? savedStars : 0} podium={[]}
          podiumMessage={!hydrated || !ready ? "กำลังโหลด…" : "เข้าสู่ระบบเพื่อดูผู้นำอันดับ"}>
          <section className={styles.guest}>
            {!hydrated || !ready ? <p role="status">กำลังโหลดอันดับ…</p> : <>
              <Trophy size={44} aria-hidden="true"/>
              <h2>พร้อมขึ้นกระดานอันดับไหม?</h2>
              <p>{configured ? "เข้าสู่ระบบก่อน เพื่อดูอันดับและบันทึกคะแนนของคุณ" : "ระบบสมาชิกยังไม่ได้ตั้งค่า จึงยังดูอันดับออนไลน์ไม่ได้"}</p>
              {configured && <Link href="/login" className={styles.action}><LogIn size={18} aria-hidden="true"/> เข้าสู่ระบบ</Link>}
            </>}
          </section>
        </RankingLayout>}
    </div>
  </main>;
}

function RankingBoard({ classroom, userId, stars }: { classroom: string; userId: string; stars: number }) {
  const [mine, setMine] = useState(false);
  const onlyClass = mine && Boolean(classroom);
  const state = useLeaderboard(onlyClass ? classroom : undefined);
  const rows = state?.rows ?? [];
  const topMessage = !state ? "กำลังโหลด…" : state.error ? "ยังโหลดอันดับไม่ได้" : "ยังไม่มีรายชื่อในอันดับ";
  return <RankingLayout stars={rows.find(row => row.user_id === userId)?.stars ?? stars} podium={rows.slice(0,3)}
    podiumMessage={topMessage} classroom={onlyClass ? classroom : undefined}>
    <nav aria-label="ตัวกรองอันดับ" className={styles.filters}>
      <button type="button" aria-pressed={!onlyClass} onClick={() => setMine(false)}><Trophy size={19} aria-hidden="true"/> ทุกห้อง</button>
      {classroom && <button type="button" aria-pressed={onlyClass} onClick={() => setMine(true)}>
        <School size={19} aria-hidden="true"/> ห้องของฉัน <small>{classroom}</small>
      </button>}
      <Link href="/dashboard"><BookOpen size={19} aria-hidden="true"/> ความก้าวหน้าของฉัน</Link>
    </nav>
    {!state ? <p className={styles.state} role="status">กำลังโหลดอันดับ…</p>
      : state.error ? <p className={styles.state} role="alert">โหลดอันดับไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง</p>
      : !rows.length ? <p className={styles.state}>ยังไม่มีนักเรียนในอันดับ{onlyClass ? "ของห้องนี้" : ""}</p>
      : <RankTable rows={rows} userId={userId}/>}
  </RankingLayout>;
}

function RankingLayout({ children, stars, podium, podiumMessage, classroom }: {
  children: React.ReactNode; stars: number; podium: RankRow[]; podiumMessage: string; classroom?: string;
}) {
  const remaining = Math.max(0, goal - stars);
  return <div className={styles.layout}>
    <div className={styles.column}>
      <section className={`${styles.panel} ${styles.tablePanel}`} aria-label="ตารางจัดอันดับ">{children}</section>
      <Link href="/select" className={styles.banner}>
        <Rocket size={43} aria-hidden="true"/>
        <span><strong>เรียน เล่น สะสมดาว</strong><small>เลือกร้านแล้วออกไปเก็บดาวเพิ่ม!</small></span>
        <span className={styles.bannerStars} aria-hidden="true"><Star/><Trophy/><Star/></span>
        <ArrowRight size={23} aria-hidden="true"/>
      </Link>
    </div>
    <aside className={styles.column} aria-label="ผู้นำอันดับและเป้าหมาย">
      <section className={`${styles.panel} ${styles.podiumPanel}`}>
        <h2><Trophy size={24} aria-hidden="true"/> 3 อันดับแรก</h2>
        {classroom && <p className={styles.boardLabel}>ห้อง {classroom}</p>}
        {podium.length ? <ol className={styles.podium}>
          {podium.map((row, i) => <li key={row.user_id} data-rank={i + 1}>
            <span className={styles.podiumPerson}><Avatar src={row.avatar}/><small>{row.display_name || "ไม่มีชื่อ"}</small></span>
            <b>{i + 1}</b>
          </li>)}
        </ol> : <p className={styles.state}>{podiumMessage}</p>}
      </section>
      <section className={`${styles.panel} ${styles.goalPanel}`}>
        <h2><Target size={24} aria-hidden="true"/> เป้าหมายสะสมดาว</h2>
        <p>{remaining > 0 ? `อีก ${remaining} ดาว จะถึงเป้าหมาย!` : "ถึงเป้าหมายแล้ว เก่งมาก!"}</p>
        <div className={styles.goalMeter}>
          <Star size={26} aria-hidden="true"/>
          <progress max={goal} value={Math.min(goal, stars)} aria-label={`ดาวสะสม ${stars} จากเป้าหมาย ${goal}`}/>
          <strong>{stars} / {goal}</strong>
        </div>
      </section>
    </aside>
  </div>;
}

function Avatar({ src }: { src: string | null }) {
  const local = src?.startsWith("/assets/avatars/") ? src : "/assets/avatars/avatar1.webp";
  return <span className={styles.avatar}><Image src={local} alt="" fill sizes="46px" className="object-cover" unoptimized/></span>;
}

function RankTable({ rows, userId }: { rows: RankRow[]; userId: string }) {
  return <div className={`${styles.scroll} custom-scrollbar`} tabIndex={0} role="region" aria-label="เลื่อนดูคอลัมน์อันดับ">
    <table className={styles.table}>
      <thead><tr><th scope="col">อันดับ</th><th scope="col">ผู้เรียน</th>
        <th scope="col"><School size={16} aria-hidden="true"/> ห้อง</th>
        <th scope="col"><Star size={16} aria-hidden="true"/> ดาว</th>
        <th scope="col"><Store size={16} aria-hidden="true"/> ร้านที่ผ่าน</th>
        <th scope="col"><Medal size={16} aria-hidden="true"/> คะแนนรวม</th>
      </tr></thead>
      <tbody>{rows.map((row, index) => <tr key={row.user_id} data-current={row.user_id === userId}>
        <td><span className={styles.medal} data-rank={index + 1}>{index === 0 ? <><Crown size={24} aria-hidden="true"/><span className="sr-only">1</span></> : index + 1}</span></td>
        <th scope="row"><span className={styles.learner}><Avatar src={row.avatar}/><span>{row.display_name || "ไม่มีชื่อ"}
          {row.user_id === userId && <b className={styles.you}> (คุณ)</b>}</span></span></th>
        <td>{row.classroom || "—"}</td>
        <td><Star className={styles.tableStar} size={17} aria-hidden="true"/> {number.format(row.stars)}</td>
        <td>{number.format(row.levels_done)}</td>
        <td className={styles.points}>{number.format(row.points)}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

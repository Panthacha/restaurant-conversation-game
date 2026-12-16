"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, ChefHat, Check, ChevronDown, ClipboardCheck, Coins, Flame, Gamepad2, Gift, LayoutDashboard, Lock, LogIn, LogOut, MessagesSquare, Music2, PawPrint, Settings, ShieldCheck, Sparkles, Star, Target, Trophy, UtensilsCrossed, Volume2 } from "lucide-react";
import { useGameStore, LEVEL_ORDER } from "@/lib/store";
import { useVirtualPetStore } from "@/lib/virtualPetStore";
import { useAuth } from "@/lib/auth";
import { useHydrated } from "@/lib/useHydrated";
import { preTestDone, postTestDone } from "@/lib/records";
import { usePetCompanion } from "@/components/PetCompanion";
import PetLook from "@/components/PetLook";
import PlayerChip from "@/components/PlayerChip";
import { useGameMusic } from "@/components/GameMusic";
import { dialogueAutoplayPreference, effectsPreference, useAudioOff } from "@/lib/audioPreferences";
import styles from "./menu.module.css";

const dateKey = (date: Date) => new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Bangkok"}).format(date);
const dayMs = 86_400_000;

export default function MenuScreen() {
  const router = useRouter();
  const music = useGameMusic();
  const effectsOff = useAudioOff(effectsPreference);
  const dialogueOff = useAudioOff(dialogueAutoplayPreference);
  const hydrated = useHydrated();
  const { profile, progress, records } = useGameStore();
  const { configured, ready, user, isAdmin, isTeacher, isTester, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const coins = useVirtualPetStore(state => state.coins);
  const lastDailyClaim = useVirtualPetStore(state => state.lastDailyClaim);
  const companion = usePetCompanion();

  useEffect(() => {
    if (hydrated && ready && !profile.name && !signingOut) router.replace("/profile");
  }, [hydrated, ready, profile.name, router, signingOut]);
  if (!hydrated || !ready || !profile.name) return <main className={styles.scene} aria-busy="true" />;

  const stars = LEVEL_ORDER.reduce((sum, id) => sum + (progress[id]?.stars ?? 0), 0);
  const levelsDone = LEVEL_ORDER.filter(id => (progress[id]?.stars ?? 0) > 0).length;
  const preDone = preTestDone(records);
  const postDone = postTestDone(records);
  const postLocked = !postDone && !isTester && levelsDone !== LEVEL_ORDER.length;
  const now = new Date();
  const today = dateKey(now);
  const activity = [...records.attempts, ...records.practice, ...records.tests];
  const activeDays = new Set(activity.filter(r => Number.isFinite(Date.parse(r.created_at))).map(r => dateKey(new Date(r.created_at))));
  let streak = 0;
  const firstDay = activeDays.has(today) ? 0 : 1;
  while (activeDays.has(dateKey(new Date(now.getTime() - (firstDay + streak) * dayMs)))) streak++;
  const countToday = (rows: {created_at: string}[]) => rows.filter(r => Number.isFinite(Date.parse(r.created_at)) && dateKey(new Date(r.created_at)) === today).length;
  const missions = [
    {label:"เล่นเกมร้านอาหาร", count:countToday(records.attempts), goal:1},
    {label:"ฝึกเกมภาษาอังกฤษ", count:countToday(records.practice), goal:3},
    {label:"ทำแบบทดสอบ", count:countToday(records.tests), goal:1},
  ];
  const cards = [
    {href:"/pet", icon:PawPrint, title:"PET WORLD", th:"เลี้ยงและแต่งตัวสัตว์เลี้ยง", tone:"pink"},
    {href:"/learn", icon:BookOpen, title:"LESSONS", th:"คำศัพท์และไวยากรณ์", tone:"gold"},
    {href:"/practice", icon:Gamepad2, title:"PRACTICE", th:"ฝึกคำศัพท์ การฟัง และบทสนทนา", tone:"purple"},
    {href:"/test/pre", icon:ClipboardCheck, title:"PRE-TEST", th:"แบบทดสอบก่อนเรียน", note:preDone ? "ทำแล้ว · ดูผลได้" : "20 ข้อ · เริ่มที่นี่", tone:"blue"},
    {href:"/test/post", icon:postLocked ? Lock : ClipboardCheck, title:"POST-TEST", th:"แบบทดสอบหลังเรียน", note:postDone ? "ทำแล้ว · ดูผลได้" : postLocked ? `ปลดล็อกเมื่อผ่านครบ ${LEVEL_ORDER.length} ร้าน` : "พร้อมทำแบบทดสอบ", tone:"red", locked:postLocked},
    {href:"/dashboard", icon:LayoutDashboard, title:"MY PROGRESS", th:"คะแนนและความก้าวหน้า", tone:"green"},
  ];

  return (
    <main className={styles.scene}>
      <div className={styles.awning} aria-hidden="true">{Array.from({length:18},(_,i)=><span key={i}/>)}</div>
      <div className={styles.content}>
        <header className={styles.header}>
          <div className={styles.welcome}>
            <div className={styles.welcomeProfile}>
              <PlayerChip greeting className={styles.profileWithAbout}/>
              <details className={styles.about} onKeyDown={event => {
                if (event.key !== "Escape" || !event.currentTarget.open) return;
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
              }}>
                <summary aria-label="ตั้งค่าเกม" title="ตั้งค่าเกม"><span aria-hidden="true"><Settings size={17}/></span></summary>
                <div className={styles.aboutPanel}>
                  <div className={styles.settingsHeading}><Settings size={18} aria-hidden="true"/><strong>ตั้งค่าเกม</strong></div>
                  <div className={styles.audioSettings} role="group" aria-label="การตั้งค่าเสียง">
                    {[
                      { label: "เพลงประกอบเกม", icon: Music2, off: music.off, toggle: music.toggle },
                      { label: "เสียงเอฟเฟกต์", icon: Volume2, off: effectsOff, toggle: effectsPreference.toggle },
                      { label: "อ่านบทสนทนาอัตโนมัติ", icon: MessagesSquare, off: dialogueOff, toggle: dialogueAutoplayPreference.toggle },
                    ].map(({ label, icon: Icon, off, toggle }) => (
                      <button key={label} type="button" role="switch" aria-checked={!off} aria-label={label} className={styles.musicSwitch} onClick={toggle}>
                        <span className={styles.settingsIcon} aria-hidden="true"><Icon size={17}/></span>
                        <span className={styles.musicSwitchCopy}>{label} <small aria-hidden="true">{off ? "ปิดอยู่" : "เปิดอยู่"}</small></span>
                        <span className={styles.musicSwitchTrack} aria-hidden="true"/>
                      </button>
                    ))}
                  </div>
                  <div className={styles.settingsLinks}>
                  <details className={styles.howToPlay}>
                    <summary><BookOpen size={17} aria-hidden="true"/> วิธีเล่น <ChevronDown size={15} aria-hidden="true" className={styles.settingsChevron}/></summary>
                    <ol>
                      <li>กด «เล่นเกม» แล้วเลือกร้านที่เปิดอยู่</li>
                      <li>ฟังลูกค้าพูดภาษาอังกฤษแล้วตอบ ด่านฝึกพูดใช้ไมค์ พิมพ์ หรือกดดูตัวเลือกเป็นตัวช่วยได้</li>
                      <li>เข้าครัว ทำตามออเดอร์ แล้วกดเสิร์ฟ</li>
                      <li>จบร้านด้วยอย่างน้อย 1 ดาวเพื่อปลดล็อกร้านถัดไป</li>
                    </ol>
                  </details>
                  <a href="/assets/audio/kitchen/credits.html"><Music2 size={17} aria-hidden="true"/> เครดิตเพลงประกอบเกม <ArrowRight size={15} aria-hidden="true" className={styles.settingsChevron}/></a>
                  </div>
                  {user && <div className={styles.settingsLinks}>
                    <button type="button" className={styles.settingsSignOut} disabled={signingOut} onClick={async () => {
                      setSignOutError("");
                      setSigningOut(true);
                      try {
                        await signOut();
                        router.replace("/login");
                      } catch {
                        setSignOutError("ออกจากระบบไม่สำเร็จ ลองอีกครั้ง");
                        setSigningOut(false);
                      }
                    }}><LogOut size={17} aria-hidden="true"/> {signingOut ? "กำลังออกจากระบบ…" : "ออกจากระบบ"}</button>
                    {signOutError && <p className={styles.settingsError} role="alert">{signOutError}</p>}
                  </div>}
                </div>
              </details>
            </div>
          </div>
          <div className={styles.sign}>
            <ChefHat className={styles.chefHat} size={38} aria-hidden="true"/>
            <h1>RESTAURANT <span>English Game</span></h1>
          </div>
          <div className={styles.stats}>
            <span className={styles.stat}><Flame aria-hidden="true"/><span>เล่นต่อเนื่อง<strong>{streak} วัน</strong></span></span>
            <Link href="/pet" className={styles.stat}><Coins aria-hidden="true"/><span>เหรียญสัตว์เลี้ยง<strong>{coins.toLocaleString("th-TH")}</strong></span></Link>
          </div>
        </header>
        {configured && !user && <Link href="/login" className={styles.login}><LogIn size={18}/> เข้าสู่ระบบเพื่อบันทึกคะแนนและขึ้นอันดับ <ArrowRight size={16}/></Link>}
        <div className={styles.dashboard}>
          <aside className={styles.left} aria-label="ความคืบหน้าร้านอาหาร">
            <section className={styles.board}>
              <div className={styles.medal}><ChefHat size={42}/></div>
              <h2>เส้นทางเชฟ</h2>
              <strong>{levelsDone} / {LEVEL_ORDER.length} ร้าน</strong>
              <progress max={LEVEL_ORDER.length * 3} value={stars} aria-label="ดาวที่สะสม" />
              <p><Star size={14} fill="currentColor"/> {stars} / {LEVEL_ORDER.length * 3} ดาว</p>
              <hr/>
              <h3>เป้าหมายการเรียนรู้</h3>
              <ul>
                {[[preDone,"ทำแบบทดสอบก่อนเรียน"],[levelsDone === LEVEL_ORDER.length,"ผ่านเกมร้านอาหารครบ"],[postDone,"ทำแบบทดสอบหลังเรียน"]].map(([done,label])=>(
                  <li key={String(label)}><span className={done ? styles.checked : styles.pending}>{done && <Check size={12}/>}</span>{label}</li>
                ))}
              </ul>
            </section>
          </aside>
          <section className={styles.centre} aria-label="เมนูเกม">
            <Link href="/select" className={styles.hero}>
              <div className={styles.heroCopy}>
                <span>พร้อมเป็น</span><h2>เชฟมือโปร</h2>
                <p>ฝึกภาษาอังกฤษผ่านเกมร้านอาหาร</p>
                <span className={styles.play}><UtensilsCrossed size={16}/> เล่นเกม <ArrowRight size={16}/></span>
              </div>
              <Image src="/assets/menu-cloche.webp" alt="" width={560} height={420} className={styles.dish} priority />
            </Link>
            <div className={styles.cards}>
              {cards.map(({href,icon:Icon,title,th,note,tone,locked}) => {
                const petTile = href === "/pet" && companion;
                const body = <><div className={styles.tileHeading}><span><Icon size={23}/></span><h2>{title}</h2></div>
                  {petTile ? <><p className={styles.petName}>{petTile.name}</p><small>Lv. {petTile.level} · {petTile.xp.toLocaleString("th-TH")} XP</small>
                    <div className={styles.petTileArt} aria-hidden="true"><PetLook {...petTile} sizes="72px" decorative eager /></div></>
                    : <><p>{th}</p>{note && <small>{note}</small>}<Icon className={styles.tileArt} aria-hidden="true"/></>}</>;
                const className = `${styles.tile} ${styles[tone]} ${locked ? styles.locked : ""} ${petTile ? styles.petTile : ""}`;
                return locked ? <div key={href} className={className} aria-disabled="true">{body}</div> : <Link key={href} href={href} className={className}>{body}</Link>;
              })}
            </div>
            <Link href="/ranking" className={styles.ranking}><Trophy size={32}/><span><strong>RANKING</strong><small>จัดอันดับคะแนน</small></span><ArrowRight className="ml-auto" size={22}/></Link>
            {isTeacher && <Link href="/teacher" className={styles.login}><ShieldCheck size={20}/> ห้องพักครู</Link>}
            {isAdmin && <Link href="/admin" className={styles.login}><ShieldCheck size={20}/> ระบบผู้ดูแล</Link>}
          </section>
          <aside className={styles.right} aria-label="กิจกรรมและรางวัล">
            <section className={styles.panel}>
              <h2><Target size={25}/> กิจกรรมวันนี้</h2>
              <ul>{missions.map(({label,count,goal}) => <li key={label}><span className={count >= goal ? styles.checked : styles.pending}>{count >= goal && <Check size={12}/>}</span><span>{label}</span><b>{Math.min(count,goal)}/{goal}</b></li>)}</ul>
            </section>
            <Link href="/pet" className={`${styles.panel} ${styles.reward}`}>
              <h2><Gift size={26}/> รางวัลประจำวัน</h2>
              <p>{lastDailyClaim === today ? "รับรางวัลวันนี้แล้ว" : "รับ 120 เหรียญที่ Pet World"}</p>
              <span><Sparkles size={15}/> เปิดหน้าสัตว์เลี้ยง <ArrowRight size={15}/></span>
            </Link>
          </aside>
        </div>
      </div>
    </main>
  );
}

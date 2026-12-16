"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ClipboardCheck, Eye, EyeOff, GraduationCap, LayoutDashboard, Users, ListChecks, MessagesSquare, RefreshCw, ShieldCheck, LogOut, School, ChevronRight } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { fetchClassData, type ClassData } from "@/lib/admin";
import Overview from "./Overview";
import Students from "./Students";
import QuestionsAdmin from "./Questions";
import ConversationsAdmin from "./Conversations";
import Accounts from "./Accounts";
import styles from "./teacher.module.css";

const teacherTabs = [
  { id: "overview", th: "ภาพรวม", icon: LayoutDashboard },
  { id: "students", th: "ผลรายผู้เรียน", icon: Users },
] as const;
const adminTabs = [
  { id: "accounts", th: "บัญชีและห้องเรียน", icon: Users },
  { id: "questions", th: "จัดการโจทย์", icon: ListChecks },
  { id: "conversations", th: "จัดการบทสนทนา", icon: MessagesSquare },
] as const;
type Tab = (typeof teacherTabs | typeof adminTabs)[number]["id"];
type StaffRole = "teacher" | "admin";

export default function StaffPortal({ role }: { role: StaffRole }) {
  const { ready, user, profile } = useAuth();
  if (!ready || !user || profile?.role !== role || profile.id !== user.id) {
    return <Suspense fallback={<main className={styles.gate} aria-busy="true" />}><StaffGate role={role} /></Suspense>;
  }
  return <StaffPanel key={`${user.id}:${role}:${profile.managed_classroom}`} role={role} classroom={profile.managed_classroom ?? ""} />;
}

function StaffGate({ role }: { role: StaffRole }) {
  const admin = role === "admin";
  const title = admin ? "ศูนย์จัดการเกม" : "ห้องพักครู";
  const label = admin ? "ผู้ดูแลระบบ" : "ครู";
  const Icon = admin ? ShieldCheck : GraduationCap;
  const { configured, ready, user, profile, signInWithGoogle, signInWithPassword, signOut } = useAuth();
  const failed = useSearchParams().get("error") === "1";
  const [pending, setPending] = useState<"password" | "google" | null>(null);
  const [error, setError] = useState(failed ? "เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองอีกครั้ง" : "");
  const [showPassword, setShowPassword] = useState(false);

  async function authenticateWithPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setPending("password");
    setError("");
    try {
      const problem = await signInWithPassword(String(fields.get("email") ?? ""), String(fields.get("password") ?? ""));
      if (problem) setError(problem);
      else {
        form.reset();
        setShowPassword(false);
      }
    } catch {
      setError("ติดต่อระบบเข้าสู่ระบบไม่ได้ กรุณาลองใหม่");
    } finally {
      setPending(null);
    }
  }

  async function authenticateWithGoogle() {
    if (pending) return;
    setPending("google");
    setError("");
    try {
      if (user) await signOut();
      const problem = await signInWithGoogle(admin ? "/admin" : "/teacher");
      if (!problem) return;
    } catch { /* show the same retry message for network errors */ }
    setError("เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง");
    setPending(null);
  }

  return <main className={styles.gate} data-portal={role}>
    <Link href="/login" className={styles.gateBack}><ArrowLeft size={17} aria-hidden="true" /> กลับหน้าเข้าสู่ระบบ</Link>
    <div className={styles.gateCard}>
      <div className={styles.gateIntro}>
        <span className={styles.emblem}><Icon size={36} aria-hidden="true" /></span>
        <p className={styles.eyebrow}>RESTAURANT ENGLISH · {admin ? "ADMIN PORTAL" : "TEACHER PORTAL"}</p>
        <h1>{title}</h1>
        <p>{admin ? "จัดการสิทธิ์บัญชี ห้องเรียน และเนื้อหาในเกม" : "ติดตามการฝึกภาษาอังกฤษจากเกม แล้ววางแผนทบทวนให้ตรงจุด"}</p>
        {admin ? <ul>
          <li><Users size={19} aria-hidden="true" /> กำหนดบทบาทและห้องเรียน</li>
          <li><ListChecks size={19} aria-hidden="true" /> จัดการแบบทดสอบและบทสนทนา</li>
        </ul> : <ul>
          <li><ClipboardCheck size={19} aria-hidden="true" /> เปรียบเทียบผลก่อนและหลังเรียน</li>
          <li><Users size={19} aria-hidden="true" /> ดูความก้าวหน้ารายคนและรายห้อง</li>
        </ul>}
      </div>
      <section className={styles.gateForm} aria-labelledby="teacher-sign-in">
        <span className={styles.access}><ShieldCheck size={17} aria-hidden="true" /> สำหรับ{label}เท่านั้น</span>
        <h2 id="teacher-sign-in">เข้าสู่ระบบสำหรับ{label}</h2>
        <p>ใช้บัญชีที่ได้รับสิทธิ์{label}จากผู้ดูแลเกม</p>
        {!ready ? <p role="status" className={styles.gateMessage}>กำลังตรวจสอบบัญชี…</p> : !configured
          ? <p role="status" className={styles.gateMessage}>ระบบเข้าสู่ระบบยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลเกม</p>
          : <>
            {user && <p className={styles.gateMessage}>บัญชี <strong>{profile?.email ?? user.email}</strong> ไม่มีสิทธิ์เข้า{title} กรุณาใช้บัญชีอื่นหรือติดต่อผู้ดูแลเกม</p>}
            <form method="post" className={styles.credentials} onSubmit={authenticateWithPassword} aria-label="เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน">
              <label htmlFor="teacher-email">อีเมล</label>
              <input id="teacher-email" name="email" type="email" dir="ltr" autoComplete="username" placeholder="name@school.ac.th" required readOnly={!!pending} />
              <label htmlFor="teacher-password">รหัสผ่าน</label>
              <div className={styles.passwordField}>
                <input id="teacher-password" name="password" type={showPassword ? "text" : "password"} dir="ltr" autoComplete="current-password" required readOnly={!!pending} />
                <button type="button" aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"} aria-controls="teacher-password" onClick={() => setShowPassword(visible => !visible)}>
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
              <button className={styles.primary} type="submit" disabled={!!pending}>
                {pending === "password" ? "กำลังเข้าสู่ระบบ…" : `เข้า${title}`}
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </form>
            {error && !pending && <p role="alert" className={styles.error}>{error}</p>}
            <button className={styles.secondary} type="button" disabled={!!pending} onClick={() => void authenticateWithGoogle()}>
              {pending === "google" ? "กำลังไปที่ Google…" : user ? "เปลี่ยนบัญชี Google" : "หรือใช้บัญชี Google เดิม"}
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </>}
      </section>
    </div>
  </main>;
}

function StaffPanel({ role, classroom }: { role: StaffRole; classroom: string }) {
  const { profile, signOut } = useAuth();
  const admin = role === "admin";
  const title = admin ? "ศูนย์จัดการเกม" : "ห้องพักครู";
  const Icon = admin ? ShieldCheck : GraduationCap;
  const [tab, setTab] = useState<Tab>(admin ? "accounts" : "overview");
  const [data, setData] = useState<ClassData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshId, setRefreshId] = useState(0);
  const [pendingExit, setPendingExit] = useState(false);

  useEffect(() => {
    if (admin || !classroom) return;
    let active = true;
    fetchClassData().then(({ data, error }) => {
      if (!active) return;
      setData(data);
      setError(error ?? "");
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setError("ไม่สามารถเชื่อมต่อฐานข้อมูล");
      setLoading(false);
    });
    return () => { active = false; };
  }, [admin, classroom, refreshId]);

  const refresh = () => {
    setLoading(true);
    setRefreshId(id => id + 1);
  };

  const students = (data?.profiles ?? []).filter((p) => p.managed_classroom === classroom);

  return (
    <main className={styles.workspace} data-portal={role}>
      <div className={styles.wrap}>
      <header className={styles.banner}>
        <div>
          <Link className={styles.back} href="/menu"><ArrowLeft size={16} aria-hidden="true" /> เมนูเกม</Link>
          <p className={styles.eyebrow}>{admin ? "ADMIN DASHBOARD" : "TEACHER DASHBOARD"}</p>
          <h1>{title}</h1>
          <p>{admin ? "จัดการบัญชี ห้องเรียน โจทย์ และบทสนทนา" : "ติดตามความก้าวหน้าและผลก่อน–หลังเรียนของห้องที่รับผิดชอบ"}</p>
        </div>
        <div className={styles.account}>
          <Icon size={27} aria-hidden="true" />
          <div><span>{admin ? "บัญชีผู้ดูแลระบบ" : "บัญชีครู"}</span><strong>{profile?.display_name || profile?.email}</strong></div>
          <button type="button" aria-label="ออกจากระบบ" title="ออกจากระบบ" disabled={pendingExit} onClick={() => {
            setPendingExit(true);
            void signOut().finally(() => setPendingExit(false));
          }}><LogOut size={18} aria-hidden="true" /></button>
        </div>
      </header>
      <div className={styles.toolbar}>
        <nav aria-label={`เมนู${title}`} className={styles.navigation}>
        {(admin ? adminTabs : teacherTabs).map(({ id, th, icon: Icon }) => (
          <button key={id} type="button" onClick={() => setTab(id)} aria-pressed={tab === id}>
            <Icon size={17} aria-hidden="true" /> {th}
          </button>
        ))}
        </nav>
        {!admin && (
          <div className={styles.filters}>
            <span className={styles.classBadge}><School size={17} aria-hidden="true" /> {classroom ? `ห้อง ${classroom}` : "ยังไม่ได้รับมอบหมายห้อง"}</span>
            {classroom && <button type="button" onClick={refresh} disabled={loading} aria-label="โหลดข้อมูลใหม่" title="โหลดข้อมูลใหม่">
              <RefreshCw size={17} className={loading ? "motion-safe:animate-spin" : ""} aria-hidden="true" />
            </button>}
          </div>
        )}
      </div>

      {!admin && !classroom && <p className={styles.gateMessage}>ยังดูผลการเรียนไม่ได้ กรุณาให้ผู้ดูแลกำหนดห้องเรียนให้บัญชีนี้</p>}
      {!admin && classroom && loading && !data && <p className={styles.gateMessage} role="status">กำลังโหลดข้อมูลชั้นเรียน…</p>}
      {!admin && error && <p className={styles.error} role="alert">โหลดข้อมูลชั้นเรียนไม่สำเร็จ กรุณาลองโหลดใหม่</p>}

      {tab === "overview" && data && <Overview data={data} students={students} onViewStudents={() => setTab("students")} />}
      {tab === "students" && data && <Students data={data} people={students} />}
      {admin && tab === "accounts" && profile && <Accounts ownId={profile.id} />}
      {admin && tab === "questions" && <QuestionsAdmin />}
      {admin && tab === "conversations" && <ConversationsAdmin />}
      </div>
    </main>
  );
}

"use client";

import { Suspense, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChartNoAxesCombined, ChevronRight, Gift, GraduationCap, LogOut, ShieldCheck, Star, UserRound } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useGameStore } from "@/lib/store";
import { useHydrated } from "@/lib/useHydrated";
import { hasSavedKitchenId } from "@/lib/kitchenId";
import styles from "./login.module.css";

// useSearchParams needs a Suspense boundary so the rest of the page can be prerendered.
export default function LoginPage() {
  return (
    <Suspense fallback={<main className={styles.scene} aria-busy="true" />}>
      <LoginScreen />
    </Suspense>
  );
}

function LoginScreen() {
  const router = useRouter();
  const failed = useSearchParams().get("error");
  const { configured, ready, user, profile, signInWithGoogle, signOut } = useAuth();
  const name = useGameStore((s) => s.profile.name);
  const hydrated = useHydrated();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(failed ? "เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง" : "");

  const google = async () => {
    setError("");
    setBusy(true);
    try {
      if (!(await signInWithGoogle("/profile"))) return;
    } catch {
      // Keep the same retry message if the browser cannot reach Google.
    }
    setError("เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
    setBusy(false);
  };

  return (
    <main className={styles.scene}>
      <section className={styles.card} aria-labelledby="welcome-chef">
        <div className={styles.awning} aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => <span key={i} />)}
        </div>
        <h1 id="welcome-chef" className={styles.sign}>
          <span className="sr-only" lang="en">Welcome, Chef!</span>
          <Image src="/assets/login/welcome-sign.webp" alt="" fill sizes="(max-width: 560px) 70vw, 470px" loading="eager" />
        </h1>
        <div className={styles.mascot} aria-hidden="true">
          <Image src="/assets/login/chef-mascot.webp" alt="" fill sizes="(max-width: 680px) 104px, (max-width: 980px) 134px, 334px" loading="eager" />
        </div>
        <div className={styles.content}>
        <p className={styles.ribbon}>เข้าสู่ครัวแห่งการเรียนรู้</p>
        <p className={styles.intro}>ฝึกภาษาอังกฤษในสถานการณ์จริง<br className={styles.desktopBreak} /> ทำภารกิจ สะสมรางวัล และติดตามผลการเรียน</p>

        {configured && ready && user ? (
          <div className={styles.actions}>
            <p className={styles.account}>
              เข้าสู่ระบบแล้วในชื่อ <b>{profile?.display_name || user.email}</b>
            </p>
            <button type="button" onClick={() => router.push(hasSavedKitchenId(profile) ? "/menu" : "/profile")} className={styles.guest}>
              {hasSavedKitchenId(profile) ? "ไปที่เมนูหลัก" : "สร้างโปรไฟล์เชฟ"} <ChevronRight size={21} aria-hidden="true" />
            </button>
            <button type="button" onClick={signOut} className={styles.signOut}>
              <LogOut size={17} aria-hidden="true" /> ออกจากระบบ
            </button>
          </div>
        ) : (
          <div className={styles.actions}>
            {configured ? (
              <button
                type="button"
                onClick={google}
                disabled={busy || !ready}
                className={styles.google}
              >
                <GoogleLogo /> {busy ? "กำลังไปที่ Google…" : "เข้าสู่ระบบด้วย Google"}
              </button>
            ) : (
              <p className={styles.notice}>ระบบสมาชิกยังไม่พร้อมใช้งาน แต่ยังเล่นแบบผู้เยี่ยมชมได้</p>
            )}
            {error && <p role="alert" className={styles.error}>{error}</p>}
            {configured && <p className={styles.divider}>หรือ</p>}
            <Link
              href={hydrated && name ? "/menu" : "/profile"}
              className={styles.guest}
            >
              <UserRound size={23} aria-hidden="true" /> เล่นแบบผู้เยี่ยมชม
            </Link>
            <p className={styles.guestNote}>ผู้เยี่ยมชม: ผลการเล่นเก็บในอุปกรณ์นี้เท่านั้น <br className={styles.desktopBreak} /> ไม่ขึ้นอันดับและไม่ถูกย้ายเข้าบัญชีภายหลัง</p>
          </div>
        )}
        <nav className={styles.staffLinks} aria-label="ทางเข้าสำหรับครูและผู้ดูแลระบบ">
          <Link href="/teacher" className={styles.staffLink}>
            <GraduationCap size={20} aria-hidden="true" /> สำหรับครู
          </Link>
          <Link href="/admin" className={`${styles.staffLink} ${styles.adminLink}`}>
            <ShieldCheck size={20} aria-hidden="true" /> สำหรับผู้ดูแลระบบ
          </Link>
        </nav>
        </div>
        <ul className={styles.benefits} aria-label="สิ่งที่จะได้จากเกม">
          <li><ChartNoAxesCombined aria-hidden="true" /> <span>พัฒนาทักษะ<br />ภาษาอังกฤษ</span></li>
          <li><Star aria-hidden="true" /> <span>ทำภารกิจ<br />รับเหรียญ</span></li>
          <li><Gift aria-hidden="true" /> <span>ปลดล็อก<br />ไอเทมสุดพิเศษ</span></li>
        </ul>
      </section>
    </main>
  );
}

function GoogleLogo() {
  return (
    <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

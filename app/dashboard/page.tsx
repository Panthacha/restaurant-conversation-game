"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ChefHat } from "lucide-react";
import { PlayerChip } from "@/components/AppShell";
import ProgressView from "@/components/ProgressView";
import { useGameStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { useHydrated } from "@/lib/useHydrated";
import { fetchLeaderboard } from "@/lib/ranking";
import styles from "@/components/progress-cafe.module.css";

export default function DashboardScreen() {
  const hydrated = useHydrated();
  const records = useGameStore((s) => s.records);
  const saved = useGameStore((s) => s.progress);
  const { user, ready } = useAuth();
  const [rank, setRank] = useState<number | null>(null);

  // Where the learner stands among everyone (signed-in learners only).
  useEffect(() => {
    if (!user) return;
    let alive = true;
    fetchLeaderboard().then(({ rows }) => {
      const i = rows.findIndex((r) => r.user_id === user.id);
      if (alive) setRank(i >= 0 ? i + 1 : null);
    });
    return () => {
      alive = false;
    };
  }, [user]);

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
              <ChefHat className={styles.hat} size={42} aria-hidden="true"/>
              <h1 lang="en">MY PROGRESS</h1>
              <p>ติดตามความก้าวหน้าในการเรียน</p>
            </div>
            <div className={styles.welcome}>
              <div><strong>ครัวนี้มีแต่เรื่องให้เรียนรู้!</strong><p>ดูคะแนน ทบทวนทักษะ และวางแผนว่ารอบหน้าจะฝึกอะไร</p></div>
              <Image src="/assets/menu-cloche.webp" alt="" width={620} height={653} sizes="140px"/>
            </div>
          </div>
        </header>
        {hydrated && ready
          ? <ProgressView records={records} saved={saved} rank={user ? rank : null} signedIn={Boolean(user)} variant="cafe"/>
          : <p className={styles.loading} role="status">กำลังโหลดความก้าวหน้า…</p>}
      </div>
    </main>
  );
}

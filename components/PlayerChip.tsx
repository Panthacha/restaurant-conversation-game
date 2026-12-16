"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronRight, FlaskConical, UserRound } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useHydrated } from "@/lib/useHydrated";
import { useProfilePhoto } from "@/lib/profilePhoto";
import { useGameStore } from "@/lib/store";
import styles from "./player-chip.module.css";

export default function PlayerChip({ greeting = false, className = "" }: { greeting?: boolean; className?: string }) {
  const hydrated = useHydrated();
  const profile = useGameStore(state => state.profile);
  const { user, configured, isTester, ready } = useAuth();
  const photo = useProfilePhoto(user?.id, ready && hydrated);
  if (!hydrated) return null;

  const name = profile.name.trim() || "Guest";
  const classroom = profile.classroom.trim();
  const face = profile.avatar?.face?.startsWith("/assets/avatars/") ? profile.avatar.face : "/assets/avatars/avatar1.webp";
  const status = isTester ? "Tester Mode" : !user
    ? configured ? "ยังไม่ได้เข้าสู่ระบบ" : "ผู้เยี่ยมชม"
    : classroom ? `ห้อง ${classroom}` : "นักเรียน";
  const StatusIcon = isTester ? FlaskConical : UserRound;

  return <Link href="/profile" className={`${styles.chip} ${className}`} data-player-chip data-tester={isTester}
    aria-label={`เปิดโปรไฟล์เชฟ ${name} · ${status}`} title={`${name} · ${status}`}>
    <span className={styles.avatar} aria-hidden="true">
      <Image src={photo ?? face} alt="" fill unoptimized={Boolean(photo)} sizes="(max-width: 640px) 36px, 46px" className={photo ? styles.photo : styles.picture}/>
    </span>
    <span className={styles.copy}>
      <span className={styles.eyebrow}>{greeting ? "สวัสดี เชฟ!" : "โปรไฟล์เชฟ"}</span>
      <strong>{name}</strong>
      <span className={styles.status}><StatusIcon size={12} aria-hidden="true"/><span>{status}</span></span>
    </span>
    <ChevronRight className={styles.chevron} size={17} aria-hidden="true"/>
  </Link>;
}

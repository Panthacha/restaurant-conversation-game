"use client";

import { Check, Play, Sparkles, Volume2, VolumeX } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useGameMusic } from "@/components/GameMusic";
import { effectsPreference } from "@/lib/audioPreferences";
import { useAuth } from "@/lib/auth";
import { prefetchLevels } from "@/lib/preload";
import { useGameStore } from "@/lib/store";
import { speak } from "@/lib/tts";
import { useHydrated } from "@/lib/useHydrated";
import restaurantsData from "@/data/restaurants.json";
import styles from "./home.module.css";

const ingredients = [
  { id: "tomato", word: "Tomato", th: "มะเขือเทศ", decoy: "Potato" },
  { id: "potato", word: "Potato", th: "มันฝรั่ง", decoy: "Tomato" },
  { id: "garlic", word: "Garlic", th: "กระเทียม", decoy: "Onion" },
  { id: "lemon", word: "Lemon", th: "เลมอน", decoy: "Lime" },
  { id: "carrot", word: "Carrot", th: "แครอต", decoy: "Cucumber" },
] as const;
const LAST_INGREDIENT = "restaurant-cover-last-ingredient";
const fallback = { item: ingredients[0], correctFirst: true };

function pickQuestion() {
  if (typeof window === "undefined") return fallback;
  let last = "";
  try { last = window.sessionStorage.getItem(LAST_INGREDIENT) ?? ""; } catch { /* storage is optional */ }
  const choices = ingredients.filter(item => item.id !== last);
  return { item: choices[Math.floor(Math.random() * choices.length)], correctFirst: Math.random() < .5 };
}

export default function Home() {
  const router = useRouter();
  const { configured, ready, user } = useAuth();
  const music = useGameMusic();
  const hydrated = useHydrated();
  const [question] = useState(pickQuestion);
  const [answer, setAnswer] = useState<string | null>(null);
  const speechTimer = useRef<number | undefined>(undefined);
  const releaseMusic = useRef<(() => void) | null>(null);
  const { item, correctFirst } = hydrated ? question : fallback;
  const options = correctFirst ? [item.word, item.decoy] : [item.decoy, item.word];
  const solved = answer === item.word;

  useEffect(() => {
    try { window.sessionStorage.setItem(LAST_INGREDIENT, question.item.id); } catch { /* storage is optional */ }
  }, [question.item.id]);

  useEffect(() => {
    const covers = restaurantsData.map(r => r.image);
    prefetchLevels(["r1"], ["/assets/avatars/avatar1.webp", "/assets/avatars/avatar2.webp", "/assets/avatars/avatar3.webp", ...covers]);
    return () => {
      window.clearTimeout(speechTimer.current);
      releaseMusic.current?.();
    };
  }, []);

  function choose(word: string) {
    if (!hydrated || solved) return;
    setAnswer(word);
    if (word !== item.word || music.off || effectsPreference.get() || !("speechSynthesis" in window)) return;
    releaseMusic.current = music.hold();
    speechTimer.current = window.setTimeout(() => {
      releaseMusic.current?.();
      releaseMusic.current = null;
    }, 1000);
    speak("Excellent!", { rate: 1 });
  }

  function start() {
    if (configured && !user) router.push("/login");
    else router.push(useGameStore.getState().profile.name ? "/menu" : "/profile");
  }

  return (
    <main className={styles.scene}>
      <button type="button" className={styles.sound} aria-label="เสียงหน้าแรก" aria-pressed={!music.off}
        title={music.off ? "เปิดเสียง" : "ปิดเสียง"} onClick={music.toggle}>
        {music.off ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
      </button>
      <div className={styles.stage}>
        <header className={styles.hero}>
          <p className={styles.tagline} lang="en">English in the Kitchen</p>
          <h1 className={styles.logo}>
            <span className="sr-only" lang="en">Restaurant</span>
            <Image src="/assets/home/restaurant-logo.webp" alt="" fill sizes="(max-width: 680px) 100vw, (max-width: 1400px) 74vw, 1120px" loading="eager" />
          </h1>
        </header>
        <section className={styles.ticket} aria-labelledby="cover-quiz">
          <div className={styles.ingredient}>
            {hydrated && <Image src={`/assets/home/${item.id}.webp`} alt={`วัตถุดิบ: ${item.th}`} fill sizes="(max-width: 560px) 32vw, 245px" loading="eager" />}
            {solved && <div className={styles.sparkles} aria-hidden="true"><Sparkles /><Sparkles /></div>}
          </div>
          <div className={styles.prompt}>
            <h2 id="cover-quiz" lang="en">What’s this?</h2>
            <div className={styles.choices} role="group" aria-label="เลือกคำศัพท์ภาษาอังกฤษ">
              {options.map(word => <button key={word} type="button" lang="en" disabled={!hydrated} aria-disabled={solved || undefined}
                data-result={answer === word ? (solved ? "correct" : "retry") : undefined} onClick={() => choose(word)}>
                {solved && answer === word && <Check size={19} aria-hidden="true" />} {word}
              </button>)}
            </div>
            <p className={styles.feedback} role="status" data-correct={solved}>
              {solved ? <><span lang="en">Excellent!</span> ตอบถูกแล้ว</> : answer ? "ลองอีกครั้งได้เลย!" : ""}
            </p>
          </div>
        </section>
        <button type="button" className={styles.start} onClick={start} disabled={configured && !ready}>
          <Play aria-hidden="true" fill="currentColor" /> <span lang="en">Start Game</span>
        </button>
      </div>
    </main>
  );
}

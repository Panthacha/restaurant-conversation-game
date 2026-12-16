"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useGameMusic, usePauseCafeMusic } from "@/components/GameMusic";

const STORAGE_KEY = "kitchen-music-off";
const TRACKS: Record<string, { file: string; style: string }> = {
  r1: { file: "sakura-koto", style: "โคโตะญี่ปุ่น" },
  r2: { file: "bella-tarantella", style: "ทารันเทลลาอิตาเลียน" },
  r3: { file: "spicy-ranat", style: "ระนาดเอกไทย" },
  r4: { file: "lumiere-parisian", style: "แอคคอร์เดียนฝรั่งเศส" },
  r5: { file: "route66-sock-hop", style: "ร็อกอเมริกันยุค 50" },
};

function readPreference() {
  try { return typeof window !== "undefined" && localStorage.getItem(STORAGE_KEY) === "1"; }
  catch { return false; }
}

export function useKitchenMusic(restaurantId: string, active: boolean) {
  const track = TRACKS[restaurantId];
  const source = active && track ? `/assets/audio/kitchen/${track.file}.mp3` : undefined;
  const audio = useRef<HTMLAudioElement | null>(null);
  const attachAudio = useCallback((player: HTMLAudioElement | null) => { audio.current = player; }, []);
  const [kitchenOff, setKitchenOff] = useState(readPreference);
  const music = useGameMusic();
  const off = music.off || kitchenOff;
  usePauseCafeMusic(Boolean(source));

  useEffect(() => {
    const player = audio.current;
    if (!source || !player) return;
    const maybePlay = () => {
      if (!player.isConnected || player.muted || document.hidden || !player.paused) return;
      void player.play().catch(() => {}); // Safari or a fresh tab may require a direct gesture.
    };
    const onVisibility = () => { if (document.hidden) player.pause(); else maybePlay(); };
    if (off) {
      player.pause();
      return;
    }
    maybePlay();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerup", maybePlay);
    window.addEventListener("keydown", maybePlay);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerup", maybePlay);
      window.removeEventListener("keydown", maybePlay);
      player.pause();
    };
  }, [source, off]);

  function toggle() {
    const player = audio.current;
    const next = !off;
    if (music.off) music.toggle();
    if (player) {
      player.muted = next;
      if (next) player.pause();
      else void player.play().catch(() => {});
    }
    setKitchenOff(next);
    try { localStorage.setItem(STORAGE_KEY, next ? "1" : "0"); } catch { /* preference stays in memory */ }
  }

  return { attachAudio, source, label: track?.style, off, toggle };
}

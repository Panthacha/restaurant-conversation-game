"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

const TRACKS = ["morning-table", "after-hours"];
const KEY = "restaurant-game-music-off";
const CHANGE = "restaurant-game-music-change";
let fallbackOff = false;

function getOff() {
  try { return localStorage.getItem(KEY) === "1"; }
  catch { return fallbackOff; }
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGE, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGE, listener);
    window.removeEventListener("storage", listener);
  };
}

const GameMusicContext = createContext({ off: false, toggle: () => {}, hold: () => () => {} });

export function useGameMusic() { return useContext(GameMusicContext); }

export function usePauseCafeMusic(active: boolean) {
  const { hold } = useGameMusic();
  useEffect(() => {
    if (active) return hold();
  }, [active, hold]);
}

export default function GameMusic({ children }: { children: ReactNode }) {
  const off = useSyncExternalStore(subscribe, getOff, () => false);
  const audio = useRef<HTMLAudioElement>(null);
  const holds = useRef(0);
  const [track, setTrack] = useState(0);

  const tryPlay = useCallback(() => {
    const player = audio.current;
    if (!player || getOff() || holds.current || document.hidden || !player.paused || player.ended) return;
    void player.play().catch(() => {}); // First visit can require an interaction.
  }, []);

  useEffect(() => {
    const player = audio.current;
    if (!player) return;
    player.volume = 1;
    if (off) { player.pause(); return; }
    function visibilityChanged() { if (document.hidden) player?.pause(); else tryPlay(); }
    tryPlay();
    window.addEventListener("pointerup", tryPlay);
    window.addEventListener("keydown", tryPlay);
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      window.removeEventListener("pointerup", tryPlay);
      window.removeEventListener("keydown", tryPlay);
      document.removeEventListener("visibilitychange", visibilityChanged);
      player.pause();
    };
  }, [off, track, tryPlay]);

  const hold = useCallback(() => {
    holds.current++;
    audio.current?.pause();
    return () => {
      holds.current--;
      // Let another activity acquire the pause before we resume.
      queueMicrotask(tryPlay);
    };
  }, [tryPlay]);

  function toggle() {
    const next = !getOff();
    fallbackOff = next;
    try { localStorage.setItem(KEY, next ? "1" : "0"); } catch { /* in-memory preference */ }
    window.dispatchEvent(new Event(CHANGE));
    if (next) audio.current?.pause(); else tryPlay();
  }

  return <GameMusicContext.Provider value={{ off, toggle, hold }}>
    <audio ref={audio} src={`/assets/audio/jazz/${TRACKS[track]}.mp3`} preload={off ? "none" : "metadata"}
      onEnded={() => setTrack(current => (current + 1) % TRACKS.length)}/>
    {children}
  </GameMusicContext.Provider>;
}

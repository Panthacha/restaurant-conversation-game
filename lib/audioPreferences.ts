import { useSyncExternalStore } from "react";

function storedOff(key: string) {
  const eventName = `restaurant-audio:${key}`;
  let fallback = false;

  function get() {
    if (typeof window === "undefined") return false;
    try { return window.localStorage.getItem(key) === "1"; }
    catch { return fallback; }
  }

  function toggle() {
    fallback = !get();
    try { window.localStorage.setItem(key, fallback ? "1" : "0"); }
    catch { /* Keep the setting for this session. */ }
    window.dispatchEvent(new Event(eventName));
  }

  function subscribe(listener: () => void) {
    const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) listener(); };
    window.addEventListener(eventName, listener);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(eventName, listener);
      window.removeEventListener("storage", onStorage);
    };
  }
  return { get, toggle, subscribe };
}

export const effectsPreference = storedOff("sfx-muted");
export const dialogueAutoplayPreference = storedOff("restaurant-dialogue-autoplay-off");

export function useAudioOff(preference: ReturnType<typeof storedOff>) {
  return useSyncExternalStore(preference.subscribe, preference.get, () => false);
}

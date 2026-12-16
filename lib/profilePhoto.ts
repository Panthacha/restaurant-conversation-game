"use client";

import { useCallback, useSyncExternalStore } from "react";

const KEY_PREFIX = "restaurant-profile-photo:";
const PHOTO_EVENT = "restaurant-profile-photo-change";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_DATA_LENGTH = 240_000;
const formats = new Set(["image/jpeg", "image/png", "image/webp"]);
const photoKey = (userId: string | undefined) => `${KEY_PREFIX}${userId ? `user:${userId}` : "guest"}`;
const serverPhoto = () => null;

function readPhoto(key: string) {
  try {
    const data = window.localStorage.getItem(key);
    return data?.startsWith("data:image/jpeg;base64,") && data.length <= MAX_DATA_LENGTH ? data : null;
  } catch {
    return null;
  }
}

export function useProfilePhoto(userId: string | undefined, ready: boolean) {
  const key = photoKey(userId);
  const subscribe = useCallback((notify: () => void) => {
    const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) notify(); };
    const onPhoto = (event: Event) => { if ((event as CustomEvent<string>).detail === key) notify(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener(PHOTO_EVENT, onPhoto);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(PHOTO_EVENT, onPhoto);
    };
  }, [key]);
  const snapshot = useCallback(() => ready ? readPhoto(key) : null, [key, ready]);
  return useSyncExternalStore(subscribe, snapshot, serverPhoto);
}

export function saveProfilePhoto(userId: string | undefined, photo: string | null) {
  const key = photoKey(userId);
  if (photo) window.localStorage.setItem(key, photo);
  else window.localStorage.removeItem(key);
  window.dispatchEvent(new CustomEvent(PHOTO_EVENT, { detail: key }));
}

export async function prepareProfilePhoto(file: File) {
  if (!formats.has(file.type)) throw new Error("เลือกรูปไฟล์ JPG, PNG หรือ WebP นะ");
  if (file.size === 0 || file.size > MAX_FILE_BYTES) throw new Error("เลือกรูปที่ขนาดไม่เกิน 10 MB นะ");
  const url = URL.createObjectURL(file);
  const image = new window.Image();
  try {
    image.src = url;
    await image.decode().catch(() => { throw new Error("เปิดรูปนี้ไม่ได้ ลองเลือกไฟล์อื่นนะ"); });
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height || width * height > 64_000_000) throw new Error("รูปมีความละเอียดสูงเกินไป ลองลดขนาดรูปก่อนนะ");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("เบราว์เซอร์นี้เตรียมรูปไม่ได้ ลองใช้รูปเชฟแทนนะ");
    // Re-encode only rendered pixels; the saved copy has no camera or location metadata.
    for (const limit of [640, 480, 320]) {
      const scale = Math.min(1, limit / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.fillStyle = "#fff4e5";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL("image/jpeg", .84);
      if (result.startsWith("data:image/jpeg;base64,") && result.length <= MAX_DATA_LENGTH) return result;
    }
    throw new Error("เตรียมรูปไม่สำเร็จ ลองเลือกไฟล์อื่นนะ");
  } finally {
    URL.revokeObjectURL(url);
  }
}

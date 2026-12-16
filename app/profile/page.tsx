"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BadgeCheck, ChefHat, ChevronRight, Coins, Crown, GraduationCap, IdCard as IdIcon, ImagePlus, Lock, RotateCw, Sparkles, Star, Target, Utensils } from "lucide-react";
import { useGameStore, LEVEL_ORDER } from "@/lib/store";
import { useVirtualPetStore } from "@/lib/virtualPetStore";
import { useAuth } from "@/lib/auth";
import { useHydrated } from "@/lib/useHydrated";
import { prepareProfilePhoto, saveProfilePhoto, useProfilePhoto } from "@/lib/profilePhoto";
import PetCompanion from "@/components/PetCompanion";
import styles from "./profile.module.css";

const AVATARS = ["/assets/avatars/avatar1.webp", "/assets/avatars/avatar2.webp", "/assets/avatars/avatar3.webp"];
const PORTRAITS = [
  { src: "/assets/kitchen-id-chef.webp", width: 667, height: 1000, fit: styles.chefOne },
  { src: AVATARS[1], width: 768, height: 768, fit: styles.chefTwo },
  { src: AVATARS[2], width: 768, height: 768, fit: styles.chefThree },
];
const MILESTONES = [
  { shops: 0, title: "Junior Chef" },
  { shops: 1, title: "Kitchen Assistant" },
  { shops: 2, title: "Sous Chef" },
  { shops: 3, title: "Head Chef" },
  { shops: LEVEL_ORDER.length, title: "Master Chef" },
];

export default function ProfileScreen() {
  const hydrated = useHydrated();
  const { ready, user } = useAuth();
  if (!hydrated || !ready) return <div className={styles.scene} aria-busy="true"/>;
  return <KitchenId key={user?.id ?? "guest"}/>;
}

function KitchenId() {
  const router = useRouter();
  const { profile, updateProfile, progress } = useGameStore();
  const coins = useVirtualPetStore(state => state.coins);
  const { user, isTester, saveProfile } = useAuth();
  const savedPhoto = useProfilePhoto(user?.id, true);
  const [name, setName] = useState(profile.name || "");
  const [classroom, setClassroom] = useState(profile.classroom || "");
  const [avatarIndex, setAvatarIndex] = useState(() => Math.max(0, AVATARS.indexOf(profile.avatar.face)));
  const portrait = PORTRAITS[avatarIndex];
  const [photoDraft, setPhotoDraft] = useState<string | null>();
  const photo = photoDraft === undefined ? savedPhoto : photoDraft;
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const photoInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [approved, setApproved] = useState(false);
  const saved = Boolean(profile.name.trim());
  const idNumber = user ? user.id.slice(0, 8).toUpperCase() : "GUEST";
  const passed = LEVEL_ORDER.filter(id => (progress[id]?.stars ?? 0) > 0).length;
  const stars = LEVEL_ORDER.reduce((sum, id) => sum + (progress[id]?.stars ?? 0), 0);
  const active = MILESTONES.filter(level => passed >= level.shops).length - 1;
  const next = MILESTONES[active + 1];
  const maxStars = LEVEL_ORDER.length * 3;

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setPhotoBusy(true);
    setPhotoError("");
    try {
      setPhotoDraft(await prepareProfilePhoto(file));
    } catch (issue) {
      setPhotoError(issue instanceof Error ? issue.message : "เปิดรูปไม่สำเร็จ ลองอีกครั้งนะ");
    } finally {
      setPhotoBusy(false);
    }
  }

  function nextPortrait() {
    setPhotoError("");
    if (photo) {
      setPhotoDraft(null);
    } else {
      setAvatarIndex(index => (index + 1) % AVATARS.length);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || photoBusy) return;
    if (!name.trim()) {
      setError("กรุณากรอกชื่อเชฟ");
      return;
    }
    setSaving(true);
    setError("");
    const fields = { name: name.trim(), classroom: classroom.trim(), avatar: { ...profile.avatar, face: AVATARS[avatarIndex] } };
    try {
      const failure = await saveProfile({ display_name: fields.name, classroom: fields.classroom, avatar: fields.avatar.face });
      if (failure) throw new Error("Profile save failed");
      updateProfile(fields);
      if (photoDraft !== undefined && photoDraft !== savedPhoto) {
        try {
          saveProfilePhoto(user?.id, photoDraft);
        } catch {
          setPhotoError("บันทึกการเปลี่ยนรูปในเบราว์เซอร์ไม่ได้ ลองเปิดพื้นที่จัดเก็บหรือเลือกใหม่อีกครั้ง");
          setSaving(false);
          return;
        }
      }
      setApproved(true);
      router.push("/menu");
    } catch {
      setError("บันทึกไม่สำเร็จ ลองอีกครั้งนะ");
      setSaving(false);
    }
  }

  return <main className={styles.scene}>
    <div className={styles.content}>
      <nav className={styles.topbar} aria-label="เมนูโปรไฟล์">
        {saved && <Link href="/menu"><ArrowLeft size={17} aria-hidden="true"/> เมนูหลัก</Link>}
      </nav>
      <form onSubmit={submit} className={styles.form}>
        <div className={styles.card}>
          <span className={styles.lanyard} aria-hidden="true"><span><ChefHat size={29}/></span></span>
          <div className={styles.identity}>
            <div className={styles.portraitColumn}>
              <button type="button" className={styles.portraitButton} disabled={saving || photoBusy}
                aria-label={photo ? "แตะรูปเพื่อกลับไปใช้ตัวละครเชฟ" : `แตะรูปเพื่อเปลี่ยนเชฟ (แบบที่ ${avatarIndex + 1} จาก ${AVATARS.length})`}
                onClick={nextPortrait}>
                <span className={`${styles.portrait} ${photo ? styles.photoPortrait : ""}`}>
                  {photo ? <>
                    <span className={styles.photoBackdrop} style={{ backgroundImage: `url("${photo}")` }} aria-hidden="true"/>
                    <span className={styles.photoFrame}>
                      <Image src={photo} alt="" fill unoptimized draggable={false} className={styles.customPhoto}/>
                    </span>
                  </> : <>
                    <Sparkles className={styles.sparkle} size={40} aria-hidden="true"/>
                    <span className={styles.portraitStage}>
                      <Image src={portrait.src} width={portrait.width} height={portrait.height} alt="" draggable={false}
                        sizes="(max-width: 720px) 280px, 550px" className={`${styles.chef} ${portrait.fit}`}/>
                    </span>
                    <span className={styles.team}><small>TEAM</small><strong>CHEF!</strong></span>
                  </>}
                  <span className={styles.avatarTap} aria-hidden="true">
                    <RotateCw size={15}/> <span>{photo ? "ใช้ตัวละครเชฟ" : "เปลี่ยนเชฟ"}</span>
                  </span>
                </span>
              </button>
              <div className={styles.photoTools}>
                <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={event => void choosePhoto(event)} hidden aria-label="ไฟล์รูปโปรไฟล์"/>
                <button type="button" className={styles.photoPick} disabled={saving || photoBusy} onClick={() => photoInput.current?.click()}
                  aria-describedby="photo-note" title="เลือกรูปจากเครื่อง">
                  <span className={styles.photoPickIcon}><ImagePlus size={16} aria-hidden="true"/></span>
                  {photoBusy ? "กำลังเตรียม…" : "เลือกรูป"}
                </button>
                <p id="photo-note" className="sr-only">JPG, PNG หรือ WebP ไม่เกิน 10 MB · บันทึกในเบราว์เซอร์นี้เท่านั้น</p>
                {photoError && <p className={styles.error} role="alert">{photoError}</p>}
              </div>
            </div>
            <div className={styles.details}>
              <header className={styles.heading}>
                <h1 lang="en"><Utensils size={28} aria-hidden="true"/> KITCHEN ID</h1>
                <ChefHat className={styles.postmark} size={62} aria-hidden="true"/>
              </header>
              <label className={styles.field} htmlFor="chef-name">
                <span>NAME <small>ชื่อเชฟ</small></span>
                <input id="chef-name" className={styles.name} value={name} onChange={event => { setName(event.target.value); setError(""); }}
                  required maxLength={48} readOnly={saving} placeholder="ชื่อของคุณ" autoComplete="nickname"/>
              </label>
              <div className={styles.fields}>
                <div className={styles.meta}><ChefHat size={26} aria-hidden="true"/><div><span>ROLE</span><strong>CHEF</strong></div></div>
                <label className={styles.meta} htmlFor="chef-class">
                  <GraduationCap size={27} aria-hidden="true"/>
                  <div><span>CLASS <small>ห้องเรียน</small></span><input id="chef-class" value={classroom} onChange={event => setClassroom(event.target.value)} maxLength={20} readOnly={saving} placeholder="ม.4/1"/></div>
                </label>
                <div className={styles.meta}><IdIcon size={26} aria-hidden="true"/><div><span>ID NUMBER</span><strong className={styles.id}>{idNumber}</strong></div></div>
                <div className={styles.code} aria-hidden="true"><span>KITCHEN CODE</span><i/></div>
              </div>
              {isTester && <p className={styles.tester}>Tester Mode</p>}
              <section className={styles.journey} aria-labelledby="chef-journey">
                <h2 id="chef-journey"><ChefHat size={25} aria-hidden="true"/> เส้นทางสู่เชฟมือโปร</h2>
                <ol>{MILESTONES.map((level, i) => {
                  const Icon = i === 4 ? Crown : i <= active ? ChefHat : Lock;
                  return <li key={level.title} aria-current={i === active ? "step" : undefined} data-open={i <= active}>
                    <span className={styles.levelIcon}><Icon size={24} aria-hidden="true"/></span>
                    <strong>Lv.{i + 1}</strong><small lang="en">{level.title}</small>
                    {i > active && <span className="sr-only">ต้องผ่าน {level.shops} ร้าน</span>}
                  </li>;
                })}</ol>
              </section>
            </div>
          </div>
          <div className={styles.bottom}>
            <section className={styles.goal}>
              <Target size={34} aria-hidden="true"/>
              <div><h2>เป้าหมายถัดไป</h2><p>{next ? `ผ่านให้ครบ ${next.shops} ร้าน เพื่อไป Lv.${active + 2}` : "ผ่านครบทุกร้านแล้ว!"}</p></div>
              <div className={styles.progress}>
                <progress value={passed} max={next?.shops ?? LEVEL_ORDER.length} aria-label="จำนวนร้านที่ผ่านเพื่อถึงเลเวลถัดไป"/>
                <strong>{passed}/{next?.shops ?? LEVEL_ORDER.length}</strong>
              </div>
            </section>
            <section className={styles.collection}>
              <h2><Sparkles size={21} aria-hidden="true"/> สิ่งที่สะสมในเกม</h2>
              <p><Star size={22} aria-hidden="true"/> {stars}/{maxStars} ดาว <Coins size={22} aria-hidden="true"/> {coins.toLocaleString("th-TH")} เหรียญ</p>
            </section>
          </div>
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button type="submit" className={styles.enter} disabled={saving || photoBusy}>
          {approved ? <BadgeCheck size={31} aria-hidden="true"/> : <ChefHat size={31} aria-hidden="true"/>}
          {approved ? "บันทึกแล้ว" : saving ? "กำลังบันทึก…" : <span lang="en">ENTER KITCHEN</span>}
          {!saving && <ChevronRight size={26} aria-hidden="true"/>}
        </button>
      </form>
      <PetCompanion profileClassName={styles.profileCompanion}/>
    </div>
  </main>;
}

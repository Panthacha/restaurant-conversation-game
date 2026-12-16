"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { ChevronDown, ShoppingBag, Star, X } from "lucide-react";
import { PET_REST_MS, petWasteDrops, useVirtualPetStore } from "@/lib/virtualPetStore";
import { sfx } from "@/lib/sfx";
import { careHit, petMouth, type CareTool as Tool, type Point } from "./pet-care-targets";
import styles from "./pet-care.module.css";

const tools = ["feed", "play", "groom"] as const;
const art = { feed: "food", play: "toy", groom: "brush", waste: "poop", rest: "moon", minigame: "star" };
const names = { feed: "ให้อาหาร", play: "เล่นด้วยกัน", groom: "แปรงขน" };
const feedback = { feed: "อร่อยจัง!", play: "สนุกจัง!", groom: "ขนนุ่มแล้ว!" };
const help = { feed: "ลากชามไปที่ปาก หรือแตะเลือกชามแล้วแตะที่ปาก", play: "ลากหรือแตะโยนลูกบอลไปที่ตัวสัตว์เลี้ยง", groom: "ลากแปรงจากช่องอุปกรณ์ แล้วถูไปมาบนลำตัว" };
const scrubDistance = .21;
const bounceMs = 760;
const crumbs = [
  [-25,-17,0], [18,-20,20], [-11,-30,50], [27,-10,70],
  [-33,-7,148], [6,-26,165], [25,-24,180], [-19,-11,205],
];
const HUNT_MS = 15_000;
const WASTE_FIRST_MS = 3_000;
const WASTE_INTERVAL_MS = 8_000;
const TARGET = 3;
const minigameCoins = 38;
const timeNow = () => Date.now();
const firstStarSpot = () => Math.floor(Math.random() * 6);

function subscribeClock(listener: () => void) {
  const interval = window.setInterval(listener, 250);
  window.addEventListener("focus", listener);
  return () => { window.clearInterval(interval); window.removeEventListener("focus", listener); };
}

function CareArt({ item }: { item: keyof typeof art }) {
  return <Image src={`/assets/virtual-pet/care/${art[item]}.webp`} width={160} height={160} alt="" draggable={false}/>;
}

function KibbleBurst({ point }: { point: Point }) {
  return <div className={styles.kibbleBurst} aria-hidden="true" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}>
    {crumbs.map(([x, y, delay], i) => <i key={i} style={{ "--crumb-x": `${x}px`, "--crumb-y": `${y}px`, "--crumb-delay": `${delay}ms` } as CSSProperties}/>)}
  </div>;
}

export function usePetCare(level: number, canvas: RefObject<HTMLDivElement | null>) {
  const petId = useVirtualPetStore(s => s.selectedPetId);
  const pet = useVirtualPetStore(s => s.pets[s.selectedPetId]);
  const perform = useVirtualPetStore(s => s.performActivity);
  const startRest = useVirtualPetStore(s => s.startRest);
  const finishRest = useVirtualPetStore(s => s.finishRest);
  const cleanWaste = useVirtualPetStore(s => s.cleanWaste);
  const spawnWaste = useVirtualPetStore(s => s.spawnWaste);
  const target = useRef<HTMLButtonElement>(null);
  const toolMenuButton = useRef<HTMLButtonElement>(null);
  const restCard = useRef<HTMLDivElement>(null);
  const toolMenuId = useId();
  const [toolsOpen, setToolsOpen] = useState(false);
  const gesture = useRef<{ tool: Tool; pointer: number; x: number; y: number; moved: boolean; petId: string; scrub: number; nextSoundAt: number; last?: Point } | null>(null);
  const suppressClick = useRef(false);
  const animationTimer = useRef<number | undefined>(undefined);
  const busy = useRef(false);
  const [choice, setChoice] = useState<{ tool: Tool; petId: string } | null>(null);
  const [ghost, setGhost] = useState<{ tool: Tool; x: number; y: number; petId: string } | null>(null);
  const [flight, setFlight] = useState<{ point: Point; petId: string } | null>(null);
  const [used, setUsed] = useState<{ tool: Tool; until: number; petId: string; point?: Point } | null>(null);
  const [tip, setTip] = useState("");
  const [hunt, setHunt] = useState<{ until: number; found: number; spot: number; petId: string } | null>(null);
  const huntBusy = useRef(false);
  const [huntResult, setHuntResult] = useState<{ text: string; petId: string } | null>(null);
  const drops = petWasteDrops(pet);
  const deadline = Math.max(pet?.restingUntil ?? 0, ...drops.map(drop => drop.readyAt), used?.until ?? 0, hunt?.until ?? 0,
    pet?.lastCareAt?.minigame ? pet.lastCareAt.minigame + 20_000 : 0);
  const now = useSyncExternalStore(subscribeClock, () => Math.min(Math.ceil(deadline / 250) * 250, Math.floor(Date.now() / 250) * 250), () => 0);
  const resting = Boolean(pet?.restingUntil);
  const waste = drops.filter(drop => drop.readyAt <= now);
  const currentHunt = hunt?.petId === petId ? hunt : null;
  const hunting = currentHunt && currentHunt.until > now ? currentHunt : null;
  const mode = resting ? "rest" : hunting ? "hunt" : undefined;
  const canSpawnWaste = Boolean(pet) && !resting && !hunting;
  const active = resting || hunting || flight ? null : ghost?.petId === petId ? ghost.tool : choice?.petId === petId ? choice.tool : null;
  const celebrating = used?.petId === petId && used.until > now ? used.tool : null;

  useEffect(() => {
    if (now && pet?.restingUntil && now >= pet.restingUntil) {
      const restoreFocus = document.activeElement === restCard.current;
      finishRest();
      if (restoreFocus) requestAnimationFrame(() => toolMenuButton.current?.focus({ preventScroll: true }));
    }
  }, [finishRest, now, pet?.restingUntil]);
  useEffect(() => () => window.clearTimeout(animationTimer.current), []);
  useEffect(() => {
    if (!canSpawnWaste) return;
    const spawn = () => { if (!document.hidden && useVirtualPetStore.getState().selectedPetId === petId) spawnWaste(); };
    const first = window.setTimeout(spawn, WASTE_FIRST_MS);
    const recurring = window.setInterval(spawn, WASTE_INTERVAL_MS);
    return () => { window.clearTimeout(first); window.clearInterval(recurring); };
  }, [canSpawnWaste, petId, spawnWaste]);

  function geometry() {
    const box = canvas.current?.getBoundingClientRect();
    if (!box) return null;
    const size = Math.min(box.width, box.height);
    return size > 0 ? { size, left: box.left + (box.width - size) / 2, top: box.top + (box.height - size) / 2 } : null;
  }

  function hit(tool: Tool, x: number, y: number) {
    const view = geometry();
    if (!view) return null;
    const point = { x: (x - view.left) / view.size, y: (y - view.top) / view.size };
    return careHit(tool, point, petMouth(petId, level), view.size) ? point : null;
  }

  function stagePoint(point: Point) {
    const view = geometry();
    const stage = target.current?.closest("[data-pet-stage]");
    if (!view || !stage) return undefined;
    const box = stage.getBoundingClientRect();
    return { x: (view.left + point.x * view.size - box.left) / box.width, y: (view.top + point.y * view.size - box.top) / box.height };
  }

  function doTool(tool: Tool, point?: Point) {
    if (busy.current) return;
    setChoice(null);
    setTip("");
    const position = stagePoint(tool === "feed" ? petMouth(petId, level) : point ?? { x: .5, y: .62 });
    const reward = () => {
      if (useVirtualPetStore.getState().selectedPetId !== petId || !perform(tool)) return;
      if (tool === "feed") sfx.petEat();
      if (tool === "groom" && !point) sfx.petBrushStroke(); // Keyboard alternative.
      setUsed({ tool, until: timeNow() + 1500, petId, point: position });
    };
    if (tool !== "play" || !position) { reward(); return; }
    busy.current = true;
    sfx.petBallBounce(bounceMs * .73 / 1000);
    setFlight({ point: position, petId });
    animationTimer.current = window.setTimeout(() => { busy.current = false; setFlight(null); reward(); }, bounceMs);
  }

  function revealStage() {
    target.current?.closest("[data-pet-stage]")?.scrollIntoView({ block: "nearest" });
  }

  function toolProps(tool: Tool) {
    return {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (!event.isPrimary || event.button !== 0) return;
        suppressClick.current = false;
        setTip("");
        gesture.current = { tool, pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false, petId, scrub: 0, nextSoundAt: 0 };
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        const drag = gesture.current;
        if (!drag || drag.pointer !== event.pointerId || drag.petId !== petId) return;
        if (!drag.moved && Math.hypot(drag.x - event.clientX, drag.y - event.clientY) < 8) return;
        drag.moved = true;
        if (tool === "groom") {
          const point = hit(tool, event.clientX, event.clientY);
          if (point && drag.last) {
            const distance = Math.hypot(point.x - drag.last.x, point.y - drag.last.y);
            drag.scrub += distance;
            const now = timeNow();
            if (distance > .004 && now >= drag.nextSoundAt) {
              sfx.petBrushStroke();
              drag.nextSoundAt = now + 180;
            }
          }
          drag.last = point ?? undefined;
          if (drag.scrub >= scrubDistance) { gesture.current = null; suppressClick.current = true; setGhost(null); doTool(tool, point ?? undefined); return; }
        }
        setGhost({ tool, x: event.clientX, y: event.clientY, petId });
      },
      onPointerUp(event: PointerEvent<HTMLButtonElement>) {
        const drag = gesture.current;
        if (!drag || drag.pointer !== event.pointerId) return;
        gesture.current = null;
        setGhost(null);
        if (!drag.moved) return;
        suppressClick.current = true;
        if (drag.petId !== petId) return;
        const point = hit(tool, event.clientX, event.clientY);
        if (tool !== "groom" && point) doTool(tool, point);
        else setTip(help[tool]);
      },
      onLostPointerCapture() { gesture.current = null; setGhost(null); },
      onClick(event: React.MouseEvent<HTMLButtonElement>) {
        if (event.detail !== 0 && suppressClick.current) { suppressClick.current = false; return; }
        setChoice(choice?.petId === petId && choice.tool === tool ? null : { tool, petId });
        if (event.detail === 0 && active !== tool) requestAnimationFrame(() => target.current?.focus());
        else if (active !== tool) revealStage();
      },
    };
  }

  function onStageClick(event: React.MouseEvent<HTMLDivElement>) {
    if (!active || (event.target instanceof Element && event.target.closest("button,a"))) return;
    if (active === "groom") { setTip(help.groom); return; }
    const point = hit(active, event.clientX, event.clientY);
    if (point) doTool(active, point);
    else setTip(help[active]);
  }

  function startHunt() {
    const startedAt = timeNow();
    if ((pet?.energy ?? 0) < 14 || startedAt - (pet?.lastCareAt?.minigame ?? 0) < 20_000) return;
    setChoice(null);
    setToolsOpen(false);
    setTip("");
    setHuntResult(null);
    huntBusy.current = false;
    sfx.petHuntStart();
    setHunt({ until: startedAt + HUNT_MS, found: 0, spot: firstStarSpot(), petId });
    revealStage();
    requestAnimationFrame(() => target.current?.parentElement?.querySelector<HTMLButtonElement>("[data-hunt-star]")?.focus({ preventScroll: true }));
  }

  function beginRest() {
    setChoice(null);
    setTip("");
    startRest();
    if (!useVirtualPetStore.getState().pets[petId]?.restingUntil) return;
    setToolsOpen(false);
    setHunt(null);
    setHuntResult(null);
    sfx.petLightSwitch();
    requestAnimationFrame(() => restCard.current?.focus({ preventScroll: true }));
  }

  function closeHunt() {
    setHunt(null);
    requestAnimationFrame(() => toolMenuButton.current?.focus({ preventScroll: true }));
  }

  function collectStar() {
    if (!hunting || Date.now() >= hunting.until || huntBusy.current) return;
    sfx.petStar(hunting.found);
    if (hunting.found + 1 < TARGET) {
      setHunt({ ...hunting, found: hunting.found + 1, spot: (hunting.spot + 1 + Math.floor(Math.random() * 5)) % 6 });
      return;
    }
    huntBusy.current = true;
    const rewarded = perform("minigame");
    if (rewarded) sfx.petHuntWin();
    closeHunt();
    setHuntResult({ text: rewarded ? `เก็บครบ ${TARGET} ดาว! +${minigameCoins} เหรียญ` : "เก็บครบแล้ว แต่ยังรับรางวัลไม่ได้", petId });
  }

  const unavailable = resting || Boolean(hunting) || Boolean(flight);
  const lastHunt = pet?.lastCareAt?.minigame;
  const waitForHunt = lastHunt ? Math.max(0, Math.ceil((lastHunt + 20_000 - now) / 1000)) : 0;
  const lowEnergy = (pet?.energy ?? 0) < 14;
  const huntHint = waitForHunt ? `ล่าดาว · รอ ${waitForHunt} วิ` : lowEnergy ? "ล่าดาว · พักเพิ่มพลังก่อน" : `ล่าดาว · ${minigameCoins} เหรียญ`;
  const huntHintId = useId();
  const restRemaining = Math.min(PET_REST_MS, Math.max(0, (pet?.restingUntil ?? 0) - now));
  const huntRemaining = Math.min(HUNT_MS, Math.max(0, (hunting?.until ?? 0) - now));

  return {
    onStageClick,
    activity: celebrating,
    resting,
    mode,
    toolDock: <div className={styles.toolMenu} onKeyDown={event => {
      if (event.key !== "Escape" || !toolsOpen) return;
      setToolsOpen(false);
      setChoice(null);
      setTip("");
      toolMenuButton.current?.focus();
    }}>
      <div className={styles.toolControls} inert={Boolean(mode)}>
      <button ref={toolMenuButton} type="button" className={styles.toolMenuButton} aria-controls={toolMenuId} aria-expanded={toolsOpen} onClick={() => {
        if (toolsOpen) { setChoice(null); setTip(""); }
        setToolsOpen(!toolsOpen);
      }}>
        <ShoppingBag size={17} aria-hidden="true"/> ไอเทมดูแล <ChevronDown size={16} aria-hidden="true" className={styles.toolMenuChevron}/>
      </button>
      <div id={toolMenuId} className={styles.dock} role="group" aria-label="ไอเทมและกิจกรรมดูแลสัตว์เลี้ยง"
        aria-hidden={!toolsOpen} inert={!toolsOpen} data-dragging={ghost?.petId === petId}>
        {tools.map(tool => <button key={tool} type="button" className={styles.tool} data-tool={tool} aria-label={names[tool]} aria-pressed={active === tool} disabled={unavailable} {...toolProps(tool)}>
          <CareArt item={tool}/><span className={styles.toolLabel} aria-hidden="true">{names[tool]}</span>
        </button>)}
        <button type="button" className={styles.tool} data-tool="rest" aria-label="พักผ่อน" disabled={unavailable} onClick={beginRest}>
          <CareArt item="rest"/><span className={styles.toolLabel} aria-hidden="true">พักผ่อน · เพิ่มพลัง</span>
        </button>
        <button type="button" className={styles.tool} data-tool="minigame" aria-label="ล่าดาว" aria-describedby={huntHintId} disabled={unavailable || lowEnergy || waitForHunt > 0} onClick={startHunt}>
          <CareArt item="minigame"/><span className={styles.toolLabel} id={huntHintId}>{huntHint}</span>
        </button>
      </div>
      </div>
      {mode && <div className={styles.modeHud}>
        {resting ? <div className={styles.restCard} ref={restCard} tabIndex={-1} aria-label="กำลังพักผ่อน">
          <CareArt item="rest"/>
          <div>
            <div className={styles.hudLine}>
              <strong>กำลังพักผ่อน…</strong>
              <span>ตื่นใน {Math.ceil(restRemaining / 1000)} วิ</span>
            </div>
            <progress className={styles.meter} max={PET_REST_MS} value={PET_REST_MS - restRemaining} aria-label="ความคืบหน้าการพักผ่อน"/>
          </div>
        </div> : hunting && <div className={styles.huntHud}>
          <div>
            <div className={styles.hudLine}>
              <strong>ล่าดาว</strong>
              <span className={styles.huntScore} aria-hidden="true">{Array.from({ length: TARGET }, (_, i) => <Star key={i} data-found={i < hunting.found} size={15}/>)}</span>
              <span className={styles.huntTime} data-urgent={huntRemaining <= 5000}>{Math.ceil(huntRemaining / 1000)} วิ</span>
            </div>
            <progress className={styles.meter} value={huntRemaining} max={HUNT_MS} aria-label="เวลาที่เหลือในการล่าดาว"/>
          </div>
          <button type="button" aria-label="เลิกล่าดาว" onClick={closeHunt}><X size={18} aria-hidden="true"/></button>
        </div>}
      </div>}
    </div>,
    guidance: <div className={styles.guidance}>
      <p aria-live="polite">{resting ? "คู่หู้กำลังเติมพลัง พักเสร็จแล้วเล่นต่อได้เลย" : hunting ? "แตะดาวที่โผล่รอบตัวคู่หู้ให้ครบ 3 ดวง" : active ? help[active] : "ลากชาม บอล หรือแปรงไปหาคู่หู้ · แตะพระจันทร์เพื่อพัก หรือแตะดาวเพื่อเล่น"}</p>
      <p className={hunting ? "sr-only" : styles.outcome} role="status">{tip || (hunting ? `เก็บดาว ${hunting.found} จาก ${TARGET} ดวง` : huntResult?.petId === petId ? huntResult.text : currentHunt ? "หมดเวลาแล้ว ลองล่าดาวใหม่ได้นะ" : "")}</p>
    </div>,
    effects: <>
      <button type="button" ref={target} data-care-target aria-label={active ? `${names[active]}ให้สัตว์เลี้ยง` : "สัตว์เลี้ยง"} disabled={!active} className={styles.target} onClick={() => { if (active) doTool(active); }}/>
      {!resting && !hunting && waste.map(({ slot, readyAt }) => <button key={`${slot}-${readyAt}`} type="button" className={styles.waste} data-slot={slot} aria-label={`เก็บอึ จุดที่ ${slot + 1}`} onClick={() => { if (cleanWaste(slot)) sfx.petWastePickup(); }}><CareArt item="waste"/></button>)}
      {flight?.petId === petId && <div className={styles.bounce} aria-hidden="true" style={{ left: `${flight.point.x * 100}%`, top: `${flight.point.y * 100}%` }}><CareArt item="play"/></div>}
      {celebrating && !resting && !hunting && <>
        {celebrating === "feed" && used?.point && <KibbleBurst key={used.until} point={used.point}/>}
        <div className={styles.reaction} role="status">{feedback[celebrating]}</div>
      </>}
      {hunting && <div className={styles.starField} role="group" aria-label="มินิเกมล่าดาว" onKeyDown={event => { if (event.key === "Escape") closeHunt(); }}>
        <button type="button" data-hunt-star style={{ gridArea: `${Math.floor(hunting.spot / 2) + 1} / ${hunting.spot % 2 === 0 ? 1 : 3}` }} aria-label="เก็บดาว" onClick={collectStar}><CareArt item="minigame"/></button>
      </div>}
      {ghost?.petId === petId && createPortal(<div className={styles.ghost} data-tool={ghost.tool} aria-hidden="true" style={{ left: ghost.x, top: ghost.y }}><CareArt item={ghost.tool}/></div>, document.body)}
    </>,
  };
}

"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AudioLines, BookOpen, Captions, Check, ChevronDown, Headphones, Lightbulb, MessageCircle, Mic, Play, RotateCcw, Sparkles, Square, Star, Store, Target, UserRound, Volume2 } from "lucide-react";
import { CLIP_SECONDS, SPEAKING_PROMPTS, type VoiceFeedback } from "@/lib/speakingPractice";
import { dialogueChefPortraitStyle, dialoguePortraitStyle } from "@/lib/dialoguePortrait";
import { toVoiceWav } from "@/lib/voiceClip";
import { readVoiceAnalysis, VoiceAnalysisError, VOICE_STREAM_TYPE } from "@/lib/voiceAnalysisStream";
import { speak } from "@/lib/tts";
import { spokenWordMatch } from "@/lib/spokenWordMatch";
import { usePauseCafeMusic } from "@/components/GameMusic";
import styles from "./practice.module.css";

const resultLabels = { clear: "ฟังเข้าใจได้ดี", practice: "ลองฝึกอีกนิด", unclear: "ยังฟังไม่ชัด" };
const goalLabels = { met: "สื่อสารได้ครบ", partial: "สื่อสารได้บางส่วน", missed: "ยังตอบไม่ตรงสถานการณ์", not_assessed: "ยังประเมินไม่ได้" };
const RETRY_COOLDOWN_SECONDS = 5;
const listeningSpeeds = [
  { label: "ช้า", rate: 0.7 },
  { label: "ปกติ", rate: 0.92 },
  { label: "เร็ว", rate: 1.15 },
];

function SoundWave() {
  return <svg viewBox="0 0 80 28" fill="none" aria-hidden="true">
    {[4, 10, 16, 7, 19, 26, 13, 20, 9, 15, 5, 2].map((height, i) =>
      <path key={i} d={`M${4 + i * 6.5} ${14 - height / 2}v${height}`} stroke="currentColor" strokeWidth="3.2" strokeLinecap="round"/>
    )}
  </svg>;
}

export default function VoiceCoach({ restaurant }: { restaurant?: string }) {
  const prompts = restaurant ? SPEAKING_PROMPTS.filter(p => p.restaurant === restaurant) : SPEAKING_PROMPTS;
  const [index, setIndex] = useState(0);
  const [hint, setHint] = useState(false);
  const [listeningRate, setListeningRate] = useState(listeningSpeeds[1].rate);
  const [ready, setReady] = useState<boolean | null>(null);
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  usePauseCafeMusic(starting || recording);
  const [busy, setBusy] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryClip, setRetryClip] = useState(false);
  const [retrySeconds, setRetrySeconds] = useState(0);
  const [consent, setConsent] = useState(false);
  const [clip, setClip] = useState<{ blob: Blob; url: string } | null>(null);
  const [result, setResult] = useState<VoiceFeedback | null>(null);
  const [priorResult, setPriorResult] = useState<VoiceFeedback | null>(null);
  const [error, setError] = useState("");
  const active = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const preview = useRef<HTMLAudioElement | null>(null);
  const clipUrl = useRef("");
  const clipWav = useRef<Blob | null>(null);
  const retryAllowedAt = useRef(0);
  const lifecycle = useRef<AbortController | null>(null);
  const exerciseSelect = useRef<HTMLSelectElement>(null);
  const exerciseCount = useId();
  const recordingGoal = useId();
  const cooldownHint = useId();
  const prompt = prompts[index] ?? SPEAKING_PROMPTS[0];
  const coolingDown = retrySeconds > 0;

  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = controller;
    fetch("/api/analyze-voice", { signal: controller.signal }).then(async res => {
      if (!res.ok) throw new Error();
      const config = await res.json();
      if (!controller.signal.aborted) setReady(config.enabled === true);
    }).catch(() => { if (!controller.signal.aborted) setReady(false); });
    return () => {
      controller.abort();
      clearTimeout(timer.current);
      const recorder = active.current;
      if (recorder) {
        active.current = null;
        recorder.stream.getTracks().forEach(track => track.stop());
        if (recorder.state !== "inactive") recorder.stop();
      }
      if (clipUrl.current) URL.revokeObjectURL(clipUrl.current);
    };
  }, []);

  useEffect(() => {
    if (!coolingDown) return;
    const tick = () => {
      setRetrySeconds(Math.max(0, Math.ceil((retryAllowedAt.current - Date.now()) / 1000)));
    };
    const interval = window.setInterval(tick, 150);
    return () => window.clearInterval(interval);
  }, [coolingDown]);

  function resetClip(keepFeedback = false) {
    if (clipUrl.current) URL.revokeObjectURL(clipUrl.current);
    clipUrl.current = "";
    clipWav.current = null;
    retryAllowedAt.current = 0;
    setClip(null);
    setConsent(false);
    setRetryClip(false);
    setRetrySeconds(0);
    if (keepFeedback) {
      if (result) setPriorResult(result);
    } else {
      setPriorResult(null);
    }
    setResult(null);
    setError("");
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined" || typeof AudioContext === "undefined") {
      setError("อัดเสียงไม่ได้ในเบราว์เซอร์นี้ ลองเปิดเกมในหน้า HTTPS หรือ localhost ด้วยเบราว์เซอร์ที่รองรับไมค์");
      return;
    }
    const signal = lifecycle.current?.signal;
    preview.current?.pause();
    window.speechSynthesis?.cancel();
    setError("");
    setStarting(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true }, video: false });
      if (signal?.aborted) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      active.current = recorder;
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => {
        if (active.current !== recorder) return;
        active.current = null;
        clearTimeout(timer.current);
        recorder.stream.getTracks().forEach(track => track.stop());
        setRecording(false);
        setError("อัดเสียงไม่สำเร็จ ลองเปิดไมค์แล้วอัดใหม่ค่ะ");
      };
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach(track => track.stop());
        if (active.current !== recorder || signal?.aborted) return;
        clearTimeout(timer.current);
        active.current = null;
        setRecording(false);
        const blob = new Blob(chunks, { type: recorder.mimeType });
        if (!blob.size) {
          setError("ไม่ได้รับเสียง ลองอัดใหม่แล้วพูดใกล้ไมค์ค่ะ");
          return;
        }
        const url = URL.createObjectURL(blob);
        clipUrl.current = url;
        setClip({ blob, url });
      };
      recorder.start();
      resetClip(true);
      setRecording(true);
      timer.current = setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, CLIP_SECONDS * 1000);
    } catch (problem) {
      stream?.getTracks().forEach(track => track.stop());
      active.current = null;
      if (!signal?.aborted) setError(problem instanceof DOMException && problem.name === "NotAllowedError"
        ? "ยังไม่ได้อนุญาตให้ใช้ไมค์ เปิดสิทธิ์ไมโครโฟนที่แถบที่อยู่แล้วลองอีกครั้ง"
        : "เปิดไมค์ไม่สำเร็จ ตรวจว่าเชื่อมต่อไมโครโฟนแล้วลองอีกครั้ง");
    } finally {
      if (!signal?.aborted) setStarting(false);
    }
  }

  async function analyze() {
    if (!clip || !consent || !ready || busy || result || Date.now() < retryAllowedAt.current) return;
    preview.current?.pause();
    const signal = lifecycle.current?.signal;
    setBusy(true);
    setRetrying(false);
    setResult(null);
    setError("");
    try {
      const wav = clipWav.current ?? await toVoiceWav(clip.blob).catch(() => {
        throw new Error("อ่านคลิปไม่ได้ ลองอัดใหม่และพูดอย่างน้อย 1 วินาที");
      });
      if (signal?.aborted) return;
      clipWav.current = wav;
      const res = await fetch(`/api/analyze-voice?prompt=${prompt.id}`, {
        method: "POST", headers: { "Content-Type": "audio/wav", Accept: VOICE_STREAM_TYPE }, body: wav, signal,
      });
      const data = await readVoiceAnalysis(res, () => {
        if (!signal?.aborted) setRetrying(true);
      });
      if (!signal?.aborted) {
        setRetryClip(false);
        setResult(data);
      }
    } catch (problem) {
      if (!signal?.aborted) {
        if (problem instanceof VoiceAnalysisError && problem.canRetryClip) {
          if (retryClip) {
            retryAllowedAt.current = Date.now() + RETRY_COOLDOWN_SECONDS * 1000;
            setRetrySeconds(RETRY_COOLDOWN_SECONDS);
          }
          setRetryClip(true);
        }
        setError(problem instanceof Error && !(problem instanceof TypeError)
          ? problem.message : "เชื่อมต่อระบบไม่ได้ ลองอีกครั้งค่ะ");
      }
    } finally {
      if (!signal?.aborted) {
        setRetrying(false);
        setBusy(false);
      }
    }
  }

  const locked = busy || recording || starting;
  const display = result ?? priorResult;
  const comparison = !prompt.roleplay && display && display.status !== "unclear" ? spokenWordMatch(prompt.text, display.heard) : null;
  const previous = !prompt.roleplay && priorResult && priorResult.status !== "unclear" ? spokenWordMatch(prompt.text, priorResult.heard) : null;

  function playExample(text: string) {
    preview.current?.pause();
    speak(text, { rate: listeningRate });
  }

  function selectExercise(next: number) {
    window.speechSynthesis?.cancel();
    resetClip();
    setHint(false);
    setIndex(next);
  }
  return (
    <div className={styles.voiceCoach}>
      <header className={styles.voiceBanner}>
        <div className={styles.voiceBannerCopy}>
          <h2 id="practice-speaking"><Sparkles aria-hidden="true"/> 3. ฝึกพูดกับ <em>AI</em></h2>
          <p>ฝึกสนทนาในร้านอาหาร เสริมความมั่นใจในการพูด!</p>
        </div>
        <div className={styles.voicePosition} id={exerciseCount}>
          <span>โจทย์ปัจจุบัน <small>· {restaurant ? `ร้าน ${restaurant.slice(1)}` : "ทุกร้าน"}</small></span>
          <div><span className={styles.voiceTrack} aria-hidden="true"><span style={{ width: `${(index + 1) / prompts.length * 100}%` }}/></span><b>{index + 1}/{prompts.length}</b></div>
        </div>
      </header>
      <div className={styles.voicePlan}>
        <div className={styles.voiceStageTitle}>
          <span className={styles.voiceStageIcon}><Target aria-hidden="true"/></span>
          <div>
            <div className={styles.voiceHeading}>
              <span className={styles.voiceStep} aria-hidden="true">1</span><h3>เลือกโจทย์</h3>
              <span className={styles.voiceMode} data-roleplay={Boolean(prompt.roleplay)}>{prompt.roleplay ? "ตอบเอง" : "พูดตาม"}</span>
            </div>
            <p className={styles.voiceNote}>เลือกสถานการณ์ที่อยากฝึก</p>
          </div>
        </div>
        {prompts.length > 1 && <div className={styles.voiceSelect}>
          <Store size={20} aria-hidden="true"/>
          <select ref={exerciseSelect} aria-label="เลือกโจทย์" aria-describedby={exerciseCount} value={index} disabled={locked} onChange={event => selectExercise(Number(event.target.value))}>
            {prompts.map((item, i) => <option key={item.id} value={i}>{!restaurant && `ร้าน ${item.restaurant.slice(1)} · `}{item.label} · {item.roleplay ? "ตอบเอง" : "พูดตาม"}</option>)}
          </select>
          <ChevronDown size={19} aria-hidden="true"/>
        </div>}
      </div>
      <div className={styles.voicePrompt}>
        <div className={styles.voiceStageTitle}>
          <span className={styles.voiceStageIcon}><Headphones aria-hidden="true"/></span>
          <div><div className={styles.voiceHeading}><span className={styles.voiceStep} aria-hidden="true">2</span><h3>ฟังและเตรียมตอบ</h3></div>
            <p className={styles.voiceNote}>{prompt.roleplay ? "ฟังเพื่อเข้าใจคำถาม แล้วตอบในบทเชฟด้วยคำของตัวเอง" : "ฟังลูกค้าก่อน แล้วพูดตามเฉพาะประโยคของเชฟ"}</p>
          </div>
        </div>
        <div className={styles.voiceBubble}>
          <div className={styles.voiceBubbleHeader}>
            <p className={styles.voiceLabel}><UserRound size={16} aria-hidden="true"/> ฟังอย่างเดียว · ลูกค้า{prompt.customer && <> <span lang="en">{prompt.customer.name}</span></>}</p>
            <label className={styles.voiceSpeed}>
              ความเร็วเสียง
              <select value={listeningRate} disabled={locked} onChange={event => setListeningRate(Number(event.target.value))}>
                {listeningSpeeds.map(({ label, rate }) => <option key={rate} value={rate}>{label}</option>)}
              </select>
            </label>
          </div>
          <div className={styles.voiceDialogue}>
            <div className={styles.voiceSpeech}>
              <button type="button" className={styles.voicePlay} aria-label="ฟังลูกค้า" disabled={locked} onClick={() => playExample(prompt.cue)}><Play size={18} aria-hidden="true"/></button>
              <div><p lang="en">{prompt.cue}</p><SoundWave/></div>
            </div>
            {prompt.customer && <span className={styles.voiceCustomer} style={dialoguePortraitStyle(prompt.customer.spriteColumn)} aria-hidden="true"/>}
          </div>
        </div>
        <div className={styles.voiceAnswer}>
          {prompt.roleplay && <>
            <p className={styles.voiceLabel}><Target size={16} aria-hidden="true"/> ตาคุณ · ตอบเป็นเชฟ</p>
            <p>{prompt.roleplay.task}</p>
            <button type="button" className={styles.voiceSecondary} disabled={locked} aria-expanded={hint} onClick={() => setHint(v => !v)}>
              <Lightbulb size={17} aria-hidden="true"/> {hint ? "ซ่อนตัวอย่าง" : "ดูตัวอย่างคำตอบ"}
            </button>
          </>}
          {(!prompt.roleplay || hint) && <div className={styles.voiceExample}>
            <p className={styles.voiceLabel}><Star size={16} aria-hidden="true"/> {prompt.roleplay ? "ตัวอย่างคำตอบ · ไม่ต้องพูดตาม" : "ตาคุณ · พูดตามประโยคเชฟ"}</p>
            <div className={styles.voiceDialogue}>
              <div><div className={styles.voiceSpeech}>
                <button type="button" className={styles.voicePlay} aria-label="ฟังคำตอบตัวอย่าง" disabled={locked} onClick={() => playExample(prompt.text)}><Play size={18} aria-hidden="true"/></button>
                <div><p lang="en">{prompt.text}</p><SoundWave/></div>
              </div><p className={styles.voiceTranslation}>{prompt.th}</p></div>
              <span className={styles.voiceChef} style={dialogueChefPortraitStyle()} aria-hidden="true"/>
            </div>
            <div className={styles.voiceFocus}><span><BookOpen size={17} aria-hidden="true"/> คำศัพท์ที่ใช้</span>{prompt.focus.map(word => <b key={word} lang="en">{word}</b>)}</div>
          </div>}
        </div>
        <p className={styles.voiceTip}><Lightbulb size={19} aria-hidden="true"/><b>ทริคการพูด</b> <span>พูดช้า ๆ ให้ชัด และใช้น้ำเสียงเป็นมิตร</span></p>
      </div>
      <div className={styles.voiceDesk}>
        <div className={styles.voiceStageTitle}>
          <span className={styles.voiceStageIcon}><Mic aria-hidden="true"/></span>
          <div><div className={styles.voiceHeading}><span className={styles.voiceStep} aria-hidden="true">3</span><h3>อัดเสียงและดูผล</h3></div>
            <p className={styles.voiceNote}>อัดแล้วฟังเสียงตัวเองได้ก่อนส่งให้ AI</p>
          </div>
          <span className={styles.voiceLimit}>{CLIP_SECONDS} วินาที/คลิป</span>
        </div>
        <div className={styles.voiceRecorder} data-live={recording}>
          <div className={styles.voiceMicArt} aria-hidden="true"><SoundWave/><div className={styles.voiceMic}>{recording ? <AudioLines/> : <Mic/>}</div><SoundWave/></div>
          <p className={styles.voiceRecorderStatus} role="status">{starting ? "กำลังเปิดไมค์…" : recording ? "กำลังอัดเสียง" : clip ? "ฟังคลิปของคุณ" : "พร้อมแล้ว ลองพูดเลย!"}</p>
          <div className={styles.voiceRecordingGoal} id={recordingGoal}>
            <p>{prompt.roleplay ? "ตอบเป็นภาษาอังกฤษด้วยคำของคุณ" : "ประโยคที่ต้องพูด"}</p>
            {prompt.roleplay ? <p>{prompt.roleplay.task}</p> : <p lang="en">{prompt.text}</p>}
          </div>
          <div className={styles.voiceActions}>
            {recording ? <button type="button" className={styles.voiceRecord} data-live onClick={() => { if (active.current?.state === "recording") active.current.stop(); }}>
              <Square size={18} aria-hidden="true"/> หยุดอัด
            </button> : <button type="button" className={styles.voiceRecord} aria-describedby={recordingGoal} disabled={locked} onClick={() => void start()}>
              {clip ? <RotateCcw size={18} aria-hidden="true"/> : <Mic size={18} aria-hidden="true"/>}
              {starting ? "กำลังเปิดไมค์…" : clip ? "อัดใหม่" : "เริ่มอัดเสียง"}
            </button>}
            {clip && <button type="button" className={styles.voiceSecondary} disabled={locked} onClick={() => resetClip()}>ลบคลิป</button>}
          </div>
          {clip && <audio ref={preview} src={clip.url} controls aria-label="ฟังคลิปที่อัด"/>}
        </div>
        {clip && <div className={styles.voiceSubmit}>
          {ready && <label className={styles.voiceConsent}><input type="checkbox" checked={consent} disabled={busy}
            onChange={event => setConsent(event.target.checked)}/>
            <span>ยินยอมส่งคลิปนี้ให้ Google Gemini เพื่อวิเคราะห์เสียง<small>เกมไม่บันทึกคลิปหรือใช้เป็นคะแนน โปรดอย่าพูดข้อมูลส่วนตัว</small></span>
          </label>}
          <button type="button" className={styles.primaryButton} disabled={!ready || !consent || busy || Boolean(result) || coolingDown}
            aria-describedby={coolingDown ? cooldownHint : undefined} onClick={() => void analyze()}>
            <Sparkles size={19} aria-hidden="true"/> {busy ? "กำลังวิเคราะห์เสียง…" : result ? "วิเคราะห์แล้ว · ดูผลด้านล่าง" : coolingDown ? `ลองใหม่ได้ใน ${retrySeconds} วินาที` : retryClip ? "ลองวิเคราะห์คลิปเดิม" : "วิเคราะห์เสียงด้วย AI"}
          </button>
          {busy && retrying && <p className={styles.voiceRetryNote} role="status">กำลังลองวิเคราะห์คลิปเดิมอีกครั้ง</p>}
          {coolingDown && <div className={styles.voiceCooldown}>
            <progress className={styles.voiceCooldownTrack} max={RETRY_COOLDOWN_SECONDS} value={retrySeconds}
              aria-label="เวลาที่เหลือก่อนวิเคราะห์คลิปเดิม" aria-valuetext={`เหลือ ${retrySeconds} วินาที`} />
            <p className={styles.voiceRetryNote} id={cooldownHint}>คลิปเดิมยังอยู่ ไม่ต้องอัดใหม่</p>
          </div>}
        </div>}
        {ready !== false && <div className={styles.voiceOutcome}>
          <p>หลังส่งให้ AI คุณจะเห็น</p>
          <ul><li><Target size={19} aria-hidden="true"/> {prompt.roleplay ? "ผลภารกิจพูด" : "คำที่พูดตรงกับตัวอย่าง"}</li><li><Captions size={19} aria-hidden="true"/> ข้อความที่ถอดได้</li><li><MessageCircle size={18} aria-hidden="true"/> คำแนะนำจาก AI</li></ul>
        </div>}
        {ready === false && <p className={styles.voiceNote}>AI ยังไม่พร้อมใช้งาน แต่อัดและฟังเสียงตัวเองได้ตามปกติ</p>}
        {busy && !retrying && <p className="sr-only" role="status">กำลังวิเคราะห์เสียง</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
      {display && <section className={styles.voiceResult} aria-label="ผลวิเคราะห์เสียง" aria-live="polite">
        <div className={styles.voiceScoreGrid}>
          <div className={styles.voiceScore}>
            <span>{prompt.roleplay ? (result ? "ผลภารกิจพูด" : "ผลภารกิจพูด · รอบก่อน") : result ? "คำตรงกับประโยคตัวอย่าง" : "คำตรงกับตัวอย่าง · รอบก่อน"}</span>
            {prompt.roleplay ? <b>{goalLabels[display.goal ?? "not_assessed"]}</b> : <strong>{comparison ? `${comparison.percent}%` : "—"}</strong>}
            {!prompt.roleplay && (comparison ? <>
              <progress value={comparison.matched} max={comparison.total} aria-label="จำนวนคำที่ตรงกับตัวอย่าง"/>
              <span>ตรง {comparison.matched} จาก {comparison.total} คำ</span>
              {result && previous && <small>รอบก่อน {previous.percent}%</small>}
            </> : <span>เสียงไม่ชัดพอที่จะเทียบคำ</span>)}
          </div>
          <div>
            <h3>{resultLabels[display.status]}</h3>
            <p>{display.summary}</p>
            {display.heard && <p className={styles.voiceHeard}>คำที่ AI ได้ยิน: <strong lang="en">{display.heard}</strong></p>}
            {comparison && <><p className={styles.voiceNote}>เครื่องหมายถูกคือคำที่ตรง · รูปลำโพงคือคำที่ควรลองฟังและพูดซ้ำ</p>
            <ul className={styles.voiceWords} aria-label="เทียบทีละคำ">
              {comparison.tokens.map((token, i) => <li key={i}>
                <button type="button" data-match={token.match} disabled={locked} lang="en"
                  aria-label={`${token.label} (${token.match ? "ได้ยินตรง" : "ไม่พบคำตรงกัน"}; กดฟังตัวอย่าง)`}
                  onClick={() => playExample(token.label)}>
                  {token.match ? <Check size={14} aria-hidden="true"/> : <Volume2 size={14} aria-hidden="true"/>} {token.label}
                </button>
              </li>)}
            </ul></>}
            {display.tips.length > 0 && <ul>{display.tips.map((tip, i) => <li key={i}><strong lang="en">{tip.word}</strong> — {tip.tip}</li>)}</ul>}
            {result && <div className={styles.voiceActions}>
              <button type="button" className={styles.voiceSecondary} disabled={locked} onClick={() => void start()}>
                <RotateCcw size={16} aria-hidden="true"/> ลองพูดอีกครั้ง
              </button>
              {index + 1 < prompts.length && <button type="button" className={styles.primaryButton} disabled={locked} onClick={() => { selectExercise(index + 1); exerciseSelect.current?.focus(); }}>โจทย์ถัดไป</button>}
            </div>}
          </div>
        </div>
        <small>{prompt.roleplay ? "AI ให้คำแนะนำตามความหมายที่สื่อ ไม่ต้องพูดตรงกับคำตอบตัวอย่าง และไม่ใช่คะแนนสอบ" : "เปอร์เซ็นต์คำนวณจากคำในตัวอย่างที่ AI ถอดได้ตรงตามลำดับ ไม่ใช่คะแนนการออกเสียง สำเนียง หรือคะแนนสอบ"}</small>
      </section>}
    </div>
  );
}

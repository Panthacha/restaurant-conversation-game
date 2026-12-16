"use client";

import { useState, useSyncExternalStore } from "react";
import AppShell from "@/components/AppShell";
import QuizRunner from "@/components/QuizRunner";
import RestaurantLessonDashboard from "@/components/RestaurantLessonDashboard";
import type { RestaurantLesson } from "@/data/restaurant-lessons";
import type { SakuraForm as LessonForm } from "@/data/sakura-lesson";
import { useAuth } from "@/lib/auth";
import { useGameStore } from "@/lib/store";
import { useHydrated } from "@/lib/useHydrated";

const labels = { pre: "ก่อนเรียน", post: "หลังเรียน" };
const scoreEvent = "restaurant-lesson-score-change";

function subscribeScores(update: () => void) {
  window.addEventListener(scoreEvent, update);
  return () => window.removeEventListener(scoreEvent, update);
}

function readScore(key: string): number | null {
  try {
    const saved = window.sessionStorage.getItem(key);
    return saved === null ? null : Number(saved);
  } catch {
    return null;
  }
}

const noScore = () => null;

export default function RestaurantLessonPage({ lesson }: { lesson: RestaurantLesson }) {
  const { user, ready, isTester } = useAuth();
  const scope = ready ? user?.id ?? "guest" : "pending";
  const mounted = useHydrated();
  const unlocked = useGameStore(state => state.progress[lesson.id]?.unlocked ?? false);
  return <Lesson key={`${lesson.id}:${scope}`} scope={scope} lesson={lesson} canPlay={mounted && ready ? unlocked || isTester : null} />;
}

function Lesson({ scope, lesson, canPlay }: { scope: string; lesson: RestaurantLesson; canPlay: boolean | null }) {
  const [active, setActive] = useState<LessonForm | null>(null);
  const [localScores, setLocalScores] = useState<Partial<Record<LessonForm, number>>>({});
  const scoreKey = (form: LessonForm) => lesson.id === "r1"
    ? `sakura-lesson-v1:${scope}:${form}`
    : `restaurant-lesson-v1:${lesson.id}:${scope}:${form}`;
  const preScore = useSyncExternalStore(subscribeScores, () => readScore(scoreKey("pre")), noScore);
  const postScore = useSyncExternalStore(subscribeScores, () => readScore(scoreKey("post")), noScore);
  const scores = { pre: localScores.pre ?? preScore, post: localScores.post ?? postScore };

  if (active) {
    return (
      <AppShell title={lesson.name.toUpperCase()} th={`แบบฝึก${labels[active]} · ด่าน ${lesson.number}`} back="/learn" backLabel="บทเรียน">
        <button type="button" onClick={() => setActive(null)} className="mb-5 rounded-xl bg-white px-4 py-2 font-mitr text-rose-800">
          กลับไปดูบทเรียนด่าน {lesson.number}
        </button>
        <QuizRunner key={active} mode="practice" seed={`${lesson.id}-lesson-${active}`} questions={lesson.questions[active]} onFinish={answers => {
          const score = answers.filter(answer => answer.correct).length;
          setLocalScores(previous => ({ ...previous, [active]: score }));
          try {
            window.sessionStorage.setItem(scoreKey(active), String(score));
            window.dispatchEvent(new Event(scoreEvent));
          } catch {
            // Keep feedback visible on this page when browser storage is unavailable.
          }
          setActive(null);
        }} />
      </AppShell>
    );
  }

  return <RestaurantLessonDashboard lesson={lesson} canPlay={canPlay} scores={scores}
    busy={scope === "pending"} onStart={setActive}/>;
}

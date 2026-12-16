"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import styles from "./wardrobe.module.css";

export default function PetRestPose({ children, petId, name, resting }: {
  children: ReactNode;
  petId: string;
  name: string;
  resting: boolean;
}) {
  const [sleepReady, setSleepReady] = useState(false);
  const sleeping = resting && sleepReady;
  const [hasRested, setHasRested] = useState(sleeping);
  if (sleeping && !hasRested) setHasRested(true);
  const src = `/assets/virtual-pet/care/poses/${petId}`;

  return <div className={styles.poseStage} data-pet-pose={sleeping ? "sleep" : hasRested ? "rise" : "idle"}>
    <div className={styles.standingPose} aria-hidden={sleeping || undefined}>{children}</div>
    <div className={styles.crouchPose} aria-hidden="true">
      <Image src={`${src}-crouch.webp`} alt="" fill loading="eager" unoptimized/>
    </div>
    <div className={styles.sleepPose} aria-hidden={!sleeping || undefined}>
      <div className={styles.sleepBreath}>
        <Image src={`${src}-sleep.webp`} alt={`${name} นอนหลับอยู่`} fill loading="eager" unoptimized onLoad={() => setSleepReady(true)}/>
      </div>
    </div>
  </div>;
}

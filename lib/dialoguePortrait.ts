import type { CSSProperties } from "react";

export type PortraitExpression = "happy" | "neutral" | "upset";

// The restaurant scene and the speaking coach use the same character sheet.
export function dialoguePortraitStyle(column: number, expression: PortraitExpression = "neutral"): CSSProperties {
  const row = expression === "happy" ? 0 : expression === "neutral" ? 1 : 2;
  return {
    backgroundImage: "url('/assets/food/sushi/4.webp')",
    backgroundSize: "400% 300%",
    backgroundPosition: `${column * 33.333}% ${row * 50}%`,
    backgroundRepeat: "no-repeat",
  };
}

export function dialogueChefPortraitStyle(expression: PortraitExpression = "neutral"): CSSProperties {
  return { ...dialoguePortraitStyle(0, expression), transform: "scaleX(-1)" };
}

export type CareTool = "feed" | "play" | "groom";
export type Point = { x: number; y: number };

// Coordinates on the centered square body canvases; outfits use the same canvas.
const mouths: Record<string, readonly Point[]> = {
  "peach-star-pig": [{ x: .51, y: .484 }, { x: .5, y: .396 }, { x: .49, y: .382 }, { x: .5, y: .382 }, { x: .5, y: .383 }],
  "skyflare-dragon": [{ x: .51, y: .438 }, { x: .5, y: .39 }, { x: .495, y: .373 }, { x: .5, y: .373 }, { x: .5, y: .373 }],
  "moonwhisker-cat": [{ x: .52, y: .476 }, { x: .51, y: .425 }, { x: .495, y: .406 }, { x: .5, y: .406 }, { x: .5, y: .401 }],
};

export function petMouth(petId: string, level: number): Point {
  return mouths[petId]?.[level - 1] ?? { x: .5, y: .42 };
}

export function careHit(tool: CareTool, point: Point, mouth: Point, canvasSize: number) {
  if (tool === "feed") return Math.hypot(point.x - mouth.x, point.y - mouth.y) <= Math.max(.043, 10 / canvasSize);
  if (tool === "groom") return Math.abs(point.x - .5) <= .115 && point.y >= mouth.y + .09 && point.y <= .77;
  if (point.y < mouth.y - .2 || point.y > .91) return false;
  return Math.abs(point.x - .5) <= (point.y > .78 ? .145 : .235);
}

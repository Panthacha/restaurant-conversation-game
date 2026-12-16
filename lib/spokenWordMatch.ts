import { words } from "./speech";

export function spokenWordMatch(target: string, heard: string) {
  const reference = words(target);
  const transcript = words(heard);
  if (!transcript.length || !reference.length) return null;
  // Match in order: repeated words cannot count twice unless they were heard twice.
  const shared = Array.from({ length: reference.length + 1 }, () => new Uint16Array(transcript.length + 1));
  for (let i = reference.length - 1; i >= 0; i--) {
    for (let j = transcript.length - 1; j >= 0; j--) {
      shared[i][j] = reference[i] === transcript[j]
        ? 1 + shared[i + 1][j + 1]
        : Math.max(shared[i + 1][j], shared[i][j + 1]);
    }
  }
  const matched = new Set<number>();
  for (let i = 0, j = 0; i < reference.length && j < transcript.length;) {
    if (reference[i] === transcript[j]) {
      matched.add(i++);
      j++;
    } else if (shared[i + 1][j] > shared[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  let offset = 0;
  const tokens = target.trim().split(/\s+/).map(label => {
    const count = words(label).length;
    const match = Array.from({ length: count }, (_, i) => matched.has(offset + i)).every(Boolean);
    offset += count;
    return { label, match };
  });
  return { percent: Math.round(matched.size * 100 / reference.length), matched: matched.size, total: reference.length, tokens };
}

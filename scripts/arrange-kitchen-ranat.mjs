// Input: Paul_012's "Thai classical music scale", decoded to mono 44.1 kHz f32le.
// Output: mono 44.1 kHz f32le. The rendered arrangement is CC BY-SA 3.0.
import { readFileSync } from "node:fs";

const source = readFileSync(process.argv[2]);
const rate = 44100;
const beat = 60 / 106;
const phrases = [
  [0,2,3,4,3,null,2,0], [2,3,4,6,4,3,2,null],
  [3,4,6,4,3,2,3,4], [2,3,2,0,null,0,2,null],
  [0,2,3,4,6,4,3,null], [6,4,3,2,3,4,6,null],
  [4,3,2,3,4,2,0,2], [3,2,0,2,0,null,null,null],
];
const onsets = [.164, 1.07, 2.013, 2.908, 3.849, 4.761, 5.647, 6.575];
const samples = onsets.map(onset => {
  const start = Math.round(onset * rate);
  const length = Math.round(.37 * rate);
  const note = Float32Array.from({ length }, (_, i) => source.readFloatLE((start + i) * 4));
  const peak = note.reduce((max, value) => Math.max(max, Math.abs(value)), .01);
  return note.map((value, i) => value / peak * Math.min(1, i / 100, (length - i) / (rate * .12)));
});
const mix = new Float32Array(Math.round(phrases.length * 4 * beat * rate));

function mallet(at, pitch, strength, speed = 1) {
  const start = Math.round(at * rate);
  const sample = samples[pitch];
  const length = Math.ceil(sample.length / speed);
  for (let i = 0; i < length && start + i < mix.length; i++) {
    const a = Math.floor(i * speed), f = i * speed - a;
    mix[start + i] += (sample[a] * (1 - f) + (sample[a + 1] ?? 0) * f) * strength;
  }
}

function percussion(at, bright) {
  const start = Math.round(at * rate);
  for (let i = 0; i < rate * .14 && start + i < mix.length; i++) {
    const t = i / rate;
    const ring = bright
      ? (Math.sin(2 * Math.PI * 2437 * t) + .37 * Math.sin(2 * Math.PI * 3470 * t)) * Math.exp(-52 * t) * .019
      : (Math.sin(2 * Math.PI * 104 * t) + .23 * Math.sin(2 * Math.PI * 179 * t)) * Math.exp(-29 * t) * .055;
    mix[start + i] += ring * Math.min(1, i / 90);
  }
}

phrases.forEach((phrase, bar) => {
  const start = (bar * 4) * beat;
  phrase.forEach((pitch, i) => { if (pitch !== null) mallet(start + .025 + i * beat / 2, pitch, i % 2 ? .2 : .27); });
  mallet(start + .025, bar % 4 === 2 ? 3 : 0, .13, .5);
  percussion(start + .008, false);
  percussion(start + 1.5 * beat, true);
  percussion(start + 2 * beat, false);
  percussion(start + 3.5 * beat, true);
});
const output = Buffer.alloc(mix.length * 4);
mix.forEach((value, i) => {
  const edge = Math.min(1, i / 240, (mix.length - 1 - i) / 900);
  output.writeFloatLE(value * edge, i * 4);
});
process.stdout.write(output);

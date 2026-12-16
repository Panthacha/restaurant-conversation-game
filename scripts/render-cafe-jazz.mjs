// Original instrumental café loops. Run from the project root with Node and ffmpeg.
import { mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

const folder = "public/assets/audio/jazz";
mkdirSync(folder, { recursive: true });
const sampleRate = 32000;
const tau = 2 * Math.PI;
const changes = [
  [36, 55, 59, 64, 69], [33, 55, 59, 60, 64], [38, 53, 57, 60, 64], [31, 53, 57, 59, 64],
  [40, 55, 59, 62, 66], [33, 55, 58, 61, 64], [38, 53, 57, 60, 64], [31, 53, 57, 59, 64],
  [36, 55, 59, 64, 67], [36, 55, 58, 64, 69], [41, 57, 60, 64, 67], [41, 56, 60, 63, 67],
  [40, 55, 59, 62, 66], [33, 55, 59, 60, 64], [38, 53, 57, 60, 64], [31, 53, 57, 59, 64],
];
const melodies = [
  [[64,67,69],[71,69,64],[65,69,72],[71,69,65],[67,71,74],[73,70,67],[65,64,60],[59,62,65],[64,67,71],[70,67,64],[65,69,72],[75,72,68],[67,66,62],[64,60,57],[60,62,65],[62,59,67]],
  [[67,64,71],[69,72,71],[69,65,64],[62,65,69],[71,67,66],[64,67,73],[72,69,65],[64,62,59],[67,71,76],[74,70,67],[69,72,76],[75,72,68],[67,71,66],[64,67,69],[72,69,65],[62,65,59]],
];

function render(file, bpm, transpose, variant) {
  const beat = 60 / bpm;
  const mix = new Float32Array(Math.round(changes.length * 4 * beat * sampleRate));
  let seed = 0x500e + variant;
  function note(at, midi, volume, length, voice) {
    const offset = Math.round(at * sampleRate);
    const hz = 440 * 2 ** ((midi + transpose - 69) / 12);
    for (let i = 0; i < length * sampleRate; i++) {
      const t = i / sampleRate;
      const x = tau * hz * t;
      const envelope = Math.min(1, t / .009, (length - t) / .085) * Math.exp(-t * (voice === "bass" ? 3.4 : 2.3));
      const tone = voice === "bass" ? Math.sin(x) + .25 * Math.sin(2 * x) :
        Math.sin(x + .34 * Math.exp(-5*t) * Math.sin(2*x)) + .15 * Math.sin(2*x + .07);
      mix[(offset + i) % mix.length] += tone * envelope * volume;
    }
  }
  function brush(at, amount) {
    let last = 0;
    const offset = Math.round(at * sampleRate);
    for (let i = 0; i < .095 * sampleRate; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      mix[(offset + i) % mix.length] += (noise - last) * amount * Math.min(1, i / 120) * Math.exp(-i / 640);
      last = noise;
    }
  }
  changes.forEach(([root, ...chord], bar) => {
    const at = bar * 4 * beat;
    const next = changes[(bar + 1) % changes.length][0];
    [root, root + 7, root + 12, next + (next >= root ? -1 : 1)].forEach((pitch, i) => note(at + i * beat, pitch, .12, .76 * beat, "bass"));
    for (const hit of variant ? [0, 2.66] : [0, 1.66, 3.66]) {
      chord.forEach((pitch, i) => note(at + hit * beat + i * .009, pitch, hit === 0 ? .026 : .018, 1.2 * beat, "keys"));
    }
    melodies[variant][bar].forEach((pitch, i) => {
      if ((bar + variant) % 4 !== 3 || i !== 1) note(at + (variant ? [0.66, 2, 3][i] : [0, 1.66, 3][i]) * beat, pitch, .052 - i*.005, .89 * beat, "keys");
    });
    [0, 1, 1.66, 2, 3, 3.66].forEach((hit, i) => brush(at + hit * beat, i === 1 || i === 4 ? .025 : .012));
  });
  const pcm = Buffer.alloc(mix.length * 4);
  mix.forEach((value, i) => pcm.writeFloatLE(value, i * 4));
  const result = spawnSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-y", "-f", "f32le", "-ar", String(sampleRate), "-ac", "1", "-i", "pipe:0", "-c:a", "libmp3lame", "-b:a", "80k", `${folder}/${file}.mp3`], { input: pcm, stdio: ["pipe", "inherit", "inherit"] });
  if (result.error || result.status !== 0) throw result.error ?? new Error(`ffmpeg exited with ${result.status}`);
}

render("morning-table", 85, 0, 0);
render("after-hours", 78, -2, 1);

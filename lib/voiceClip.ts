import { CLIP_SECONDS, SAMPLE_RATE } from "./speakingPractice";

// Normalize browser-specific recordings to a short mono WAV for the analysis API.
export async function toVoiceWav(clip: Blob): Promise<Blob> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await clip.arrayBuffer());
    const count = Math.min(SAMPLE_RATE * CLIP_SECONDS, Math.floor(decoded.duration * SAMPLE_RATE));
    if (count < SAMPLE_RATE / 2) throw new Error("อัดเสียงอย่างน้อยครึ่งวินาที แล้วลองอีกครั้ง");
    const offline = new OfflineAudioContext(1, count, SAMPLE_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const samples = (await offline.startRendering()).getChannelData(0);
    const data = new DataView(new ArrayBuffer(44 + samples.length * 2));
    data.setUint32(0, 0x52494646);
    data.setUint32(4, data.byteLength - 8, true);
    data.setUint32(8, 0x57415645);
    data.setUint32(12, 0x666d7420);
    data.setUint32(16, 16, true);
    data.setUint16(20, 1, true);
    data.setUint16(22, 1, true);
    data.setUint32(24, SAMPLE_RATE, true);
    data.setUint32(28, SAMPLE_RATE * 2, true);
    data.setUint16(32, 2, true);
    data.setUint16(34, 16, true);
    data.setUint32(36, 0x64617461);
    data.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
      const sample = Math.max(-1, Math.min(1, samples[i]));
      data.setInt16(44 + i * 2, sample * (sample < 0 ? 32768 : 32767), true);
    }
    return new Blob([data.buffer], { type: "audio/wav" });
  } finally {
    await context.close();
  }
}

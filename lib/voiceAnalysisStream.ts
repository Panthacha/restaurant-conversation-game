import type { VoiceFeedback } from "./speakingPractice";

export const VOICE_STREAM_TYPE = "application/x-ndjson";
export const VOICE_PROVIDER_BUSY = "provider_unavailable";
export type VoiceAnalysisEvent =
  | { type: "retrying" }
  | { type: "result"; feedback: VoiceFeedback }
  | { type: "error"; message: string; code?: typeof VOICE_PROVIDER_BUSY };

const fallback = "วิเคราะห์เสียงไม่สำเร็จ ลองใช้คลิปเดิมอีกครั้ง";

export class VoiceAnalysisError extends Error {
  readonly canRetryClip: boolean;

  constructor(message: string, code?: string) {
    super(message);
    this.name = "VoiceAnalysisError";
    this.canRetryClip = code === VOICE_PROVIDER_BUSY;
  }
}

export async function readVoiceAnalysis(response: Response, onRetry: () => void): Promise<VoiceFeedback> {
  if (!response.ok || !response.headers.get("content-type")?.includes(VOICE_STREAM_TYPE)) {
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) throw new VoiceAnalysisError(payload?.error || fallback, payload?.code);
    return payload;
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error(fallback);
  const decoder = new TextDecoder();
  let pending = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      pending += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      if (done && pending.trim()) lines.push(pending);
      for (const line of lines) {
        if (!line.trim()) continue;
        const event: VoiceAnalysisEvent = JSON.parse(line);
        if (event.type === "retrying") onRetry();
        if (event.type === "result") return event.feedback;
        if (event.type === "error") throw new VoiceAnalysisError(event.message || fallback, event.code);
      }
      if (done) throw new Error(fallback);
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

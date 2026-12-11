// Pure helpers (no DOM). Used by chunks.ts in the browser and by _spec/test-wav.mjs.
export const SAMPLE_RATE = 16000;
export const CHUNK_SEC = 120;
export const OVERLAP_SEC = 2;
export const STEP_SEC = CHUNK_SEC - OVERLAP_SEC; // 118
export const MAX_MINUTES = 45;
export const TOO_LONG_MESSAGE = "Calls longer than 45 minutes aren't supported yet. Trim the recording and try again.";

/** Sample ranges [start, end) for each chunk: 120 s long, starting every 118 s (2 s overlap). */
export function chunkRanges(totalSamples: number, rate = SAMPLE_RATE): [number, number][] {
  const len = CHUNK_SEC * rate;
  const step = STEP_SEC * rate;
  const out: [number, number][] = [];
  for (let start = 0; ; start += step) {
    out.push([start, Math.min(start + len, totalSamples)]);
    if (start + len >= totalSamples) break;
  }
  return out;
}

/** 16-bit PCM mono WAV. */
export function encodeWav(samples: Float32Array, rate = SAMPLE_RATE): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const v = new DataView(bytes.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return bytes;
}

export function downmix(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const out = new Float32Array(channels[0].length);
  for (const ch of channels) for (let i = 0; i < out.length; i++) out[i] += ch[i] / channels.length;
  return out;
}

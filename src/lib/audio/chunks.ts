"use client";
// Browser only: decode any audio file to 16 kHz mono and cut it into WAV chunks.
import { MAX_MINUTES, SAMPLE_RATE, TOO_LONG_MESSAGE, chunkRanges, downmix, encodeWav } from "./wav";

export type SpeechChunks = { chunks: Blob[]; durationSec: number };

export async function toSpeechChunks(blob: Blob): Promise<SpeechChunks> {
  const ctx = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  let buffer: AudioBuffer | null;
  try {
    buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
  } catch {
    throw new Error("This browser could not read that audio file. Try an m4a, mp3 or wav file.");
  }
  const durationSec = buffer.duration;
  if (durationSec > MAX_MINUTES * 60) throw new Error(TOO_LONG_MESSAGE);
  let mono: Float32Array | null = downmix(Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer!.getChannelData(i)));
  const chunks = chunkRanges(mono.length).map(([a, b]) => new Blob([encodeWav(mono!.subarray(a, b))], { type: "audio/wav" }));
  // release the big buffers
  mono = null;
  buffer = null;
  return { chunks, durationSec };
}

/** Decode a short recording and re-encode it as one 16 kHz mono WAV. Keep it under about two minutes to stay inside 4 MB. */
export async function toWav(blob: Blob): Promise<Blob> {
  const buffer = await new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(await blob.arrayBuffer());
  const mono = downmix(Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)));
  return new Blob([encodeWav(mono)], { type: "audio/wav" });
}

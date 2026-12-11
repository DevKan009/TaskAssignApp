import { SAMPLE_RATE, chunkRanges, encodeWav } from "../src/lib/audio/wav.ts";

const minutes = 10;
const total = minutes * 60 * SAMPLE_RATE;
const sine = new Float32Array(total);
for (let i = 0; i < total; i++) sine[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / SAMPLE_RATE);

const ranges = chunkRanges(total);
console.log(`${minutes} min @ ${SAMPLE_RATE} Hz: ${total} samples -> ${ranges.length} chunks`);
let max = 0;
ranges.forEach(([a, b], i) => {
  const wav = encodeWav(sine.subarray(a, b));
  max = Math.max(max, wav.length);
  console.log(`chunk ${i + 1}: ${(a / SAMPLE_RATE).toFixed(0)}s-${(b / SAMPLE_RATE).toFixed(0)}s  ${wav.length} bytes`);
});
const first = encodeWav(sine.subarray(0, 120 * SAMPLE_RATE));
const dv = new DataView(first.buffer);
const tag = (o) => String.fromCharCode(...first.slice(o, o + 4));
console.log("header", tag(0), tag(8), tag(12), "fmt=", dv.getUint16(20, true), "ch=", dv.getUint16(22, true), "rate=", dv.getUint32(24, true), "bits=", dv.getUint16(34, true), tag(36), "dataLen=", dv.getUint32(40, true));
console.log("largest chunk", max, "bytes; under 4 MB cap:", max < 4 * 1024 * 1024);
const overlap = ranges.slice(1).every(([a], i) => ranges[i][1] - a === 2 * SAMPLE_RATE || i === ranges.length - 2);
console.log("2 s overlap between consecutive chunks:", overlap);
console.log("last chunk ends at total:", ranges.at(-1)[1] === total);

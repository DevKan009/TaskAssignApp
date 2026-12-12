import { resolveModels } from "../src/lib/ai/models.ts";
const m = (id, label) => ({ id, label, actions: ["generateContent"] });
const cat = [
  m("gemini-3.8-flash-image", "Gemini 3.8 Flash Image"),
  m("gemini-3.8-flash-tts", "Gemini 3.8 Flash TTS"),
  m("gemini-3.8-flash-lite", "Gemini 3.8 Flash Lite"),
  m("gemini-3.8-flash-001", "Gemini 3.8 Flash 001"),
  m("gemini-3.8-flash", "Gemini 3.8 Flash"),
  m("gemma-4-31b-it", "Gemma 4 31B"),
  m("gemini-flash-latest", "Gemini Flash Latest"),
  m("gemini-transcribe-1-preview", "Gemini Transcribe 1 Preview"),
];
const ids = (e, c = cat) => resolveModels([e], c).map((x) => x.id).join(",");
let bad = 0;
const eq = (label, got, want) => {
  if (got !== want) {
    bad++;
    console.log("FAIL", label, "got", got, "want", want);
  }
};
eq("flash", ids("Gemini 3.8 Flash"), "gemini-3.8-flash");
eq("flash, plain missing -> not image/tts/lite", ids("Gemini 3.8 Flash", cat.filter((x) => x.id !== "gemini-3.8-flash" && x.label !== "Gemini 3.8 Flash")), "gemini-3.8-flash-001");
eq("lite explicit", ids("Gemini 3.8 Flash Lite"), "gemini-3.8-flash-lite");
eq("gemma", ids("Gemma 4 31B"), "gemma-4-31b-it");
eq("latest", ids("gemini-flash-latest"), "gemini-flash-latest");
eq("no word boundary", ids("Gemini 3"), "");
eq("transcribe prefix", ids("Gemini Transcribe 1"), "gemini-transcribe-1-preview");
eq("empty catalog gemma", ids("Gemma 4 31B", []), "gemma-4-31b-it");
console.log(bad ? `${bad} model checks failed` : "model checks ok");

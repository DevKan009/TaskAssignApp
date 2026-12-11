// Browser-side: read a WhatsApp export (.txt or .zip).
import JSZip from "jszip";

export type ChatFile = { text: string; voiceFiles: Map<string, () => Promise<Blob>> };

export async function readChatFile(file: File): Promise<ChatFile> {
  if (!/\.zip$/i.test(file.name)) return { text: await file.text(), voiceFiles: new Map() };
  const zip = await JSZip.loadAsync(file);
  const entries = Object.values(zip.files).filter((f) => !f.dir && !f.name.startsWith("__MACOSX"));
  const txt = entries.find((f) => /\.txt$/i.test(f.name));
  if (!txt) throw new Error("No chat .txt file found in that zip. Export the chat again and upload the .zip.");
  const voiceFiles = new Map<string, () => Promise<Blob>>();
  for (const f of entries) {
    if (/\.(opus|m4a|ogg|mp3|aac)$/i.test(f.name)) voiceFiles.set(f.name.split("/").pop()!, () => f.async("blob"));
  }
  return { text: await txt.async("string"), voiceFiles };
}

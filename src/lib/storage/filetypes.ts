// What clients may upload, checked by the file's real bytes, not just its name.
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_FILES_PER_UPLOAD = 10;

type Kind = { mime: string; exts: string[]; inline: boolean; label: string };

const KINDS: Record<string, Kind> = {
  png: { mime: "image/png", exts: ["png"], inline: true, label: "Image" },
  jpg: { mime: "image/jpeg", exts: ["jpg", "jpeg"], inline: true, label: "Image" },
  gif: { mime: "image/gif", exts: ["gif"], inline: true, label: "Image" },
  webp: { mime: "image/webp", exts: ["webp"], inline: true, label: "Image" },
  pdf: { mime: "application/pdf", exts: ["pdf", "ai"], inline: false, label: "PDF" },
  zip: { mime: "application/zip", exts: ["zip", "docx", "xlsx", "pptx"], inline: false, label: "Document" },
  mp4: { mime: "video/mp4", exts: ["mp4", "m4v", "mov"], inline: false, label: "Video" },
  psd: { mime: "image/vnd.adobe.photoshop", exts: ["psd"], inline: false, label: "Photoshop" },
  eps: { mime: "application/postscript", exts: ["eps"], inline: false, label: "EPS" },
  txt: { mime: "text/plain", exts: ["txt"], inline: false, label: "Text" },
};

export const ACCEPT_ATTR = Object.values(KINDS).flatMap((k) => k.exts.map((e) => `.${e}`)).join(",");
export const ALLOWED_LABEL = "Images (JPG, PNG, WebP, GIF), PDF, AI, PSD, EPS, Word/Excel/PowerPoint, ZIP, MP4/MOV, TXT";

const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x);

/** Detects the real file type from its first bytes. Returns null for anything not on the list. */
export function sniff(bytes: Uint8Array, filename: string): Kind | null {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  let kind: Kind | null = null;
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47])) kind = KINDS.png;
  else if (starts(bytes, [0xff, 0xd8, 0xff])) kind = KINDS.jpg;
  else if (starts(bytes, [0x47, 0x49, 0x46, 0x38])) kind = KINDS.gif;
  else if (starts(bytes, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, [0x57, 0x45, 0x42, 0x50], 8)) kind = KINDS.webp;
  else if (starts(bytes, [0x25, 0x50, 0x44, 0x46])) kind = KINDS.pdf; // %PDF (also modern .ai files)
  else if (starts(bytes, [0x50, 0x4b, 0x03, 0x04])) kind = KINDS.zip;
  else if (starts(bytes, [0x66, 0x74, 0x79, 0x70], 4)) kind = KINDS.mp4; // ....ftyp (mp4/mov)
  else if (starts(bytes, [0x38, 0x42, 0x50, 0x53])) kind = KINDS.psd;
  else if (starts(bytes, [0x25, 0x21, 0x50, 0x53]) || starts(bytes, [0xc5, 0xd0, 0xd3, 0xc6])) kind = KINDS.eps;
  else if (ext === "txt" && looksLikeText(bytes)) kind = KINDS.txt;
  if (!kind || !kind.exts.includes(ext)) return null; // extension must agree with the content
  return kind;
}

function looksLikeText(b: Uint8Array) {
  const n = Math.min(b.length, 4096);
  for (let i = 0; i < n; i++) if (b[i] === 0) return false;
  return true;
}

/** Only these are ever shown inside the page; everything else downloads. */
export const isInlineImage = (mime: string) => ["image/png", "image/jpeg", "image/gif", "image/webp"].includes(mime);

export function safeFilename(name: string) {
  const base = name.normalize("NFKD").replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "-").replace(/^[.-]+/, "");
  return (base || "file").slice(-100);
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

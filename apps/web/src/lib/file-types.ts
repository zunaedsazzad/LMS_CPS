import { FILE_TYPES, type FileType } from "@/lib/types";

/**
 * The extension registry.
 *
 * Eight broad categories, because the UI needs a small closed set for filtering
 * and icons. `others` is deliberately empty — it is the fallback, not a set.
 */
const EXTENSIONS: Record<Exclude<FileType, "others">, readonly string[]> = {
  video: ["mp4", "mov", "avi", "webm", "mkv", "ogv", "flv", "3gp", "m4v"],
  audio: ["mp3", "wav", "ogg", "flac", "m4a"],
  photo: ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "avif"],
  document: ["pdf", "docx", "txt", "md"],
  presentation: ["pptx"],
  spreadsheet: ["xlsx", "csv", "tsv"],
  compressed: ["zip", "rar", "7z"],
};

const MIME_SUBSTRINGS: [string, FileType][] = [
  ["presentationml.presentation", "presentation"],
  ["spreadsheetml.sheet", "spreadsheet"],
  ["wordprocessingml.document", "document"],
];

/**
 * MIME first, extension second, `others` last.
 *
 * MIME leads because it is what the browser actually asserts. Extension backs
 * it up because real-world uploads arrive as `application/octet-stream`
 * constantly, and that tells you nothing.
 */
export function detectFileType({
  mimeType,
  fileName,
}: {
  mimeType?: string | null;
  fileName?: string | null;
}): FileType {
  const mime = (mimeType ?? "").toLowerCase();

  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("image/")) return "photo";
  if (mime === "application/pdf" || mime.startsWith("text/")) {
    return mime === "text/csv" || mime === "text/tab-separated-values" ? "spreadsheet" : "document";
  }
  if (mime === "application/zip" || mime === "application/x-7z-compressed") return "compressed";

  for (const [needle, type] of MIME_SUBSTRINGS) {
    if (mime.includes(needle)) return type;
  }

  const extension = fileExtension(fileName ?? "");
  if (extension) {
    for (const type of FILE_TYPES) {
      if (type === "others") continue;
      if (EXTENSIONS[type].includes(extension)) return type;
    }
  }

  return "others";
}

export function fileExtension(nameOrUrl: string): string {
  const withoutQuery = nameOrUrl.split(/[?#]/)[0] ?? "";
  const lastDot = withoutQuery.lastIndexOf(".");
  if (lastDot === -1 || lastDot === withoutQuery.length - 1) return "";
  return withoutQuery.slice(lastDot + 1).toLowerCase();
}

/**
 * `PDF`, `XLSX`, `MP3` — the label a list column shows.
 *
 * Empty for a streamed video: its URL ends in a playlist manifest, so that
 * extension names the *delivery* format rather than anything anyone uploaded.
 * Reporting a video as "M3U8" would be precise and wrong.
 */
export function fileExtensionLabel(url: string | null | undefined): string {
  if (!url) return "";
  const extension = fileExtension(url);
  return extension === "m3u8" ? "" : extension.toUpperCase();
}

/** Duration means something for video and audio. On a PDF it is noise. */
export function supportsDuration(type: FileType | null): boolean {
  return type === "video" || type === "audio";
}

export const FILE_TYPE_LABEL: Record<FileType, string> = {
  video: "Video",
  audio: "Audio",
  photo: "Image",
  document: "Document",
  presentation: "Presentation",
  spreadsheet: "Spreadsheet",
  compressed: "Archive",
  others: "Other",
};

/**
 * What the library's own upload input accepts.
 *
 * Narrower accept lists exist per surface and are deliberately separate
 * constants rather than one shared "allowed types" — a Q&A attachment and a
 * lesson file are not the same question.
 */
export const LIBRARY_UPLOAD_ACCEPT = [
  "video/*",
  "audio/*",
  "image/*",
  ".pdf",
  ".docx",
  ".txt",
  ".md",
  ".pptx",
  ".xlsx",
  ".csv",
  ".tsv",
  ".zip",
  ".rar",
  ".7z",
].join(",");

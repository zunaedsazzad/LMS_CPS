/**
 * What a pasted URL is, and how to show it.
 *
 * A library row is either uploaded bytes or a reference to somewhere else. This
 * module handles the second kind: it decides whether a URL is an embeddable
 * player, a media file the browser can play directly, or just a link — and it
 * is the one place that decides a URL is safe to put in an `href` or an
 * `iframe` at all.
 *
 * ⚠️ **An external URL is never fetched by the server.** It is embedded or
 * linked client-side. The content proxy exists to keep a *stored* asset's
 * storage path off the browser and to strip the CMS's `X-Frame-Options`;
 * neither applies to a public third-party URL, and pointing the proxy at an
 * author-supplied address would turn it into a server-side request forgery
 * primitive. See `app/api/courses/[courseId]/items/[itemId]/content/route.ts`.
 */

import { fileExtension } from "@/lib/file-types";

export type ExternalKind = "youtube" | "vimeo" | "media" | "page";

export interface ExternalMedia {
  kind: ExternalKind;
  /** The URL itself, safe to put in an `href`. */
  url: string;
  /** Player source for `youtube` / `vimeo`; null otherwise. */
  embedUrl: string | null;
  /** Hostname, for the "opens somewhere else" line on a link card. */
  host: string;
}

/** Only these reach an `href` or an `iframe`. `javascript:` and `data:` cannot. */
const SAFE_PROTOCOLS = new Set(["http:", "https:"]);

const MEDIA_EXTENSIONS = new Set([
  "mp4",
  "webm",
  "ogv",
  "mov",
  "m4v",
  "mp3",
  "wav",
  "ogg",
  "m4a",
  "flac",
]);

function parse(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return SAFE_PROTOCOLS.has(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

/** Whether this string is a URL we are willing to store and render at all. */
export function isSafeExternalUrl(raw: string): boolean {
  return parse(raw) !== null;
}

/**
 * The YouTube id, from any of the shapes people actually paste.
 *
 * `watch?v=`, the `youtu.be` short link, `/embed/`, `/shorts/` and `/live/`.
 * An id is 11 characters of the URL-safe alphabet; anything else is treated as
 * a plain page rather than guessed at, because a wrong id renders an embed that
 * silently plays nothing.
 */
function youtubeId(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, "");
  let candidate: string | null = null;

  if (host === "youtu.be") {
    candidate = url.pathname.slice(1).split("/")[0] ?? null;
  } else if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
    if (url.pathname === "/watch") candidate = url.searchParams.get("v");
    else {
      const match = /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(url.pathname);
      candidate = match?.[1] ?? null;
    }
  }

  return candidate && /^[\w-]{11}$/.test(candidate) ? candidate : null;
}

/** The Vimeo id — the numeric segment, optionally with an unlisted hash after it. */
function vimeoId(url: URL): { id: string; hash: string | null } | null {
  const host = url.hostname.replace(/^www\./, "");
  if (host !== "vimeo.com" && host !== "player.vimeo.com") return null;

  const match = /\/(?:video\/)?(\d+)(?:\/([\w-]+))?/.exec(url.pathname);
  return match?.[1] ? { id: match[1], hash: match[2] ?? null } : null;
}

/**
 * Classifies a URL. Returns null when it is not something we will render —
 * which is the same test the write paths use before storing it.
 */
export function classifyExternalUrl(raw: string): ExternalMedia | null {
  const url = parse(raw);
  if (!url) return null;

  const base: Pick<ExternalMedia, "url" | "host"> = {
    url: url.toString(),
    host: url.hostname.replace(/^www\./, ""),
  };

  const youtube = youtubeId(url);
  if (youtube) {
    return {
      ...base,
      kind: "youtube",
      // `youtube-nocookie` because a lesson embedding a video should not also
      // set advertising cookies on a learner who never visited YouTube.
      embedUrl: `https://www.youtube-nocookie.com/embed/${youtube}`,
    };
  }

  const vimeo = vimeoId(url);
  if (vimeo) {
    return {
      ...base,
      kind: "vimeo",
      embedUrl: `https://player.vimeo.com/video/${vimeo.id}${vimeo.hash ? `?h=${vimeo.hash}` : ""}`,
    };
  }

  if (MEDIA_EXTENSIONS.has(fileExtension(url.pathname))) {
    return { ...base, kind: "media", embedUrl: null };
  }

  return { ...base, kind: "page", embedUrl: null };
}

/** Whether a classified URL plays in place rather than opening elsewhere. */
export function isPlayable(media: ExternalMedia): boolean {
  return media.kind !== "page";
}

/**
 * The `fileType` a link should be filed under in the library.
 *
 * A player embed is a video whatever its extension says; a direct media file is
 * whatever its extension says; anything else is `others`, because the library's
 * eight categories describe *files* and a web page is not one.
 */
export function externalFileType(media: ExternalMedia): "video" | "audio" | "others" {
  if (media.kind === "youtube" || media.kind === "vimeo") return "video";
  if (media.kind === "media") {
    const extension = fileExtension(new URL(media.url).pathname);
    return ["mp3", "wav", "ogg", "m4a", "flac"].includes(extension) ? "audio" : "video";
  }
  return "others";
}

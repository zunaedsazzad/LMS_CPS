import "server-only";

import { NextResponse, type NextRequest } from "next/server";

/**
 * The types the browser is allowed to render in place.
 *
 * An allowlist rather than a denylist, because the dangerous cases are the ones
 * that execute in *this* origin: an uploaded SVG or HTML file rendered inline
 * runs its own script against the viewer's session. Anything not listed is sent
 * as an attachment, which downloads instead of rendering.
 */
function rendersInline(mime: string): boolean {
  if (mime.startsWith("video/") || mime.startsWith("audio/")) return true;
  return [
    "image/png",
    "image/jpeg",
    "image/gif",
    "image/webp",
    "image/avif",
    "image/bmp",
    "application/pdf",
    "text/plain",
  ].includes(mime);
}

/** Headers worth passing through — everything else is the upstream's business. */
const FORWARDED = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "last-modified",
  "etag",
];

/** The name a download lands under, from the storage path. */
export function assetFileName(url: string, fallback: string): string {
  const path = url.split(/[?#]/)[0] ?? "";
  const base = path.slice(path.lastIndexOf("/") + 1);
  return decodeURIComponent(base) || fallback;
}

interface ProxyOptions {
  /** Absolute storage URL. Never reaches the browser. */
  assetUrl: string;
  /** Used only when storage declines to declare a type. */
  mime?: string | null;
  fileName: string;
}

/**
 * Streams a stored asset through this app.
 *
 * Proxied rather than redirected, for two reasons. The redirect target is a
 * public storage URL, and handing one out turns a permission-checked read into
 * a link that works for anybody. And Strapi serves its uploads with
 * `X-Frame-Options: SAMEORIGIN` and `frame-ancestors 'self'`, so a PDF framed
 * straight from the CMS origin is refused by the browser — "localhost refused
 * to connect". Re-serving the bytes here drops those headers along with the
 * cross-origin problem.
 *
 * `Range` is forwarded verbatim so video and audio can seek — without it the
 * browser has to pull the whole file to jump ten seconds in, and Safari refuses
 * to play at all.
 */
export async function proxyAsset(
  request: NextRequest,
  { assetUrl, mime: declaredMime, fileName }: ProxyOptions,
): Promise<NextResponse> {
  const range = request.headers.get("range");
  const upstream = await fetch(assetUrl, {
    cache: "no-store",
    headers: range ? { Range: range } : undefined,
  });

  if (!upstream.ok && upstream.status !== 206) {
    console.error(`[media] storage returned ${upstream.status} for ${assetUrl}`);
    return NextResponse.json({ error: "The file could not be read." }, { status: 502 });
  }

  const headers = new Headers();
  for (const name of FORWARDED) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }

  const mime = headers.get("content-type") ?? declaredMime ?? "application/octet-stream";
  headers.set("content-type", mime);
  // Never let the browser second-guess the type it was given: sniffing is how
  // a file declared as text ends up executing as script.
  headers.set("x-content-type-options", "nosniff");
  headers.set("cache-control", "private, max-age=0, must-revalidate");

  const wantsDownload = request.nextUrl.searchParams.get("download") === "1";
  const disposition = wantsDownload || !rendersInline(mime) ? "attachment" : "inline";
  headers.set(
    "content-disposition",
    `${disposition}; filename*=UTF-8''${encodeURIComponent(fileName)}`,
  );

  return new NextResponse(upstream.body, { status: upstream.status, headers });
}

import { NextResponse, type NextRequest } from "next/server";

import { ApiError, forbidden, requireViewer } from "@/lib/api";
import { hasGlobalCapability } from "@/lib/permissions";
import { getLibraryFile } from "@/lib/queries/library";
import { staffedCapabilityUnion } from "@/lib/queries/staff";

async function requireLibraryAccess() {
  const viewer = await requireViewer();
  const union = viewer.role === "instructor" ? await staffedCapabilityUnion(viewer) : null;
  if (!hasGlobalCapability(viewer.role, "curriculum.manage", union)) {
    throw forbidden("You do not have access to the content library.");
  }
  return viewer;
}

/**
 * The types the browser is allowed to render in place.
 *
 * An allowlist rather than a denylist, because the dangerous cases are the ones
 * that execute in *this* origin: an uploaded SVG or HTML file rendered inline
 * runs its own script against the dashboard's session. Anything not listed is
 * sent as an attachment, which downloads instead of rendering.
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

/**
 * Streams a library file's bytes.
 *
 * Proxied rather than redirected: the redirect target would be a public storage
 * URL, and handing one out turns a permission-checked read into a link that
 * works for anybody. Streaming keeps the check on every request.
 *
 * `Range` is forwarded verbatim so video and audio can seek — without it the
 * browser has to pull the whole file to jump ten seconds in, and Safari refuses
 * to play at all.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> },
) {
  try {
    await requireLibraryAccess();
    const { fileId } = await params;

    const file = await getLibraryFile(fileId);
    if (!file) {
      return NextResponse.json({ error: "No such file." }, { status: 404 });
    }
    if (!file.assetUrl) {
      return NextResponse.json({ error: "That file has no stored asset." }, { status: 404 });
    }

    const range = request.headers.get("range");
    const upstream = await fetch(file.assetUrl, {
      cache: "no-store",
      headers: range ? { Range: range } : undefined,
    });

    if (!upstream.ok && upstream.status !== 206) {
      console.error(`[library] storage returned ${upstream.status} for ${file.assetUrl}`);
      return NextResponse.json({ error: "The file could not be read." }, { status: 502 });
    }

    const headers = new Headers();
    for (const name of FORWARDED) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }

    const mime = headers.get("content-type") ?? file.mime ?? "application/octet-stream";
    headers.set("content-type", mime);
    // Never let the browser second-guess the type it was given: sniffing is how
    // a file declared as text ends up executing as script.
    headers.set("x-content-type-options", "nosniff");
    headers.set("cache-control", "private, max-age=0, must-revalidate");

    const wantsDownload = request.nextUrl.searchParams.get("download") === "1";
    const disposition = wantsDownload || !rendersInline(mime) ? "attachment" : "inline";
    const name = file.fileName || file.title;
    headers.set(
      "content-disposition",
      `${disposition}; filename*=UTF-8''${encodeURIComponent(name)}`,
    );

    return new NextResponse(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}

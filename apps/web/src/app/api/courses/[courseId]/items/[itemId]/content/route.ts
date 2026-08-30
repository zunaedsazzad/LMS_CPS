import { NextResponse, type NextRequest } from "next/server";

import { env } from "@/lib/env";
import { assetFileName, proxyAsset } from "@/lib/media-proxy";
import { getCurriculum } from "@/lib/queries/curriculum";

/**
 * Streams a lesson item's **stored** file.
 *
 * The access check is not repeated here — it is *reused*. `getCurriculum` calls
 * the one endpoint that runs the per-item ladder, and that ladder already nulls
 * `url` for anything the caller cannot open. So an item this route can find a
 * URL for is, by construction, an item this caller is allowed to read, and a
 * locked one 404s with nothing to say about why.
 *
 * That also keeps the anonymous case right: a free-preview item is readable
 * signed out, because the ladder says so, not because this route decided to
 * allow it.
 *
 * ⚠️ **It must never fetch a URL an author typed.** A library row can now hold
 * an external address instead of uploaded bytes, and `proxyAsset` ends in a
 * plain `fetch()`. Without the two guards below, anyone who can add a library
 * link could make this server request an internal address — a cloud metadata
 * endpoint, an admin service on a private subnet — and stream the response
 * back to themselves. Classic server-side request forgery, wearing the
 * costume of a lesson.
 *
 * The guards are deliberately redundant. `urlSource` is the intent, and the
 * origin check is what still holds if some future caller forgets to set it.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ courseId: string; itemId: string }> },
) {
  try {
    const { courseId, itemId } = await params;

    const curriculum = await getCurriculum(courseId);
    if (!curriculum) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }

    const item = curriculum.lessons
      .flatMap((lesson) => lesson.items)
      .find((candidate) => candidate.documentId === itemId);

    if (!item?.url) {
      return NextResponse.json({ error: "No such file." }, { status: 404 });
    }

    // Guard one: only our own uploads are proxyable. An external link is
    // embedded client-side and has no business reaching this server.
    if (item.urlSource !== "upload") {
      return NextResponse.json({ error: "No such file." }, { status: 404 });
    }

    // Guard two: and it must actually resolve to the CMS. This is the one that
    // survives a caller that forgot the flag, so it is checked independently
    // rather than as an `else`.
    const assetUrl = new URL(item.url, env.STRAPI_URL);
    if (assetUrl.origin !== new URL(env.STRAPI_URL).origin) {
      console.error(`[media] refused to proxy a foreign origin: ${assetUrl.origin}`);
      return NextResponse.json({ error: "No such file." }, { status: 404 });
    }

    return await proxyAsset(request, {
      assetUrl: assetUrl.toString(),
      fileName: assetFileName(item.url, item.displayTitle),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}

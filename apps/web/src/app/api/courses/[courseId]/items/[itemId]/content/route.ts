import { NextResponse, type NextRequest } from "next/server";

import { assetFileName, proxyAsset } from "@/lib/media-proxy";
import { getCurriculum } from "@/lib/queries/curriculum";

/**
 * Streams a lesson item's file.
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

    return await proxyAsset(request, {
      assetUrl: item.url,
      fileName: assetFileName(item.url, item.displayTitle),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}

import type { NextRequest } from "next/server";

import { badRequest, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import { hasGlobalCapability } from "@/lib/permissions";
import { staffedCapabilityUnion } from "@/lib/queries/staff";
import { getLibraryFile, listPlacements } from "@/lib/queries/library";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

async function requireLibraryAccess() {
  const viewer = await requireViewer();
  const union = viewer.role === "instructor" ? await staffedCapabilityUnion(viewer) : null;
  if (!hasGlobalCapability(viewer.role, "curriculum.manage", union)) {
    throw forbidden("You do not have access to the content library.");
  }
  return viewer;
}

/**
 * One file, for the preview.
 *
 * The storage URL is stripped on the way out and replaced with `contentUrl`, a
 * path back into this app. The library is permission-gated; a raw storage link
 * would be a way around that gate the moment anyone copied it.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> },
) {
  return respond(async () => {
    await requireLibraryAccess();
    const { fileId } = await params;

    const file = await getLibraryFile(fileId);
    if (!file) throw notFound("No such file.");

    const { assetUrl, ...rest } = file;
    return {
      data: {
        ...rest,
        contentUrl: assetUrl ? `/api/library-files/${fileId}/content` : null,
      },
    };
  });
}

/** Rename. Propagates to every placement that sets no override title. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> },
) {
  return respond(async () => {
    await requireLibraryAccess();
    const { fileId } = await params;

    const body = (await request.json().catch(() => null)) as { title?: unknown } | null;
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (!title) throw badRequest("A title is required.");

    const updated = await strapiFetch<StrapiResponse<{ documentId: string; title: string }>>(
      `/library-files/${fileId}`,
      { method: "PUT", body: { data: { title } } },
    );

    if (!updated?.data) throw notFound("No such file.");
    return { data: updated.data };
  });
}

/**
 * Deletes a file and everything hanging off it.
 *
 * The cascade is `library-file → lesson-items → lesson-item-progress`. Those
 * two child sets are the COMPLETE blast radius: courses, lessons and course
 * progress survive untouched, which is why the impact preview reports courses
 * and lessons as *affected* rather than deleted.
 *
 * Placements are removed first and explicitly. Strapi will not cascade a
 * relation for us, and a file row deleted while its placements survive would
 * leave lesson items pointing at nothing — rendering as broken rows inside
 * courses rather than disappearing from them.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> },
) {
  return respond(async () => {
    await requireLibraryAccess();
    const { fileId } = await params;

    const { placements } = await listPlacements(fileId);

    for (const placement of placements) {
      const progress = await strapiFetch<StrapiResponse<{ documentId: string }[]>>(
        "/lesson-item-progresses",
        {
          query: {
            "filters[lessonItem][documentId][$eq]": placement.itemId,
            "fields[0]": "documentId",
            "pagination[pageSize]": 500,
          },
        },
      );

      for (const row of progress.data) {
        await strapiFetch(`/lesson-item-progresses/${row.documentId}`, { method: "DELETE" });
      }

      await strapiFetch(`/lesson-items/${placement.itemId}`, { method: "DELETE" });
    }

    await strapiFetch(`/library-files/${fileId}`, { method: "DELETE" });

    return { deleted: true, placementsRemoved: placements.length };
  });
}

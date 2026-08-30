import type { NextRequest } from "next/server";

import { badRequest, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import { resolveCoursePermissions } from "@/lib/queries/course-permissions";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

async function requireCurriculumAccess(courseId: string) {
  const viewer = await requireViewer();
  const permissions = await resolveCoursePermissions(viewer, courseId);
  if (!permissions.found) throw notFound("Course not found.");
  if (!permissions.capabilities["curriculum.manage"]) {
    throw forbidden("You cannot change this course's curriculum.");
  }
}

/**
 * Edits a placement.
 *
 * Only per-placement fields: the title override, description, visibility and
 * schedule. The file's own title, bytes and duration belong to the library and
 * are edited there — that distinction is what makes one file reusable across
 * many courses.
 *
 * `assessmentMode` is deliberately absent; Strapi refuses a request naming it.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ courseId: string; itemId: string }> },
) {
  return respond(async () => {
    const { courseId, itemId } = await params;
    await requireCurriculumAccess(courseId);

    const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const allowed = [
      "title",
      "description",
      // The body of a written lesson IS its content, so unlike a placement's
      // target — `libraryFile` and `assessment` are deliberately immutable — it
      // has to stay editable. A lesson nobody can fix a typo in is not usable.
      // Strapi refuses this field on any other item type.
      "textBody",
      "freePreview",
      "isHidden",
      "scheduledDate",
      "submissionEndsAt",
      "placementConfig",
      "resultVisibility",
    ] as const;

    const data: Record<string, unknown> = {};
    for (const key of allowed) {
      if (body[key] !== undefined) data[key] = body[key];
    }
    if (Object.keys(data).length === 0) throw badRequest("Nothing to update.");

    const updated = await strapiFetch<StrapiResponse<{ documentId: string }>>(
      `/lesson-items/${itemId}`,
      { method: "PUT", body: { data } },
    );

    return { data: updated.data };
  });
}

/**
 * Removes a placement.
 *
 * The library file survives — this deletes only its placement in this lesson,
 * plus the completion rows for it. Deleting the file itself is a separate,
 * far more destructive act, and lives in the content library behind an impact
 * preview.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ courseId: string; itemId: string }> },
) {
  return respond(async () => {
    const { courseId, itemId } = await params;
    await requireCurriculumAccess(courseId);

    const result = await strapiFetch<{ data: { completionsRemoved: number } }>(
      `/lesson-items/${itemId}`,
      { method: "DELETE" },
    );

    return { deleted: true, completionsRemoved: result?.data?.completionsRemoved ?? 0 };
  });
}

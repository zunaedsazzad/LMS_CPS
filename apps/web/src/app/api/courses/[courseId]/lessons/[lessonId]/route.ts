import type { NextRequest } from "next/server";

import { badRequest, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import { resolveCoursePermissions } from "@/lib/queries/course-permissions";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

/**
 * `curriculum.manage` on this course.
 *
 * The lesson-to-course bind happens in Strapi, before it reads the body — a
 * capability proves the caller manages the course, never that the lesson they
 * named belongs to it.
 */
async function requireCurriculumAccess(courseId: string) {
  const viewer = await requireViewer();
  const permissions = await resolveCoursePermissions(viewer, courseId);
  if (!permissions.found) throw notFound("Course not found.");
  if (!permissions.capabilities["curriculum.manage"]) {
    throw forbidden("You cannot change this course's curriculum.");
  }
  return permissions;
}

/** Renames a lesson, or shows/hides it. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ courseId: string; lessonId: string }> },
) {
  return respond(async () => {
    const { courseId, lessonId } = await params;
    await requireCurriculumAccess(courseId);

    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      isHidden?: unknown;
    } | null;

    const data: Record<string, unknown> = {};
    if (typeof body?.name === "string") {
      const name = body.name.trim();
      if (!name) throw badRequest("A lesson name is required.");
      data.name = name;
    }
    if (typeof body?.isHidden === "boolean") data.isHidden = body.isHidden;
    if (Object.keys(data).length === 0) throw badRequest("Nothing to update.");

    const updated = await strapiFetch<StrapiResponse<{ documentId: string }>>(
      `/lessons/${lessonId}`,
      { method: "PUT", body: { data } },
    );

    return { data: updated.data };
  });
}

/**
 * Deletes a lesson and everything in it.
 *
 * Strapi removes the items and their completion rows explicitly — nothing
 * cascades a relation for us, and a lesson deleted while its items survive
 * leaves them orphaned inside course-scoped queries.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ courseId: string; lessonId: string }> },
) {
  return respond(async () => {
    const { courseId, lessonId } = await params;
    await requireCurriculumAccess(courseId);

    const result = await strapiFetch<{ data: { itemsRemoved: number } }>(
      `/lessons/${lessonId}`,
      { method: "DELETE" },
    );

    return { deleted: true, itemsRemoved: result?.data?.itemsRemoved ?? 0 };
  });
}

import type { NextRequest } from "next/server";

import { badRequest, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import { resolveCoursePermissions } from "@/lib/queries/course-permissions";
import { strapiFetch } from "@/lib/strapi";

/**
 * Moves one lesson to one index.
 *
 * Sends an index rather than a full ordering: the server computes a fractional
 * key between the new neighbours and rewrites exactly one row. Posting the
 * whole list back would renumber everything and race with anyone else
 * reordering at the same moment.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ courseId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    const { courseId } = await params;

    const permissions = await resolveCoursePermissions(viewer, courseId);
    if (!permissions.found) throw notFound("Course not found.");
    if (!permissions.capabilities["curriculum.manage"]) {
      throw forbidden("You cannot reorder this course's curriculum.");
    }

    const body = (await request.json().catch(() => null)) as {
      lessonId?: unknown;
      toIndex?: unknown;
    } | null;

    const lessonId = typeof body?.lessonId === "string" ? body.lessonId : null;
    const toIndex = typeof body?.toIndex === "number" ? body.toIndex : null;
    if (!lessonId || toIndex === null) throw badRequest("A lesson and a position are required.");

    const result = await strapiFetch<{ data: string[] }>("/lessons/reorder", {
      method: "PUT",
      body: { courseId, lessonId, toIndex },
    });

    return { data: result.data };
  });
}

import type { NextRequest } from "next/server";

import { badRequest, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import { resolveCoursePermissions } from "@/lib/queries/course-permissions";
import { strapiFetch } from "@/lib/strapi";

/** Moves one item within its lesson. One index in, one row rewritten. */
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
      itemId?: unknown;
      toIndex?: unknown;
    } | null;

    const lessonId = typeof body?.lessonId === "string" ? body.lessonId : null;
    const itemId = typeof body?.itemId === "string" ? body.itemId : null;
    const toIndex = typeof body?.toIndex === "number" ? body.toIndex : null;
    if (!lessonId || !itemId || toIndex === null) {
      throw badRequest("A lesson, an item and a position are required.");
    }

    const result = await strapiFetch<{ data: string[] }>("/lesson-items/reorder", {
      method: "PUT",
      body: { courseId, lessonId, itemId, toIndex },
    });

    return { data: result.data };
  });
}

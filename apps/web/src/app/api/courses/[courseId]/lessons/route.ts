import type { NextRequest } from "next/server";

import { badRequest, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import { resolveCoursePermissions } from "@/lib/queries/course-permissions";
import { getCurriculum } from "@/lib/queries/curriculum";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

/** The shaped tree. Strapi runs the access ladder; this is a pass-through. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ courseId: string }> },
) {
  return respond(async () => {
    const { courseId } = await params;
    const curriculum = await getCurriculum(courseId);
    if (!curriculum) throw notFound("Course not found.");
    return curriculum;
  });
}

/** Adds a lesson to the end of the course's list. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ courseId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    const { courseId } = await params;

    const permissions = await resolveCoursePermissions(viewer, courseId);
    if (!permissions.found) throw notFound("Course not found.");
    if (!permissions.capabilities["curriculum.manage"]) {
      throw forbidden("You cannot change this course's curriculum.");
    }

    const body = (await request.json().catch(() => null)) as { name?: unknown } | null;
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name) throw badRequest("A lesson name is required.");

    const created = await strapiFetch<StrapiResponse<{ documentId: string }>>("/lessons", {
      method: "POST",
      body: { data: { name, course: courseId } },
    });

    return { data: created.data };
  });
}

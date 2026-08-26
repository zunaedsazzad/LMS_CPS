import type { NextRequest } from "next/server";

import { badRequest, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import { resolveCoursePermissions } from "@/lib/queries/course-permissions";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

/**
 * Places a library file or an assessment into a lesson.
 *
 * A placement, not content: the file itself is platform-owned and reusable, so
 * the same file can sit in many lessons and editing it updates all of them.
 * What belongs to the placement is the title override, description, thumbnail,
 * free-preview flag and schedule.
 *
 * The lesson-to-course bind is enforced in Strapi before it reads the body.
 */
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

    const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

    const lessonId = typeof body.lessonId === "string" ? body.lessonId : "";
    if (!lessonId) throw badRequest("A lesson is required.");

    const itemType = body.itemType === "assessment" ? "assessment" : "file";
    if (itemType === "file" && typeof body.libraryFileId !== "string") {
      throw badRequest("Choose a file to place.");
    }
    if (itemType === "assessment" && typeof body.assessmentId !== "string") {
      throw badRequest("Choose an assessment to place.");
    }

    const created = await strapiFetch<StrapiResponse<{ documentId: string }>>("/lesson-items", {
      method: "POST",
      body: {
        data: {
          course: courseId,
          lesson: lessonId,
          itemType,
          libraryFile: itemType === "file" ? body.libraryFileId : null,
          assessment: itemType === "assessment" ? body.assessmentId : null,
          title: body.title,
          description: body.description,
          // Write-once. Sent only on create because changing it later would
          // pull the timer out from under anyone already sitting the exam.
          assessmentMode: itemType === "assessment" ? body.assessmentMode : undefined,
          submissionEndsAt: body.submissionEndsAt,
          placementConfig: body.placementConfig,
          freePreview: body.freePreview,
          isHidden: body.isHidden,
          scheduledDate: body.scheduledDate,
        },
      },
    });

    return { data: created.data };
  });
}

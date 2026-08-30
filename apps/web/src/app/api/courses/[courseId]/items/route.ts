import type { NextRequest } from "next/server";

import { badRequest, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import { resolveCoursePermissions } from "@/lib/queries/course-permissions";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";
import { isLessonItemType, LESSON_ITEM_TYPES } from "@/lib/types";

/**
 * Adds content to a lesson: a library file, an assessment, or a written passage.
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

    /*
     * ⚠️ Validated against the closed set, never coerced into it. This read
     * `body.itemType === "assessment" ? "assessment" : "file"`, which turned an
     * unrecognised value into a file and then refused it for having no file —
     * a baffling 400 for a request that named its type correctly.
     */
    if (!isLessonItemType(body.itemType)) {
      throw badRequest(`itemType must be one of: ${LESSON_ITEM_TYPES.join(", ")}`);
    }
    const itemType = body.itemType;

    if (itemType === "file" && typeof body.libraryFileId !== "string") {
      throw badRequest("Choose a file to place.");
    }
    if (itemType === "assessment" && typeof body.assessmentId !== "string") {
      throw badRequest("Choose an assessment to place.");
    }
    if (itemType === "text" && !String(body.textBody ?? "").trim()) {
      throw badRequest("Write something first.");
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
          textBody: itemType === "text" ? body.textBody : null,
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

import type { NextRequest } from "next/server";

import { forbidden, notFound, requireViewer, respond } from "@/lib/api";
import { canViewStudentProgress } from "@/lib/permissions";
import { resolveCoursePermissions } from "@/lib/queries/course-permissions";
import { getCourseRoster } from "@/lib/queries/progress";

/**
 * One course's learners and how far each has got.
 *
 * Admins and Content Managers hold this by role; everyone else needs
 * `grading.manage` on this specific course. Read-only either way — pausing or
 * removing a learner is `enrollments.manage` and lives elsewhere.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ courseId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    const { courseId } = await params;

    const permissions = await resolveCoursePermissions(viewer, courseId);
    if (!permissions.found) throw notFound("Course not found.");
    if (
      !canViewStudentProgress(viewer.role) &&
      !permissions.capabilities["grading.manage"]
    ) {
      throw forbidden("You cannot view this course's students.");
    }

    const { rows, meta } = await getCourseRoster(courseId);
    return { data: rows, meta };
  });
}

import type { NextRequest } from "next/server";

import { forbidden, readPaging, readSearch, requireViewer, respond } from "@/lib/api";
import { canViewStudentProgress } from "@/lib/permissions";
import { listPlatformStudents } from "@/lib/queries/students";

/**
 * The platform-wide learner roster.
 *
 * Admins and Content Managers, by role — the same read the per-course roster
 * allows, widened to everyone. An instructor is deliberately absent: their
 * reach IS a set of courses, so a flat platform list has no boundary to draw
 * for them, which is why their nav offers the course-first view instead.
 *
 * Read only. Enrolling and removing people is `enrollments.manage` and lives on
 * the course's own endpoints.
 */
export async function GET(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canViewStudentProgress(viewer.role)) {
      throw forbidden("You cannot view the learner roster.");
    }

    const params = request.nextUrl.searchParams;
    const { page, pageSize } = readPaging(params);

    const { rows, total } = await listPlatformStudents({
      search: readSearch(params.get("search")),
      page,
      pageSize,
    });

    return { data: rows, meta: { page, pageSize, total } };
  });
}

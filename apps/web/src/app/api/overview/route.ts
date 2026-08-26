import { requireViewer, respond } from "@/lib/api";
import { hasGlobalCapability } from "@/lib/permissions";
import { listDashboardCourses } from "@/lib/queries/dashboard-courses";
import { getLibraryOverview } from "@/lib/queries/library";
import { staffedCapabilityUnion } from "@/lib/queries/staff";

/**
 * The dashboard's headline figures, scoped to what the caller may see.
 *
 * `listDashboardCourses` already narrows by role — an instructor's totals cover
 * the courses they staff, a student's cover what they are enrolled in — so this
 * reuses it rather than counting a wider set and trimming afterwards.
 */
export async function GET() {
  return respond(async () => {
    const viewer = await requireViewer();

    const { courses, total } = await listDashboardCourses(viewer, {
      type: null,
      search: null,
      status: "all",
      sortBy: "createdAt",
      sortOrder: "desc",
      page: 1,
      pageSize: 100,
    });

    const union = viewer.role === "instructor" ? await staffedCapabilityUnion(viewer) : null;
    const canSeeLibrary = hasGlobalCapability(viewer.role, "curriculum.manage", union);

    // Only asked for when the caller could reach the library anyway — counting
    // files for someone who may not list them is work nobody wants done.
    const library = canSeeLibrary ? await getLibraryOverview() : null;

    return {
      data: {
        courses: total,
        students: courses.reduce((sum, course) => sum + course.enrolledStudentsCount, 0),
        files: library?.totalFiles ?? courses.reduce((sum, c) => sum + c.lessonCount, 0),
        recentCourses: courses.slice(0, 5),
      },
    };
  });
}

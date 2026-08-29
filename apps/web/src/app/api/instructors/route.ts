import type { NextRequest } from "next/server";

import { forbidden, readSearch, requireViewer, respond } from "@/lib/api";
import { canManageCourseStaff, type CapabilityKey } from "@/lib/permissions";
import { listStaffGrants } from "@/lib/queries/staff";
import { listUsersByRole } from "@/lib/queries/users";

export interface InstructorAssignment {
  grantId: string;
  courseDocumentId: string;
  courseName: string;
  courseSlug: string | null;
  permissions: CapabilityKey[];
}

export interface InstructorRow {
  id: string;
  name: string | null;
  email: string;
  createdAt: string;
  assignments: InstructorAssignment[];
}

/**
 * Every instructor, with the courses they staff.
 *
 * ⚠️ **This lists people who hold the Instructor ROLE, not people who hold a
 * grant.** An instructor with no assignments is the row this panel exists to
 * surface — they can sign in and see nothing, and until they appear here there
 * is no way to notice that from inside the product.
 *
 * Admin only, matching the write endpoints: the point of the panel is to change
 * assignments, and a read-only copy for someone who cannot change them would
 * just publish who teaches what to an audience with no use for it.
 *
 * The join is done here rather than per row: one query for the people, one for
 * every grant on the platform, then matched in memory. Users live in Better
 * Auth's tables and grants in Strapi's, so there is no join to push down.
 */
export async function GET(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canManageCourseStaff(viewer.role)) {
      throw forbidden("Only an admin can manage instructors.");
    }

    const [instructors, grants] = await Promise.all([
      listUsersByRole("instructor"),
      listStaffGrants(),
    ]);

    const byUser = new Map<string, InstructorAssignment[]>();
    for (const grant of grants) {
      if (!grant.courseDocumentId) continue;
      const list = byUser.get(grant.userId) ?? [];
      list.push({
        grantId: grant.documentId,
        courseDocumentId: grant.courseDocumentId,
        courseName: grant.courseName ?? "Untitled course",
        courseSlug: grant.courseSlug,
        permissions: grant.permissions,
      });
      byUser.set(grant.userId, list);
    }

    const search = readSearch(request.nextUrl.searchParams.get("search"))?.toLowerCase();

    const rows: InstructorRow[] = instructors
      .filter(
        (user) =>
          !search ||
          (user.name ?? "").toLowerCase().includes(search) ||
          user.email.toLowerCase().includes(search),
      )
      .map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
        assignments: (byUser.get(user.id) ?? []).sort((a, b) =>
          a.courseName.localeCompare(b.courseName),
        ),
      }));

    return {
      data: rows,
      meta: {
        total: rows.length,
        unassigned: rows.filter((row) => row.assignments.length === 0).length,
        assignments: rows.reduce((sum, row) => sum + row.assignments.length, 0),
      },
    };
  });
}

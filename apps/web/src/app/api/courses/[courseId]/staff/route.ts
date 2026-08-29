import type { NextRequest } from "next/server";

import { ApiError, badRequest, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import {
  DEFAULT_STAFF_CAPABILITIES,
  canManageCourseStaff,
  sanitizeCapabilityKeys,
} from "@/lib/permissions";
import { resolveCoursePermissions } from "@/lib/queries/course-permissions";
import {
  createStaffGrant,
  findStaffGrant,
  listStaffGrants,
  type StaffGrant,
} from "@/lib/queries/staff";
import { listUsersByIds, getUserById } from "@/lib/queries/users";

export interface StaffRow extends StaffGrant {
  name: string | null;
  email: string | null;
}

/**
 * Who teaches this course.
 *
 * Readable by anyone who can see the course's settings — the instructor strip
 * on the public page already names them, so this adds no secret. Writing is a
 * different matter entirely (see POST).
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
    if (!permissions.isCourseStaff && !canManageCourseStaff(viewer.role)) {
      throw forbidden("You cannot view this course's staff.");
    }

    const grants = await listStaffGrants(courseId);
    // One query for every name, not one per row.
    const users = await listUsersByIds(grants.map((grant) => grant.userId));
    const byId = new Map(users.map((user) => [user.id, user]));

    const rows: StaffRow[] = grants.map((grant) => ({
      ...grant,
      name: byId.get(grant.userId)?.name ?? null,
      email: byId.get(grant.userId)?.email ?? null,
    }));

    return { data: rows };
  });
}

/**
 * Assigns an instructor to this course.
 *
 * ⚠️ **Admin only, and deliberately not a capability.** Granting someone access
 * to a course is a membership decision about the platform, not an act of
 * running the course — so there is no key an instructor could hold that would
 * let them widen their own or each other's access.
 *
 * The target must already hold the Instructor role. A grant on anyone else is
 * inert: `getCoursePermissions` only consults `course_staff` for an instructor,
 * so a row against a student would sit in the table granting nothing while the
 * UI reported them as assigned.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ courseId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canManageCourseStaff(viewer.role)) {
      throw forbidden("Only an admin can assign instructors to a course.");
    }

    const { courseId } = await params;
    const permissions = await resolveCoursePermissions(viewer, courseId);
    if (!permissions.found) throw notFound("Course not found.");

    const body = ((await request.json().catch(() => null)) ?? {}) as {
      userId?: unknown;
      permissions?: unknown;
    };

    const userId = typeof body.userId === "string" ? body.userId.trim() : "";
    if (!userId) throw badRequest("Choose an instructor to assign.");

    const target = await getUserById(userId);
    if (!target) throw notFound("No such user.");
    if (target.role !== "instructor") {
      throw badRequest(
        `${target.name ?? target.email} is not an instructor. Change their role first, on Users & roles.`,
      );
    }

    // No unique index backs `(userId, course)`, so a duplicate would leave two
    // grants and a capability set that depends on read order.
    const existing = await findStaffGrant(userId, courseId);
    if (existing) {
      throw new ApiError(409, `${target.name ?? target.email} already staffs this course.`);
    }

    // Unspecified means the default preset, not "no capabilities" — an
    // assignment that grants nothing is an assignment nobody asked for.
    const requested =
      body.permissions === undefined
        ? DEFAULT_STAFF_CAPABILITIES
        : sanitizeCapabilityKeys(body.permissions);

    const grant = await createStaffGrant(userId, courseId, requested);

    return {
      data: { ...grant, name: target.name, email: target.email } satisfies StaffRow,
    };
  });
}

import type { NextRequest } from "next/server";

import { badRequest, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import { canManageCourseStaff, sanitizeCapabilityKeys } from "@/lib/permissions";
import {
  deleteStaffGrant,
  getStaffGrant,
  updateStaffGrant,
} from "@/lib/queries/staff";
import { getUserById } from "@/lib/queries/users";

/**
 * Loads the grant and asserts it belongs to the course in the path.
 *
 * ⚠️ The same bind the curriculum routes make between a lesson and its course,
 * and for the same reason: the path proves nothing about the id in it. Without
 * this, a grant on any course could be edited or revoked through any other
 * course's URL. There is no composite key tying the two.
 */
async function bindGrant(courseId: string, grantId: string) {
  const grant = await getStaffGrant(grantId);
  if (!grant || grant.courseDocumentId !== courseId) {
    throw notFound("No such assignment on this course.");
  }
  return grant;
}

/** Changes what an assigned instructor may do on this course. Admin only. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ courseId: string; grantId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canManageCourseStaff(viewer.role)) {
      throw forbidden("Only an admin can change an instructor's capabilities.");
    }

    const { courseId, grantId } = await params;
    const grant = await bindGrant(courseId, grantId);

    const body = ((await request.json().catch(() => null)) ?? {}) as { permissions?: unknown };
    if (!Array.isArray(body.permissions)) {
      throw badRequest("Send the capabilities to grant.");
    }

    const updated = await updateStaffGrant(grant.documentId, sanitizeCapabilityKeys(body.permissions));
    const user = await getUserById(grant.userId);

    return { data: { ...updated, name: user?.name ?? null, email: user?.email ?? null } };
  });
}

/**
 * Revokes an assignment. Admin only.
 *
 * The grant IS the assignment — there is no status column — so removing access
 * means deleting the row. Nothing else references it, so nothing cascades: the
 * instructor's authored lessons, items and marks all survive, because none of
 * them point at this table.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ courseId: string; grantId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canManageCourseStaff(viewer.role)) {
      throw forbidden("Only an admin can revoke an instructor's assignment.");
    }

    const { courseId, grantId } = await params;
    const grant = await bindGrant(courseId, grantId);
    await deleteStaffGrant(grant.documentId);

    return { data: { documentId: grant.documentId } };
  });
}

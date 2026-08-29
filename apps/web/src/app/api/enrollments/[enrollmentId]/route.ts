import type { NextRequest } from "next/server";

import { badRequest, forwardStrapiError, requireViewer, respond } from "@/lib/api";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

const STATUSES = ["active", "paused", "removed"] as const;
type EnrollmentStatus = (typeof STATUSES)[number];

/**
 * Pauses, restores or removes one enrollment.
 *
 * Addressed by the enrollment rather than by (course, learner) because the
 * course is read from the ROW on Strapi's side — that is what makes the
 * capability check land on the course the enrollment actually belongs to,
 * rather than on one named in the URL by the caller.
 *
 * `removed` is the end of the road for a seat, not a delete: the row stays so
 * the history survives, and the partial unique index lets the same person
 * re-join later.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ enrollmentId: string }> },
) {
  return respond(async () => {
    await requireViewer();
    const { enrollmentId } = await params;

    const body = ((await request.json().catch(() => null)) ?? {}) as { status?: unknown };
    const status = body.status;
    if (typeof status !== "string" || !STATUSES.includes(status as EnrollmentStatus)) {
      throw badRequest("Status must be active, paused or removed.");
    }

    try {
      const updated = await strapiFetch<StrapiResponse<{ documentId: string; status: string }>>(
        `/course-enrollments/${enrollmentId}/status`,
        { method: "PUT", body: { status } },
      );
      return { data: updated.data };
    } catch (error) {
      forwardStrapiError(error, "Could not change that enrollment.");
    }
  });
}

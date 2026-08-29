import type { NextRequest } from "next/server";

import {
  badRequest,
  forwardStrapiError,
  notFound,
  requireViewer,
  respond,
} from "@/lib/api";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";
import { getUserById } from "@/lib/queries/users";

/**
 * Places a learner on this course's roster.
 *
 * Every gate is Strapi's — `enrollments.manage` on THIS course, the staff
 * refusal, the seat count and the duplicate index — because this route forwards
 * the caller's own JWT and so cannot be the only thing standing there.
 *
 * The one check made here is that the target is a real account, so the operator
 * gets "no such user" rather than a row keyed to a typo. Strapi has no user
 * table to check that against: people live in Better Auth's.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ courseId: string }> },
) {
  return respond(async () => {
    await requireViewer();
    const { courseId } = await params;

    const body = ((await request.json().catch(() => null)) ?? {}) as { userId?: unknown };
    const userId = typeof body.userId === "string" ? body.userId.trim() : "";
    if (!userId) throw badRequest("Choose a learner to enrol.");

    const target = await getUserById(userId);
    if (!target) throw notFound("No such user.");

    try {
      const created = await strapiFetch<StrapiResponse<{ documentId: string }>>(
        `/courses/${courseId}/enrollments`,
        { method: "POST", body: { userId } },
      );
      return { data: created.data };
    } catch (error) {
      forwardStrapiError(error, "Could not enrol that learner.");
    }
  });
}

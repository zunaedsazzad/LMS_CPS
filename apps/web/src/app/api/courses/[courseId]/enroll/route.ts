import type { NextRequest } from "next/server";

import { forwardStrapiError, requireViewer, respond } from "@/lib/api";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

/**
 * Enrols the caller in a course.
 *
 * Thin on purpose. Every rule — `canEnroll`, the staff refusal, the seat count
 * and the duplicate race — lives in Strapi's `POST /courses/:id/enroll`, because
 * this route forwards the caller's own JWT and so cannot be the only thing
 * standing there: a hand-written request to :1337 arrives with exactly the same
 * credentials and no BFF in front of it.
 *
 * The 409 that a second enrolment produces is Strapi's, raised by the partial
 * unique index rather than by a read-then-write check that two concurrent
 * requests would both pass.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ courseId: string }> },
) {
  return respond(async () => {
    await requireViewer();
    const { courseId } = await params;

    try {
      const created = await strapiFetch<StrapiResponse<{ documentId: string }>>(
        `/courses/${courseId}/enroll`,
        { method: "POST" },
      );
      return { data: created.data };
    } catch (error) {
      // These refusals are written for the person clicking Enrol — "already
      // enrolled", "staff do not enrol", "not open for enrolment" — so they are
      // forwarded rather than flattened to "Request refused."
      forwardStrapiError(error, "This course is not open for enrolment.");
    }
  });
}

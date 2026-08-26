import type { NextRequest } from "next/server";

import { ApiError, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import { resolveCoursePermissions } from "@/lib/queries/course-permissions";
import { strapiFetch, StrapiError, type StrapiResponse } from "@/lib/strapi";

/**
 * Enrols the caller in a course.
 *
 * `canEnroll` carries every condition: not already enrolled, not staff, the
 * course is public, not archived, there is seat space, and now is inside the
 * enrolment window. It is resolved server-side rather than trusted from the
 * button that was clicked.
 *
 * The **duplicate check is the database's**, not this handler's. Two concurrent
 * requests both read "not enrolled", both pass, and both insert — a race no
 * read-then-write closes. The partial unique index refuses the second, and the
 * 409 below is how that refusal reaches the user.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ courseId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    const { courseId } = await params;

    const permissions = await resolveCoursePermissions(viewer, courseId);
    if (!permissions.found) throw notFound("Course not found.");

    if (permissions.isEnrolled) {
      throw new ApiError(409, "You are already enrolled in this course.");
    }
    if (permissions.isCourseStaff) {
      // Teaching staff are not learners. They already reach every lesson by
      // their own rights, and an enrollment row would route them down the
      // student path on their own course.
      throw forbidden("Staff do not enrol in courses they run.");
    }
    if (!permissions.canEnroll) {
      throw forbidden("This course is not open for enrolment.");
    }

    const now = new Date().toISOString();

    try {
      const created = await strapiFetch<StrapiResponse<{ documentId: string }>>(
        "/course-enrollments",
        {
          method: "POST",
          body: {
            data: {
              userId: viewer.id,
              course: courseId,
              // Denormalised alongside the relation because the partial unique
              // index constrains this column — Strapi keeps relations in a link
              // table, which the index cannot reach.
              courseDocumentId: courseId,
              status: "active",
              source: "self_serve",
              enrolledAt: now,
            },
          },
        },
      );

      // Best-effort counter. A missed increment shows a stale figure on a card;
      // failing the enrolment over it would be far worse, and the true count is
      // always recoverable from the roster.
      try {
        await strapiFetch(`/courses/${courseId}`, {
          method: "PUT",
          body: {
            data: {
              enrolledStudentsCount: (permissions.course?.enrolledStudentsCount ?? 0) + 1,
            },
          },
        });
      } catch (error) {
        console.warn(`[enroll] could not bump enrolledStudentsCount: ${String(error)}`);
      }

      return { data: created.data };
    } catch (error) {
      // The index refusing a concurrent duplicate surfaces here.
      if (error instanceof StrapiError && (error.status === 400 || error.status === 500)) {
        if (error.body.includes("course_enrollments_one_live_per_user_course")) {
          throw new ApiError(409, "You are already enrolled in this course.");
        }
      }
      throw error;
    }
  });
}

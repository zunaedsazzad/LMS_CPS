/**
 * The roster.
 *
 * ⚠️ **`userId` is never read from the request body on a self-enrolment**, and
 * on a staff enrolment the caller's capability on *that course* is resolved
 * before the body is touched. The generated CRUD this replaced took all three
 * of `userId`, `status` and `course` from the body behind nothing but a
 * signed-in check.
 *
 * `enrolledStudentsCount` is recomputed from the roster rather than
 * incremented. It is a denormalised figure with no constraint behind it, so a
 * missed decrement (a removal that raced a join) would drift permanently; a
 * COUNT is one extra query and cannot.
 */
import { factories } from '@strapi/strapi';
import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { Context } from 'koa';

import { refuse, requireCourseCapability, requireViewer } from '../../../lib/guards';
import { getCoursePermissions } from '../../../lib/permissions';

const { ValidationError, NotFoundError } = errors;

const UID = 'api::course-enrollment.course-enrollment' as const;

/**
 * Strapi maps every `ApplicationError` subclass it does not recognise to 400,
 * and there is no conflict class in its catalogue — so a 409 has to be written
 * onto the response rather than thrown. It matters that this is a 409 and not a
 * 400: "you are already enrolled" is a state the client can act on (show the
 * course), while a 400 reads as a malformed request.
 */
function conflict(ctx: Context, message: string): void {
  ctx.status = 409;
  ctx.body = { data: null, error: { status: 409, name: 'ConflictError', message } };
}

/** Statuses that occupy a seat. A removed learner has given theirs back. */
const LIVE_STATUSES = ['pending', 'active', 'paused'] as const;

/**
 * The name of the partial unique index that refuses a second live enrollment.
 *
 * Matched against the driver's error text because that refusal is the only
 * thing that closes the create-time race — two requests both read "not
 * enrolled", both pass, and only the database can turn the second one away.
 */
const LIVE_ENROLLMENT_INDEX = 'course_enrollments_one_live_per_user_course';

function isDuplicateEnrollment(error: unknown): boolean {
  return error instanceof Error && String(error.message).includes(LIVE_ENROLLMENT_INDEX);
}

/** Recomputes the denormalised seat count from the rows that actually hold one. */
async function syncEnrolledCount(strapi: Core.Strapi, courseDocumentId: string): Promise<void> {
  try {
    const count = await strapi.documents(UID).count({
      filters: { courseDocumentId, status: { $in: [...LIVE_STATUSES] } },
    });
    await strapi.documents('api::course.course').update({
      documentId: courseDocumentId,
      data: { enrolledStudentsCount: count },
    });
  } catch (error) {
    // Best-effort. A stale figure shows a wrong number on a card; failing the
    // enrolment over it would cost the learner their place.
    strapi.log.warn(`[enrollment] could not sync enrolledStudentsCount: ${String(error)}`);
  }
}

type CreateResult =
  | { ok: true; row: unknown }
  | { ok: false };

async function createEnrollment(
  strapi: Core.Strapi,
  courseDocumentId: string,
  userId: string,
  source: 'self_serve' | 'manual'
): Promise<CreateResult> {
  const now = new Date().toISOString();

  try {
    const row = await strapi.documents(UID).create({
      data: {
        userId,
        course: courseDocumentId,
        // Denormalised alongside the relation because the partial unique index
        // constrains this column — Strapi keeps relations in a link table,
        // which an index cannot reach.
        courseDocumentId,
        status: 'active',
        source,
        enrolledAt: now,
      },
    });
    return { ok: true, row };
  } catch (error) {
    if (isDuplicateEnrollment(error)) return { ok: false };
    throw error;
  }
}

export default factories.createCoreController(UID, ({ strapi }) => ({
  /**
   * `GET /course-enrollments` — pinned to the caller's own rows for a student.
   *
   * Staff legitimately read other people's enrollments (a roster is the point),
   * but a learner asking for the collection unfiltered would otherwise page
   * through the whole platform's roster.
   */
  async find(ctx: Context) {
    const viewer = requireViewer(ctx);
    if (viewer.role === 'student') {
      const query = ctx.query as Record<string, unknown>;
      const scope = { userId: viewer.id };
      query.filters = query.filters ? { $and: [query.filters, scope] } : scope;
    }
    return super.find(ctx);
  },

  /**
   * `POST /courses/:documentId/enroll` — the learner joining, themselves.
   *
   * `canEnroll` carries every condition: not already enrolled, not staff, the
   * course is public, not archived, there is seat space, and now is inside the
   * enrolment window. It is resolved here rather than trusted from the button
   * that was clicked.
   */
  async enroll(ctx: Context) {
    const courseDocumentId = ctx.params.documentId as string | undefined;
    if (!courseDocumentId) throw new ValidationError('A course id is required');

    const viewer = requireViewer(ctx);
    const permissions = await getCoursePermissions(strapi, viewer, courseDocumentId);

    if (permissions.isEnrolled) {
      return conflict(ctx, 'You are already enrolled in this course');
    }
    if (permissions.isCourseStaff) {
      // Teaching staff are not learners. They already reach every lesson by
      // their own rights, and an enrollment row would route them down the
      // student path on their own course.
      throw refuse('Staff do not enrol in courses they run');
    }
    if (!permissions.canEnroll) {
      throw refuse('This course is not open for enrolment');
    }

    // The duplicate check above cannot close the create-time race: two requests
    // both read "not enrolled", both pass, and only the index refuses the
    // second. This is where that refusal reaches the user.
    const created = await createEnrollment(strapi, courseDocumentId, viewer.id, 'self_serve');
    if (!created.ok) return conflict(ctx, 'You are already enrolled in this course');

    await syncEnrolledCount(strapi, courseDocumentId);

    ctx.status = 201;
    ctx.body = { data: created.row };
  },

  /**
   * `POST /courses/:documentId/enrollments` — staff placing someone on the
   * roster. Gated on `enrollments.manage` for this course.
   *
   * The seat and window checks that gate self-enrolment are deliberately not
   * applied: putting a late joiner into a closed course is exactly what this
   * endpoint is for. What it will not do is enrol someone who runs the course.
   */
  async createForStudent(ctx: Context) {
    const courseDocumentId = ctx.params.documentId as string | undefined;
    await requireCourseCapability(strapi, ctx, courseDocumentId, 'enrollments.manage');

    const body = (ctx.request.body ?? {}) as { userId?: unknown };
    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    if (!userId) throw new ValidationError('A learner is required');

    const staff = await strapi.documents('api::course-staff.course-staff').findMany({
      filters: { userId, course: { documentId: courseDocumentId! } },
      fields: ['userId'],
      limit: 1,
    });
    if (staff.length > 0) {
      throw refuse('That person teaches this course; staff do not enrol in it');
    }

    const created = await createEnrollment(strapi, courseDocumentId!, userId, 'manual');
    if (!created.ok) return conflict(ctx, 'That learner is already enrolled in this course');

    await syncEnrolledCount(strapi, courseDocumentId!);

    ctx.status = 201;
    ctx.body = { data: created.row };
  },

  /**
   * `PUT /course-enrollments/:documentId/status` — pause, restore or remove.
   *
   * The course is read from the ROW, not from the request: the capability has
   * to be resolved against the course the enrollment actually belongs to, or a
   * caller who manages one course could re-status a row in another.
   */
  async setStatus(ctx: Context) {
    const documentId = ctx.params.documentId as string | undefined;
    if (!documentId) throw new ValidationError('An enrollment id is required');

    const body = (ctx.request.body ?? {}) as { status?: unknown };
    const status = body.status;
    if (status !== 'active' && status !== 'paused' && status !== 'removed') {
      throw new ValidationError('Status must be active, paused or removed');
    }

    const row = (await strapi.documents(UID).findOne({
      documentId,
      fields: ['courseDocumentId', 'status'],
    })) as { courseDocumentId?: string } | null;

    if (!row?.courseDocumentId) throw new NotFoundError('Enrollment not found');

    await requireCourseCapability(
      strapi,
      ctx,
      row.courseDocumentId,
      'enrollments.manage'
    );

    let updated;
    try {
      updated = await strapi.documents(UID).update({ documentId, data: { status } });
    } catch (error) {
      // Restoring someone who re-joined in the meantime hits the same index —
      // the partial index is `WHERE status <> 'removed'`, so reviving a removed
      // row collides with the live one they created by joining again.
      if (isDuplicateEnrollment(error)) {
        return conflict(ctx, 'That learner already has a live enrollment here');
      }
      throw error;
    }

    await syncEnrolledCount(strapi, row.courseDocumentId);

    ctx.body = { data: updated };
  },
}));

/**
 * Course controller.
 *
 * The generated CRUD is kept, with two things layered on:
 *
 *  - `find` / `findOne` **narrow what an outsider sees**. Private and archived
 *    courses are invisible to anyone who is not staff or enrolled, and a direct
 *    hit on a private course 404s rather than 403s — a private course must not
 *    confirm its own existence.
 *  - `curriculum` is the ONLY endpoint that serves a lesson tree to a browser.
 *    Raw `lesson` and `lesson-item` reads are staff-only (see their routers),
 *    because this is where the per-item access ladder runs.
 */
import { factories } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { Context } from 'koa';

import { attemptSummariesFor } from '../../../lib/attempts';
import {
  loadCompletedItemIds,
  loadLessonTree,
  shapeCurriculum,
} from '../../../lib/curriculum';
import { getViewer, requireCourseCapability } from '../../../lib/guards';
import {
  getCoursePermissions,
  anonymousCoursePermissions,
  enrolledCourseIds,
  staffedCourseIds,
  type Viewer,
} from '../../../lib/permissions';

const { NotFoundError } = errors;

const COURSE_ACCESS_FIELDS = [
  'privacy',
  'archivedAt',
  'maximumStudents',
  'enrolledStudentsCount',
  'startDate',
  'endDate',
  'accessAfterEnd',
  'enrollmentStartDate',
  'enrollmentEndDate',
  'progressStyle',
] as const;

/** What the catalogue shows an outsider: published and still open for business. */
const PUBLIC_SCOPE = { privacy: 'public', archivedAt: { $null: true } } as const;

/**
 * The filter that narrows a listing to what this viewer may see, or `null` for
 * a viewer who may see everything.
 *
 * ⚠️ This is the only thing standing between an outsider and a private course.
 * The web app builds its own scoped queries, but it forwards the caller's own
 * JWT — so a hand-written request to Strapi arrives here with exactly the same
 * credentials and no BFF in front of it.
 *
 * The private/archived branch and the membership branch are OR'd rather than
 * intersected: an enrolled learner keeps reaching an archived course (archive
 * closes a course to new business, it does not end it), and an instructor keeps
 * reaching a private one they staff.
 */
async function visibilityFilter(
  strapi: Parameters<typeof staffedCourseIds>[0],
  viewer: Viewer | null
): Promise<Record<string, unknown> | null> {
  if (!viewer) return { ...PUBLIC_SCOPE };
  if (viewer.role === 'admin' || viewer.role === 'content_manager') return null;

  const mine =
    viewer.role === 'instructor'
      ? await staffedCourseIds(strapi, viewer)
      : await enrolledCourseIds(strapi, viewer.id);

  // Strapi drops an empty `$in` rather than matching nothing, so the membership
  // branch is omitted entirely when there is no membership to express.
  if (mine.length === 0) return { ...PUBLIC_SCOPE };
  return { $or: [{ ...PUBLIC_SCOPE }, { documentId: { $in: mine } }] };
}

export default factories.createCoreController('api::course.course', ({ strapi }) => ({
  /**
   * `GET /courses` — the catalogue, narrowed to this viewer.
   *
   * The scope is AND'd onto whatever filters the caller sent rather than
   * replacing them, so the catalogue's own facets keep working while a caller
   * cannot widen their way past the scope by sending `filters[privacy]`.
   */
  async find(ctx: Context) {
    const scope = await visibilityFilter(strapi, getViewer(ctx));
    if (scope) {
      // Mutated in place: Koa caches the parsed query object per querystring,
      // and assigning `ctx.query` re-serialises it through `qs.stringify`,
      // which mangles the nested filter syntax Strapi expects.
      const query = ctx.query as Record<string, unknown>;
      query.filters = query.filters ? { $and: [query.filters, scope] } : scope;
    }
    return super.find(ctx);
  },

  /**
   * `GET /courses/:id` — 404s on a private course rather than 403ing.
   *
   * A 403 confirms the course exists, which is precisely what "private" is
   * meant to withhold. Archived courses are NOT hidden here: they vanish from
   * listings because they are closed to new business, but their page keeps
   * resolving for everyone who already had the link.
   */
  async findOne(ctx: Context) {
    const documentId = ctx.params.id as string | undefined;
    if (!documentId) throw new NotFoundError('Course not found');

    const course = (await strapi.documents('api::course.course').findOne({
      documentId,
      fields: ['privacy'],
    })) as { privacy?: 'public' | 'private' } | null;

    if (!course) throw new NotFoundError('Course not found');

    if (course.privacy === 'private') {
      const viewer = getViewer(ctx);
      const permissions = viewer
        ? await getCoursePermissions(strapi, viewer, documentId)
        : anonymousCoursePermissions(documentId);
      if (!permissions.isCourseStaff && !permissions.isEnrolled) {
        throw new NotFoundError('Course not found');
      }
    }

    return super.findOne(ctx);
  },

  /**
   * `PUT /courses/:id` — the `course.settings` capability, per course.
   *
   * Not a role check: an instructor may hold the capability on one course and
   * not another, so the decision cannot be made without knowing which course is
   * being edited. The route policy can only prove the caller is signed in.
   */
  async update(ctx: Context) {
    const documentId = ctx.params.id as string | undefined;
    await requireCourseCapability(strapi, ctx, documentId, 'course.settings');

    /*
     * `enrolledStudentsCount` is a denormalised counter owned by the enrollment
     * handlers. Letting the course editor carry a value for it would let a
     * stale form overwrite the roster's true size with whatever number the
     * page was rendered with.
     */
    const body = ctx.request.body as { data?: Record<string, unknown> } | undefined;
    if (body?.data && 'enrolledStudentsCount' in body.data) {
      delete body.data.enrolledStudentsCount;
    }

    return super.update(ctx);
  },

  async curriculum(ctx: Context) {
    const courseDocumentId = ctx.params.documentId as string | undefined;
    if (!courseDocumentId) throw new NotFoundError('Course not found');

    const viewer = getViewer(ctx);

    const course = (await strapi.documents('api::course.course').findOne({
      documentId: courseDocumentId,
      fields: [...COURSE_ACCESS_FIELDS],
    })) as
      | {
          privacy: 'public' | 'private';
          startDate: string | null;
          endDate: string | null;
          accessAfterEnd: boolean;
          progressStyle: 'flexible' | 'sequential';
        }
      | null;

    if (!course) throw new NotFoundError('Course not found');

    const permissions = viewer
      ? await getCoursePermissions(strapi, viewer, courseDocumentId)
      : anonymousCoursePermissions(courseDocumentId);

    /*
     * A private course 404s for outsiders — NOT 403. A 403 confirms the course
     * exists, which is precisely what "private" is meant to withhold.
     */
    if (
      course.privacy === 'private' &&
      !permissions.isCourseStaff &&
      !permissions.isEnrolled
    ) {
      throw new NotFoundError('Course not found');
    }

    const lessons = await loadLessonTree(strapi, courseDocumentId);

    /*
     * One instant for the whole response. The ladder shapes against it AND it
     * is handed back to the client, so a countdown in the sidebar and an item
     * the ladder called `scheduled_future` can never disagree about the time.
     */
    const now = Date.now();

    // Progress is only ever a learner's own. Staff see the curriculum, not a
    // completion state that would be meaningless for them.
    const completed =
      viewer && !permissions.isCourseStaff
        ? await loadCompletedItemIds(strapi, courseDocumentId, viewer.id)
        : new Set<string>();

    const { lessons: shaped, stats } = shapeCurriculum(
      lessons,
      permissions,
      course,
      completed,
      now
    );

    /*
     * A learner's own attempts, attached to the assessment rows they belong to.
     * Staff are skipped: an instructor viewing the curriculum is looking at the
     * course, not sitting it, and there is no attempt of theirs to report.
     */
    if (viewer && !permissions.isCourseStaff) {
      const assessmentItemIds = shaped
        .flatMap((lesson) => lesson.items)
        .filter((item) => item.itemType === 'assessment')
        .map((item) => item.documentId);

      const summaries = await attemptSummariesFor(strapi, assessmentItemIds, viewer.id);
      for (const lesson of shaped) {
        for (const item of lesson.items) {
          item.attemptSummary = summaries.get(item.documentId) ?? null;
        }
      }
    }

    ctx.body = {
      data: shaped,
      meta: {
        now,
        stats,
        permissions: {
          isCourseStaff: permissions.isCourseStaff,
          isAdmin: permissions.isAdmin,
          isContentManager: permissions.isContentManager,
          isAssignedInstructor: permissions.isAssignedInstructor,
          isEnrolled: permissions.isEnrolled,
          hasValidAccess: permissions.hasValidAccess,
          canEnroll: permissions.canEnroll,
          capabilities: permissions.capabilities,
        },
      },
    };
  },
}));

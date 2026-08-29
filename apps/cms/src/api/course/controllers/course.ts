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
import { getViewer } from '../../../lib/guards';
import { getCoursePermissions, anonymousCoursePermissions } from '../../../lib/permissions';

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

export default factories.createCoreController('api::course.course', ({ strapi }) => ({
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

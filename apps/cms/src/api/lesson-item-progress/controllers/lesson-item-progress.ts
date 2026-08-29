/**
 * Completion marks.
 *
 * ⚠️ **`userId` is taken from the session, never from the request.** The
 * generated CRUD used to be reachable by any signed-in caller, which meant a
 * learner could POST a row naming somebody else's `userId` — marking items done
 * for another student, and, because sequential gating reads these rows, walking
 * their own way past every gate in a course. The routes now expose only the two
 * handlers below, and both derive the owner from the token.
 *
 * A row's existence IS the completion; there is no `completed: false` to
 * reconcile. Un-marking deletes.
 */
import { factories } from '@strapi/strapi';
import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { Context } from 'koa';

import { loadCompletedItemIds, loadLessonTree, shapeCurriculum } from '../../../lib/curriculum';
import { requireViewer } from '../../../lib/guards';
import { getCoursePermissions } from '../../../lib/permissions';

const { NotFoundError, ForbiddenError } = errors;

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

/**
 * Whether this viewer may mark this item, decided by the curriculum ladder.
 *
 * Running the whole shaper for one item costs more than a bespoke check, and
 * that is the trade being made on purpose: sequential gating depends on every
 * other item's completion, so a cheaper version would have to re-derive the
 * frontier — and the two drifting apart is exactly how a learner marks their way
 * past a gate the course page would not have opened.
 */
async function resolveItem(strapi: Core.Strapi, ctx: Context, itemId: string) {
  const viewer = requireViewer(ctx);

  const item = (await strapi.documents('api::lesson-item.lesson-item').findOne({
    documentId: itemId,
    fields: ['itemType'],
    populate: { course: { fields: ['documentId'] } },
  })) as Record<string, any> | null;

  const courseId = item?.course?.documentId ?? null;
  if (!item || !courseId) throw new NotFoundError('Item not found');

  const course = (await strapi.documents('api::course.course').findOne({
    documentId: courseId,
    fields: [...COURSE_ACCESS_FIELDS],
  })) as Record<string, any> | null;
  if (!course) throw new NotFoundError('Course not found');

  const permissions = await getCoursePermissions(strapi, viewer, courseId);
  const lessons = await loadLessonTree(strapi, courseId);
  const completed = permissions.isCourseStaff
    ? new Set<string>()
    : await loadCompletedItemIds(strapi, courseId, viewer.id);

  const { lessons: shaped } = shapeCurriculum(
    lessons,
    permissions,
    course as never,
    completed,
    Date.now()
  );

  const shapedItem = shaped
    .flatMap((lesson) => lesson.items)
    .find((candidate) => candidate.documentId === itemId);

  if (!shapedItem) throw new NotFoundError('Item not found');
  if (!shapedItem.canAccess) throw new ForbiddenError('You do not have access to this item');

  return { viewer, courseId, itemType: item.itemType as 'file' | 'assessment', permissions };
}

export default factories.createCoreController(
  'api::lesson-item-progress.lesson-item-progress',
  ({ strapi }) => ({
    /**
     * `POST /lesson-items/:documentId/progress` — records that the caller reached this item.
     *
     * Idempotent: opening the same video twice is one completion, not two. The
     * database refuses a duplicate as well, which is what makes two tabs safe.
     *
     * Assessments are refused here on purpose. Their completion is written when
     * the attempt is submitted, and letting a client mark one directly would let
     * a learner clear a sequential gate without sitting the paper.
     */
    async mark(ctx: Context) {
      const itemId = ctx.params.documentId as string;
      const { viewer, courseId, itemType, permissions } = await resolveItem(strapi, ctx, itemId);

      if (itemType === 'assessment') {
        throw new ForbiddenError('An assessment is completed by submitting it');
      }
      // Staff have no progress of their own to record; an instructor browsing
      // their own course must not appear on its roster as a learner.
      if (permissions.isCourseStaff) {
        ctx.body = { data: null, meta: { skipped: 'staff' } };
        return;
      }

      const existing = (await strapi
        .documents('api::lesson-item-progress.lesson-item-progress')
        .findMany({
          filters: { userId: viewer.id, lessonItemDocumentId: itemId },
          fields: ['completedAt'],
          limit: 1,
        })) as { documentId: string; completedAt: string }[];

      if (existing.length > 0) {
        ctx.body = { data: existing[0], meta: { created: false } };
        return;
      }

      try {
        const created = await strapi
          .documents('api::lesson-item-progress.lesson-item-progress')
          .create({
            data: {
              userId: viewer.id,
              lessonItemDocumentId: itemId,
              courseDocumentId: courseId,
              lessonItem: itemId,
              course: courseId,
              completedAt: new Date().toISOString(),
            } as never,
            fields: ['completedAt'],
          });
        ctx.body = { data: created, meta: { created: true } };
      } catch {
        // The unique index refused a second row, so another request won the
        // race and the mark is already there. That is the desired end state.
        ctx.body = { data: null, meta: { created: false } };
      }
    },

    /** `DELETE /lesson-items/:documentId/progress` — un-marks it. */
    async unmark(ctx: Context) {
      const itemId = ctx.params.documentId as string;
      const { viewer } = await resolveItem(strapi, ctx, itemId);

      const existing = (await strapi
        .documents('api::lesson-item-progress.lesson-item-progress')
        .findMany({
          filters: { userId: viewer.id, lessonItemDocumentId: itemId },
          fields: ['completedAt'],
          limit: 1,
        })) as { documentId: string }[];

      for (const row of existing) {
        await strapi
          .documents('api::lesson-item-progress.lesson-item-progress')
          .delete({ documentId: row.documentId });
      }

      ctx.body = { data: { removed: existing.length } };
    },
  })
);

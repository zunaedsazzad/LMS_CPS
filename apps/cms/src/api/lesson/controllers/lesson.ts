/**
 * Lesson controller.
 *
 * Every mutation resolves `curriculum.manage` **for the course being touched**.
 * The route policy only proves the caller authors content somewhere, which says
 * nothing about the course they are pointing at.
 */
import { factories } from '@strapi/strapi';
import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { Context } from 'koa';

import { requireCourseCapability } from '../../../lib/guards';
import { appendKey, keyForMove, sortByOrder } from '../../../lib/sort-order';

const { ValidationError, NotFoundError } = errors;

/** The course a lesson belongs to, or null. */
async function courseOf(strapi: Core.Strapi, lessonId: string) {
  const lesson = await strapi.documents('api::lesson.lesson').findOne({
    documentId: lessonId,
    populate: { course: { fields: ['documentId'] } },
  });
  return (
    ((lesson as { course?: { documentId?: string } } | null)?.course?.documentId) ?? null
  );
}

export default factories.createCoreController('api::lesson.lesson', ({ strapi }) => ({
  /** `POST /lessons` — appends to the end of the course's list. */
  async create(ctx: Context) {
    const body = (ctx.request.body as { data?: { name?: unknown; course?: unknown } })?.data ?? {};
    const courseDocumentId = typeof body.course === 'string' ? body.course : undefined;
    const name = typeof body.name === 'string' ? body.name.trim() : '';

    if (!courseDocumentId) throw new ValidationError('A course is required');
    if (!name) throw new ValidationError('A lesson name is required');

    await requireCourseCapability(strapi, ctx, courseDocumentId, 'curriculum.manage');

    const siblings = await strapi.documents('api::lesson.lesson').findMany({
      filters: { course: { documentId: courseDocumentId } },
      fields: ['sortOrder'],
      limit: 500,
    });

    const created = await strapi.documents('api::lesson.lesson').create({
      data: {
        name,
        course: courseDocumentId,
        // Appended, never inserted: a new lesson belongs at the end of the list
        // the author is looking at.
        sortOrder: appendKey(siblings as { documentId: string; sortOrder: string }[]),
        isHidden: false,
      },
    });

    ctx.body = { data: created };
  },

  async update(ctx: Context) {
    const lessonId = ctx.params.id as string;
    const courseDocumentId = await courseOf(strapi, lessonId);
    if (!courseDocumentId) throw new NotFoundError('Lesson not found');

    await requireCourseCapability(strapi, ctx, courseDocumentId, 'curriculum.manage');

    const body = (ctx.request.body as { data?: { name?: unknown; isHidden?: unknown } })?.data ?? {};
    const data: Record<string, unknown> = {};

    if (typeof body.name === 'string') {
      const name = body.name.trim();
      if (!name) throw new ValidationError('A lesson name is required');
      data.name = name;
    }
    if (typeof body.isHidden === 'boolean') data.isHidden = body.isHidden;
    if (Object.keys(data).length === 0) throw new ValidationError('Nothing to update');

    ctx.body = {
      data: await strapi.documents('api::lesson.lesson').update({ documentId: lessonId, data }),
    };
  },

  async delete(ctx: Context) {
    const lessonId = ctx.params.id as string;
    const courseDocumentId = await courseOf(strapi, lessonId);
    if (!courseDocumentId) throw new NotFoundError('Lesson not found');

    await requireCourseCapability(strapi, ctx, courseDocumentId, 'curriculum.manage');

    /*
     * Items are removed explicitly, and their progress rows before them.
     * Strapi does not cascade a relation for us, so a lesson deleted while its
     * items survive leaves them orphaned — still returned by course-scoped
     * queries, pointing at a lesson that no longer exists.
     */
    const items = await strapi.documents('api::lesson-item.lesson-item').findMany({
      filters: { lesson: { documentId: lessonId } },
      fields: ['documentId'],
      limit: 500,
    });

    for (const item of items) {
      const progress = await strapi
        .documents('api::lesson-item-progress.lesson-item-progress')
        .findMany({
          filters: { lessonItem: { documentId: item.documentId } },
          fields: ['documentId'],
          limit: 1000,
        });
      for (const row of progress) {
        await strapi
          .documents('api::lesson-item-progress.lesson-item-progress')
          .delete({ documentId: row.documentId });
      }
      await strapi
        .documents('api::lesson-item.lesson-item')
        .delete({ documentId: item.documentId });
    }

    await strapi.documents('api::lesson.lesson').delete({ documentId: lessonId });
    ctx.body = { data: { deleted: true, itemsRemoved: items.length } };
  },

  /**
   * `PUT /lessons/reorder` — moves one lesson to one index.
   *
   * Rewrites exactly one row. The whole reason `sortOrder` is a fractional
   * index rather than an integer is that this never has to renumber the list.
   */
  async reorder(ctx: Context) {
    const body = ctx.request.body as {
      courseId?: unknown;
      lessonId?: unknown;
      toIndex?: unknown;
    };

    const courseDocumentId = typeof body.courseId === 'string' ? body.courseId : undefined;
    const lessonId = typeof body.lessonId === 'string' ? body.lessonId : undefined;
    const toIndex = typeof body.toIndex === 'number' ? body.toIndex : undefined;

    if (!courseDocumentId || !lessonId || toIndex === undefined) {
      throw new ValidationError('courseId, lessonId and toIndex are required');
    }

    await requireCourseCapability(strapi, ctx, courseDocumentId, 'curriculum.manage');

    const siblings = (await strapi.documents('api::lesson.lesson').findMany({
      filters: { course: { documentId: courseDocumentId } },
      fields: ['sortOrder'],
      limit: 500,
    })) as { documentId: string; sortOrder: string }[];

    const sortOrder = keyForMove(siblings, lessonId, toIndex);
    // Null means the lesson is not in this course's list — a cross-course move
    // attempt, which must 404 rather than silently write a key.
    if (!sortOrder) throw new NotFoundError('Lesson not found in this course');

    await strapi
      .documents('api::lesson.lesson')
      .update({ documentId: lessonId, data: { sortOrder } });

    ctx.body = {
      data: sortByOrder(
        siblings.map((row) => (row.documentId === lessonId ? { ...row, sortOrder } : row))
      ).map((row) => row.documentId),
    };
  },
}));

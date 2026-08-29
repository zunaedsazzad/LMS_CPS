/**
 * Grading controller — the marker's side.
 *
 * Scoped by `grading.manage`, which is a PER-COURSE capability. A Content
 * Manager holds content authority and no people authority, so they never reach
 * these routes even though they may author the very assessment being marked.
 *
 * A grader is shown the answer key. That is the one audience besides the author
 * who may see it, and it is why every handler here resolves the course from the
 * row it was asked about and gates on that course — never on a course id the
 * caller supplied alongside it.
 */
import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { Context } from 'koa';

import type { AttemptGradeState, AttemptStatus } from '../../../lib/assessment-types';
import {
  ATTEMPT_FIELDS,
  finalizeExpiredForItem,
  finalizeIfExpired,
  loadPlacement,
  loadResponses,
  recomputeAttempt,
  type AttemptRow,
} from '../../../lib/attempts';
import { requireCourseCapability, requireViewer } from '../../../lib/guards';
import { staffedCourseIds } from '../../../lib/permissions';

const { ValidationError, NotFoundError, ForbiddenError } = errors;

/** The courses this viewer may grade in. `null` means every course. */
async function gradableCourseIds(strapi: Core.Strapi, ctx: Context): Promise<string[] | null> {
  const viewer = requireViewer(ctx);
  if (viewer.role === 'admin') return null;
  // Deliberately not content_manager: content authority is not people authority.
  if (viewer.role !== 'instructor') throw new ForbiddenError('Requires grading access');
  return staffedCourseIds(strapi, viewer, 'grading.manage');
}

interface AttemptWithUser extends AttemptRow {
  lessonItem?: { documentId: string };
}

async function attemptsForItem(strapi: Core.Strapi, itemId: string): Promise<AttemptRow[]> {
  return (await strapi.documents('api::assessment-attempt.assessment-attempt').findMany({
    filters: { lessonItemDocumentId: itemId },
    fields: [...ATTEMPT_FIELDS],
    limit: 1000,
  })) as unknown as AttemptRow[];
}

/** Counts that describe a placement's marking state, from its attempts. */
function summarize(attempts: AttemptRow[], enrolled: number) {
  const settled = attempts.filter((attempt) => attempt.status !== 'in_progress');
  return {
    enrolled,
    attempted: attempts.length,
    inProgress: attempts.length - settled.length,
    submitted: settled.length,
    toGrade: settled.filter((attempt) => attempt.gradeState !== 'graded').length,
    graded: settled.filter((attempt) => attempt.gradeState === 'graded').length,
    published: settled.filter((attempt) => attempt.resultPublished).length,
  };
}

async function enrolledCount(strapi: Core.Strapi, courseId: string): Promise<number> {
  const rows = await strapi.documents('api::course-enrollment.course-enrollment').findMany({
    filters: { courseDocumentId: courseId, status: 'active' },
    fields: ['documentId'],
    limit: 2000,
  });
  return rows.length;
}

export default ({ strapi }: { strapi: Core.Strapi }) => ({
  /**
   * `GET /grading/placements` — every assessment placement this grader owns.
   *
   * Filtered by `mode`, because marking a timed exam and marking an assignment
   * are two different jobs on two different screens, and a grader looking for
   * one should not have to pick it out of the other.
   */
  async placements(ctx: Context) {
    const courseIds = await gradableCourseIds(strapi, ctx);
    if (courseIds !== null && courseIds.length === 0) {
      ctx.body = { data: [], meta: { total: 0 } };
      return;
    }

    const mode = ctx.query.mode === 'assignment' ? 'assignment' : ctx.query.mode === 'exam' ? 'exam' : null;

    const items = (await strapi.documents('api::lesson-item.lesson-item').findMany({
      filters: {
        itemType: 'assessment',
        ...(mode ? { assessmentMode: mode } : {}),
        ...(courseIds ? { course: { documentId: { $in: courseIds } } } : {}),
      },
      fields: ['title', 'assessmentMode', 'submissionEndsAt', 'scheduledDate', 'createdAt'],
      populate: {
        course: { fields: ['documentId', 'name', 'label', 'slug', 'archivedAt'] },
        lesson: { fields: ['documentId', 'name'] },
        assessment: { fields: ['documentId', 'title'] },
      },
      limit: 500,
    })) as Record<string, any>[];

    const enrolledByCourse = new Map<string, number>();
    const rows = [];

    for (const item of items) {
      const courseId = item.course?.documentId ?? null;
      if (!courseId) continue;

      if (!enrolledByCourse.has(courseId)) {
        enrolledByCourse.set(courseId, await enrolledCount(strapi, courseId));
      }

      // Settle stale attempts before counting, so "to grade" is a real number
      // rather than one that shrinks the moment somebody opens the roster.
      await finalizeExpiredForItem(strapi, item.documentId);
      const attempts = await attemptsForItem(strapi, item.documentId);

      rows.push({
        itemId: item.documentId,
        title: item.title || item.assessment?.title || 'Untitled assessment',
        assessmentId: item.assessment?.documentId ?? null,
        assessmentTitle: item.assessment?.title ?? null,
        mode: item.assessmentMode === 'assignment' ? 'assignment' : 'exam',
        courseId,
        courseName: item.course?.name ?? 'Untitled course',
        courseLabel: item.course?.label ?? null,
        courseArchivedAt: item.course?.archivedAt ?? null,
        lessonId: item.lesson?.documentId ?? null,
        lessonName: item.lesson?.name ?? 'Untitled lesson',
        submissionEndsAt: item.submissionEndsAt ?? null,
        scheduledDate: item.scheduledDate ?? null,
        createdAt: item.createdAt,
        stats: summarize(attempts, enrolledByCourse.get(courseId) ?? 0),
      });
    }

    ctx.body = { data: rows, meta: { total: rows.length } };
  },

  /**
   * `GET /lesson-items/:documentId/roster` — every enrolled student and their attempt.
   *
   * Built from the ENROLMENT list, not from the attempts: a student who never
   * started is the row a grader most needs to see, and an attempt-driven list
   * cannot show someone who has no attempt.
   */
  async roster(ctx: Context) {
    const itemId = ctx.params.documentId as string;
    const placement = await loadPlacement(strapi, itemId);
    if (!placement || placement.itemType !== 'assessment') {
      throw new NotFoundError('This item is not an assessment');
    }
    await requireCourseCapability(strapi, ctx, placement.courseId ?? undefined, 'grading.manage');

    await finalizeExpiredForItem(strapi, itemId);

    /*
     * Ids only. Names and emails live in Better Auth, which is the web app's
     * database and not this one — the roster is joined to them there rather
     * than duplicating identity into Strapi to save a hop.
     */
    const enrollments = (await strapi
      .documents('api::course-enrollment.course-enrollment')
      .findMany({
        filters: { courseDocumentId: placement.courseId ?? undefined, status: 'active' },
        fields: ['userId'],
        limit: 2000,
      })) as { userId: string }[];

    const attempts = await attemptsForItem(strapi, itemId);
    const byUser = new Map(attempts.map((attempt) => [attempt.userId, attempt]));

    const items = enrollments.map((enrollment) => {
      const attempt = byUser.get(enrollment.userId) ?? null;
      return {
        userId: enrollment.userId,
        attempt: attempt
          ? {
              attemptId: attempt.documentId,
              status: attempt.status,
              gradeState: attempt.gradeState,
              pointsEarned: Number(attempt.pointsEarned),
              maxPoints: Number(attempt.maxPoints),
              answeredQuestions: attempt.answeredQuestions,
              totalQuestions: attempt.totalQuestions,
              submittedAt: attempt.submittedAt,
              resultPublished: attempt.resultPublished,
              isLate: attempt.isLate,
            }
          : null,
      };
    });

    /*
     * An attempt from someone no longer on the roster still has to be markable
     * — removing a student must not orphan work they already submitted.
     */
    const enrolledIds = new Set(enrollments.map((enrollment) => enrollment.userId));
    for (const attempt of attempts) {
      if (enrolledIds.has(attempt.userId)) continue;
      items.push({
        userId: attempt.userId,
        attempt: {
          attemptId: attempt.documentId,
          status: attempt.status,
          gradeState: attempt.gradeState,
          pointsEarned: Number(attempt.pointsEarned),
          maxPoints: Number(attempt.maxPoints),
          answeredQuestions: attempt.answeredQuestions,
          totalQuestions: attempt.totalQuestions,
          submittedAt: attempt.submittedAt,
          resultPublished: attempt.resultPublished,
          isLate: attempt.isLate,
        },
      });
    }

    ctx.body = {
      data: items,
      meta: {
        mode: placement.mode,
        title: placement.title || placement.assessmentTitle || 'Untitled assessment',
        courseId: placement.courseId,
        submissionEndsAt: placement.submissionEndsAt,
        resultVisibility: placement.resultVisibility,
        stats: summarize(attempts, enrollments.length),
      },
    };
  },

  /**
   * `GET /grading/attempts/:documentId` — one attempt, with the key.
   *
   * The snapshot is sent whole, `scoringKey` included. That is the difference
   * between this and every taker-facing endpoint, and the course capability
   * check above is the only thing separating the two.
   */
  async attempt(ctx: Context) {
    const attemptId = ctx.params.documentId as string;

    const loaded = (await strapi
      .documents('api::assessment-attempt.assessment-attempt')
      .findOne({
        documentId: attemptId,
        fields: [...ATTEMPT_FIELDS],
        populate: { lessonItem: { fields: ['documentId'] }, course: { fields: ['documentId'] } },
      })) as (AttemptWithUser & { course?: { documentId: string } }) | null;
    if (!loaded) throw new NotFoundError('Attempt not found');

    // The course comes from the attempt, never from the request. A caller who
    // may grade course A must not reach an attempt in course B by naming A.
    await requireCourseCapability(
      strapi,
      ctx,
      loaded.course?.documentId ?? undefined,
      'grading.manage'
    );

    const attempt = await finalizeIfExpired(strapi, loaded);
    const responses = await loadResponses(strapi, attemptId);
    const placement = loaded.lessonItem?.documentId
      ? await loadPlacement(strapi, loaded.lessonItem.documentId)
      : null;

    ctx.body = {
      data: {
        attemptId,
        userId: attempt.userId,
        status: attempt.status,
        gradeState: attempt.gradeState,
        pointsEarned: Number(attempt.pointsEarned),
        maxPoints: Number(attempt.maxPoints),
        submittedAt: attempt.submittedAt,
        startedAt: attempt.startedAt,
        isLate: attempt.isLate,
        resultPublished: attempt.resultPublished,
        answeredQuestions: attempt.answeredQuestions,
        totalQuestions: attempt.totalQuestions,
        mode: placement?.mode ?? 'exam',
        itemId: loaded.lessonItem?.documentId ?? null,
        title: attempt.snapshot.title,
        questions: attempt.snapshot.questions,
        responses: responses.map((response) => ({
          responseId: response.documentId,
          questionId: response.questionId,
          questionType: response.questionType,
          responseText: response.responseText,
          selectedOptionIds: Array.isArray(response.selectedOptionIds)
            ? response.selectedOptionIds
            : [],
          files: (response.files ?? []).map((file) => ({
            id: file.id,
            url: file.url,
            fileName: file.name,
            mime: file.mime ?? null,
            bytes: Math.round(Number(file.size ?? 0) * 1024),
          })),
          gradeState: response.gradeState,
          isCorrect: response.isCorrect,
          pointsEarned: response.pointsEarned === null ? null : Number(response.pointsEarned),
          maxPoints: Number(response.maxPoints),
          graderNote: response.graderNote,
          gradedAt: response.gradedAt,
        })),
      },
    };
  },

  /**
   * `PUT /grading/responses/:documentId` — marks one answer.
   *
   * An explicit mark wins and is clamped to the slot's maximum. Where the
   * grader only says right or wrong, the mark is derived from that — full marks
   * or none — because a correctness toggle that left the score at zero would
   * silently disagree with itself.
   */
  async gradeResponse(ctx: Context) {
    const responseId = ctx.params.documentId as string;
    const body = (ctx.request.body as { data?: Record<string, unknown> })?.data ?? {};
    const viewer = requireViewer(ctx);

    const response = (await strapi
      .documents('api::assessment-response.assessment-response')
      .findOne({
        documentId: responseId,
        fields: ['questionId', 'pointsEarned'],
        populate: { attempt: { fields: ['documentId'] } },
      })) as Record<string, any> | null;
    if (!response?.attempt?.documentId) throw new NotFoundError('Response not found');

    const attempt = (await strapi
      .documents('api::assessment-attempt.assessment-attempt')
      .findOne({
        documentId: response.attempt.documentId,
        fields: ['snapshot'],
        populate: { course: { fields: ['documentId'] } },
      })) as Record<string, any> | null;
    if (!attempt) throw new NotFoundError('Attempt not found');

    await requireCourseCapability(
      strapi,
      ctx,
      attempt.course?.documentId ?? undefined,
      'grading.manage'
    );

    const question = (attempt.snapshot?.questions ?? []).find(
      (candidate: { questionId: string }) => candidate.questionId === response.questionId
    );
    if (!question) throw new NotFoundError('Question not found in this attempt');

    const maxPoints = question.graded ? Number(question.points) : 0;

    const isCorrect =
      body.isCorrect === null || typeof body.isCorrect === 'boolean'
        ? (body.isCorrect as boolean | null)
        : undefined;

    const data: Record<string, unknown> = {
      gradeState: 'manually_graded',
      gradedByUserId: viewer.id,
      gradedAt: new Date().toISOString(),
    };
    if (isCorrect !== undefined) data.isCorrect = isCorrect;
    if (body.graderNote !== undefined) {
      const note = typeof body.graderNote === 'string' ? body.graderNote.trim() : '';
      data.graderNote = note || null;
    }

    if (body.pointsEarned !== undefined && body.pointsEarned !== null) {
      const points = Number(body.pointsEarned);
      if (!Number.isFinite(points)) throw new ValidationError('Points must be a number');
      data.pointsEarned = Math.max(0, Math.min(maxPoints, Math.round(points * 100) / 100));
    } else if (isCorrect === true) {
      data.pointsEarned = maxPoints;
    } else if (isCorrect === false) {
      data.pointsEarned = 0;
    } else if (response.pointsEarned === null) {
      data.pointsEarned = 0;
    }

    await strapi
      .documents('api::assessment-response.assessment-response')
      .update({ documentId: responseId, data: data as never });

    // The attempt's totals and grade state are derived, so they are recomputed
    // here rather than adjusted — an increment would drift the moment a grader
    // changed their mind about a mark they had already given.
    const recomputed = await recomputeAttempt(strapi, response.attempt.documentId);

    ctx.body = {
      data: {
        pointsEarned: Number(recomputed?.pointsEarned ?? 0),
        maxPoints: Number(recomputed?.maxPoints ?? 0),
        gradeState: (recomputed?.gradeState ?? 'pending') as AttemptGradeState,
      },
    };
  },

  /** `POST /grading/attempts/:documentId/publish` — releases one result. */
  async publishAttempt(ctx: Context) {
    const attemptId = ctx.params.documentId as string;
    const body = (ctx.request.body as { data?: Record<string, unknown> })?.data ?? {};
    const published = body.published !== false;

    const attempt = (await strapi
      .documents('api::assessment-attempt.assessment-attempt')
      .findOne({
        documentId: attemptId,
        fields: ['status'],
        populate: { course: { fields: ['documentId'] } },
      })) as Record<string, any> | null;
    if (!attempt) throw new NotFoundError('Attempt not found');

    await requireCourseCapability(
      strapi,
      ctx,
      attempt.course?.documentId ?? undefined,
      'grading.manage'
    );

    await strapi
      .documents('api::assessment-attempt.assessment-attempt')
      .update({ documentId: attemptId, data: { resultPublished: published } as never });

    ctx.body = { data: { attemptId, resultPublished: published } };
  },

  /**
   * `POST /lesson-items/:documentId/publish-results` — releases the whole cohort.
   *
   * In-progress attempts are skipped. Publishing a result for a paper still
   * being written would show a student a score for work they have not finished.
   */
  async publishPlacement(ctx: Context) {
    const itemId = ctx.params.documentId as string;
    const body = (ctx.request.body as { data?: Record<string, unknown> })?.data ?? {};
    const published = body.published !== false;

    const placement = await loadPlacement(strapi, itemId);
    if (!placement || placement.itemType !== 'assessment') {
      throw new NotFoundError('This item is not an assessment');
    }
    await requireCourseCapability(strapi, ctx, placement.courseId ?? undefined, 'grading.manage');

    const attempts = (await strapi
      .documents('api::assessment-attempt.assessment-attempt')
      .findMany({
        filters: { lessonItemDocumentId: itemId, status: { $ne: 'in_progress' } },
        fields: ['documentId'],
        limit: 1000,
      })) as { documentId: string }[];

    for (const attempt of attempts) {
      await strapi
        .documents('api::assessment-attempt.assessment-attempt')
        .update({ documentId: attempt.documentId, data: { resultPublished: published } as never });
    }

    ctx.body = { data: { updated: attempts.length, resultPublished: published } };
  },
});

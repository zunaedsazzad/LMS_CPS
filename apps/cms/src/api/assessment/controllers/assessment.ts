/**
 * Assessment controller — the authoring side of the library.
 *
 * ⚠️ `scoringKey` is `private` on the schema, so the generated CRUD strips it
 * from every response. That is deliberate and must stay: it means no amount of
 * `?populate=` on a generic route can hand a learner the answer key.
 *
 * The author still has to see their own key, so `builder` exists — a custom
 * endpoint that assigns `ctx.body` directly (bypassing the sanitiser) and is
 * gated by `can-author-content`. It is the ONLY route that returns a key, which
 * is a short list to audit.
 */
import { factories } from '@strapi/strapi';
import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { Context } from 'koa';

import { collectQuestionIssues } from '../../../lib/assessment-content';
import { loadQuestions, toSnapshotQuestion } from '../../../lib/attempts';

const { NotFoundError } = errors;

/** Every placement of this assessment, with the course it sits in. */
async function loadPlacements(strapi: Core.Strapi, assessmentId: string) {
  const items = (await strapi.documents('api::lesson-item.lesson-item').findMany({
    filters: { assessment: { documentId: assessmentId } },
    fields: ['title', 'assessmentMode', 'submissionEndsAt', 'createdAt'],
    populate: {
      lesson: { fields: ['documentId', 'name'] },
      course: { fields: ['documentId', 'name', 'label', 'slug', 'archivedAt'] },
    },
    limit: 500,
  })) as Record<string, any>[];

  return items.map((item) => ({
    itemId: item.documentId,
    itemTitle: item.title ?? null,
    mode: item.assessmentMode === 'assignment' ? 'assignment' : 'exam',
    submissionEndsAt: item.submissionEndsAt ?? null,
    lessonId: item.lesson?.documentId ?? null,
    lessonName: item.lesson?.name ?? 'Untitled lesson',
    courseId: item.course?.documentId ?? null,
    courseName: item.course?.name ?? 'Untitled course',
    courseLabel: item.course?.label ?? null,
    courseSlug: item.course?.slug ?? null,
    courseArchivedAt: item.course?.archivedAt ?? null,
    createdAt: item.createdAt,
  }));
}

export default factories.createCoreController('api::assessment.assessment', ({ strapi }) => ({
  /**
   * `GET /assessments/:documentId/builder` — everything the question editor needs.
   *
   * Returns the answer key alongside each question, and the per-question issue
   * list computed by the SAME function the server enforces on save and again
   * when a snapshot is built. One rule, three call sites: an author cannot see
   * a green form the server would then reject.
   */
  async builder(ctx: Context) {
    const assessmentId = ctx.params.documentId as string;

    const assessment = (await strapi.documents('api::assessment.assessment').findOne({
      documentId: assessmentId,
      fields: ['title', 'description', 'createdByUserId', 'createdAt', 'updatedAt'],
    })) as Record<string, any> | null;
    if (!assessment) throw new NotFoundError('Assessment not found');

    const rows = await loadQuestions(strapi, assessmentId);
    const questions = rows.map((row) => {
      const question = toSnapshotQuestion(row);
      return {
        documentId: question.questionId,
        questionType: question.type,
        prompt: question.prompt,
        options: question.options,
        answerMode: question.answerMode,
        settings: question.settings,
        scoringKey: question.scoringKey,
        feedback: question.feedback,
        required: question.required,
        graded: question.graded,
        points: question.points,
        sortOrder: question.sortOrder,
        issues: collectQuestionIssues({
          type: question.type,
          prompt: question.prompt,
          options: question.options,
          answerMode: question.answerMode,
          scoringKey: question.scoringKey,
        }),
      };
    });

    const placements = await loadPlacements(strapi, assessmentId);

    ctx.body = {
      data: {
        documentId: assessmentId,
        title: assessment.title,
        description: assessment.description ?? null,
        createdAt: assessment.createdAt,
        updatedAt: assessment.updatedAt,
        questions,
        placementCount: placements.length,
      },
    };
  },

  /**
   * `GET /assessments/library` — the list, already shaped.
   *
   * ⚠️ This deliberately does NOT follow the content library's pattern, where
   * the web app queries Strapi directly and shapes the rows itself. It cannot:
   * "is this assessment ready to sit" depends on the answer key, and the key is
   * private precisely so it never leaves this process. Shaping here is what
   * lets the list say *ready* or *3 questions incomplete* without publishing
   * the thing that decides it.
   */
  async library(ctx: Context) {
    const search = typeof ctx.query.search === 'string' ? ctx.query.search.trim() : '';

    const assessments = (await strapi.documents('api::assessment.assessment').findMany({
      filters: {
        archivedAt: { $null: true },
        ...(search ? { title: { $containsi: search } } : {}),
      },
      fields: ['title', 'description', 'createdAt', 'updatedAt'],
      limit: 500,
    })) as Record<string, any>[];

    const rows = [];
    let totalQuestions = 0;
    let awaitingGrading = 0;

    for (const assessment of assessments) {
      const questions = (await loadQuestions(strapi, assessment.documentId)).map(toSnapshotQuestion);

      const incompleteCount = questions.filter(
        (question) =>
          collectQuestionIssues({
            type: question.type,
            prompt: question.prompt,
            options: question.options,
            answerMode: question.answerMode,
            scoringKey: question.scoringKey,
          }).length > 0
      ).length;

      const placements = (await strapi.documents('api::lesson-item.lesson-item').findMany({
        filters: { assessment: { documentId: assessment.documentId } },
        fields: ['documentId'],
        limit: 500,
      })) as { documentId: string }[];

      const attempts = (await strapi
        .documents('api::assessment-attempt.assessment-attempt')
        .findMany({
          filters: {
            assessment: { documentId: assessment.documentId },
            status: { $ne: 'in_progress' },
          },
          fields: ['gradeState'],
          limit: 1000,
        })) as { gradeState: string }[];

      totalQuestions += questions.length;
      awaitingGrading += attempts.filter((attempt) => attempt.gradeState !== 'graded').length;

      rows.push({
        documentId: assessment.documentId,
        title: assessment.title,
        description: assessment.description ?? null,
        questionCount: questions.length,
        totalPoints: questions
          .filter((question) => question.graded)
          .reduce((sum, question) => sum + question.points, 0),
        incompleteCount,
        placementCount: placements.length,
        submissionCount: attempts.length,
        createdAt: assessment.createdAt,
        updatedAt: assessment.updatedAt,
      });
    }

    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;

    ctx.body = {
      data: rows,
      meta: {
        total: rows.length,
        /*
         * The band answers "what is in the library overall" and ignores the
         * search above it. A total that moves as you type is not a total.
         */
        overview: {
          totalAssessments: rows.length,
          totalQuestions,
          placed: rows.filter((row) => row.placementCount > 0).length,
          unused: rows.filter((row) => row.placementCount === 0).length,
          awaitingGrading,
          addedLast30: rows.filter((row) => new Date(row.createdAt).getTime() >= cutoff).length,
        },
      },
    };
  },

  /** `GET /assessments/:documentId/placements` — where this assessment is used. */
  async placements(ctx: Context) {
    const assessmentId = ctx.params.documentId as string;
    const placements = await loadPlacements(strapi, assessmentId);
    const courseCount = new Set(placements.map((placement) => placement.courseId)).size;
    ctx.body = { data: placements, meta: { total: placements.length, courseCount } };
  },

  /**
   * `GET /assessments/:documentId/deletion-impact` — what deleting would destroy.
   *
   * Counted live rather than cached, because it is the number a confirmation
   * dialog states, and a stale one would understate a cascade nobody can undo.
   */
  async deletionImpact(ctx: Context) {
    const assessmentId = ctx.params.documentId as string;
    const placements = await loadPlacements(strapi, assessmentId);

    const attempts = (await strapi
      .documents('api::assessment-attempt.assessment-attempt')
      .findMany({
        filters: { assessment: { documentId: assessmentId } },
        fields: ['userId', 'status'],
        limit: 1000,
      })) as { userId: string; status: string }[];

    ctx.body = {
      data: {
        placements: placements.length,
        courses: new Set(placements.map((placement) => placement.courseId)).size,
        lessons: new Set(placements.map((placement) => placement.lessonId)).size,
        attempts: attempts.length,
        students: new Set(attempts.map((attempt) => attempt.userId)).size,
        submitted: attempts.filter((attempt) => attempt.status !== 'in_progress').length,
      },
    };
  },

  /**
   * `DELETE /assessments/:documentId` — the assessment and everything hanging off it.
   *
   * The cascade is explicit because Strapi will not run one for us, and the
   * order matters: responses, then attempts, then placements, then the
   * assessment. Deleting the assessment first would leave attempts holding a
   * snapshot of something that no longer exists — gradeable rows pointing at a
   * ghost, which is worse than either outcome.
   */
  async delete(ctx: Context) {
    const assessmentId = ctx.params.documentId as string;

    const attempts = (await strapi
      .documents('api::assessment-attempt.assessment-attempt')
      .findMany({
        filters: { assessment: { documentId: assessmentId } },
        fields: ['documentId'],
        limit: 1000,
      })) as { documentId: string }[];

    for (const attempt of attempts) {
      const responses = (await strapi
        .documents('api::assessment-response.assessment-response')
        .findMany({
          filters: { attempt: { documentId: attempt.documentId } },
          fields: ['documentId'],
          limit: 500,
        })) as { documentId: string }[];

      for (const response of responses) {
        await strapi
          .documents('api::assessment-response.assessment-response')
          .delete({ documentId: response.documentId });
      }

      await strapi
        .documents('api::assessment-attempt.assessment-attempt')
        .delete({ documentId: attempt.documentId });
    }

    const placements = (await strapi.documents('api::lesson-item.lesson-item').findMany({
      filters: { assessment: { documentId: assessmentId } },
      fields: ['documentId'],
      limit: 500,
    })) as { documentId: string }[];

    for (const placement of placements) {
      await strapi
        .documents('api::lesson-item.lesson-item')
        .delete({ documentId: placement.documentId });
    }

    // Questions are owned by the assessment and go with it.
    const questions = (await strapi
      .documents('api::assessment-question.assessment-question')
      .findMany({
        filters: { assessment: { documentId: assessmentId } },
        fields: ['documentId'],
        limit: 500,
      })) as { documentId: string }[];

    for (const question of questions) {
      await strapi
        .documents('api::assessment-question.assessment-question')
        .delete({ documentId: question.documentId });
    }

    await strapi.documents('api::assessment.assessment').delete({ documentId: assessmentId });

    ctx.body = {
      data: {
        deleted: true,
        placementsRemoved: placements.length,
        attemptsRemoved: attempts.length,
      },
    };
  },
}));

/**
 * Attempt controller — the learner's side.
 *
 * ⚠️ Nothing here may send a `scoringKey` to the person sitting the paper.
 * Every question that reaches a taker goes through `projectQuestionForTaker`,
 * and the result endpoint reveals the key only when the placement's visibility
 * matrix says so.
 *
 * Access is checked ONCE, at start, by running the same curriculum ladder the
 * course page runs. Saving an answer does not re-run it: the attempt's own
 * existence is the proof that it was passed, and re-deriving it on every
 * keystroke would let a schedule that lapsed mid-exam lock a student out of the
 * paper they are already sitting.
 */
import { factories } from '@strapi/strapi';
import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { Context } from 'koa';

import {
  autoGradeResponse,
  isResponseAnswered,
  projectQuestionForTaker,
  readFileIds,
  validateResponseInput,
} from '../../../lib/assessment-content';
import type { AnswerFileRef, QuestionScoringKey } from '../../../lib/assessment-types';
import { anyResultVisible } from '../../../lib/assessment-types';
import {
  ATTEMPT_FIELDS,
  buildSnapshot,
  finalizeAttempt,
  finalizeIfExpired,
  isExpired,
  loadPlacement,
  loadResponses,
  maxPointsOf,
  recomputeAttempt,
  resolveVisibilityWindow,
  type AttemptRow,
  type Placement,
} from '../../../lib/attempts';
import { loadCompletedItemIds, loadLessonTree, shapeCurriculum } from '../../../lib/curriculum';
import { refuse, requireViewer } from '../../../lib/guards';
import { getCoursePermissions } from '../../../lib/permissions';

const { ValidationError, NotFoundError } = errors;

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
 * Whether this viewer may open this placement, decided by the curriculum ladder
 * itself rather than a second copy of its rules.
 *
 * Running the whole shaper for one item is more work than a bespoke check, and
 * that is the trade being made deliberately: sequential gating depends on every
 * other item's completion, so a "cheap" version would have to re-derive the
 * frontier — and a divergence between the two would show as an item a learner
 * can open from one screen and not another.
 */
async function assertItemOpen(
  strapi: Core.Strapi,
  ctx: Context,
  placement: Placement
): Promise<{ userId: string; isCourseStaff: boolean }> {
  const viewer = requireViewer(ctx);
  if (!placement.courseId) throw new NotFoundError('This item is not attached to a course');

  const course = (await strapi.documents('api::course.course').findOne({
    documentId: placement.courseId,
    fields: [...COURSE_ACCESS_FIELDS],
  })) as Record<string, any> | null;
  if (!course) throw new NotFoundError('Course not found');

  const permissions = await getCoursePermissions(strapi, viewer, placement.courseId);
  const lessons = await loadLessonTree(strapi, placement.courseId);
  const completed = permissions.isCourseStaff
    ? new Set<string>()
    : await loadCompletedItemIds(strapi, placement.courseId, viewer.id);

  const { lessons: shaped } = shapeCurriculum(
    lessons,
    permissions,
    course as never,
    completed,
    Date.now()
  );

  const item = shaped
    .flatMap((lesson) => lesson.items)
    .find((candidate) => candidate.documentId === placement.itemId);

  if (!item) throw new NotFoundError('Item not found');
  if (!item.canAccess) throw refuse('You do not have access to this item');

  return { userId: viewer.id, isCourseStaff: permissions.isCourseStaff };
}

/** The attempt this user holds on this placement, if any. */
async function findAttempt(
  strapi: Core.Strapi,
  itemId: string,
  userId: string
): Promise<AttemptRow | null> {
  const rows = (await strapi.documents('api::assessment-attempt.assessment-attempt').findMany({
    filters: { lessonItemDocumentId: itemId, userId },
    fields: [...ATTEMPT_FIELDS],
    limit: 1,
  })) as unknown as AttemptRow[];
  return rows.at(0) ?? null;
}

function toAnswerFileRefs(
  files: { id: number; url: string; name: string; mime: string; size: number }[] | null | undefined
): AnswerFileRef[] {
  return (files ?? []).map((file) => ({
    id: file.id,
    url: file.url,
    fileName: file.name,
    mime: file.mime ?? null,
    // Strapi records upload size in KB as a decimal; the limits are in bytes.
    bytes: Math.round(Number(file.size ?? 0) * 1024),
  }));
}

/** The attempt as its own taker may see it — questions projected, key stripped. */
async function takerView(strapi: Core.Strapi, attempt: AttemptRow, placement: Placement) {
  const responses = await loadResponses(strapi, attempt.documentId);

  return {
    attemptId: attempt.documentId,
    status: attempt.status,
    startedAt: attempt.startedAt,
    expiresAt: attempt.expiresAt,
    submittedAt: attempt.submittedAt,
    isLate: attempt.isLate,
    totalQuestions: attempt.totalQuestions,
    answeredQuestions: attempt.answeredQuestions,
    maxPoints: Number(attempt.maxPoints),
    title: attempt.snapshot.title,
    mode: placement.mode,
    submissionEndsAt: placement.submissionEndsAt,
    questions: attempt.snapshot.questions.map(projectQuestionForTaker),
    responses: responses.map((response) => ({
      questionId: response.questionId,
      responseText: response.responseText,
      selectedOptionIds: Array.isArray(response.selectedOptionIds)
        ? (response.selectedOptionIds as string[])
        : [],
      files: toAnswerFileRefs(response.files),
    })),
  };
}

export default factories.createCoreController(
  'api::assessment-attempt.assessment-attempt',
  ({ strapi }) => ({
    /**
     * `POST /lesson-items/:documentId/attempt` — start, or resume what is running.
     *
     * One attempt per student, full stop. A finished or expired attempt means
     * the single try is spent; only a live one resumes.
     */
    async start(ctx: Context) {
      const itemId = ctx.params.documentId as string;
      const placement = await loadPlacement(strapi, itemId);
      if (!placement || placement.itemType !== 'assessment' || !placement.assessmentId) {
        throw new NotFoundError('This item is not an assessment');
      }

      const { userId, isCourseStaff } = await assertItemOpen(strapi, ctx, placement);

      /*
       * ⚠️ Staff do not sit assessments; they preview them.
       *
       * The access ladder above admits an admin, a Content Manager and an
       * assigned instructor — correctly, because they must be able to READ the
       * item. Letting that reach here made them takers: a real attempt row, a
       * running timer, a place in the marker's queue and a score against the
       * cohort's average. `preview` below gives them the paper without any of
       * that, and this is the line that keeps the two apart.
       */
      if (isCourseStaff) {
        throw refuse('Staff preview assessments; they do not sit them');
      }

      const now = Date.now();

      if (placement.scheduledDate && now < new Date(placement.scheduledDate).getTime()) {
        throw refuse('This assessment is not open yet');
      }
      if (
        placement.submissionEndsAt &&
        now > new Date(placement.submissionEndsAt).getTime() &&
        !placement.config.allowLate
      ) {
        throw refuse('The submission window has closed');
      }

      const existing = await findAttempt(strapi, itemId, userId);
      if (existing) {
        if (existing.status === 'in_progress' && !isExpired(existing, now)) {
          ctx.body = { data: await takerView(strapi, existing, placement), meta: { resumed: true } };
          return;
        }
        throw refuse('You have already attempted this assessment');
      }

      const snapshot = await buildSnapshot(strapi, placement.assessmentId, placement.config.shuffleQuestions);
      if (!snapshot) throw new NotFoundError('Assessment content not found');
      if (snapshot.questions.length === 0) {
        throw new ValidationError('This assessment has no questions yet');
      }

      /*
       * The clock stops at whichever comes first — the time limit or the close
       * date. Allowing late submission takes the close date out of it, since a
       * deadline that no longer hard-stops anything must not still stop a timer.
       */
      const deadlines: number[] = [];
      if (placement.config.timeLimitMinutes && placement.config.timeLimitMinutes > 0) {
        deadlines.push(now + placement.config.timeLimitMinutes * 60_000);
      }
      if (placement.submissionEndsAt && !placement.config.allowLate) {
        deadlines.push(new Date(placement.submissionEndsAt).getTime());
      }
      const expiresAt = deadlines.length ? new Date(Math.min(...deadlines)).toISOString() : null;

      let created: AttemptRow;
      try {
        created = (await strapi.documents('api::assessment-attempt.assessment-attempt').create({
          data: {
            userId,
            lessonItemDocumentId: itemId,
            lessonItem: itemId,
            course: placement.courseId,
            assessment: placement.assessmentId,
            status: 'in_progress',
            gradeState: 'pending',
            snapshot,
            startedAt: new Date(now).toISOString(),
            expiresAt,
            totalQuestions: snapshot.questions.length,
            answeredQuestions: 0,
            pointsEarned: 0,
            maxPoints: maxPointsOf(snapshot),
            isLate: false,
            resultPublished: false,
          } as never,
          fields: [...ATTEMPT_FIELDS],
        })) as unknown as AttemptRow;
      } catch (error) {
        // The unique index refused a second attempt, which means another
        // request won the race. Whoever got there first owns the attempt —
        // handing back theirs is what makes opening an assignment twice a
        // no-op rather than an error.
        const raced = await findAttempt(strapi, itemId, userId);
        if (raced?.status === 'in_progress' && !isExpired(raced)) {
          ctx.body = { data: await takerView(strapi, raced, placement), meta: { resumed: true } };
          return;
        }
        throw error;
      }

      ctx.body = { data: await takerView(strapi, created, placement), meta: { resumed: false } };
    },

    /**
     * `GET /lesson-items/:documentId/preview` — the paper, for staff.
     *
     * ⚠️ Writes nothing. No attempt row, no timer, no responses, no place in
     * anyone's marking queue — which is the whole point: a preview that created
     * an attempt would put the person who set the paper into the cohort they
     * are measuring.
     *
     * Gated on `curriculum.manage` OR `grading.manage` for this course, because
     * the two reasons to read a paper before a student does are having written
     * it and having to mark it. It runs the SAME `buildSnapshot` a real attempt
     * runs, so what staff see is what a student will get — but the projection is
     * also the same, so `scoringKey` and per-question `feedback` still never
     * leave the CMS. Staff read the key through the builder or the grading
     * endpoints, both of which say so in their own names.
     *
     * Question order is authored order, never shuffled: a preview is for
     * checking the paper, and a random order makes two reads of it disagree.
     */
    async preview(ctx: Context) {
      const itemId = ctx.params.documentId as string;
      const placement = await loadPlacement(strapi, itemId);
      if (!placement || placement.itemType !== 'assessment' || !placement.assessmentId) {
        throw new NotFoundError('This item is not an assessment');
      }
      if (!placement.courseId) throw new NotFoundError('This item is not attached to a course');

      const viewer = requireViewer(ctx);
      const permissions = await getCoursePermissions(strapi, viewer, placement.courseId);
      if (
        !permissions.capabilities['curriculum.manage'] &&
        !permissions.capabilities['grading.manage']
      ) {
        throw refuse('You cannot preview this assessment');
      }

      const snapshot = await buildSnapshot(strapi, placement.assessmentId, false);
      if (!snapshot) throw new NotFoundError('Assessment content not found');

      ctx.body = {
        data: {
          preview: true,
          title: snapshot.title,
          mode: placement.mode,
          submissionEndsAt: placement.submissionEndsAt,
          timeLimitMinutes: placement.config.timeLimitMinutes ?? null,
          totalQuestions: snapshot.questions.length,
          maxPoints: Number(maxPointsOf(snapshot)),
          questions: snapshot.questions.map(projectQuestionForTaker),
        },
      };
    },

    /** `GET /lesson-items/:documentId/attempt` — the caller's attempt, if they have one. */
    async current(ctx: Context) {
      const itemId = ctx.params.documentId as string;
      const placement = await loadPlacement(strapi, itemId);
      if (!placement || placement.itemType !== 'assessment') {
        throw new NotFoundError('This item is not an assessment');
      }

      const viewer = requireViewer(ctx);
      const existing = await findAttempt(strapi, itemId, viewer.id);
      if (!existing) {
        ctx.body = { data: null };
        return;
      }

      // Settled on read: a student who closed the tab past their deadline must
      // come back to a finished attempt, not a timer showing negative numbers.
      const attempt = await finalizeIfExpired(strapi, existing);
      ctx.body = { data: await takerView(strapi, attempt, placement) };
    },

    /**
     * `PUT /assessment-attempts/:documentId/responses` — saves one answer.
     *
     * An answer emptied out deletes its row rather than storing a blank one. A
     * dead record would count towards `answeredQuestions`, satisfy the required
     * gate at submit, and show the grader an empty box to mark.
     */
    async saveResponse(ctx: Context) {
      const attemptId = ctx.params.documentId as string;
      const body = (ctx.request.body as { data?: Record<string, unknown> })?.data ?? {};
      const viewer = requireViewer(ctx);

      const attempt = (await strapi
        .documents('api::assessment-attempt.assessment-attempt')
        .findOne({ documentId: attemptId, fields: [...ATTEMPT_FIELDS] })) as AttemptRow | null;

      if (!attempt || attempt.userId !== viewer.id) throw new NotFoundError('Attempt not found');
      if (attempt.status !== 'in_progress') {
        throw refuse('This attempt is already submitted');
      }
      if (isExpired(attempt)) {
        await finalizeAttempt(strapi, attemptId, 'submitted');
        throw refuse('Time is up — this attempt was submitted automatically');
      }

      const questionId = typeof body.questionId === 'string' ? body.questionId : '';
      const question = attempt.snapshot.questions.find(
        (candidate) => candidate.questionId === questionId
      );
      if (!question) throw new NotFoundError('Question not found in this attempt');

      /*
       * File metadata is read back from the upload table, never from the
       * request. A client that reports its own sizes and names is a client that
       * can claim a 2 KB `.pdf` and attach a 400 MB executable.
       */
      let resolvedFiles: AnswerFileRef[] = [];
      const fileIds = question.type === 'file_upload' ? readFileIds(body.fileIds) : [];
      if (fileIds.length > 0) {
        // The query engine, not the documents API: uploaded files are not
        // documents — they have no `documentId` and no draft/publish pair — so
        // `strapi.documents('plugin::upload.file')` is the wrong accessor for
        // them and does not resolve.
        const uploads = (await strapi.db.query('plugin::upload.file').findMany({
          where: { id: { $in: fileIds } },
          limit: 50,
        })) as Record<string, any>[];
        resolvedFiles = uploads.map((upload) => ({
          id: upload.id,
          url: upload.url,
          fileName: upload.name,
          mime: upload.mime ?? null,
          bytes: Math.round(Number(upload.size ?? 0) * 1024),
        }));
      }

      const input = validateResponseInput(question, body, resolvedFiles);

      const isEmpty =
        (input.type === 'mcq' && input.selectedOptionIds.length === 0) ||
        (input.type === 'written' && input.responseText.trim() === '') ||
        (input.type === 'file_upload' && input.files.length === 0);

      const existing = (await strapi
        .documents('api::assessment-response.assessment-response')
        .findMany({
          filters: { attempt: { documentId: attemptId }, questionId },
          fields: ['documentId'],
          limit: 1,
        })) as { documentId: string }[];
      const current = existing.at(0) ?? null;

      if (isEmpty) {
        if (current) {
          await strapi
            .documents('api::assessment-response.assessment-response')
            .delete({ documentId: current.documentId });
        }
      } else {
        const auto = question.graded ? autoGradeResponse(question, input) : null;

        const data: Record<string, unknown> = {
          attempt: attemptId,
          questionId,
          questionType: question.type,
          responseText: input.type === 'written' ? input.responseText : null,
          selectedOptionIds: input.type === 'mcq' ? input.selectedOptionIds : [],
          files: input.type === 'file_upload' ? input.files.map((file) => file.id) : [],
          gradeState: auto ? 'auto_graded' : 'ungraded',
          isCorrect: auto ? auto.isCorrect : null,
          pointsEarned: auto ? auto.pointsEarned : null,
          maxPoints: question.graded ? question.points : 0,
          answeredAt: new Date().toISOString(),
        };

        if (current) {
          await strapi
            .documents('api::assessment-response.assessment-response')
            .update({ documentId: current.documentId, data: data as never });
        } else {
          await strapi
            .documents('api::assessment-response.assessment-response')
            .create({ data: data as never });
        }
      }

      const updated = await recomputeAttempt(strapi, attemptId);
      ctx.body = {
        data: {
          answeredQuestions: updated?.answeredQuestions ?? 0,
          totalQuestions: attempt.totalQuestions,
        },
      };
    },

    /** `POST /assessment-attempts/:documentId/submit` — hands the paper in. */
    async submit(ctx: Context) {
      const attemptId = ctx.params.documentId as string;
      const viewer = requireViewer(ctx);

      const attempt = (await strapi
        .documents('api::assessment-attempt.assessment-attempt')
        .findOne({ documentId: attemptId, fields: [...ATTEMPT_FIELDS] })) as AttemptRow | null;

      if (!attempt || attempt.userId !== viewer.id) throw new NotFoundError('Attempt not found');
      if (attempt.status !== 'in_progress') throw refuse('Already submitted');

      // A deliberate submit must be complete. Auto-expiry deliberately does not
      // apply this rule — running out of time is not the same act as choosing
      // to hand in, and it must never be blocked.
      const required = attempt.snapshot.questions.filter((question) => question.required);
      if (required.length > 0) {
        const responses = await loadResponses(strapi, attemptId);
        const byQuestion = new Map(responses.map((response) => [response.questionId, response]));
        const missing = required.filter(
          (question) => !isResponseAnswered(question, byQuestion.get(question.questionId))
        );
        if (missing.length > 0) {
          throw new ValidationError(
            `Answer all required questions before submitting (${missing.length} left).`
          );
        }
      }

      const finalized = await finalizeAttempt(strapi, attemptId, 'submitted');
      ctx.body = {
        data: {
          attemptId,
          status: finalized?.status ?? 'submitted',
          gradeState: finalized?.gradeState ?? 'pending',
          isLate: finalized?.isLate ?? false,
        },
      };
    },

    /**
     * `GET /assessment-attempts/:documentId/result` — what the student may see.
     *
     * Every field is gated by the resolved window individually. This is the one
     * place a `scoringKey` may be revealed to a learner, and only when the
     * placement's `correctAnswers` facet is on.
     */
    async result(ctx: Context) {
      const attemptId = ctx.params.documentId as string;
      const viewer = requireViewer(ctx);

      const loaded = (await strapi
        .documents('api::assessment-attempt.assessment-attempt')
        .findOne({
          documentId: attemptId,
          fields: [...ATTEMPT_FIELDS],
          populate: { lessonItem: { fields: ['documentId'] } },
        })) as (AttemptRow & { lessonItem?: { documentId: string } }) | null;

      if (!loaded || loaded.userId !== viewer.id) throw new NotFoundError('Attempt not found');

      const itemId = loaded.lessonItem?.documentId;
      const placement = itemId ? await loadPlacement(strapi, itemId) : null;
      if (!placement) throw new NotFoundError('Placement not found');

      const attempt = await finalizeIfExpired(strapi, loaded);
      const window = resolveVisibilityWindow(placement, attempt);
      const released = anyResultVisible(window);

      const base = {
        attemptId,
        released,
        status: attempt.status,
        gradeState: attempt.gradeState,
        isLate: attempt.isLate,
        submittedAt: attempt.submittedAt,
        visibility: window,
        // Withheld rather than zeroed would be a lie of a different kind; the
        // client reads `visibility.score` to decide whether to show anything.
        pointsEarned: window.score ? Number(attempt.pointsEarned) : 0,
        maxPoints: Number(attempt.maxPoints),
        title: attempt.snapshot.title,
        mode: placement.mode,
      };

      const showBreakdown =
        window.responses || window.correctness || window.correctAnswers || window.feedback;
      if (!released || !showBreakdown) {
        ctx.body = { data: base };
        return;
      }

      const responses = await loadResponses(strapi, attemptId);
      const byQuestion = new Map(responses.map((response) => [response.questionId, response]));

      const correctOf = (key: QuestionScoringKey | null) => {
        if (key?.type === 'mcq') return { type: 'mcq' as const, optionIds: key.mcq.correctOptionIds };
        if (key?.type === 'written') {
          return { type: 'written' as const, modelAnswer: key.written.modelAnswer };
        }
        return undefined;
      };

      ctx.body = {
        data: {
          ...base,
          questions: attempt.snapshot.questions.map(projectQuestionForTaker),
          responses: attempt.snapshot.questions.map((question) => {
            const response = byQuestion.get(question.questionId) ?? null;
            return {
              questionId: question.questionId,
              gradeState: response?.gradeState ?? 'ungraded',
              maxPoints: question.graded ? question.points : 0,
              selectedOptionIds: window.responses
                ? ((response?.selectedOptionIds as string[] | null) ?? [])
                : null,
              responseText: window.responses ? (response?.responseText ?? null) : null,
              files: window.responses ? toAnswerFileRefs(response?.files) : null,
              isCorrect: window.correctness ? (response?.isCorrect ?? null) : null,
              pointsEarned:
                window.correctness && response?.pointsEarned !== null && response?.pointsEarned !== undefined
                  ? Number(response.pointsEarned)
                  : null,
              graderNote: window.feedback ? (response?.graderNote ?? null) : null,
              correct: window.correctAnswers ? correctOf(question.scoringKey) : undefined,
              feedback: window.feedback ? question.feedback : undefined,
            };
          }),
        },
      };
    },
  })
);

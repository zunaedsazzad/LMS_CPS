/**
 * Question controller.
 *
 * Every write funnels through `normalizeQuestion`, which is what stops
 * malformed JSON reaching the `options` / `settings` / `scoringKey` columns.
 * The alternative — trusting the builder to send well-shaped bags — puts the
 * integrity of an answer key in the hands of a client.
 *
 * `questionType` is fixed at creation. Changing it would leave an MCQ's options
 * attached to a written question, and a scoring key describing choices nobody
 * can pick; recreating the question is both clearer and cheaper.
 */
import { factories } from '@strapi/strapi';
import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { Context } from 'koa';

import { isQuestionType, normalizeQuestion } from '../../../lib/assessment-content';
import { loadQuestions } from '../../../lib/attempts';
import { refuse } from '../../../lib/guards';
import { appendKey, keyForMove } from '../../../lib/sort-order';

const { ValidationError, NotFoundError } = errors;

const RETURN_FIELDS = [
  'questionType',
  'prompt',
  'options',
  'answerMode',
  'settings',
  'required',
  'graded',
  'points',
  'sortOrder',
] as const;

/** Points are a decimal column; clamp to something a mark scheme can hold. */
function readPoints(value: unknown, fallback = 1): number {
  const points = Number(value);
  if (!Number.isFinite(points) || points < 0) return fallback;
  return Math.min(1000, Math.round(points * 100) / 100);
}

async function assessmentOf(strapi: Core.Strapi, questionId: string): Promise<string | null> {
  const question = (await strapi
    .documents('api::assessment-question.assessment-question')
    .findOne({
      documentId: questionId,
      fields: ['questionType'],
      populate: { assessment: { fields: ['documentId'] } },
    })) as Record<string, any> | null;
  return question?.assessment?.documentId ?? null;
}

export default factories.createCoreController(
  'api::assessment-question.assessment-question',
  ({ strapi }) => ({
    /** `POST /assessment-questions` — appends a question to an assessment. */
    async create(ctx: Context) {
      const body = (ctx.request.body as { data?: Record<string, unknown> })?.data ?? {};

      const assessmentId = typeof body.assessment === 'string' ? body.assessment : null;
      if (!assessmentId) throw new ValidationError('An assessment is required');
      if (!isQuestionType(body.questionType)) {
        throw new ValidationError('A valid question type is required');
      }

      const assessment = await strapi.documents('api::assessment.assessment').findOne({
        documentId: assessmentId,
        fields: ['title'],
      });
      if (!assessment) throw new NotFoundError('Assessment not found');

      const normalized = normalizeQuestion({
        type: body.questionType,
        prompt: body.prompt,
        options: body.options,
        answerMode: body.answerMode,
        settings: body.settings,
        scoringKey: body.scoringKey,
      });

      const siblings = await loadQuestions(strapi, assessmentId);

      const created = await strapi
        .documents('api::assessment-question.assessment-question')
        .create({
          data: {
            assessment: assessmentId,
            questionType: body.questionType,
            prompt: normalized.prompt,
            options: normalized.options,
            answerMode: normalized.answerMode,
            settings: normalized.settings,
            scoringKey: normalized.scoringKey,
            feedback:
              typeof body.feedback === 'string' ? body.feedback.trim() || null : null,
            required: body.required !== false,
            graded: body.graded !== false,
            points: readPoints(body.points),
            sortOrder: appendKey(siblings as unknown as { documentId: string; sortOrder: string }[]),
          } as never,
          fields: [...RETURN_FIELDS],
        });

      ctx.body = { data: created };
    },

    /** `PUT /assessment-questions/:documentId` — edits content in place. */
    async update(ctx: Context) {
      const questionId = ctx.params.documentId as string;
      const body = (ctx.request.body as { data?: Record<string, unknown> })?.data ?? {};

      const existing = (await strapi
        .documents('api::assessment-question.assessment-question')
        .findOne({
          documentId: questionId,
          fields: ['questionType', 'prompt', 'options', 'answerMode', 'settings', 'scoringKey'],
        })) as Record<string, any> | null;
      if (!existing) throw new NotFoundError('Question not found');

      // Refused outright rather than silently ignored: a client that thought it
      // was converting a question needs to hear that it did not.
      if (body.questionType !== undefined && body.questionType !== existing.questionType) {
        throw refuse('A question cannot change type — delete it and add another');
      }

      // Re-normalised as a whole, from the incoming value where one was sent and
      // the stored value otherwise. Patching one field of a discriminated bag in
      // isolation is how an answer key ends up naming options that were deleted
      // in the same request.
      const normalized = normalizeQuestion({
        type: existing.questionType,
        prompt: body.prompt !== undefined ? body.prompt : existing.prompt,
        options: body.options !== undefined ? body.options : existing.options,
        answerMode: body.answerMode !== undefined ? body.answerMode : existing.answerMode,
        settings: body.settings !== undefined ? body.settings : existing.settings,
        scoringKey: body.scoringKey !== undefined ? body.scoringKey : existing.scoringKey,
      });

      const data: Record<string, unknown> = {
        prompt: normalized.prompt,
        options: normalized.options,
        answerMode: normalized.answerMode,
        settings: normalized.settings,
        scoringKey: normalized.scoringKey,
      };

      if (body.feedback !== undefined) {
        data.feedback =
          typeof body.feedback === 'string' ? body.feedback.trim() || null : null;
      }
      if (typeof body.required === 'boolean') data.required = body.required;
      if (typeof body.graded === 'boolean') data.graded = body.graded;
      if (body.points !== undefined) data.points = readPoints(body.points);

      const updated = await strapi
        .documents('api::assessment-question.assessment-question')
        .update({ documentId: questionId, data: data as never, fields: [...RETURN_FIELDS] });

      ctx.body = { data: updated };
    },

    /**
     * `PUT /assessment-questions/:documentId/move` — reorders within its assessment.
     *
     * A fractional index, so moving one question rewrites one row rather than
     * renumbering everything after it.
     */
    async move(ctx: Context) {
      const questionId = ctx.params.documentId as string;
      const body = (ctx.request.body as { data?: Record<string, unknown> })?.data ?? {};

      const toIndex = Number(body.toIndex);
      if (!Number.isInteger(toIndex) || toIndex < 0) {
        throw new ValidationError('A target index is required');
      }

      const assessmentId = await assessmentOf(strapi, questionId);
      if (!assessmentId) throw new NotFoundError('Question not found');

      const siblings = (await loadQuestions(strapi, assessmentId)) as unknown as {
        documentId: string;
        sortOrder: string;
      }[];

      const sortOrder = keyForMove(siblings, questionId, toIndex);
      if (!sortOrder) throw new NotFoundError('Question not found');

      const moved = await strapi
        .documents('api::assessment-question.assessment-question')
        .update({
          documentId: questionId,
          data: { sortOrder } as never,
          fields: ['sortOrder'],
        });

      ctx.body = { data: moved };
    },
  })
);

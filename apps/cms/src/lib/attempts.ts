/**
 * The attempt lifecycle: freezing a snapshot, recomputing a score, settling an
 * attempt whose clock ran out, and deciding what a student may see afterwards.
 *
 * Shared by the taking path and the grading path, which is the point — a score
 * recomputed after a manual grade must be computed the same way it was after an
 * auto-grade, or a grader's save would silently change the arithmetic.
 */
import type { Core } from '@strapi/strapi';

import {
  collectQuestionIssues,
  isResponseAnswered,
  type NormalizedQuestion,
} from './assessment-content';
import {
  anyResultVisible,
  coerceResultVisibility,
  hiddenWindow,
  type AttemptGradeState,
  type AttemptSnapshot,
  type AttemptSummary,
  type AttemptStatus,
  type McqOption,
  type QuestionScoringKey,
  type QuestionSettings,
  type QuestionType,
  type ResultVisibility,
  type ResultVisibilityWindow,
  type SnapshotQuestion,
} from './assessment-types';
import { resolvePlacementConfig, type PlacementConfig } from './curriculum';
import { sortByOrder } from './sort-order';
import type { LessonItemType } from './lesson-items';

// ──────────────────────────────────────────────────────────────────────────
// Placement
// ──────────────────────────────────────────────────────────────────────────

export interface Placement {
  itemId: string;
  itemType: LessonItemType;
  courseId: string | null;
  lessonId: string | null;
  assessmentId: string | null;
  assessmentTitle: string | null;
  title: string | null;
  mode: 'exam' | 'assignment';
  scheduledDate: string | null;
  submissionEndsAt: string | null;
  isHidden: boolean;
  config: PlacementConfig;
  resultVisibility: ResultVisibility;
}

export async function loadPlacement(
  strapi: Core.Strapi,
  itemId: string
): Promise<Placement | null> {
  const item = (await strapi.documents('api::lesson-item.lesson-item').findOne({
    documentId: itemId,
    fields: [
      'itemType',
      'title',
      'assessmentMode',
      'scheduledDate',
      'submissionEndsAt',
      'isHidden',
      'placementConfig',
      'resultVisibility',
    ],
    populate: {
      course: { fields: ['documentId'] },
      lesson: { fields: ['documentId'] },
      assessment: { fields: ['documentId', 'title'] },
    },
  })) as Record<string, any> | null;

  if (!item) return null;

  return {
    itemId,
    itemType: item.itemType,
    courseId: item.course?.documentId ?? null,
    lessonId: item.lesson?.documentId ?? null,
    assessmentId: item.assessment?.documentId ?? null,
    assessmentTitle: item.assessment?.title ?? null,
    title: item.title ?? null,
    mode: item.assessmentMode === 'assignment' ? 'assignment' : 'exam',
    scheduledDate: item.scheduledDate ?? null,
    submissionEndsAt: item.submissionEndsAt ?? null,
    isHidden: item.isHidden === true,
    config: resolvePlacementConfig(item.placementConfig),
    resultVisibility: coerceResultVisibility(item.resultVisibility),
  };
}

// ──────────────────────────────────────────────────────────────────────────
// Snapshot
// ──────────────────────────────────────────────────────────────────────────

interface RawQuestion {
  documentId: string;
  questionType: QuestionType;
  prompt: string;
  options: unknown;
  answerMode: 'single' | 'multiple' | null;
  settings: unknown;
  scoringKey: unknown;
  feedback: string | null;
  required: boolean;
  graded: boolean;
  points: number | string;
  sortOrder: string;
}

const QUESTION_FIELDS = [
  'questionType',
  'prompt',
  'options',
  'answerMode',
  'settings',
  'scoringKey',
  'feedback',
  'required',
  'graded',
  'points',
  'sortOrder',
] as const;

export async function loadQuestions(
  strapi: Core.Strapi,
  assessmentId: string
): Promise<RawQuestion[]> {
  const rows = (await strapi.documents('api::assessment-question.assessment-question').findMany({
    filters: { assessment: { documentId: assessmentId } },
    fields: [...QUESTION_FIELDS],
    limit: 500,
  })) as unknown as RawQuestion[];
  return sortByOrder(rows as unknown as { documentId: string; sortOrder: string }[]) as unknown as RawQuestion[];
}

/** The stored columns of one question, assembled into the shape everything else reads. */
export function toSnapshotQuestion(row: RawQuestion): SnapshotQuestion {
  const options = Array.isArray(row.options) ? (row.options as McqOption[]) : [];
  return {
    questionId: row.documentId,
    type: row.questionType,
    prompt: row.prompt ?? '',
    options,
    answerMode: row.answerMode === 'multiple' ? 'multiple' : 'single',
    settings: (row.settings as QuestionSettings | null) ?? { type: row.questionType } as QuestionSettings,
    required: row.required !== false,
    graded: row.graded !== false,
    points: Number(row.points ?? 0),
    sortOrder: row.sortOrder,
    scoringKey: (row.scoringKey as QuestionScoringKey | null) ?? null,
    feedback: row.feedback ?? null,
  };
}

function shuffled<T>(rows: T[]): T[] {
  const out = [...rows];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Freeze an assessment into an attempt.
 *
 * This is what makes an authored assessment safe to edit while people are
 * sitting it: the attempt reads its own copy, so adding a question, fixing a
 * typo or deleting a choice cannot rewrite a paper someone is halfway through
 * — or, worse, retroactively change what a submitted answer was answering.
 *
 * Incomplete questions are filtered out. They are already rejected on save; the
 * filter is the backstop for anything that predates the rule.
 */
export async function buildSnapshot(
  strapi: Core.Strapi,
  assessmentId: string,
  shuffleQuestions: boolean
): Promise<AttemptSnapshot | null> {
  const assessment = (await strapi.documents('api::assessment.assessment').findOne({
    documentId: assessmentId,
    fields: ['title'],
  })) as { title: string } | null;
  if (!assessment) return null;

  const rows = await loadQuestions(strapi, assessmentId);

  let questions = rows.map(toSnapshotQuestion).filter(
    (question) =>
      collectQuestionIssues({
        type: question.type,
        prompt: question.prompt,
        options: question.options,
        answerMode: question.answerMode,
        scoringKey: question.scoringKey,
      }).length === 0
  );

  if (shuffleQuestions) questions = shuffled(questions);

  // Re-keyed to the order this attempt will actually present, so a shuffled
  // paper renders in its shuffled order without the taker's client having to
  // preserve array position across a reload.
  questions = questions.map((question, index) => ({
    ...question,
    sortOrder: String(index + 1).padStart(6, '0'),
  }));

  return { assessmentId, title: assessment.title, questions };
}

export function maxPointsOf(snapshot: AttemptSnapshot): number {
  return snapshot.questions
    .filter((question) => question.graded)
    .reduce((sum, question) => sum + question.points, 0);
}

// ──────────────────────────────────────────────────────────────────────────
// Scoring
// ──────────────────────────────────────────────────────────────────────────

export interface AttemptRow {
  documentId: string;
  userId: string;
  status: AttemptStatus;
  gradeState: AttemptGradeState;
  snapshot: AttemptSnapshot;
  startedAt: string;
  expiresAt: string | null;
  submittedAt: string | null;
  isLate: boolean;
  totalQuestions: number;
  answeredQuestions: number;
  pointsEarned: number | string;
  maxPoints: number | string;
  resultPublished: boolean;
}

export const ATTEMPT_FIELDS = [
  'userId',
  'status',
  'gradeState',
  'snapshot',
  'startedAt',
  'expiresAt',
  'submittedAt',
  'isLate',
  'totalQuestions',
  'answeredQuestions',
  'pointsEarned',
  'maxPoints',
  'resultPublished',
] as const;

export interface ResponseRow {
  documentId: string;
  questionId: string;
  questionType: QuestionType;
  responseText: string | null;
  selectedOptionIds: unknown;
  gradeState: 'ungraded' | 'auto_graded' | 'manually_graded';
  isCorrect: boolean | null;
  pointsEarned: number | string | null;
  maxPoints: number | string;
  graderNote: string | null;
  gradedByUserId: string | null;
  gradedAt: string | null;
  answeredAt: string | null;
  files?: { id: number; url: string; name: string; mime: string; size: number }[] | null;
}

export const RESPONSE_FIELDS = [
  'questionId',
  'questionType',
  'responseText',
  'selectedOptionIds',
  'gradeState',
  'isCorrect',
  'pointsEarned',
  'maxPoints',
  'graderNote',
  'gradedByUserId',
  'gradedAt',
  'answeredAt',
] as const;

export async function loadResponses(
  strapi: Core.Strapi,
  attemptId: string
): Promise<ResponseRow[]> {
  return (await strapi.documents('api::assessment-response.assessment-response').findMany({
    filters: { attempt: { documentId: attemptId } },
    fields: [...RESPONSE_FIELDS],
    populate: { files: { fields: ['url', 'name', 'mime', 'size'] } },
    limit: 500,
  })) as unknown as ResponseRow[];
}

/**
 * Recompute an attempt's totals from its responses, and persist them.
 *
 * `gradeState` is derived, never set directly: an attempt is `graded` only once
 * nothing is still waiting on a human, `pending` while nothing has been
 * resolved, and `partial` in between. Deriving it means a grader who scores the
 * last written answer flips the attempt to `graded` without anyone remembering
 * to say so.
 */
export async function recomputeAttempt(
  strapi: Core.Strapi,
  attemptId: string
): Promise<AttemptRow | null> {
  const attempt = (await strapi.documents('api::assessment-attempt.assessment-attempt').findOne({
    documentId: attemptId,
    fields: [...ATTEMPT_FIELDS],
  })) as AttemptRow | null;
  if (!attempt) return null;

  const snapshot = attempt.snapshot;
  const questionById = new Map(snapshot.questions.map((question) => [question.questionId, question]));
  const gradedIds = new Set(
    snapshot.questions.filter((question) => question.graded).map((question) => question.questionId)
  );

  const responses = await loadResponses(strapi, attemptId);

  let answered = 0;
  let pointsEarned = 0;
  let awaitingHuman = 0;
  let resolved = 0;

  for (const response of responses) {
    const question = questionById.get(response.questionId);
    // A response whose question is not in the snapshot cannot be scored against
    // anything, and must not inflate the answered count the taker's progress
    // bar reads.
    if (!question || !isResponseAnswered(question, response)) continue;
    answered += 1;

    if (!gradedIds.has(response.questionId)) continue;
    if (response.gradeState === 'ungraded') {
      awaitingHuman += 1;
    } else {
      resolved += 1;
      pointsEarned += Number(response.pointsEarned ?? 0);
    }
  }

  const gradeState: AttemptGradeState =
    awaitingHuman === 0 ? 'graded' : resolved === 0 ? 'pending' : 'partial';

  const updated = (await strapi.documents('api::assessment-attempt.assessment-attempt').update({
    documentId: attemptId,
    data: {
      answeredQuestions: answered,
      pointsEarned: Number(pointsEarned.toFixed(2)),
      gradeState,
    } as never,
    fields: [...ATTEMPT_FIELDS],
  })) as AttemptRow | null;

  return updated;
}

// ──────────────────────────────────────────────────────────────────────────
// Expiry
// ──────────────────────────────────────────────────────────────────────────

export function isExpired(attempt: { expiresAt: string | null }, now = Date.now()): boolean {
  return !!attempt.expiresAt && now > new Date(attempt.expiresAt).getTime();
}

/** Marks the placement complete for this learner. Existence of the row IS the completion. */
async function markItemCompleted(
  strapi: Core.Strapi,
  userId: string,
  itemId: string,
  courseId: string | null
): Promise<void> {
  const existing = await strapi
    .documents('api::lesson-item-progress.lesson-item-progress')
    .findMany({
      filters: { userId, lessonItem: { documentId: itemId } },
      fields: ['documentId'],
      limit: 1,
    });
  if (existing.length > 0) return;

  await strapi.documents('api::lesson-item-progress.lesson-item-progress').create({
    data: {
      userId,
      lessonItem: itemId,
      course: courseId,
      completedAt: new Date().toISOString(),
    } as never,
  });
}

/**
 * Settle an attempt: score it, stamp it, and mark the item done.
 *
 * "Late" only means something where late submission is allowed. Everywhere else
 * the attempt hard-stops at the deadline and cannot BE late, so flagging a
 * deadline-driven finalize as late would brand every timed exam.
 */
export async function finalizeAttempt(
  strapi: Core.Strapi,
  attemptId: string,
  status: 'submitted' | 'expired'
): Promise<AttemptRow | null> {
  const recomputed = await recomputeAttempt(strapi, attemptId);
  if (!recomputed) return null;

  const attempt = (await strapi.documents('api::assessment-attempt.assessment-attempt').findOne({
    documentId: attemptId,
    fields: ['userId'],
    populate: { lessonItem: { fields: ['documentId'] }, course: { fields: ['documentId'] } },
  })) as Record<string, any> | null;

  const itemId = attempt?.lessonItem?.documentId ?? null;
  const placement = itemId ? await loadPlacement(strapi, itemId) : null;

  const now = new Date();
  const isLate =
    !!placement?.config.allowLate &&
    !!placement.submissionEndsAt &&
    now.getTime() > new Date(placement.submissionEndsAt).getTime();

  const finalized = (await strapi.documents('api::assessment-attempt.assessment-attempt').update({
    documentId: attemptId,
    data: { status, submittedAt: now.toISOString(), isLate } as never,
    fields: [...ATTEMPT_FIELDS],
  })) as AttemptRow | null;

  if (finalized?.userId && itemId) {
    await markItemCompleted(strapi, finalized.userId, itemId, attempt?.course?.documentId ?? null);
  }
  return finalized;
}

/**
 * Settle an attempt whose clock ran out while nobody was looking.
 *
 * A student who answered everything and simply never pressed Submit is recorded
 * as having submitted. Only a genuinely unfinished paper is marked expired —
 * penalising a forgotten click is a punishment for a UI event, not for the work.
 */
export async function finalizeExpired(
  strapi: Core.Strapi,
  attemptId: string
): Promise<AttemptRow | null> {
  const attempt = (await strapi.documents('api::assessment-attempt.assessment-attempt').findOne({
    documentId: attemptId,
    fields: [...ATTEMPT_FIELDS],
  })) as AttemptRow | null;
  if (!attempt) return null;

  const required = attempt.snapshot.questions.filter((question) => question.required);
  let complete = true;
  if (required.length > 0) {
    const responses = await loadResponses(strapi, attemptId);
    const byQuestion = new Map(responses.map((response) => [response.questionId, response]));
    complete = required.every((question) =>
      isResponseAnswered(question, byQuestion.get(question.questionId))
    );
  }

  return finalizeAttempt(strapi, attemptId, complete ? 'submitted' : 'expired');
}

export async function finalizeIfExpired(
  strapi: Core.Strapi,
  attempt: AttemptRow
): Promise<AttemptRow> {
  if (attempt.status !== 'in_progress' || !isExpired(attempt)) return attempt;
  return (await finalizeExpired(strapi, attempt.documentId)) ?? attempt;
}

/**
 * Settle every stale attempt on a placement.
 *
 * Nothing runs when a student closes the tab, so an abandoned attempt sits at
 * `in_progress` forever. The grader's roster sweeps them on read — which is why
 * a roster shows final states rather than a column of phantom "still working".
 */
export async function finalizeExpiredForItem(
  strapi: Core.Strapi,
  itemId: string
): Promise<void> {
  const stale = (await strapi.documents('api::assessment-attempt.assessment-attempt').findMany({
    filters: {
      lessonItem: { documentId: itemId },
      status: 'in_progress',
      expiresAt: { $lt: new Date().toISOString() },
    },
    fields: ['documentId'],
    limit: 500,
  })) as { documentId: string }[];

  for (const attempt of stale) await finalizeExpired(strapi, attempt.documentId);
}

// ──────────────────────────────────────────────────────────────────────────
// Result visibility
// ──────────────────────────────────────────────────────────────────────────

/**
 * Which window governs this finished attempt.
 *
 * `requirePublish` short-circuits both windows: until a grader publishes, an
 * unpublished attempt reveals nothing at all, however generous the matrix is.
 */
export function resolveVisibilityWindow(
  placement: Placement,
  attempt: { resultPublished: boolean },
  now = Date.now()
): ResultVisibilityWindow {
  const visibility = placement.resultVisibility;
  if (visibility.requirePublish && !attempt.resultPublished) return hiddenWindow();

  const closed =
    !!placement.submissionEndsAt && now > new Date(placement.submissionEndsAt).getTime();
  return closed ? visibility.afterClose : visibility.afterSubmit;
}

export { anyResultVisible };
export type { NormalizedQuestion };

/**
 * One learner's attempt state for each of the given placements.
 *
 * Read in a single query rather than per item — a curriculum with twenty
 * assessments would otherwise cost twenty round trips to render one page.
 */
export async function attemptSummariesFor(
  strapi: Core.Strapi,
  itemIds: string[],
  userId: string
): Promise<Map<string, AttemptSummary>> {
  if (itemIds.length === 0) return new Map();

  const rows = (await strapi.documents('api::assessment-attempt.assessment-attempt').findMany({
    filters: { lessonItemDocumentId: { $in: itemIds }, userId },
    fields: [...ATTEMPT_FIELDS, 'lessonItemDocumentId'],
    limit: 500,
  })) as unknown as (AttemptRow & { lessonItemDocumentId: string })[];

  const summaries = new Map<string, AttemptSummary>();
  for (const row of rows) {
    // Settled on read: a summary is what badges the item, and a badge saying
    // "in progress" for an attempt whose time ran out days ago is a lie the
    // learner cannot act on.
    const attempt = await finalizeIfExpired(strapi, row);
    summaries.set(row.lessonItemDocumentId, {
      attemptId: attempt.documentId,
      status: attempt.status,
      gradeState: attempt.gradeState,
      pointsEarned: Number(attempt.pointsEarned),
      maxPoints: Number(attempt.maxPoints),
      resultPublished: attempt.resultPublished,
      isLate: attempt.isLate,
      expiresAt: attempt.expiresAt,
      answeredQuestions: attempt.answeredQuestions,
      totalQuestions: attempt.totalQuestions,
    });
  }
  return summaries;
}

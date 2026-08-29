/**
 * Pure assessment logic: normalising authored input, the taker-safe projection,
 * validating a student's answer, and deterministic auto-grading.
 *
 * No database, no Strapi. Everything here is a function of its arguments, which
 * is what lets the same rules run at authoring time, at save time and again
 * when a snapshot is rebuilt.
 */
import { errors } from '@strapi/utils';

import {
  QUESTION_TYPES,
  type AnswerFileRef,
  type FileUploadSettings,
  type McqOption,
  type QuestionScoringKey,
  type QuestionSettings,
  type QuestionType,
  type SnapshotQuestion,
  type TakerQuestion,
} from './assessment-types';

const { ValidationError } = errors;

function fail(message: string): never {
  throw new ValidationError(message);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] | null {
  return Array.isArray(value) ? value : null;
}

export function isQuestionType(value: unknown): value is QuestionType {
  return typeof value === 'string' && (QUESTION_TYPES as readonly string[]).includes(value);
}

export function countWords(text: string | null | undefined): number {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** A file_upload answer may not exceed this, whatever the author asked for. */
export const MAX_ANSWER_TOTAL_BYTES = 100 * 1024 * 1024;
const MIN_ANSWER_TOTAL_BYTES = 1 * 1024 * 1024;

function newOptionId(): string {
  return `opt_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

// ──────────────────────────────────────────────────────────────────────────
// Authored input → canonical storage shape
// ──────────────────────────────────────────────────────────────────────────

export interface NormalizedQuestion {
  prompt: string;
  options: McqOption[];
  answerMode: 'single' | 'multiple';
  settings: QuestionSettings;
  scoringKey: QuestionScoringKey;
}

function normalizeFileSettings(value: unknown): FileUploadSettings {
  const record = asRecord(value) ?? {};

  const rawMaxFiles = Number(record.maxFiles);
  const maxFiles = Number.isFinite(rawMaxFiles) ? Math.max(0, Math.floor(rawMaxFiles)) : 1;

  const rawBytes = Number(record.maxTotalBytes);
  const maxTotalBytes = Number.isFinite(rawBytes)
    ? Math.min(MAX_ANSWER_TOTAL_BYTES, Math.max(MIN_ANSWER_TOTAL_BYTES, Math.floor(rawBytes)))
    : 10 * 1024 * 1024;

  const allowedExtensions = [
    ...new Set(
      (asArray(record.allowedExtensions) ?? [])
        .map((entry) => String(entry).trim().toLowerCase().replace(/^\./, ''))
        .filter(Boolean)
    ),
  ];

  return { maxFiles, maxTotalBytes, allowedExtensions };
}

/**
 * Coerce authored input into canonical shape WITHOUT throwing.
 *
 * A half-finished question is a legitimate draft — an author types a prompt,
 * saves, and comes back to add the choices. Completeness is a separate
 * question, asked by `collectQuestionIssues` and enforced only where it
 * matters: building a snapshot someone will actually sit.
 *
 * MCQ option text is kept verbatim, blanks included, so a row an author is
 * midway through typing does not vanish under them on save.
 */
export function normalizeQuestion(input: {
  type: QuestionType;
  prompt: unknown;
  options: unknown;
  answerMode: unknown;
  settings: unknown;
  scoringKey: unknown;
}): NormalizedQuestion {
  const prompt = typeof input.prompt === 'string' ? input.prompt : '';
  const scoring = asRecord(input.scoringKey) ?? {};

  switch (input.type) {
    case 'mcq': {
      const options: McqOption[] = (asArray(input.options) ?? []).map((raw) => {
        const record = asRecord(raw) ?? {};
        const id =
          typeof record.id === 'string' && record.id.trim() ? record.id.trim() : newOptionId();
        return { id, text: typeof record.text === 'string' ? record.text : '' };
      });

      const optionIds = new Set(options.map((option) => option.id));
      const scoringRecord = asRecord(scoring.mcq) ?? scoring;
      // Ids that no longer name a live option are dropped: an author can delete
      // the choice they had marked correct, and a key pointing at nothing would
      // silently make every answer wrong.
      const correctOptionIds = [
        ...new Set(
          (asArray(scoringRecord.correctOptionIds) ?? [])
            .map((id) => String(id))
            .filter((id) => optionIds.has(id))
        ),
      ];

      return {
        prompt,
        options,
        answerMode: input.answerMode === 'multiple' ? 'multiple' : 'single',
        settings: { type: 'mcq' },
        scoringKey: { type: 'mcq', mcq: { correctOptionIds } },
      };
    }

    case 'written': {
      const settingsRecord = asRecord(input.settings) ?? {};
      const rawMaxWords = (asRecord(settingsRecord.written) ?? settingsRecord).maxWords;
      const maxWords =
        rawMaxWords === null || rawMaxWords === undefined || !Number.isFinite(Number(rawMaxWords))
          ? null
          : Math.max(1, Math.floor(Number(rawMaxWords)));

      const scoringRecord = asRecord(scoring.written) ?? scoring;
      const rawModel = scoringRecord.modelAnswer;
      const modelAnswer = typeof rawModel === 'string' && rawModel.trim() ? rawModel.trim() : null;

      return {
        prompt,
        options: [],
        answerMode: 'single',
        settings: { type: 'written', written: { maxWords } },
        scoringKey: { type: 'written', written: { modelAnswer } },
      };
    }

    case 'file_upload': {
      const settingsRecord = asRecord(input.settings) ?? {};
      return {
        prompt,
        options: [],
        answerMode: 'single',
        settings: {
          type: 'file_upload',
          file: normalizeFileSettings(settingsRecord.file ?? settingsRecord),
        },
        scoringKey: { type: 'file_upload' },
      };
    }
  }
}

export interface QuestionValidatable {
  type: QuestionType;
  prompt: string;
  options: McqOption[];
  answerMode: 'single' | 'multiple';
  scoringKey: QuestionScoringKey | null;
}

/**
 * What is still missing from a question. Empty means it can be sat.
 *
 * Marking a correct option is deliberately OPTIONAL: an MCQ with no key is
 * graded by hand, which is how a poll or an opinion question works. Only the
 * self-contradictory case — single-answer with two right answers — is an error.
 */
export function collectQuestionIssues(question: QuestionValidatable): string[] {
  const issues: string[] = [];
  if (!question.prompt.trim()) issues.push('Question text is empty');

  if (question.type === 'mcq') {
    const filled = question.options.filter((option) => option.text.trim());
    if (filled.length < 2) issues.push('Add at least 2 answer choices');

    const filledIds = new Set(filled.map((option) => option.id));
    const correct =
      question.scoringKey?.type === 'mcq' ? question.scoringKey.mcq.correctOptionIds : [];
    if (question.answerMode === 'single' && correct.filter((id) => filledIds.has(id)).length > 1) {
      issues.push('Single-answer can have only one correct option');
    }
  }

  return issues;
}

// ──────────────────────────────────────────────────────────────────────────
// The line a taker's data may not cross
// ──────────────────────────────────────────────────────────────────────────

/**
 * The ONLY sanctioned way to turn a snapshot question into something a student
 * may receive. It drops `scoringKey` and `feedback` by construction — building
 * the result field by field rather than spreading and deleting, so a field
 * added to the snapshot later cannot leak by default.
 */
export function projectQuestionForTaker(question: SnapshotQuestion): TakerQuestion {
  return {
    questionId: question.questionId,
    type: question.type,
    prompt: question.prompt,
    options: question.options,
    answerMode: question.answerMode,
    settings: question.settings,
    required: question.required,
    graded: question.graded,
    points: question.points,
    sortOrder: question.sortOrder,
  };
}

// ──────────────────────────────────────────────────────────────────────────
// A student's answer
// ──────────────────────────────────────────────────────────────────────────

export type ResponseInput =
  | { type: 'mcq'; selectedOptionIds: string[] }
  | { type: 'written'; responseText: string }
  | { type: 'file_upload'; files: AnswerFileRef[] };

/** The upload ids a client claims it attached, deduped and sanity-checked. */
export function readFileIds(value: unknown): number[] {
  const ids = (asArray(value) ?? []).map((raw) => Number(raw));
  if (ids.some((id) => !Number.isInteger(id) || id <= 0)) fail('An attached file id is invalid');
  return [...new Set(ids)];
}

/**
 * Validate one saved answer against its snapshot question.
 *
 * `resolvedFiles` is the caller's job, and it must come from the upload table
 * rather than the request. Size and extension are the two things the limits are
 * enforced against, and a client that reports its own is a client that can
 * report a 2 KB `.png` and send whatever it likes.
 *
 * Required-ness is NOT checked here, on purpose. A student must be able to
 * clear an answer mid-attempt — delete their last file, empty a text box — and
 * refusing that would trap them in a half-written answer they cannot revise.
 * Required is enforced once, at submit.
 */
export function validateResponseInput(
  question: SnapshotQuestion,
  body: Record<string, unknown>,
  resolvedFiles: AnswerFileRef[] = []
): ResponseInput {
  switch (question.type) {
    case 'mcq': {
      const optionIds = new Set(question.options.map((option) => option.id));
      // Filtered against the snapshot's own options, so a crafted request
      // cannot record a selection that was never on the paper.
      const selectedOptionIds = [
        ...new Set(
          (asArray(body.selectedOptionIds) ?? [])
            .map((id) => String(id))
            .filter((id) => optionIds.has(id))
        ),
      ];
      if (question.answerMode === 'single' && selectedOptionIds.length > 1) {
        fail('Select only one option');
      }
      return { type: 'mcq', selectedOptionIds };
    }

    case 'written': {
      const responseText = typeof body.responseText === 'string' ? body.responseText.trim() : '';
      const maxWords =
        question.settings.type === 'written' ? question.settings.written.maxWords : null;
      if (maxWords && countWords(responseText) > maxWords) {
        fail(`Answer exceeds the ${maxWords}-word limit`);
      }
      return { type: 'written', responseText };
    }

    case 'file_upload': {
      const limits =
        question.settings.type === 'file_upload'
          ? question.settings.file
          : { maxFiles: 1, maxTotalBytes: MAX_ANSWER_TOTAL_BYTES, allowedExtensions: [] };

      const files = resolvedFiles;
      if (limits.maxFiles > 0 && files.length > limits.maxFiles) {
        fail(`Upload at most ${limits.maxFiles} file${limits.maxFiles === 1 ? '' : 's'}`);
      }
      if (limits.allowedExtensions.length > 0) {
        for (const file of files) {
          const extension = file.fileName.split('.').pop()?.toLowerCase() ?? '';
          if (!limits.allowedExtensions.includes(extension)) {
            fail(`File type .${extension} is not allowed`);
          }
        }
      }
      const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
      if (totalBytes > limits.maxTotalBytes) {
        fail(`Total upload exceeds ${Math.round(limits.maxTotalBytes / 1024 / 1024)} MB`);
      }
      return { type: 'file_upload', files };
    }
  }
}

/** Whether a saved answer counts as answered. Drives the required gate and the progress count. */
export function isResponseAnswered(
  question: SnapshotQuestion,
  response:
    | { selectedOptionIds?: unknown; responseText?: string | null; files?: unknown }
    | null
    | undefined
): boolean {
  if (!response) return false;
  switch (question.type) {
    case 'mcq':
      return (asArray(response.selectedOptionIds) ?? []).length > 0;
    case 'written':
      return (response.responseText ?? '').trim() !== '';
    case 'file_upload':
      return (asArray(response.files) ?? []).length > 0;
  }
}

function setsEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((entry) => setB.has(entry));
}

/**
 * Deterministic auto-grading.
 *
 * Returns null when the answer needs a human — written and file_upload always,
 * and an MCQ whose author set no key. Null is not "zero": it leaves the
 * response `ungraded`, which is what keeps the attempt out of `graded` and in
 * the grader's queue.
 *
 * Scoring is all-or-nothing for single and multiple alike. Partial credit for a
 * partly-right multi-select is a policy choice, not an obvious default, and
 * awarding it silently would be a decision nobody made.
 */
export function autoGradeResponse(
  question: SnapshotQuestion,
  response: ResponseInput
): { isCorrect: boolean; pointsEarned: number } | null {
  if (response.type !== 'mcq') return null;
  if (question.scoringKey?.type !== 'mcq') return null;

  const correctIds = question.scoringKey.mcq.correctOptionIds;
  if (correctIds.length === 0) return null;

  const exact = setsEqual(response.selectedOptionIds, correctIds);
  return { isCorrect: exact, pointsEarned: exact ? question.points : 0 };
}

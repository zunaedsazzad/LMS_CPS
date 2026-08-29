/**
 * The assessment vocabulary, shared by the authoring, attempt and grading
 * paths.
 *
 * Two shapes here are load-bearing and easy to confuse:
 *
 *  - `SnapshotQuestion` is the SERVER's copy of a question, frozen into an
 *    attempt at start. It carries `scoringKey` and `feedback`.
 *  - `TakerQuestion` is what a student may receive. It carries neither.
 *
 * Nothing may serialise a snapshot question straight to a taker. The projection
 * in `assessment-content.ts` is the only sanctioned way across that line.
 */

export const QUESTION_TYPES = ['mcq', 'written', 'file_upload'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const ATTEMPT_STATUSES = ['in_progress', 'submitted', 'expired'] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

export const ATTEMPT_GRADE_STATES = ['pending', 'partial', 'graded'] as const;
export type AttemptGradeState = (typeof ATTEMPT_GRADE_STATES)[number];

export const RESPONSE_GRADE_STATES = ['ungraded', 'auto_graded', 'manually_graded'] as const;
export type ResponseGradeState = (typeof RESPONSE_GRADE_STATES)[number];

export const ASSESSMENT_MODES = ['exam', 'assignment'] as const;
export type AssessmentMode = (typeof ASSESSMENT_MODES)[number];

export function coerceAssessmentMode(value: unknown): AssessmentMode {
  return value === 'assignment' ? 'assignment' : 'exam';
}

// ──────────────────────────────────────────────────────────────────────────
// Question shape
// ──────────────────────────────────────────────────────────────────────────

/** One MCQ choice. Plain text; the id is what a response records. */
export interface McqOption {
  id: string;
  text: string;
}

/**
 * The per-type settings that do NOT have their own column.
 *
 * MCQ is modelled as real columns (`options`, `answerMode`) because it is the
 * type the UI edits most and the one grading reads on every response. The other
 * two carry a handful of limits each, which live here rather than earning four
 * more mostly-null columns.
 */
export interface WrittenSettings {
  /** null = no limit. */
  maxWords: number | null;
}

export interface FileUploadSettings {
  /** 0 = unlimited, still bounded by the byte budget. */
  maxFiles: number;
  maxTotalBytes: number;
  /** Lower-case, no dot. Empty = any type. */
  allowedExtensions: string[];
}

export type QuestionSettings =
  | { type: 'mcq' }
  | { type: 'written'; written: WrittenSettings }
  | { type: 'file_upload'; file: FileUploadSettings };

/** The answer key. SERVER ONLY — never projected to a taker. */
export interface McqScoringKey {
  correctOptionIds: string[];
}

/** A reference answer to grade against by hand. Never auto-scored. */
export interface WrittenScoringKey {
  modelAnswer: string | null;
}

export type QuestionScoringKey =
  | { type: 'mcq'; mcq: McqScoringKey }
  | { type: 'written'; written: WrittenScoringKey }
  | { type: 'file_upload' };

/** One answer file on a response. */
export interface AnswerFileRef {
  /** Strapi upload id, so the file can be re-resolved and deleted. */
  id: number;
  url: string;
  fileName: string;
  mime: string | null;
  bytes: number;
}

// ──────────────────────────────────────────────────────────────────────────
// Attempt snapshot — frozen at start. SERVER ONLY.
// ──────────────────────────────────────────────────────────────────────────

export interface SnapshotQuestion {
  questionId: string;
  type: QuestionType;
  prompt: string;
  options: McqOption[];
  answerMode: 'single' | 'multiple';
  settings: QuestionSettings;
  required: boolean;
  graded: boolean;
  points: number;
  sortOrder: string;
  /** Answer key — auto-grading and the grader's screen only. */
  scoringKey: QuestionScoringKey | null;
  /** Revealed with results when the visibility matrix allows feedback. */
  feedback: string | null;
}

export interface AttemptSnapshot {
  assessmentId: string;
  title: string;
  questions: SnapshotQuestion[];
}

/** What a student is allowed to receive. No key, no feedback. */
export interface TakerQuestion {
  questionId: string;
  type: QuestionType;
  prompt: string;
  options: McqOption[];
  answerMode: 'single' | 'multiple';
  settings: QuestionSettings;
  required: boolean;
  graded: boolean;
  points: number;
  sortOrder: string;
}

// ──────────────────────────────────────────────────────────────────────────
// Result visibility — what a student sees about their own finished attempt,
// per time window. Stored on the PLACEMENT, edited as a grid.
// ──────────────────────────────────────────────────────────────────────────

/** The five things a student may or may not see. */
export interface ResultVisibilityWindow {
  /** Their own submitted answers. */
  responses: boolean;
  /** Right/wrong marking per question. */
  correctness: boolean;
  /** The total score. */
  score: boolean;
  /** The answer key. */
  correctAnswers: boolean;
  /** Per-question explanations. */
  feedback: boolean;
}

export interface ResultVisibility {
  /** Hold everything until a grader publishes, whichever window applies. */
  requirePublish: boolean;
  /** Submitted, and the placement is still open. */
  afterSubmit: ResultVisibilityWindow;
  /** Submitted, and the close date has passed. */
  afterClose: ResultVisibilityWindow;
}

export const RESULT_VISIBILITY_WINDOWS = ['afterSubmit', 'afterClose'] as const;
export type ResultVisibilityWindowKey = (typeof RESULT_VISIBILITY_WINDOWS)[number];

export const RESULT_VISIBILITY_FACETS = [
  'responses',
  'correctness',
  'score',
  'correctAnswers',
  'feedback',
] as const;
export type ResultVisibilityFacet = (typeof RESULT_VISIBILITY_FACETS)[number];

export function hiddenWindow(): ResultVisibilityWindow {
  return {
    responses: false,
    correctness: false,
    score: false,
    correctAnswers: false,
    feedback: false,
  };
}

export function fullWindow(): ResultVisibilityWindow {
  return { responses: true, correctness: true, score: true, correctAnswers: true, feedback: true };
}

/** Hold everything until a grader publishes, then reveal the whole result. */
export function defaultResultVisibility(): ResultVisibility {
  return { requirePublish: true, afterSubmit: fullWindow(), afterClose: fullWindow() };
}

/** Normalise the stored JSON — possibly null, possibly partial — into a full matrix. */
export function coerceResultVisibility(value: unknown): ResultVisibility {
  const fallback = defaultResultVisibility();
  if (!value || typeof value !== 'object') return fallback;
  const raw = value as Partial<ResultVisibility>;

  const window = (input: unknown, base: ResultVisibilityWindow): ResultVisibilityWindow => {
    if (!input || typeof input !== 'object') return base;
    const o = input as Partial<ResultVisibilityWindow>;
    const pick = (key: ResultVisibilityFacet) =>
      typeof o[key] === 'boolean' ? (o[key] as boolean) : base[key];
    return {
      responses: pick('responses'),
      correctness: pick('correctness'),
      score: pick('score'),
      correctAnswers: pick('correctAnswers'),
      feedback: pick('feedback'),
    };
  };

  return {
    requirePublish:
      typeof raw.requirePublish === 'boolean' ? raw.requirePublish : fallback.requirePublish,
    afterSubmit: window(raw.afterSubmit, fallback.afterSubmit),
    afterClose: window(raw.afterClose, fallback.afterClose),
  };
}

/** True when at least one facet is on — i.e. show a result rather than a "pending" notice. */
export function anyResultVisible(window: ResultVisibilityWindow): boolean {
  return RESULT_VISIBILITY_FACETS.some((facet) => window[facet]);
}

/** The compact per-item attempt state the curriculum badges an assessment with. */
export interface AttemptSummary {
  attemptId: string;
  status: AttemptStatus;
  gradeState: AttemptGradeState;
  pointsEarned: number;
  maxPoints: number;
  resultPublished: boolean;
  isLate: boolean;
  expiresAt: string | null;
  answeredQuestions: number;
  totalQuestions: number;
}

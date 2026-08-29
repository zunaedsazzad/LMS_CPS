/**
 * The assessment vocabulary the browser is allowed to hold.
 *
 * The authoritative copy is `apps/cms/src/lib/assessment-types.ts` — Strapi
 * makes every real decision. This exists so the builder, the taker and the
 * grading screens can render without a round trip, and it must stay in step.
 *
 * ⚠️ There is deliberately no `scoringKey` on `TakerQuestion`. The answer key
 * reaches the browser on exactly two screens — the author's builder and the
 * grader's marking view — and each has its own type that says so by name.
 */

export const QUESTION_TYPES = ["mcq", "written", "file_upload"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  mcq: "Multiple choice",
  written: "Written answer",
  file_upload: "File upload",
};

export const QUESTION_TYPE_HINT: Record<QuestionType, string> = {
  mcq: "Marked automatically when you set an answer key.",
  written: "Always marked by hand.",
  file_upload: "The student attaches files; always marked by hand.",
};

export type AttemptStatus = "in_progress" | "submitted" | "expired";
export type AttemptGradeState = "pending" | "partial" | "graded";
export type ResponseGradeState = "ungraded" | "auto_graded" | "manually_graded";

export interface McqOption {
  id: string;
  text: string;
}

export interface WrittenSettings {
  maxWords: number | null;
}

export interface FileUploadSettings {
  maxFiles: number;
  maxTotalBytes: number;
  allowedExtensions: string[];
}

export type QuestionSettings =
  | { type: "mcq" }
  | { type: "written"; written: WrittenSettings }
  | { type: "file_upload"; file: FileUploadSettings };

export type QuestionScoringKey =
  | { type: "mcq"; mcq: { correctOptionIds: string[] } }
  | { type: "written"; written: { modelAnswer: string | null } }
  | { type: "file_upload" };

/** A question as the author edits it — key included, which is the point. */
export interface BuilderQuestion {
  documentId: string;
  questionType: QuestionType;
  prompt: string;
  options: McqOption[];
  answerMode: "single" | "multiple";
  settings: QuestionSettings;
  scoringKey: QuestionScoringKey | null;
  feedback: string | null;
  required: boolean;
  graded: boolean;
  points: number;
  sortOrder: string;
  /** What is still missing. Empty means it can be sat. */
  issues: string[];
}

/** A question as the person sitting it receives it. No key, no feedback. */
export interface TakerQuestion {
  questionId: string;
  type: QuestionType;
  prompt: string;
  options: McqOption[];
  answerMode: "single" | "multiple";
  settings: QuestionSettings;
  required: boolean;
  graded: boolean;
  points: number;
  sortOrder: string;
}

export interface AnswerFile {
  id: number;
  url: string;
  fileName: string;
  mime: string | null;
  bytes: number;
}

export interface TakerResponse {
  questionId: string;
  responseText: string | null;
  selectedOptionIds: string[];
  files: AnswerFile[];
}

export interface TakerAttempt {
  attemptId: string;
  status: AttemptStatus;
  startedAt: string;
  expiresAt: string | null;
  submittedAt: string | null;
  isLate: boolean;
  totalQuestions: number;
  answeredQuestions: number;
  maxPoints: number;
  title: string;
  mode: "exam" | "assignment";
  submissionEndsAt: string | null;
  questions: TakerQuestion[];
  responses: TakerResponse[];
}

/**
 * The paper as staff read it before a learner sits it.
 *
 * Not a `TakerAttempt` with fields blanked out: there is no attempt behind
 * this, so there is no id, no clock and no answers. Typing it separately is
 * what stops a component reaching for `attemptId` on something that never had
 * one.
 */
export interface AssessmentPreview {
  preview: true;
  title: string;
  mode: "exam" | "assignment";
  submissionEndsAt: string | null;
  timeLimitMinutes: number | null;
  totalQuestions: number;
  maxPoints: number;
  questions: TakerQuestion[];
}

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

// ──────────────────────────────────────────────────────────────────────────
// Result visibility
// ──────────────────────────────────────────────────────────────────────────

export interface ResultVisibilityWindow {
  responses: boolean;
  correctness: boolean;
  score: boolean;
  correctAnswers: boolean;
  feedback: boolean;
}

export interface ResultVisibility {
  requirePublish: boolean;
  afterSubmit: ResultVisibilityWindow;
  afterClose: ResultVisibilityWindow;
}

export const RESULT_VISIBILITY_FACETS = [
  "responses",
  "correctness",
  "score",
  "correctAnswers",
  "feedback",
] as const;
export type ResultVisibilityFacet = (typeof RESULT_VISIBILITY_FACETS)[number];

export const FACET_LABEL: Record<ResultVisibilityFacet, string> = {
  responses: "Their answers",
  correctness: "Right / wrong",
  score: "Score",
  correctAnswers: "Answer key",
  feedback: "Explanations",
};

export const RESULT_VISIBILITY_WINDOWS = ["afterSubmit", "afterClose"] as const;
export type ResultVisibilityWindowKey = (typeof RESULT_VISIBILITY_WINDOWS)[number];

export const WINDOW_LABEL: Record<ResultVisibilityWindowKey, string> = {
  afterSubmit: "After they submit",
  afterClose: "After the deadline",
};

export function fullWindow(): ResultVisibilityWindow {
  return { responses: true, correctness: true, score: true, correctAnswers: true, feedback: true };
}

export function defaultResultVisibility(): ResultVisibility {
  return { requirePublish: true, afterSubmit: fullWindow(), afterClose: fullWindow() };
}

// ──────────────────────────────────────────────────────────────────────────
// Authoring rules — the same three checks the server enforces on save
// ──────────────────────────────────────────────────────────────────────────

/**
 * What is still missing from a question.
 *
 * Mirrors `collectQuestionIssues` in the CMS deliberately, so the builder can
 * mark a field red as it is typed rather than only after a refused save. The
 * server remains the authority; this is the same rule stated early.
 *
 * Marking a correct option is OPTIONAL — an MCQ with no key is marked by hand,
 * which is how a poll works. Only single-answer-with-two-answers is an error.
 */
export function collectQuestionIssues(question: {
  questionType: QuestionType;
  prompt: string;
  options: McqOption[];
  answerMode: "single" | "multiple";
  scoringKey: QuestionScoringKey | null;
}): string[] {
  const issues: string[] = [];
  if (!question.prompt.trim()) issues.push("Question text is empty");

  if (question.questionType === "mcq") {
    const filled = question.options.filter((option) => option.text.trim());
    if (filled.length < 2) issues.push("Add at least 2 answer choices");

    const filledIds = new Set(filled.map((option) => option.id));
    const correct =
      question.scoringKey?.type === "mcq" ? question.scoringKey.mcq.correctOptionIds : [];
    if (question.answerMode === "single" && correct.filter((id) => filledIds.has(id)).length > 1) {
      issues.push("Single-answer can have only one correct option");
    }
  }

  return issues;
}

export function newOptionId(): string {
  return `opt_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** MCQ auto-marks only when the author set a key; everything else waits for a human. */
export function isAutoGraded(question: {
  questionType: QuestionType;
  graded: boolean;
  scoringKey: QuestionScoringKey | null;
}): boolean {
  if (!question.graded) return false;
  if (question.questionType !== "mcq") return false;
  return (question.scoringKey?.type === "mcq" ? question.scoringKey.mcq.correctOptionIds : []).length > 0;
}

export const ATTEMPT_STATUS_LABEL: Record<AttemptStatus, string> = {
  in_progress: "In progress",
  submitted: "Submitted",
  expired: "Ran out of time",
};

export const GRADE_STATE_LABEL: Record<AttemptGradeState, string> = {
  pending: "Not marked",
  partial: "Partly marked",
  graded: "Marked",
};

export function scorePercent(pointsEarned: number, maxPoints: number): number | null {
  if (maxPoints <= 0) return null;
  return Math.round((pointsEarned / maxPoints) * 100);
}

/** One assessment as the library list renders it. */
export interface AssessmentRow {
  documentId: string;
  title: string;
  description: string | null;
  questionCount: number;
  /** Only questions marked graded contribute. */
  totalPoints: number;
  /** Questions the server would refuse to put in front of anyone. */
  incompleteCount: number;
  placementCount: number;
  submissionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentOverview {
  totalAssessments: number;
  totalQuestions: number;
  placed: number;
  unused: number;
  awaitingGrading: number;
  addedLast30: number;
}

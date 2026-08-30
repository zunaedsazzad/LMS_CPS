import type { CourseType } from "@/lib/types";

/**
 * ONE FLAT DRAFT, not per-step state.
 *
 * The draft has to survive a step going off screen, so the field groups are
 * *views* onto this object rather than owners of pieces of it.
 *
 * Every value is held as **the string the input produced**, parsed once at
 * submit. A half-typed number stays a half-typed number instead of becoming
 * `NaN` and clearing itself under the user's cursor.
 */
export interface CourseFormDraft {
  type: CourseType;
  name: string;
  label: string;
  slug: string;
  description: string;
  /*
   * The cover is held as an already-uploaded id plus its URL, because the file
   * reaches storage when it is picked rather than when the form is saved — see
   * `components/ui/cover-field.tsx`. `null` is a value the form can hold and
   * send: it is how an existing cover is removed.
   */
  coverId: number | null;
  coverUrl: string | null;
  subject: string[];
  level: string;
  topics: string[];
  learningOutcomes: string[];
  prerequisites: string[];
  hasStudentLimit: boolean;
  maximumStudents: string;
  hasStartDate: boolean;
  startDate: string;
  hasEndDate: boolean;
  endDate: string;
  accessAfterEnd: boolean;
  hasEnrollmentStart: boolean;
  enrollmentStartDate: string;
  hasEnrollmentEnd: boolean;
  enrollmentEndDate: string;
  sequentialProgress: boolean;
  privacy: "public" | "private";
}

export function createEmptyDraft(type: CourseType): CourseFormDraft {
  return {
    type,
    name: "",
    label: "",
    slug: "",
    description: "",
    coverId: null,
    coverUrl: null,
    subject: [],
    level: "",
    topics: [],
    learningOutcomes: [],
    prerequisites: [],
    hasStudentLimit: false,
    maximumStudents: "",
    hasStartDate: false,
    startDate: "",
    hasEndDate: false,
    endDate: "",
    accessAfterEnd: true,
    hasEnrollmentStart: false,
    enrollmentStartDate: "",
    hasEnrollmentEnd: false,
    enrollmentEndDate: "",
    sequentialProgress: false,
    privacy: "private",
  };
}

/**
 * Per-field error maps, keyed by field rather than by step.
 *
 * A disabled button and a red border read the SAME object, so the two can never
 * disagree about whether a step is satisfied.
 */
export interface BasicsErrors {
  name: string;
  slug: string;
}

export interface SettingsErrors {
  seats: string;
  startDate: string;
  endDate: string;
  enrollmentStart: string;
  enrollmentEnd: string;
}

/** An empty string means "valid", so a map is clean when every value is empty. */
export function hasAnyError(errors: object): boolean {
  return Object.values(errors).some(
    (message) => typeof message === "string" && message.length > 0,
  );
}

export function basicsErrors(draft: CourseFormDraft, slugTaken: boolean): BasicsErrors {
  const name = draft.name.trim();
  return {
    name: name.length === 0 ? "A name is required." : name.length < 3 ? "Use at least 3 characters." : "",
    slug: !draft.slug.trim()
      ? "A URL is required."
      : slugTaken
        ? "That URL is already taken."
        : "",
  };
}

/**
 * Rule order inside a field matters: "you enabled this and left it blank" is
 * reported before "these two dates are the wrong way round", because the second
 * cannot be judged until both values exist.
 */
export function settingsErrors(draft: CourseFormDraft): SettingsErrors {
  const errors: SettingsErrors = {
    seats: "",
    startDate: "",
    endDate: "",
    enrollmentStart: "",
    enrollmentEnd: "",
  };

  if (draft.hasStudentLimit) {
    const seats = Number.parseInt(draft.maximumStudents, 10);
    if (!draft.maximumStudents.trim()) errors.seats = "Enter how many seats.";
    else if (!Number.isFinite(seats) || seats < 1) errors.seats = "Use a whole number, 1 or more.";
  }

  if (draft.hasStartDate && !draft.startDate) errors.startDate = "Pick a start date.";
  if (draft.hasEndDate && !draft.endDate) errors.endDate = "Pick an end date.";
  if (draft.hasEnrollmentStart && !draft.enrollmentStartDate) {
    errors.enrollmentStart = "Pick a date for enrolment to open.";
  }
  if (draft.hasEnrollmentEnd && !draft.enrollmentEndDate) {
    errors.enrollmentEnd = "Pick a date for enrolment to close.";
  }

  // Cross-field errors land on the END field: it is the one the user can move
  // without invalidating anything else.
  if (!errors.startDate && !errors.endDate && draft.startDate && draft.endDate) {
    if (new Date(draft.startDate) >= new Date(draft.endDate)) {
      errors.endDate = "The end must come after the start.";
    }
  }

  if (
    !errors.enrollmentStart &&
    !errors.enrollmentEnd &&
    draft.enrollmentStartDate &&
    draft.enrollmentEndDate
  ) {
    if (new Date(draft.enrollmentStartDate) >= new Date(draft.enrollmentEndDate)) {
      errors.enrollmentEnd = "Enrolment must close after it opens.";
    }
  }

  return errors;
}

/** The fields the editor loads and writes back. */
export interface EditableCourse {
  documentId: string;
  type: CourseType;
  name: string;
  label: string | null;
  slug: string;
  description: string | null;
  coverId: number | null;
  coverUrl: string | null;
  subject: string[];
  level: string | null;
  topics: string[];
  learningOutcomes: string[];
  prerequisites: string[];
  maximumStudents: number | null;
  startDate: string | null;
  endDate: string | null;
  accessAfterEnd: boolean;
  enrollmentStartDate: string | null;
  enrollmentEndDate: string | null;
  progressStyle: "flexible" | "sequential";
  privacy: "public" | "private";
  archivedAt: string | null;
}

/**
 * `2026-08-27T14:30:00.000Z` → `2026-08-27T14:30`, which is the only shape a
 * `datetime-local` input accepts. Anything unparseable becomes empty rather
 * than rendering as `Invalid Date` in the control.
 */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/**
 * Seeds the editor's draft from a saved course.
 *
 * The `has*` toggles are derived from whether a value is actually set, so the
 * form opens reflecting what the course really is — a course with no end date
 * shows the toggle off rather than an empty date sitting under an on switch.
 */
export function courseToDraft(course: EditableCourse): CourseFormDraft {
  return {
    type: course.type,
    name: course.name,
    label: course.label ?? "",
    slug: course.slug,
    description: course.description ?? "",
    coverId: course.coverId,
    coverUrl: course.coverUrl,
    subject: [...course.subject],
    level: course.level ?? "",
    topics: [...course.topics],
    learningOutcomes: [...course.learningOutcomes],
    prerequisites: [...course.prerequisites],
    hasStudentLimit: course.maximumStudents !== null && course.maximumStudents > 0,
    maximumStudents: course.maximumStudents ? String(course.maximumStudents) : "",
    hasStartDate: Boolean(course.startDate),
    startDate: toLocalInput(course.startDate),
    hasEndDate: Boolean(course.endDate),
    endDate: toLocalInput(course.endDate),
    accessAfterEnd: course.accessAfterEnd,
    hasEnrollmentStart: Boolean(course.enrollmentStartDate),
    enrollmentStartDate: toLocalInput(course.enrollmentStartDate),
    hasEnrollmentEnd: Boolean(course.enrollmentEndDate),
    enrollmentEndDate: toLocalInput(course.enrollmentEndDate),
    sequentialProgress: course.progressStyle === "sequential",
    privacy: course.privacy,
  };
}

/** A toggled-off date is sent as null so the server clears whatever was there. */
function isoOrNull(enabled: boolean, value: string): string | null {
  if (!enabled || !value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

export function draftToPayload(draft: CourseFormDraft) {
  return {
    type: draft.type,
    name: draft.name.trim(),
    label: draft.type === "batch" ? draft.label.trim() : "",
    slug: draft.slug.trim(),
    description: draft.description.trim() || null,
    // Always sent, including as `null`. The editor's draft was seeded from the
    // saved course, so "unchanged" and "explicitly cleared" are both faithful.
    coverId: draft.coverId,
    privacy: draft.privacy,
    level: draft.level.trim(),
    subject: draft.subject,
    topics: draft.topics,
    learningOutcomes: draft.learningOutcomes,
    prerequisites: draft.prerequisites,
    maximumStudents: draft.hasStudentLimit
      ? Number.parseInt(draft.maximumStudents, 10) || null
      : null,
    startDate: isoOrNull(draft.hasStartDate, draft.startDate),
    endDate: isoOrNull(draft.hasEndDate, draft.endDate),
    enrollmentStartDate: isoOrNull(draft.hasEnrollmentStart, draft.enrollmentStartDate),
    enrollmentEndDate: isoOrNull(draft.hasEnrollmentEnd, draft.enrollmentEndDate),
    accessAfterEnd: draft.accessAfterEnd,
    progressStyle: draft.sequentialProgress ? "sequential" : "flexible",
  };
}

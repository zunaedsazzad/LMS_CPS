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

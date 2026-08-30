import type { CapabilityKey } from "@/lib/permissions";

/** Strapi 5 addresses entries by `documentId`; `id` is the internal numeric key. */
export interface StrapiEntry {
  id: number;
  documentId: string;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface StrapiMedia {
  id: number;
  documentId: string;
  url: string;
  name: string;
  mime: string;
  size: number;
  ext: string;
  width: number | null;
  height: number | null;
}

export type CourseType = "course" | "batch";
export type CoursePrivacy = "public" | "private";
export type ProgressStyle = "flexible" | "sequential";

export interface Course extends StrapiEntry {
  /**
   * Presentation only. It decides which dashboard panel a row appears in and
   * nothing else — never behaviour, permissions, routing or access. Moving a
   * row between panels must stay a one-line update.
   */
  type: CourseType;
  name: string;
  /** An optional short qualifier shown *beside* the name, never instead of it. */
  label: string | null;
  slug: string;
  description: string | null;
  cover: StrapiMedia | null;
  subject: string[];
  level: string | null;
  topics: string[];
  learningOutcomes: string[];
  prerequisites: string[];
  maximumStudents: number | null;
  enrolledStudentsCount: number;
  startDate: string | null;
  endDate: string | null;
  accessAfterEnd: boolean;
  enrollmentStartDate: string | null;
  enrollmentEndDate: string | null;
  progressStyle: ProgressStyle;
  privacy: CoursePrivacy;
  /**
   * Closed for new business, not ended: the existing roster keeps access and
   * the page keeps resolving. This is not a soft delete.
   */
  archivedAt: string | null;
}

/** The trimmed shape a list or card needs — never the whole row. */
export interface CourseCardData {
  documentId: string;
  name: string;
  label: string | null;
  slug: string;
  type: CourseType;
  privacy: CoursePrivacy;
  archivedAt: string | null;
  coverUrl: string | null;
  subject: string[];
  level: string | null;
  lessonCount: number;
  itemCount: number;
  enrolledStudentsCount: number;
  maximumStudents: number | null;
  startDate: string | null;
  endDate: string | null;
  enrollmentStartDate: string | null;
  enrollmentEndDate: string | null;
  totalDurationSeconds: number;
}

export interface Lesson extends StrapiEntry {
  name: string;
  /** A fractional index, not an integer — see the reorder helpers. */
  sortOrder: string;
}

import type { AttemptSummary } from "@/lib/assessments";

/**
 * What a lesson item can be.
 *
 * `file` and `assessment` are placements of a reusable, platform-owned thing.
 * `text` is written for the lesson it sits in — a passage belongs to the lesson
 * it was written for, not to a shared library.
 *
 * ⚠️ A `const` array with a guard, like `FILE_TYPES` below, so the API routes
 * validate against one source of truth. They used to read
 * `body.itemType === "assessment" ? "assessment" : "file"`, which silently
 * turned an unrecognised value into a file and then rejected it for having no
 * file attached. The mirror is `apps/cms/src/lib/lesson-items.ts`.
 */
export const LESSON_ITEM_TYPES = ["file", "assessment", "text"] as const;

export type LessonItemType = (typeof LESSON_ITEM_TYPES)[number];

export function isLessonItemType(value: unknown): value is LessonItemType {
  return typeof value === "string" && (LESSON_ITEM_TYPES as readonly string[]).includes(value);
}

/**
 * Where an item's URL points.
 *
 * ⚠️ Security, not presentation. `upload` is our own storage and the content
 * proxy may stream it; `external` is an address an author typed and the server
 * must never fetch — that would make the proxy a request-forgery primitive.
 */
export type ItemUrlSource = "upload" | "external";

export type AssessmentMode = "exam" | "assignment";

export const FILE_TYPES = [
  "video",
  "audio",
  "photo",
  "document",
  "presentation",
  "spreadsheet",
  "compressed",
  "others",
] as const;

export type FileType = (typeof FILE_TYPES)[number];

export function isFileType(value: unknown): value is FileType {
  return typeof value === "string" && (FILE_TYPES as readonly string[]).includes(value);
}

export type UploadStatus = "pending" | "complete";

export interface LibraryFile extends StrapiEntry {
  title: string;
  fileType: FileType | null;
  fileSizeBytes: number | null;
  durationSeconds: number | null;
  uploadStatus: UploadStatus;
  createdByUserId: string | null;
  archivedAt: string | null;
}

/**
 * A library row as the list renders it — deliberately not the raw entry.
 *
 * `extension` is sent *instead of* the URL: the list only needs the format, and
 * a storage path is not a thing to hand out for a column of text.
 */
export interface LibraryFileRow {
  documentId: string;
  title: string;
  fileType: FileType | null;
  extension: string;
  fileSizeBytes: number | null;
  durationSeconds: number | null;
  uploadStatus: UploadStatus;
  placementCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Assessment-only placement settings, packed into one JSON column. */
export interface PlacementConfig {
  timeLimitMinutes: number | null;
  requiredToAttempt: boolean;
  allowLate: boolean;
  shuffleQuestions: boolean;
}

export const DEFAULT_PLACEMENT_CONFIG: PlacementConfig = {
  timeLimitMinutes: null,
  requiredToAttempt: true,
  allowLate: false,
  shuffleQuestions: false,
};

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

const FULL_WINDOW: ResultVisibilityWindow = {
  responses: true,
  correctness: true,
  score: true,
  correctAnswers: true,
  feedback: true,
};

export function defaultResultVisibility(): ResultVisibility {
  return { requirePublish: true, afterSubmit: { ...FULL_WINDOW }, afterClose: { ...FULL_WINDOW } };
}

/**
 * Why an item is or is not reachable. The UI renders the reason rather than
 * silently hiding the row — "locked" without a cause is the failure this
 * vocabulary exists to prevent.
 */
export type AccessReason =
  | "admin"
  | "instructor"
  | "content_manager"
  | "enrolled"
  | "free_preview"
  | "hidden"
  | "not_enrolled"
  | "course_not_started"
  | "course_ended"
  | "scheduled_future"
  | "sequential_locked";

export interface LessonItemAccess {
  canAccess: boolean;
  reason: AccessReason;
}

export interface DisplayLessonItem {
  documentId: string;
  itemType: LessonItemType;
  /** The placement override, or the file/assessment's own title. */
  displayTitle: string;
  /** The override alone — null means it is borrowing the library's name. */
  titleOverride: string | null;
  description: string | null;
  /**
   * The written lesson, for a `text` item.
   *
   * Null whenever `canAccess` is false, for the same reason `url` is — a locked
   * lesson must not ship its content and trust the UI to hide it.
   */
  textBody: string | null;
  thumbnailUrl: string | null;
  fileType: FileType | null;
  /** Null whenever `canAccess` is false — a locked item never leaks a path. */
  url: string | null;
  /** Whether `url` is our storage or an author's address. See `ItemUrlSource`. */
  urlSource: ItemUrlSource | null;
  durationSeconds: number | null;
  fileSizeBytes: number | null;
  uploadStatus: UploadStatus | null;
  assessmentMode: AssessmentMode | null;
  assessmentDocumentId: string | null;
  submissionEndsAt: string | null;
  placementConfig: PlacementConfig;
  freePreview: boolean;
  isHidden: boolean;
  scheduledDate: string | null;
  sortOrder: string;
  canAccess: boolean;
  accessReason: AccessReason;
  completed: boolean;
  /** This learner's own run at an assessment placement. Null for staff and for files. */
  attemptSummary: AttemptSummary | null;
}

export interface DisplayLesson {
  documentId: string;
  name: string;
  sortOrder: string;
  /** Staff-only. A hidden lesson is stripped entirely for everyone else. */
  isHidden: boolean;
  items: DisplayLessonItem[];
}

export interface CourseStats {
  totalLessons: number;
  totalItems: number;
  totalDurationSeconds: number;
  enrolledStudents: number;
}

export type EnrollmentStatus = "pending" | "active" | "paused" | "removed";
export type EnrollmentSource = "self_serve" | "manual" | "invitation";

export interface Enrollment extends StrapiEntry {
  userId: string;
  status: EnrollmentStatus;
  source: EnrollmentSource;
  enrolledAt: string;
}

export interface CourseStaffGrant extends StrapiEntry {
  userId: string;
  permissions: CapabilityKey[];
}

/**
 * Assessment types live in `lib/assessments.ts` — the client-safe mirror of the
 * CMS contract, and the only place the taker/author/grader projections are
 * distinguished by name. Re-exported here so the curriculum types below can
 * name them without importing from two places.
 */
export type {
  AssessmentRow,
  AttemptGradeState,
  AttemptStatus,
  AttemptSummary,
  BuilderQuestion,
  McqOption,
  QuestionType,
  TakerQuestion,
} from "@/lib/assessments";

export interface PlatformUser {
  id: string;
  name: string | null;
  /** ⚠️ Never serialise this into a public page. See `queries/instructors.ts`. */
  email: string;
  image: string | null;
  role: string;
  createdAt: string;
  bio: string | null;
  /*
   * The instructor profile columns, as the raw JSON text the database holds.
   * Parsed by `lib/instructor-profile.ts` — the one place that decides what is
   * safe to put on a page, including which URLs may reach an `href`.
   */
  qualifications: string | null;
  skills: string | null;
  socialLinks: string | null;
}

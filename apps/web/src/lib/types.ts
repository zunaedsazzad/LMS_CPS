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

export type LessonItemType = "file" | "assessment";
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
  description: string | null;
  thumbnailUrl: string | null;
  fileType: FileType | null;
  /** Null whenever `canAccess` is false — a locked item never leaks a path. */
  url: string | null;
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

export type QuestionType = "mcq" | "written" | "file_upload";

export interface McqOption {
  id: string;
  text: string;
}

export interface AssessmentQuestion extends StrapiEntry {
  questionType: QuestionType;
  prompt: string;
  /** MCQ only. Empty for the other types. */
  options: McqOption[];
  answerMode: "single" | "multiple";
  required: boolean;
  graded: boolean;
  points: number;
  sortOrder: string;
}

/**
 * The taker-safe projection: `correctAnswer` is never serialised to a student.
 * Anything sent to the attempt screen must be this type, not the row.
 */
export type TakerQuestion = Omit<AssessmentQuestion, "id" | "publishedAt">;

export interface Assessment extends StrapiEntry {
  title: string;
  description: string | null;
  totalPoints: number;
  createdByUserId: string | null;
  archivedAt: string | null;
}

export interface AssessmentRow {
  documentId: string;
  title: string;
  questionCount: number;
  totalPoints: number;
  placementCount: number;
  submissionCount: number;
  createdAt: string;
  updatedAt: string;
}

export type AttemptStatus = "in_progress" | "submitted" | "expired";
export type GradeState = "pending" | "partial" | "graded";

export interface AttemptSummary {
  documentId: string;
  status: AttemptStatus;
  gradeState: GradeState;
  pointsEarned: number;
  maxPoints: number;
  resultPublished: boolean;
  isLate: boolean;
  expiresAt: string | null;
  answeredQuestions: number;
  totalQuestions: number;
}

export interface PlatformUser {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  role: string;
  createdAt: string;
}

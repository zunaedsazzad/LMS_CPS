/**
 * The shapes the seed content is authored in.
 *
 * Deliberately *not* the content-type shapes. Data written by hand should read
 * like a syllabus, not like a database row: a lesson item names the library
 * entry it places by key rather than by a documentId that does not exist until
 * the seed runs, and every date is an offset in days from the run rather than a
 * literal that would silently rot into the past.
 *
 * `scripts/seed-content.ts` is the one place that turns these into
 * `strapi.documents()` payloads.
 */
import type {
  McqOption,
  ResultVisibility,
} from '../../src/lib/assessment-types';
import type { CapabilityKey } from '../../src/lib/capabilities';

// ---------------------------------------------------------------- library

export type FileType =
  | 'video'
  | 'audio'
  | 'photo'
  | 'document'
  | 'presentation'
  | 'spreadsheet'
  | 'compressed'
  | 'others';

export interface SeedLibraryFile {
  /** Referenced by `SeedItem.libraryKey`. Unique across the whole seed. */
  key: string;
  title: string;
  /**
   * Every seeded entry is a *link*, never an upload — the controller's rule is
   * that a library row is one or the other, and this seed ships no bytes.
   */
  sourceUrl: string;
  fileType: FileType;
  durationSeconds?: number;
  fileSizeBytes?: number;
}

// ------------------------------------------------------------ assessments

export interface SeedQuestion {
  questionType: 'mcq' | 'written' | 'file_upload';
  prompt: string;
  /** MCQ only. Ids are local to the question and referenced by `correct`. */
  options?: McqOption[];
  answerMode?: 'single' | 'multiple';
  /** MCQ only — the option ids that score. A `single` question needs exactly one. */
  correct?: string[];
  /** Written only. */
  modelAnswer?: string;
  maxWords?: number;
  /** File upload only. */
  file?: { maxFiles: number; maxTotalBytes: number; allowedExtensions: string[] };
  feedback?: string;
  points?: number;
  required?: boolean;
  graded?: boolean;
}

export interface SeedAssessment {
  /** Referenced by `SeedItem.assessmentKey`. */
  key: string;
  title: string;
  description: string;
  /** Email of the instructor or content manager who authored it. */
  authorEmail: string;
  questions: SeedQuestion[];
}

// ------------------------------------------------------------- curriculum

export interface SeedItem {
  itemType: 'file' | 'assessment' | 'text';
  title: string;
  description?: string;
  /** `text` items: Markdown, rendered through the app's own small subset. */
  textBody?: string;
  /** `file` items: the library entry this places. */
  libraryKey?: string;
  /** `assessment` items: the assessment this places. */
  assessmentKey?: string;
  assessmentMode?: 'exam' | 'assignment';
  /** Days from the seed run; negative is in the past. */
  submissionEndsInDays?: number;
  scheduledInDays?: number;
  placementConfig?: {
    timeLimitMinutes: number | null;
    requiredToAttempt: boolean;
    allowLate: boolean;
    shuffleQuestions: boolean;
  };
  resultVisibility?: ResultVisibility;
  freePreview?: boolean;
  isHidden?: boolean;
}

export interface SeedLesson {
  name: string;
  isHidden?: boolean;
  items: SeedItem[];
}

export interface SeedStaffGrant {
  email: string;
  permissions: CapabilityKey[];
}

export interface SeedCourse {
  /** Stable handle used by the enrolment generator. */
  key: string;
  type: 'course' | 'batch';
  name: string;
  label?: string;
  slug: string;
  description: string;
  subject: string[];
  level: string;
  topics: string[];
  learningOutcomes: string[];
  prerequisites: string[];
  maximumStudents: number;
  /** All offsets in days from the seed run. */
  startsInDays: number;
  endsInDays: number;
  enrollmentOpensInDays: number;
  enrollmentClosesInDays: number;
  accessAfterEnd: boolean;
  progressStyle: 'flexible' | 'sequential';
  privacy: 'public' | 'private';
  reviewsEnabled: boolean;
  archivedDaysAgo?: number;
  /**
   * Roughly how full the roster should be, 0–1. The enrolment generator picks
   * that share of the learner pool; the ICPC bootcamp is set just short of its
   * cap so the catalogue's "seats left" badge has something to say.
   */
  fillRatio: number;
  staff: SeedStaffGrant[];
  lessons: SeedLesson[];
}

// -------------------------------------------------------------------- blog

export interface SeedBlogCategory {
  key: string;
  name: string;
  slug: string;
  description: string;
}

export interface SeedBlogPost {
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  tags: string[];
  categoryKey: string;
  authorEmail: string;
  status: 'draft' | 'scheduled' | 'published';
  /** Days from the seed run; a published post needs this in the past. */
  liveInDays: number;
  seoTitle?: string;
  seoDescription?: string;
  archived?: boolean;
}

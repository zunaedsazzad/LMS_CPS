import "server-only";

import { mediaUrl, strapiFetch, StrapiError } from "@/lib/strapi";
import type { Capabilities } from "@/lib/permissions";
import type { AttemptSummary } from "@/lib/assessments";
import type {
  AccessReason,
  DisplayLesson,
  FileType,
  ItemUrlSource,
  LessonItemType,
  PlacementConfig,
  UploadStatus,
} from "@/lib/types";

interface RawItem {
  documentId: string;
  itemType: LessonItemType;
  displayTitle: string;
  titleOverride: string | null;
  description: string | null;
  textBody: string | null;
  thumbnailUrl: string | null;
  fileType: FileType | null;
  url: string | null;
  urlSource: ItemUrlSource | null;
  durationSeconds: number | null;
  fileSizeBytes: number | null;
  uploadStatus: UploadStatus | null;
  assessmentMode: "exam" | "assignment" | null;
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
  attemptSummary: AttemptSummary | null;
}

interface RawLesson {
  documentId: string;
  name: string;
  sortOrder: string;
  isHidden: boolean;
  items: RawItem[];
}

export interface CurriculumStats {
  totalLessons: number;
  totalItems: number;
  totalDurationSeconds: number;
  completedItems: number;
}

export interface CurriculumPermissions {
  isCourseStaff: boolean;
  isAdmin: boolean;
  isContentManager: boolean;
  isAssignedInstructor: boolean;
  isEnrolled: boolean;
  hasValidAccess: boolean;
  canEnroll: boolean;
  capabilities: Capabilities;
}

export interface Curriculum {
  lessons: DisplayLesson[];
  stats: CurriculumStats;
  permissions: CurriculumPermissions;
  /**
   * The instant the access ladder shaped against. The page's clock starts from
   * it, so a countdown and a `scheduled_future` lock cannot disagree.
   */
  now: number;
}

/**
 * The shaped curriculum for one viewer.
 *
 * Strapi does the shaping, not this: `GET /courses/:id/curriculum` is the only
 * endpoint that serves a lesson tree, because the per-item access ladder has to
 * run somewhere a browser cannot skip. The raw `lesson` and `lesson-item`
 * collections are staff-only for exactly that reason.
 *
 * Returns null when the course is absent **or private to this viewer** — the
 * upstream 404s in both cases deliberately, since a private course must not
 * confirm its own existence.
 */
export async function getCurriculum(courseDocumentId: string): Promise<Curriculum | null> {
  try {
    const response = await strapiFetch<{
      data: RawLesson[];
      meta: { now: number; stats: CurriculumStats; permissions: CurriculumPermissions };
    }>(`/courses/${courseDocumentId}/curriculum`);

    return {
      lessons: response.data.map((lesson) => ({
        documentId: lesson.documentId,
        name: lesson.name,
        sortOrder: lesson.sortOrder,
        isHidden: lesson.isHidden,
        items: lesson.items.map((item) => ({
          ...item,
          // Absolutised here rather than in the CMS: the storage host is a
          // web-side concern, and the CMS should not have to know it.
          url: mediaUrl(item.url),
          thumbnailUrl: mediaUrl(item.thumbnailUrl),
          attemptSummary: item.attemptSummary ?? null,
        })),
      })),
      stats: response.meta.stats,
      permissions: response.meta.permissions,
      now: response.meta.now,
    };
  } catch (error) {
    if (error instanceof StrapiError && error.status === 404) return null;
    throw error;
  }
}

import type { Core } from '@strapi/strapi';

import {
  canAccessLessonItem,
  type AccessReason,
  type ProgressContext,
} from './item-access';
import type { AttemptSummary } from './assessment-types';
import type { ItemUrlSource, LessonItemType } from './lesson-items';
import type { CoursePermissions, CourseAccessRow } from './permissions';
import { sortByOrder } from './sort-order';

/** Assessment-only placement settings, packed into one JSON column. */
export interface PlacementConfig {
  timeLimitMinutes: number | null;
  requiredToAttempt: boolean;
  allowLate: boolean;
  shuffleQuestions: boolean;
}

const DEFAULT_PLACEMENT_CONFIG: PlacementConfig = {
  timeLimitMinutes: null,
  requiredToAttempt: true,
  allowLate: false,
  shuffleQuestions: false,
};

export function resolvePlacementConfig(value: unknown): PlacementConfig {
  const raw = (value ?? {}) as Partial<PlacementConfig>;
  return {
    timeLimitMinutes:
      typeof raw.timeLimitMinutes === 'number' && raw.timeLimitMinutes > 0
        ? raw.timeLimitMinutes
        : null,
    requiredToAttempt: raw.requiredToAttempt !== false,
    allowLate: raw.allowLate === true,
    shuffleQuestions: raw.shuffleQuestions === true,
  };
}

interface RawItem {
  documentId: string;
  itemType: LessonItemType;
  title: string | null;
  description: string | null;
  textBody: string | null;
  assessmentMode: 'exam' | 'assignment' | null;
  submissionEndsAt: string | null;
  placementConfig: unknown;
  resultVisibility: unknown;
  freePreview: boolean;
  isHidden: boolean;
  scheduledDate: string | null;
  sortOrder: string;
  thumbnail?: { url: string } | null;
  libraryFile?: {
    documentId: string;
    title: string;
    fileType: string | null;
    sourceUrl: string | null;
    durationSeconds: number | null;
    fileSizeBytes: string | number | null;
    uploadStatus: string;
    asset?: { url: string } | null;
  } | null;
  assessment?: { documentId: string; title: string } | null;
}

interface RawLesson {
  documentId: string;
  name: string;
  sortOrder: string;
  isHidden: boolean;
  items?: RawItem[];
}

export interface DisplayItem {
  documentId: string;
  itemType: LessonItemType;
  /** The placement override, or the file/assessment's own title. */
  displayTitle: string;
  /**
   * The override alone, null when there is none.
   *
   * Sent alongside `displayTitle` so the editor can tell "no override, showing
   * the library's name" from "overridden to that same name" — seeding a form
   * from `displayTitle` would turn the first into the second on the next save,
   * quietly cutting the placement loose from the library it borrows its name
   * from.
   */
  titleOverride: string | null;
  description: string | null;
  /**
   * The written lesson, for a `text` item.
   *
   * Null whenever `canAccess` is false, for exactly the same reason `url` is —
   * a locked lesson must not ship its content and rely on the UI to hide it.
   */
  textBody: string | null;
  thumbnailUrl: string | null;
  fileType: string | null;
  /** Null whenever `canAccess` is false — a locked item never leaks a path. */
  url: string | null;
  /**
   * Whether `url` points at our own storage or somewhere an author typed.
   *
   * ⚠️ The content proxy keys off this: it may stream an `upload` and must
   * never fetch an `external`, which would make it a server-side request
   * forgery primitive.
   */
  urlSource: ItemUrlSource | null;
  durationSeconds: number | null;
  fileSizeBytes: number | null;
  uploadStatus: string | null;
  assessmentMode: 'exam' | 'assignment' | null;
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
  /**
   * This learner's own run at this placement, or null.
   *
   * Attached after shaping rather than during it: the ladder decides *whether*
   * an item opens, which is a different question from *what happened* when this
   * person opened it, and staff have no attempt to report at all.
   */
  attemptSummary: AttemptSummary | null;
}

export interface DisplayLesson {
  documentId: string;
  name: string;
  sortOrder: string;
  isHidden: boolean;
  items: DisplayItem[];
}

export interface CurriculumStats {
  totalLessons: number;
  totalItems: number;
  totalDurationSeconds: number;
  completedItems: number;
}

/**
 * Loads the raw tree for a course, ordered.
 *
 * The populate clause is written inline rather than extracted to a constant:
 * Strapi's query types demand literal field names, and pulling the object out
 * widens them to `string[]`, which no longer typechecks.
 */
export async function loadLessonTree(
  strapi: Core.Strapi,
  courseDocumentId: string
): Promise<RawLesson[]> {
  const lessons = (await strapi.documents('api::lesson.lesson').findMany({
    filters: { course: { documentId: courseDocumentId } },
    populate: {
      items: {
        populate: {
          thumbnail: { fields: ['url'] },
          libraryFile: {
            fields: [
              'title',
              'fileType',
              'sourceUrl',
              'durationSeconds',
              'fileSizeBytes',
              'uploadStatus',
            ],
            populate: { asset: { fields: ['url'] } },
          },
          assessment: { fields: ['title'] },
        },
      },
    },
    limit: 500,
  })) as unknown as RawLesson[];

  return sortByOrder(lessons).map((lesson) => ({
    ...lesson,
    items: sortByOrder(lesson.items ?? []),
  }));
}

/** The lesson items this learner has already completed. */
export async function loadCompletedItemIds(
  strapi: Core.Strapi,
  courseDocumentId: string,
  userId: string
): Promise<Set<string>> {
  const rows = await strapi
    .documents('api::lesson-item-progress.lesson-item-progress')
    .findMany({
      filters: { userId, course: { documentId: courseDocumentId } },
      populate: { lessonItem: { fields: ['documentId'] } },
      limit: 1000,
    });

  const completed = new Set<string>();
  for (const row of rows) {
    const id = (row as { lessonItem?: { documentId?: string } }).lessonItem?.documentId;
    if (id) completed.add(id);
  }
  return completed;
}

/**
 * Shapes the tree for one viewer.
 *
 * This is the ONLY place a curriculum is turned into something a browser sees,
 * and three things happen here that must not be skipped:
 *
 *  1. Every item is run through the access ladder, and carries its **reason
 *     code** — so the UI can say *why* something is locked rather than just
 *     hiding the row.
 *  2. A locked item's `url` is **nulled**. Access that only hides the play
 *     button is not access control.
 *  3. Hidden items are **removed entirely** for non-staff, and a lesson left
 *     with no visible items is dropped with them — an empty lesson advertises
 *     that something is being withheld.
 */
export function shapeCurriculum(
  lessons: RawLesson[],
  permissions: CoursePermissions,
  course: Pick<CourseAccessRow, 'startDate' | 'endDate' | 'accessAfterEnd' | 'progressStyle'>,
  completed: Set<string>,
  now = Date.now()
): { lessons: DisplayLesson[]; stats: CurriculumStats } {
  const isStaff = permissions.isCourseStaff;

  /*
   * Sequential gating needs the whole ordered run of items and which of them
   * are optional, built once from the non-hidden items. Only computed for a
   * sequential course being viewed by a learner — staff are never gated, and a
   * flexible course has no frontier to find.
   */
  let progress: ProgressContext | undefined;
  if (!isStaff && course.progressStyle === 'sequential') {
    const ordered: string[] = [];
    const optional = new Set<string>();
    for (const lesson of lessons) {
      for (const item of lesson.items ?? []) {
        if (item.isHidden) continue;
        ordered.push(item.documentId);
        // An assessment nobody is required to attempt must not block what
        // follows it.
        if (
          item.itemType === 'assessment' &&
          !resolvePlacementConfig(item.placementConfig).requiredToAttempt
        ) {
          optional.add(item.documentId);
        }
      }
    }
    progress = { orderedItemIds: ordered, completed, optionalItemIds: optional };
  }

  const shaped: DisplayLesson[] = [];
  let totalItems = 0;
  let totalDurationSeconds = 0;
  let completedItems = 0;

  for (const lesson of lessons) {
    const items: DisplayItem[] = [];

    for (const item of lesson.items ?? []) {
      const access = canAccessLessonItem(
        permissions,
        {
          documentId: item.documentId,
          itemType: item.itemType,
          freePreview: item.freePreview,
          isHidden: item.isHidden,
          scheduledDate: item.scheduledDate,
        },
        course,
        progress,
        now
      );

      if (!isStaff && item.isHidden) continue;

      const file = item.libraryFile;
      const size = file?.fileSizeBytes;

      /*
       * A library row is either uploaded bytes or a pasted address, never both
       * — the library controller enforces that. The source travels with the URL
       * because the content proxy is only allowed to fetch the first kind.
       */
      const resolvedUrl = file ? (file.sourceUrl ?? file.asset?.url ?? null) : null;
      const urlSource: ItemUrlSource | null = !resolvedUrl
        ? null
        : file?.sourceUrl
          ? 'external'
          : 'upload';

      items.push({
        documentId: item.documentId,
        itemType: item.itemType,
        // A text item has no library file or assessment to borrow a name from,
        // so its own title is the only one it will ever have.
        displayTitle: item.title?.trim() || file?.title || item.assessment?.title || 'Untitled',
        titleOverride: item.title?.trim() || null,
        description: item.description,
        // Nulled by the same guard as `url`: access that only hides the reader
        // is not access control.
        textBody: access.canAccess ? (item.textBody ?? null) : null,
        thumbnailUrl: item.thumbnail?.url ?? null,
        fileType: file?.fileType ?? null,
        url: access.canAccess ? resolvedUrl : null,
        urlSource: access.canAccess ? urlSource : null,
        durationSeconds: file?.durationSeconds ?? null,
        fileSizeBytes: size === null || size === undefined ? null : Number(size),
        uploadStatus: file?.uploadStatus ?? null,
        assessmentMode: item.itemType === 'assessment' ? (item.assessmentMode ?? 'exam') : null,
        assessmentDocumentId: item.assessment?.documentId ?? null,
        submissionEndsAt: item.submissionEndsAt,
        placementConfig: resolvePlacementConfig(item.placementConfig),
        freePreview: item.freePreview,
        isHidden: item.isHidden,
        scheduledDate: item.scheduledDate,
        sortOrder: item.sortOrder,
        canAccess: access.canAccess,
        accessReason: access.reason,
        completed: completed.has(item.documentId),
        attemptSummary: null,
      });

      totalItems += 1;
      totalDurationSeconds += file?.durationSeconds ?? 0;
      if (completed.has(item.documentId)) completedItems += 1;
    }

    // A lesson whose every item was hidden is dropped rather than rendered
    // empty — an empty lesson announces that something is being withheld.
    if (!isStaff && items.length === 0) continue;
    if (!isStaff && lesson.isHidden) continue;

    shaped.push({
      documentId: lesson.documentId,
      name: lesson.name,
      sortOrder: lesson.sortOrder,
      isHidden: lesson.isHidden,
      items,
    });
  }

  return {
    lessons: shaped,
    stats: {
      totalLessons: shaped.length,
      totalItems,
      totalDurationSeconds,
      completedItems,
    },
  };
}

export { DEFAULT_PLACEMENT_CONFIG };

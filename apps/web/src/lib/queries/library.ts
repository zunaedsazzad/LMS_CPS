import "server-only";

import type { RequestViewer } from "@/lib/api";
import { fileExtensionLabel } from "@/lib/file-types";
import { mediaUrl, StrapiError, strapiFetch, type StrapiResponse } from "@/lib/strapi";
import type { FileType, LibraryFileRow, UploadStatus } from "@/lib/types";

interface RawLibraryFile {
  documentId: string;
  title: string;
  fileType: FileType | null;
  fileSizeBytes: string | number | null;
  durationSeconds: number | null;
  uploadStatus: UploadStatus;
  createdAt: string;
  updatedAt: string;
  asset: { url: string; mime?: string | null; name?: string | null } | null;
  placements?: { documentId: string }[];
}

/**
 * Shapes a raw row for the list.
 *
 * The URL is deliberately withheld: the list only needs the *format*, and a
 * storage path is not a thing to hand out for a column of text. `extension` is
 * sent instead.
 *
 * `fileSizeBytes` arrives as a string — it is a bigint column, and Postgres
 * drivers return those as strings to avoid silently truncating past 2^53.
 */
function toRow(file: RawLibraryFile): LibraryFileRow {
  const size = file.fileSizeBytes;
  return {
    documentId: file.documentId,
    title: file.title,
    fileType: file.fileType,
    extension: fileExtensionLabel(file.asset?.url),
    fileSizeBytes: size === null || size === undefined ? null : Number(size),
    durationSeconds: file.durationSeconds,
    uploadStatus: file.uploadStatus,
    placementCount: file.placements?.length ?? 0,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
  };
}

/**
 * One file, with everything needed to *show* it.
 *
 * `assetUrl` is the storage location and stays on the server — the route hands
 * the browser a path back into this app instead, so the bytes are served behind
 * the same permission check that guards the rest of the library.
 */
export interface LibraryFileDetail extends LibraryFileRow {
  mime: string | null;
  fileName: string | null;
  assetUrl: string | null;
}

export async function getLibraryFile(
  fileDocumentId: string,
): Promise<LibraryFileDetail | null> {
  // A deleted file is a normal outcome here — someone can hold a stale row from
  // a list they loaded a minute ago — so the upstream 404 becomes `null` rather
  // than an error the caller has to translate back into "no such file".
  const response = await strapiFetch<StrapiResponse<RawLibraryFile | null>>(
    `/library-files/${fileDocumentId}`,
    {
      query: {
        "populate[asset][fields][0]": "url",
        "populate[asset][fields][1]": "mime",
        "populate[asset][fields][2]": "name",
        "populate[placements][fields][0]": "documentId",
      },
    },
  ).catch((error: unknown) => {
    if (error instanceof StrapiError && error.status === 404) return null;
    throw error;
  });

  const file = response?.data;
  if (!file) return null;

  return {
    ...toRow(file),
    mime: file.asset?.mime ?? null,
    fileName: file.asset?.name ?? null,
    assetUrl: mediaUrl(file.asset?.url),
  };
}

export type LibrarySortBy = "updatedAt" | "createdAt" | "title" | "size" | "placements";
export type UsageFilter = "all" | "placed" | "unplaced";
export type StatusFilter = "all" | "ready" | "processing";
export type AddedPreset = "all" | "last7" | "last30" | "last90" | "thisYear";

export interface ListLibraryOptions {
  search: string | null;
  fileType: FileType | "all";
  usage: UsageFilter;
  status: StatusFilter;
  added: AddedPreset;
  sortBy: LibrarySortBy;
  sortOrder: "asc" | "desc";
  page: number;
  pageSize: number;
}

/**
 * The "added" presets resolve through one vocabulary shared with every other
 * panel, so "last 30 days" means one thing across the product.
 */
function addedSince(preset: AddedPreset): string | null {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  switch (preset) {
    case "last7":
      return new Date(now - 7 * day).toISOString();
    case "last30":
      return new Date(now - 30 * day).toISOString();
    case "last90":
      return new Date(now - 90 * day).toISOString();
    case "thisYear":
      return new Date(new Date().getFullYear(), 0, 1).toISOString();
    default:
      return null;
  }
}

const SORT_FIELD: Record<Exclude<LibrarySortBy, "placements">, string> = {
  updatedAt: "updatedAt",
  createdAt: "createdAt",
  title: "title",
  size: "fileSizeBytes",
};

export async function listLibraryFiles(
  _viewer: RequestViewer,
  options: ListLibraryOptions,
): Promise<{ files: LibraryFileRow[]; total: number }> {
  const query: Record<string, string | number> = {
    // Archived rows are soft-hidden. The list always excludes them.
    "filters[archivedAt][$null]": "true",
    "populate[asset][fields][0]": "url",
    "populate[placements][fields][0]": "documentId",
    "pagination[page]": options.page,
    "pagination[pageSize]": options.pageSize,
  };

  if (options.search) query["filters[title][$containsi]"] = options.search;
  if (options.fileType !== "all") query["filters[fileType][$eq]"] = options.fileType;
  if (options.status !== "all") {
    query["filters[uploadStatus][$eq]"] = options.status === "ready" ? "complete" : "pending";
  }

  const since = addedSince(options.added);
  if (since) query["filters[createdAt][$gte]"] = since;

  /*
   * Placement count is a relation length, which Strapi cannot sort or filter
   * on. Those two cases are resolved in memory below over a wider page — which
   * is why the page size is capped at 100: the trade is bounded.
   */
  const sortsInMemory = options.sortBy === "placements" || options.usage !== "all";

  if (sortsInMemory) {
    query["pagination[page]"] = 1;
    query["pagination[pageSize]"] = 100;
  } else if (options.sortBy !== "placements") {
    query.sort = `${SORT_FIELD[options.sortBy]}:${options.sortOrder}`;
  }

  const response = await strapiFetch<StrapiResponse<RawLibraryFile[]>>("/library-files", { query });
  let rows = response.data.map(toRow);

  if (sortsInMemory) {
    if (options.usage === "placed") rows = rows.filter((row) => row.placementCount > 0);
    if (options.usage === "unplaced") rows = rows.filter((row) => row.placementCount === 0);

    rows.sort((a, b) => {
      let comparison: number;
      switch (options.sortBy) {
        case "placements":
          comparison = a.placementCount - b.placementCount;
          break;
        case "title":
          comparison = a.title.localeCompare(b.title);
          break;
        case "size":
          // Unknown size sorts LAST in either direction. A file whose bytes are
          // not known yet is not the biggest file in the library, and a naive
          // null-as-zero would park every one of them at one end.
          if (a.fileSizeBytes === null && b.fileSizeBytes === null) comparison = 0;
          else if (a.fileSizeBytes === null) return 1;
          else if (b.fileSizeBytes === null) return -1;
          else comparison = a.fileSizeBytes - b.fileSizeBytes;
          break;
        default: {
          const field = options.sortBy === "createdAt" ? "createdAt" : "updatedAt";
          comparison = new Date(a[field]).getTime() - new Date(b[field]).getTime();
          break;
        }
      }
      // Always an id tiebreaker: two rows sorting equal can otherwise swap
      // between pages, so one is shown twice and another never.
      if (comparison === 0) return a.documentId.localeCompare(b.documentId);
      return options.sortOrder === "asc" ? comparison : -comparison;
    });

    const total = rows.length;
    const start = (options.page - 1) * options.pageSize;
    return { files: rows.slice(start, start + options.pageSize), total };
  }

  return {
    files: rows,
    total: response.meta.pagination?.total ?? rows.length,
  };
}

export interface LibraryOverview {
  totalFiles: number;
  totalBytes: number;
  placed: number;
  unused: number;
  addedLast30: number;
  /** Files bucketed by how many lessons place them. */
  usageDistribution: { label: string; count: number }[];
}

/**
 * The overview band.
 *
 * ⚠️ It ignores the panel's search, type filter and course scope. The band
 * answers "what is in the library overall"; the list answers "which files
 * match". A total that moves as you type is not a total.
 *
 * `placed` is derived from the same rows the distribution is built from, so the
 * figure and the chart can never drift apart — a second query counting "files
 * in use" would eventually disagree with the first.
 */
export async function getLibraryOverview(): Promise<LibraryOverview> {
  const response = await strapiFetch<StrapiResponse<RawLibraryFile[]>>("/library-files", {
    query: {
      "filters[archivedAt][$null]": "true",
      "fields[0]": "title",
      "fields[1]": "fileSizeBytes",
      "fields[2]": "createdAt",
      "populate[placements][fields][0]": "documentId",
      "pagination[pageSize]": 500,
    },
  });

  const rows = response.data.map(toRow);
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;

  const buckets = [
    { label: "0", test: (n: number) => n === 0 },
    { label: "1", test: (n: number) => n === 1 },
    { label: "2", test: (n: number) => n === 2 },
    { label: "3–5", test: (n: number) => n >= 3 && n <= 5 },
    { label: "6+", test: (n: number) => n >= 6 },
  ];

  return {
    totalFiles: response.meta.pagination?.total ?? rows.length,
    totalBytes: rows.reduce((sum, row) => sum + (row.fileSizeBytes ?? 0), 0),
    placed: rows.filter((row) => row.placementCount > 0).length,
    unused: rows.filter((row) => row.placementCount === 0).length,
    addedLast30: rows.filter((row) => new Date(row.createdAt).getTime() >= cutoff).length,
    usageDistribution: buckets.map((bucket) => ({
      label: bucket.label,
      count: rows.filter((row) => bucket.test(row.placementCount)).length,
    })),
  };
}

export interface Placement {
  itemId: string;
  itemTitle: string | null;
  lessonId: string;
  lessonName: string;
  courseId: string;
  courseName: string;
  courseLabel: string | null;
  courseSlug: string | null;
  courseArchivedAt: string | null;
  createdAt: string;
}

/**
 * Where a file is used.
 *
 * Read-only by design: placements are edited from a course's curriculum. The
 * library only answers the question its own count raises.
 */
export async function listPlacements(fileDocumentId: string): Promise<{
  placements: Placement[];
  total: number;
  courseCount: number;
}> {
  const response = await strapiFetch<
    StrapiResponse<
      {
        documentId: string;
        title: string | null;
        createdAt: string;
        lesson: { documentId: string; name: string } | null;
        course: {
          documentId: string;
          name: string;
          label: string | null;
          slug: string | null;
          archivedAt: string | null;
        } | null;
      }[]
    >
  >("/lesson-items", {
    query: {
      "filters[libraryFile][documentId][$eq]": fileDocumentId,
      "populate[lesson][fields][0]": "name",
      "populate[course][fields][0]": "name",
      "populate[course][fields][1]": "label",
      "populate[course][fields][2]": "slug",
      "populate[course][fields][3]": "archivedAt",
      "pagination[pageSize]": 100,
    },
  });

  const placements: Placement[] = response.data.map((item) => ({
    itemId: item.documentId,
    itemTitle: item.title,
    lessonId: item.lesson?.documentId ?? "",
    lessonName: item.lesson?.name ?? "Unknown lesson",
    courseId: item.course?.documentId ?? "",
    courseName: item.course?.name ?? "Unknown course",
    courseLabel: item.course?.label ?? null,
    courseSlug: item.course?.slug ?? null,
    courseArchivedAt: item.course?.archivedAt ?? null,
    createdAt: item.createdAt,
  }));

  return {
    placements,
    total: placements.length,
    /*
     * `courseCount` alongside `total` on purpose: "9 placements" and
     * "9 placements across 2 courses" answer different questions, and the
     * second is the one that decides whether a delete is survivable.
     */
    courseCount: new Set(placements.map((placement) => placement.courseId).filter(Boolean)).size,
  };
}

export interface DeletionImpact {
  courses: number;
  lessons: number;
  items: number;
  students: number;
  completions: number;
}

/**
 * What a delete destroys, counted live.
 *
 * The confirmation must STATE the damage rather than warn vaguely — a stale
 * number here would understate a cascade nobody can undo.
 *
 * Courses and lessons are reported as *affected*, not deleted: they survive and
 * lose an item. Only `lesson_items` and the progress rows hanging off them go.
 */
export async function getDeletionImpact(fileDocumentId: string): Promise<DeletionImpact> {
  const { placements } = await listPlacements(fileDocumentId);
  if (placements.length === 0) {
    return { courses: 0, lessons: 0, items: 0, students: 0, completions: 0 };
  }

  const progress = await strapiFetch<StrapiResponse<{ userId: string }[]>>(
    "/lesson-item-progresses",
    {
      query: {
        ...Object.fromEntries(
          placements.map((placement, index) => [
            `filters[lessonItem][documentId][$in][${index}]`,
            placement.itemId,
          ]),
        ),
        "fields[0]": "userId",
        "pagination[pageSize]": 500,
      },
    },
  );

  return {
    // DISTINCT, not a raw count: one lesson may place the same file twice, and
    // one item may be completed by many learners. A plain count would report a
    // file finished by 12 people as sitting in 12 lessons.
    courses: new Set(placements.map((p) => p.courseId).filter(Boolean)).size,
    lessons: new Set(placements.map((p) => p.lessonId).filter(Boolean)).size,
    items: placements.length,
    students: new Set(progress.data.map((row) => row.userId)).size,
    completions: progress.data.length,
  };
}

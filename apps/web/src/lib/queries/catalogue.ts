import "server-only";

import type { CatalogueSort } from "@/lib/catalogue-sort";
import { mediaUrl, strapiFetch, strapiFetchOr, type StrapiResponse } from "@/lib/strapi";
import type { CourseCardData, CourseType } from "@/lib/types";

export interface CatalogueFilters {
  search: string | null;
  type: CourseType | "all";
  subject: string | null;
  level: string | null;
  sort: CatalogueSort;
  page: number;
  pageSize: number;
}

export interface CatalogueResult {
  courses: CourseCardData[];
  total: number;
  pageCount: number;
  /**
   * Every subject, level and kind present in the CATALOGUE — not in the
   * current page. A control that only offers what is already on screen cannot
   * broaden a search, and the tabs would vanish the moment a filter emptied
   * the grid.
   */
  facets: { subjects: string[]; levels: string[]; types: CourseType[] };
  /** The courses this viewer is already enrolled in, so cards can say so. */
  enrolledIds: Set<string>;
}

interface RawCourse {
  documentId: string;
  name: string;
  label: string | null;
  slug: string;
  type: CourseType;
  privacy: "public" | "private";
  archivedAt: string | null;
  subject: string[] | null;
  level: string | null;
  enrolledStudentsCount: number;
  maximumStudents: number | null;
  startDate: string | null;
  endDate: string | null;
  enrollmentStartDate: string | null;
  enrollmentEndDate: string | null;
  createdAt: string;
  cover: { url: string } | null;
  lessons?: { documentId: string }[];
}

function toCardData(course: RawCourse): CourseCardData {
  return {
    documentId: course.documentId,
    name: course.name,
    label: course.label,
    slug: course.slug,
    type: course.type,
    privacy: course.privacy,
    archivedAt: course.archivedAt,
    coverUrl: mediaUrl(course.cover?.url),
    subject: Array.isArray(course.subject) ? course.subject : [],
    level: course.level,
    lessonCount: course.lessons?.length ?? 0,
    itemCount: 0,
    enrolledStudentsCount: course.enrolledStudentsCount ?? 0,
    maximumStudents: course.maximumStudents,
    startDate: course.startDate,
    endDate: course.endDate,
    enrollmentStartDate: course.enrollmentStartDate,
    enrollmentEndDate: course.enrollmentEndDate,
    totalDurationSeconds: 0,
  };
}

const SORT_FIELD: Record<CatalogueSort, string> = {
  newest: "createdAt:desc",
  name: "name:asc",
  students: "enrolledStudentsCount:desc",
  // Undated courses fall to the end on an ascending sort, which is where they
  // belong: "starting soonest" has nothing to say about a course with no date.
  starting: "startDate:asc",
};

const CARD_QUERY = {
  "populate[cover][fields][0]": "url",
  "populate[lessons][fields][0]": "documentId",
  "fields[0]": "name",
  "fields[1]": "label",
  "fields[2]": "slug",
  "fields[3]": "type",
  "fields[4]": "privacy",
  "fields[5]": "archivedAt",
  "fields[6]": "subject",
  "fields[7]": "level",
  "fields[8]": "enrolledStudentsCount",
  "fields[9]": "maximumStudents",
  "fields[10]": "startDate",
  "fields[11]": "endDate",
  "fields[12]": "enrollmentStartDate",
  "fields[13]": "enrollmentEndDate",
  "fields[14]": "createdAt",
} as const;

/**
 * The public catalogue: public, non-archived courses only.
 *
 * Archived is *closed for new business, not ended* — its roster keeps access
 * and its page keeps resolving, but it takes no new enrolments, so listing it
 * would advertise something nobody can join.
 *
 * Never throws. A CMS that is down should cost a visitor the grid, not the page.
 */
export async function listCatalogue(
  filters: CatalogueFilters,
  viewerId: string | null,
): Promise<CatalogueResult> {
  const empty: CatalogueResult = {
    courses: [],
    total: 0,
    pageCount: 1,
    facets: { subjects: [], levels: [], types: [] },
    enrolledIds: new Set(),
  };

  return strapiFetchOr(empty, async () => {
    const query: Record<string, string | number> = {
      ...CARD_QUERY,
      "filters[privacy][$eq]": "public",
      "filters[archivedAt][$null]": "true",
      sort: SORT_FIELD[filters.sort],
      "pagination[page]": filters.page,
      "pagination[pageSize]": filters.pageSize,
    };

    if (filters.search) query["filters[name][$containsi]"] = filters.search;
    if (filters.type !== "all") query["filters[type][$eq]"] = filters.type;
    if (filters.level) query["filters[level][$eqi]"] = filters.level;
    /*
     * `subject` is a JSON array column, so Strapi cannot filter inside it.
     * The facet query below already holds every public course, so the match is
     * done there and the ids are handed back as a filter — which keeps the
     * paging honest rather than trimming a page after the fact.
     */

    // Facets are built from the whole catalogue, not the current page: a filter
    // control that only offers what is already on screen cannot broaden a search.
    const facetResponse = await strapiFetch<
      StrapiResponse<
        {
          documentId: string;
          subject: string[] | null;
          level: string | null;
          type: CourseType;
        }[]
      >
    >("/courses", {
      auth: false,
      query: {
        "filters[privacy][$eq]": "public",
        "filters[archivedAt][$null]": "true",
        "fields[0]": "subject",
        "fields[1]": "level",
        "fields[2]": "type",
        "pagination[pageSize]": 500,
      },
    });

    const subjects = new Set<string>();
    const levels = new Set<string>();
    const types = new Set<CourseType>();
    for (const row of facetResponse.data) {
      for (const value of row.subject ?? []) if (value.trim()) subjects.add(value.trim());
      if (row.level?.trim()) levels.add(row.level.trim());
      types.add(row.type);
    }

    const facets = {
      subjects: [...subjects].sort(),
      levels: [...levels].sort(),
      types: (["course", "batch"] as const).filter((value) => types.has(value)),
    };

    if (filters.subject) {
      const matching = facetResponse.data
        .filter((row) =>
          (row.subject ?? []).some(
            (value) => value.toLowerCase() === filters.subject!.toLowerCase(),
          ),
        )
        .map((row) => row.documentId);

      // No match means no results — returning early matters, because Strapi
      // silently drops an empty `$in` filter and would list everything.
      if (matching.length === 0) return { ...empty, facets };
      matching.forEach((id, index) => {
        query[`filters[documentId][$in][${index}]`] = id;
      });
    }

    const response = await strapiFetch<StrapiResponse<RawCourse[]>>("/courses", {
      auth: false,
      query,
    });

    const total = response.meta.pagination?.total ?? response.data.length;

    return {
      courses: response.data.map(toCardData),
      total,
      pageCount: Math.max(1, Math.ceil(total / filters.pageSize)),
      facets,
      enrolledIds: viewerId ? await enrolledCourseIds(viewerId) : new Set<string>(),
    };
  });
}

/**
 * The courses a viewer is on the roster for.
 *
 * `removed` is history — someone who left a course should see "Enrol", not
 * "Continue".
 */
async function enrolledCourseIds(userId: string): Promise<Set<string>> {
  return strapiFetchOr(new Set<string>(), async () => {
    const response = await strapiFetch<StrapiResponse<{ courseDocumentId: string }[]>>(
      "/course-enrollments",
      {
        query: {
          "filters[userId][$eq]": userId,
          "filters[status][$in][0]": "active",
          "filters[status][$in][1]": "paused",
          "fields[0]": "courseDocumentId",
          "pagination[pageSize]": 200,
        },
      },
    );
    return new Set(response.data.map((row) => row.courseDocumentId).filter(Boolean));
  });
}

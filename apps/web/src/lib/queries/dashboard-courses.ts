import "server-only";

import type { RequestViewer } from "@/lib/api";
import { sanitizeCapabilityKeys, type CapabilityKey } from "@/lib/permissions";
import { mediaUrl, strapiFetch, type StrapiResponse } from "@/lib/strapi";
import type { CourseCardData, CourseType } from "@/lib/types";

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

export type CourseSortBy = "createdAt" | "name" | "students" | "startDate";
export type CourseStatusFilter = "all" | "public" | "private" | "archived";

export interface ListCoursesOptions {
  type: CourseType | null;
  search: string | null;
  status: CourseStatusFilter;
  sortBy: CourseSortBy;
  sortOrder: "asc" | "desc";
  page: number;
  pageSize: number;
}

const SORT_FIELD: Record<CourseSortBy, string> = {
  createdAt: "createdAt",
  name: "name",
  students: "enrolledStudentsCount",
  startDate: "startDate",
};

/**
 * The dashboard course list, scoped by role.
 *
 *  - **Admin / Content Manager** see every course, private and archived
 *    included — archived is where they would go to un-archive one.
 *  - **Instructor** sees only the courses they staff.
 *  - **Student** sees only what they are enrolled in.
 *
 * Scoping happens by resolving the caller's own ids first and filtering on
 * them, rather than fetching everything and trimming afterwards: a list the
 * server never assembled cannot leak.
 */
export async function listDashboardCourses(
  viewer: RequestViewer,
  options: ListCoursesOptions,
): Promise<{ courses: CourseCardData[]; total: number; editableIds: string[] }> {
  const filters: Record<string, string | number | string[]> = {};

  if (options.type) filters["filters[type][$eq]"] = options.type;
  if (options.search) filters["filters[name][$containsi]"] = options.search;

  switch (options.status) {
    case "archived":
      filters["filters[archivedAt][$notNull]"] = "true";
      break;
    case "public":
      filters["filters[privacy][$eq]"] = "public";
      filters["filters[archivedAt][$null]"] = "true";
      break;
    case "private":
      filters["filters[privacy][$eq]"] = "private";
      filters["filters[archivedAt][$null]"] = "true";
      break;
    default:
      // "all" still excludes nothing — an admin needs to see archived rows in
      // the unfiltered list to be able to restore them.
      break;
  }

  /*
   * Which of these the viewer may actually EDIT.
   *
   * Admins and content managers hold `course.settings` on everything by role.
   * An instructor holds it only where their grant says so — and the default
   * staff preset does NOT include it — so showing them an edit button on every
   * course they staff would mostly produce 403s.
   */
  let editableIds: string[] = [];

  if (viewer.role === "instructor") {
    const grants = await staffedGrants(viewer);
    // No grants means no courses. Returning early matters: an empty `$in`
    // filter is silently dropped by Strapi, which would list everything.
    if (grants.length === 0) return { courses: [], total: 0, editableIds: [] };
    filters["filters[documentId][$in]"] = grants.map((grant) => grant.courseId);
    editableIds = grants
      .filter((grant) => grant.permissions.includes("course.settings"))
      .map((grant) => grant.courseId);
  }

  if (viewer.role === "student") {
    const ids = await enrolledCourseIds(viewer);
    if (ids.length === 0) return { courses: [], total: 0, editableIds: [] };
    filters["filters[documentId][$in]"] = ids;
    filters["filters[archivedAt][$null]"] = "true";
  }

  const response = await strapiFetch<StrapiResponse<RawCourse[]>>("/courses", {
    query: {
      ...filters,
      "populate[cover][fields][0]": "url",
      "populate[lessons][fields][0]": "documentId",
      sort: `${SORT_FIELD[options.sortBy]}:${options.sortOrder}`,
      "pagination[page]": options.page,
      "pagination[pageSize]": options.pageSize,
    },
  });

  const courses = response.data.map(toCardData);

  return {
    courses,
    total: response.meta.pagination?.total ?? courses.length,
    editableIds:
      viewer.role === "admin" || viewer.role === "content_manager"
        ? courses.map((course) => course.documentId)
        : editableIds,
  };
}

/** An instructor's grants, with the capabilities each one carries. */
async function staffedGrants(
  viewer: RequestViewer,
): Promise<{ courseId: string; permissions: CapabilityKey[] }[]> {
  const response = await strapiFetch<
    StrapiResponse<{ permissions: unknown; course: { documentId: string } | null }[]>
  >("/course-staffs", {
    query: {
      "filters[userId][$eq]": viewer.id,
      "fields[0]": "permissions",
      "populate[course][fields][0]": "documentId",
      "pagination[pageSize]": 200,
    },
  });

  return response.data
    .filter((grant) => grant.course?.documentId)
    .map((grant) => ({
      courseId: grant.course!.documentId,
      // Sanitised on the way out too: a grant written before a key was retired
      // must not resurrect it.
      permissions: sanitizeCapabilityKeys(grant.permissions),
    }));
}

export async function staffedCourseIds(viewer: RequestViewer): Promise<string[]> {
  const response = await strapiFetch<
    StrapiResponse<{ course: { documentId: string } | null }[]>
  >("/course-staffs", {
    query: {
      "filters[userId][$eq]": viewer.id,
      "populate[course][fields][0]": "documentId",
      "pagination[pageSize]": 200,
    },
  });

  return response.data
    .map((grant) => grant.course?.documentId)
    .filter((id): id is string => Boolean(id));
}

export async function enrolledCourseIds(viewer: RequestViewer): Promise<string[]> {
  const response = await strapiFetch<StrapiResponse<{ courseDocumentId: string }[]>>(
    "/course-enrollments",
    {
      query: {
        "filters[userId][$eq]": viewer.id,
        // `removed` is history: someone who left a course must not still see it
        // in "my courses".
        "filters[status][$in][0]": "active",
        "filters[status][$in][1]": "paused",
        "fields[0]": "courseDocumentId",
        "pagination[pageSize]": 200,
      },
    },
  );

  return response.data.map((row) => row.courseDocumentId).filter(Boolean);
}

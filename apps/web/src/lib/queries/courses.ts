import "server-only";

import type { CourseCardData, CourseType } from "@/lib/types";
import { mediaUrl, strapiFetch, strapiFetchOr, type StrapiResponse } from "@/lib/strapi";

/** The relation shape Strapi returns when populating a course's curriculum. */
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
  lessonItems?: { durationSeconds?: number | null }[];
}

function toCardData(course: RawCourse): CourseCardData {
  const items = course.lessonItems ?? [];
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
    itemCount: items.length,
    enrolledStudentsCount: course.enrolledStudentsCount ?? 0,
    maximumStudents: course.maximumStudents,
    startDate: course.startDate,
    endDate: course.endDate,
    enrollmentStartDate: course.enrollmentStartDate,
    enrollmentEndDate: course.enrollmentEndDate,
    totalDurationSeconds: items.reduce((sum, item) => sum + (item.durationSeconds ?? 0), 0),
  };
}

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
} as const;

/**
 * The public catalogue.
 *
 * Filters to public, non-archived courses. An archived course is closed for new
 * business — its existing roster keeps access and its page keeps resolving, but
 * it is out of the catalogue and takes no new enrolments, so listing it would
 * advertise something nobody can join.
 *
 * Returns an empty list rather than throwing: a CMS that is down should cost a
 * visitor the course shelf, not the whole page.
 */
export function listPublicCourses(limit = 12) {
  return strapiFetchOr<CourseCardData[]>([], async () => {
    const response = await strapiFetch<StrapiResponse<RawCourse[]>>("/courses", {
      auth: false,
      query: {
        ...CARD_QUERY,
        "filters[privacy][$eq]": "public",
        "filters[archivedAt][$null]": "true",
        sort: "createdAt:desc",
        "pagination[pageSize]": limit,
      },
    });
    return response.data.map(toCardData);
  });
}

export interface PublicStats {
  courseCount: number;
  studentCount: number;
}

/** Headline figures for the landing page. Zeroes when the CMS is unreachable. */
export function getPublicStats() {
  return strapiFetchOr<PublicStats>({ courseCount: 0, studentCount: 0 }, async () => {
    const response = await strapiFetch<StrapiResponse<{ enrolledStudentsCount: number }[]>>(
      "/courses",
      {
        auth: false,
        query: {
          "fields[0]": "enrolledStudentsCount",
          "filters[privacy][$eq]": "public",
          "filters[archivedAt][$null]": "true",
          "pagination[pageSize]": 200,
        },
      },
    );

    return {
      courseCount: response.meta.pagination?.total ?? response.data.length,
      studentCount: response.data.reduce(
        (sum, course) => sum + (course.enrolledStudentsCount ?? 0),
        0,
      ),
    };
  });
}

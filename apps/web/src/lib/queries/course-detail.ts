import "server-only";

import { mediaUrl, strapiFetch, StrapiError, type StrapiResponse } from "@/lib/strapi";
import type { Course, CoursePrivacy, CourseType, ProgressStyle } from "@/lib/types";

export interface CourseDetail {
  documentId: string;
  type: CourseType;
  name: string;
  label: string | null;
  slug: string;
  description: string | null;
  coverUrl: string | null;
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
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

type RawCourse = Omit<Course, "cover"> & { cover: { url: string } | null };

function toDetail(course: RawCourse): CourseDetail {
  return {
    documentId: course.documentId,
    type: course.type,
    name: course.name,
    label: course.label,
    slug: course.slug,
    description: course.description,
    coverUrl: mediaUrl(course.cover?.url),
    subject: Array.isArray(course.subject) ? course.subject : [],
    level: course.level,
    topics: Array.isArray(course.topics) ? course.topics : [],
    learningOutcomes: Array.isArray(course.learningOutcomes) ? course.learningOutcomes : [],
    prerequisites: Array.isArray(course.prerequisites) ? course.prerequisites : [],
    maximumStudents: course.maximumStudents,
    enrolledStudentsCount: course.enrolledStudentsCount ?? 0,
    startDate: course.startDate,
    endDate: course.endDate,
    accessAfterEnd: course.accessAfterEnd,
    enrollmentStartDate: course.enrollmentStartDate,
    enrollmentEndDate: course.enrollmentEndDate,
    progressStyle: course.progressStyle,
    privacy: course.privacy,
    archivedAt: course.archivedAt,
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
  };
}

/**
 * Finds a course by slug, falling back to its documentId.
 *
 * Both are accepted because a course is addressed by `slug ?? id` throughout
 * the UI, and a course created before its slug settled must still resolve. The
 * slug is the canonical form — it is required at create precisely so a course
 * has one stable URL rather than two indexable ones.
 */
export async function getCourseBySlug(slugOrId: string): Promise<CourseDetail | null> {
  const bySlug = await strapiFetch<StrapiResponse<RawCourse[]>>("/courses", {
    query: {
      "filters[slug][$eq]": slugOrId,
      "populate[cover][fields][0]": "url",
      "pagination[pageSize]": 1,
    },
  });

  if (bySlug.data[0]) return toDetail(bySlug.data[0]);

  try {
    const byId = await strapiFetch<StrapiResponse<RawCourse>>(`/courses/${slugOrId}`, {
      query: { "populate[cover][fields][0]": "url" },
    });
    return byId.data ? toDetail(byId.data) : null;
  } catch (error) {
    if (error instanceof StrapiError && error.status === 404) return null;
    throw error;
  }
}

export interface CourseInstructor {
  grantId: string;
  userId: string;
  name: string | null;
  /** Staff only. An instructor's address is not public just because they teach. */
  email: string | null;
  image: string | null;
}

/**
 * The instructors assigned to a course.
 *
 * Names come from Better Auth's own table, so the two lookups are joined here
 * rather than in Strapi — which has no view of the user table at all.
 *
 * Two things it deliberately does NOT do:
 *
 *  - It never throws. This strip is decoration on a page whose real content is
 *    the course; a roster read that fails should cost the reader a row of
 *    avatars, not the whole page. Anonymous visitors get an empty list rather
 *    than a 500.
 *  - It only includes email for staff. Teaching a public course is not consent
 *    to publish your address, and this shape is serialised straight into the
 *    page's HTML.
 */
export async function getCourseInstructors(
  courseDocumentId: string,
  { includeContact = false }: { includeContact?: boolean } = {},
): Promise<CourseInstructor[]> {
  try {
    const grants = await strapiFetch<StrapiResponse<{ documentId: string; userId: string }[]>>(
      "/course-staffs",
      {
        query: {
          "filters[course][documentId][$eq]": courseDocumentId,
          "fields[0]": "userId",
          "pagination[pageSize]": 100,
        },
      },
    );

    if (grants.data.length === 0) return [];

    const { listUsersByIds } = await import("@/lib/queries/users");
    const users = await listUsersByIds(grants.data.map((grant) => grant.userId));
    const byId = new Map(users.map((user) => [user.id, user]));

    return grants.data.map((grant) => {
      const user = byId.get(grant.userId);
      return {
        grantId: grant.documentId,
        userId: grant.userId,
        // A grant can outlive the account it names — the user row is deleted,
        // the grant is not.
        name: user?.name ?? null,
        email: includeContact ? (user?.email ?? null) : null,
        image: user?.image ?? null,
      };
    });
  } catch (error) {
    if (error instanceof StrapiError) {
      console.warn(`[course] could not resolve instructors: ${error.message}`);
      return [];
    }
    throw error;
  }
}

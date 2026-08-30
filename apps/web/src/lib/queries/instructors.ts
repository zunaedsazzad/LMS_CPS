import "server-only";

import {
  EMPTY_PROFILE,
  parseInstructorProfile,
  type InstructorProfile,
} from "@/lib/instructor-profile";
import { listUsersByRole } from "@/lib/queries/users";
import { mediaUrl, strapiFetch, strapiFetchOr, type StrapiResponse } from "@/lib/strapi";
import type { CourseCardData, CourseType } from "@/lib/types";

/**
 * The public instructor directory.
 *
 * ⚠️ **Only display-safe columns leave this module.** These shapes are
 * serialised straight into a page anyone can open, so there is no `email`, no
 * `role`, no `createdAt` and no enrolment detail on them — teaching a public
 * course is not consent to publish your address. The one deliberate exception
 * is `bio`, which is the point of having a profile at all.
 *
 * The counts come from Strapi's `/instructor-directory`, which exists because
 * `course-staff` and `course-enrollment` are **not** anonymously readable: who
 * teaches what is fine to publish, the roster is not. It aggregates over
 * public, non-archived courses only, so every figure here describes exactly the
 * set of courses rendered beside it.
 */

export interface PublicInstructor {
  id: string;
  name: string;
  image: string | null;
  bio: string | null;
  courseCount: number;
  studentCount: number;
}

export interface PublicInstructorProfile extends PublicInstructor {
  profile: InstructorProfile;
  courses: CourseCardData[];
}

interface DirectoryRow {
  userId: string;
  courseCount: number;
  studentCount: number;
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

/** A name is what a card is for; an unnamed account falls back rather than blanking. */
function displayName(name: string | null): string {
  return name?.trim() || "Instructor";
}

/**
 * Every instructor teaching at least one public course.
 *
 * The Strapi directory decides membership — being in it *is* the "teaches
 * something public" test — and the role check here is the second half: a
 * Content Manager or Admin who happens to hold a staff grant is not an
 * instructor and does not belong on this page.
 *
 * Never throws. A directory that cannot be read costs a visitor this grid, not
 * the whole page.
 */
export async function listPublicInstructors(): Promise<PublicInstructor[]> {
  return strapiFetchOr([] as PublicInstructor[], async () => {
    const [directory, instructors] = await Promise.all([
      strapiFetch<StrapiResponse<DirectoryRow[]>>("/instructor-directory", { auth: false }),
      listUsersByRole("instructor"),
    ]);

    const stats = new Map(directory.data.map((row) => [row.userId, row]));

    return instructors
      .filter((user) => stats.has(user.id))
      .map((user) => ({
        id: user.id,
        name: displayName(user.name),
        image: user.image,
        bio: user.bio,
        courseCount: stats.get(user.id)?.courseCount ?? 0,
        studentCount: stats.get(user.id)?.studentCount ?? 0,
      }))
      .sort((a, b) => b.courseCount - a.courseCount || a.name.localeCompare(b.name));
  });
}

/**
 * One instructor's public profile, or null.
 *
 * ⚠️ **Null for anyone who is not a listed instructor** — a student's id must
 * not resolve to a profile page, and neither must an instructor who staffs
 * nothing public. The page 404s on null, so this is also what stops the URL
 * becoming a way to test whether an id names a real account.
 */
export async function getPublicInstructor(
  userId: string,
): Promise<PublicInstructorProfile | null> {
  const [instructors, detail] = await Promise.all([
    listUsersByRole("instructor"),
    strapiFetchOr(null, () =>
      strapiFetch<
        StrapiResponse<DirectoryRow & { courses: RawCourse[] }>
      >(`/instructor-directory/${encodeURIComponent(userId)}`, { auth: false }),
    ),
  ]);

  const user = instructors.find((candidate) => candidate.id === userId);
  if (!user || !detail) return null;

  // Staffing nothing public is the same answer as not existing: the list this
  // page belongs to would not have shown them either.
  if (detail.data.courseCount === 0) return null;

  return {
    id: user.id,
    name: displayName(user.name),
    image: user.image,
    bio: user.bio,
    courseCount: detail.data.courseCount,
    studentCount: detail.data.studentCount,
    profile: user.qualifications || user.skills || user.socialLinks
      ? parseInstructorProfile(user)
      : EMPTY_PROFILE,
    courses: (detail.data.courses ?? []).map(toCardData),
  };
}

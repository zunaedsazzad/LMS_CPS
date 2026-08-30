/**
 * Public instructor statistics.
 *
 * ⚠️ **This endpoint exists because the underlying tables are deliberately not
 * public.** `course-staff` and `course-enrollment` both require a signed-in
 * caller — who teaches what is fine to publish, but the roster is not — so a
 * signed-out visitor cannot assemble these numbers itself. The answer is the
 * same one `/courses/:id/curriculum` and `/assessments/library` reach for:
 * shape it here and expose only what is safe, rather than opening the source.
 *
 * ⚠️ **Every figure counts over PUBLIC, NON-ARCHIVED courses only.** A count
 * rendered beside a filtered list of the same courses must not disclose the
 * existence — or the enrolment volume — of a private or retired one. That is
 * why `publicStaffedCourseIds` is the single gate both handlers pass through.
 *
 * No user names, emails or avatars are returned. Strapi has no view of the
 * Better Auth user table at all; the web layer joins those in, and decides
 * which columns are display-safe.
 */
import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { Context } from 'koa';

const { ValidationError } = errors;

/** Statuses that put a learner on the roster — the same set a seat count uses. */
const SEAT_STATUSES = ['pending', 'active', 'paused'] as const;

const COURSE_CARD_FIELDS = [
  'name',
  'label',
  'slug',
  'type',
  'privacy',
  'archivedAt',
  'subject',
  'level',
  'enrolledStudentsCount',
  'maximumStudents',
  'startDate',
  'endDate',
  'enrollmentStartDate',
  'enrollmentEndDate',
  'createdAt',
] as const;

interface PublicCourse {
  documentId: string;
  [key: string]: unknown;
}

/** The gate every figure passes through: public, not archived. */
const PUBLIC_COURSE_FILTER = { privacy: 'public', archivedAt: { $null: true } } as const;

/**
 * The ids of every course a visitor could reach. Ids only — the directory
 * prints two numbers per instructor and never renders a course card, so
 * pulling the columns and populating `lessons` for all of them would be work
 * thrown away on every listing.
 */
async function loadPublicCourseIds(strapi: Core.Strapi): Promise<string[]> {
  const rows = (await strapi.documents('api::course.course').findMany({
    filters: { ...PUBLIC_COURSE_FILTER },
    fields: ['documentId'],
    limit: 500,
  })) as unknown as { documentId: string }[];
  return rows.map((row) => row.documentId);
}

/** The full card shape, for the handful of courses ONE instructor staffs. */
async function loadCourseCards(
  strapi: Core.Strapi,
  courseIds: string[]
): Promise<PublicCourse[]> {
  if (courseIds.length === 0) return [];
  return (await strapi.documents('api::course.course').findMany({
    // Re-filtered on public/archived, not trusted from the id list: this is the
    // one gate, and it is cheaper to state twice than to rely on a caller.
    filters: { ...PUBLIC_COURSE_FILTER, documentId: { $in: courseIds } },
    fields: [...COURSE_CARD_FIELDS],
    populate: { cover: { fields: ['url'] }, lessons: { fields: ['documentId'] } },
    limit: 500,
  })) as unknown as PublicCourse[];
}

/**
 * The public courses ONE user staffs.
 *
 * ⚠️ Filtered by `userId` FIRST, so the work is proportional to that
 * instructor's courses rather than to the platform. The profile endpoint used
 * to load every public course, every grant on them and every enrolment in them
 * — three whole-table reads over a remote database to render one person — which
 * is fine on a demo dataset and a timeout on a real one.
 */
async function loadStaffedPublicCourseIds(
  strapi: Core.Strapi,
  userId: string
): Promise<string[]> {
  const grants = (await strapi.documents('api::course-staff.course-staff').findMany({
    filters: { userId },
    fields: ['userId'],
    populate: { course: { fields: ['documentId', 'privacy', 'archivedAt'] } },
    limit: 200,
  })) as unknown as {
    course?: { documentId?: string; privacy?: string; archivedAt?: string | null };
  }[];

  const ids = new Set<string>();
  for (const grant of grants) {
    const course = grant.course;
    if (!course?.documentId) continue;
    if (course.privacy !== 'public' || course.archivedAt) continue;
    ids.add(course.documentId);
  }
  return [...ids];
}

/** Grants on those courses, as `userId -> courseIds`. One query, never per user. */
async function loadGrantsByUser(
  strapi: Core.Strapi,
  courseIds: string[]
): Promise<Map<string, Set<string>>> {
  const byUser = new Map<string, Set<string>>();
  if (courseIds.length === 0) return byUser;

  const grants = (await strapi.documents('api::course-staff.course-staff').findMany({
    filters: { course: { documentId: { $in: courseIds } } },
    fields: ['userId'],
    populate: { course: { fields: ['documentId'] } },
    limit: 1000,
  })) as unknown as { userId: string; course?: { documentId?: string } }[];

  for (const grant of grants) {
    const courseId = grant.course?.documentId;
    if (!grant.userId || !courseId) continue;
    const set = byUser.get(grant.userId) ?? new Set<string>();
    set.add(courseId);
    byUser.set(grant.userId, set);
  }
  return byUser;
}

/**
 * Distinct learners per course, so a student on two of an instructor's courses
 * counts once. Summing each course's `enrolledStudentsCount` instead would
 * double-count exactly the people most engaged with that instructor.
 */
async function loadLearnersByCourse(
  strapi: Core.Strapi,
  courseIds: string[]
): Promise<Map<string, Set<string>>> {
  const byCourse = new Map<string, Set<string>>();
  if (courseIds.length === 0) return byCourse;

  const rows = (await strapi
    .documents('api::course-enrollment.course-enrollment')
    .findMany({
      filters: {
        courseDocumentId: { $in: courseIds },
        status: { $in: [...SEAT_STATUSES] },
      },
      fields: ['userId', 'courseDocumentId'],
      limit: 5000,
    })) as unknown as { userId: string; courseDocumentId: string }[];

  for (const row of rows) {
    if (!row.userId || !row.courseDocumentId) continue;
    const set = byCourse.get(row.courseDocumentId) ?? new Set<string>();
    set.add(row.userId);
    byCourse.set(row.courseDocumentId, set);
  }
  return byCourse;
}

function countLearners(courseIds: Set<string>, byCourse: Map<string, Set<string>>): number {
  const learners = new Set<string>();
  for (const courseId of courseIds) {
    for (const userId of byCourse.get(courseId) ?? []) learners.add(userId);
  }
  return learners.size;
}

export default ({ strapi }: { strapi: Core.Strapi }) => ({
  /**
   * `GET /instructor-directory` — every user who staffs at least one public,
   * non-archived course, with the two figures a card prints.
   *
   * Membership of this list IS the "teaches something public" test, so the web
   * layer never has to re-derive it: a newly promoted instructor with no
   * assignment simply is not here.
   */
  async directory(ctx: Context) {
    const courseIds = await loadPublicCourseIds(strapi);

    const [byUser, byCourse] = await Promise.all([
      loadGrantsByUser(strapi, courseIds),
      loadLearnersByCourse(strapi, courseIds),
    ]);

    ctx.body = {
      data: [...byUser.entries()].map(([userId, staffed]) => ({
        userId,
        courseCount: staffed.size,
        studentCount: countLearners(staffed, byCourse),
      })),
    };
  },

  /**
   * `GET /instructor-directory/:userId` — one instructor's public courses and
   * the same two figures.
   *
   * A user who staffs nothing public comes back with an empty list and zeroes
   * rather than a 404: whether that id names a real person is the web layer's
   * question, and answering it here would turn this into a membership oracle.
   */
  async profile(ctx: Context) {
    const userId = ctx.params.userId as string | undefined;
    if (!userId) throw new ValidationError('A user id is required');

    // Narrowed to this instructor before anything else is read, so the cost is
    // their handful of courses rather than the whole platform's.
    const staffedIds = await loadStaffedPublicCourseIds(strapi, userId);
    const staffed = new Set(staffedIds);

    const [courses, byCourse] = await Promise.all([
      loadCourseCards(strapi, staffedIds),
      loadLearnersByCourse(strapi, staffedIds),
    ]);

    ctx.body = {
      data: {
        userId,
        // Counted from the cards actually returned, so the figure and the list
        // beside it cannot disagree if the gate ever rejects one.
        courseCount: courses.length,
        studentCount: countLearners(staffed, byCourse),
        courses,
      },
    };
  },
});

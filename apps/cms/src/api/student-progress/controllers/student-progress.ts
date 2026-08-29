/**
 * Student progress — one learner's whole picture, and a course's roster.
 *
 * ⚠️ **Whose progress may be read is the load-bearing rule here.** A learner
 * reads their own and nobody else's. An instructor reads a learner's progress
 * only for the courses they staff, and the response is narrowed to those courses
 * rather than refused wholesale — an instructor teaching one of a student's five
 * courses should see that one, not a 403 and not the other four. Admins and
 * Content Managers read everything.
 *
 * Every handler in this file is a READ. That is what makes the Content Manager
 * safe to admit: they gain the picture without gaining the marking, the result
 * publication or the roster's write paths, all of which live behind
 * `grading.manage` and `enrollments.manage` elsewhere.
 */
import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { Context } from 'koa';

import {
  buildActivity,
  buildHeatmap,
  loadAttempts,
  loadEnrolledCourseIds,
  loadProgressRows,
  percent,
  safeTimeZone,
  scoreFromAttempts,
  weekdayCounts,
  type AttemptWithItem,
  type ProgressRow,
} from '../../../lib/progress';
import { canViewStudentProgress } from '../../../lib/capabilities';
import { refuse, requireCourseCapability, requireViewer } from '../../../lib/guards';
import { staffedCourseIds, type Viewer } from '../../../lib/permissions';

const { NotFoundError } = errors;

/**
 * The courses this viewer may see THIS learner's progress in.
 *
 * `null` means every course the learner is on. An empty array means none, which
 * the handlers render as an empty picture rather than an error: "you staff none
 * of their courses" is a legitimate answer, not a failure.
 */
async function visibleCourseIds(
  strapi: Core.Strapi,
  viewer: Viewer,
  studentId: string
): Promise<string[] | null> {
  if (viewer.id === studentId) return null;
  // Admins and Content Managers see every course this learner is on. Read only:
  // nothing here writes, and marking stays behind `grading.manage`.
  if (canViewStudentProgress(viewer.role)) return null;
  if (viewer.role !== 'instructor') throw refuse('You cannot view this progress');

  const staffed = await staffedCourseIds(strapi, viewer, 'grading.manage');
  const enrolled = await loadEnrolledCourseIds(strapi, studentId);
  return staffed.filter((id) => enrolled.includes(id));
}

interface CourseRow {
  documentId: string;
  name: string;
  label: string | null;
  slug: string | null;
  progressStyle: 'flexible' | 'sequential';
  startDate: string | null;
  endDate: string | null;
}

async function loadCourses(strapi: Core.Strapi, ids: string[]): Promise<CourseRow[]> {
  if (ids.length === 0) return [];
  return (await strapi.documents('api::course.course').findMany({
    filters: { documentId: { $in: ids } },
    fields: ['name', 'label', 'slug', 'progressStyle', 'startDate', 'endDate'],
    limit: 500,
  })) as unknown as CourseRow[];
}

/** Every non-hidden item in these courses, so a denominator exists per course. */
async function loadItems(strapi: Core.Strapi, courseIds: string[]) {
  if (courseIds.length === 0) return [];
  return (await strapi.documents('api::lesson-item.lesson-item').findMany({
    filters: { course: { documentId: { $in: courseIds } }, isHidden: false },
    fields: ['itemType', 'title'],
    populate: {
      course: { fields: ['documentId'] },
      libraryFile: { fields: ['title'] },
      assessment: { fields: ['title'] },
    },
    limit: 5000,
  })) as Record<string, any>[];
}

/** The scope every handler runs against: which learner, which courses. */
async function resolveScope(strapi: Core.Strapi, ctx: Context) {
  const studentId = ctx.params.userId as string;
  if (!studentId) throw new NotFoundError('Student not found');

  const viewer = requireViewer(ctx);
  const allowed = await visibleCourseIds(strapi, viewer, studentId);
  const enrolled = await loadEnrolledCourseIds(strapi, studentId);
  const courseIds = allowed === null ? enrolled : allowed;

  return { studentId, viewer, courseIds };
}

export default ({ strapi }: { strapi: Core.Strapi }) => ({
  /**
   * `GET /student-progress/:userId` — the headline figures and the course list.
   *
   * "Reached" throughout, never "completed" or "mastered": a progress row is
   * written when an item is opened.
   */
  async summary(ctx: Context) {
    const { studentId, courseIds } = await resolveScope(strapi, ctx);

    const [courses, progress, attempts, items] = await Promise.all([
      loadCourses(strapi, courseIds),
      loadProgressRows(strapi, studentId, courseIds),
      loadAttempts(strapi, studentId, courseIds),
      loadItems(strapi, courseIds),
    ]);

    const enrollments = (await strapi
      .documents('api::course-enrollment.course-enrollment')
      .findMany({
        filters: { userId: studentId, courseDocumentId: { $in: courseIds } },
        fields: ['courseDocumentId', 'status'],
        limit: 500,
      })) as { courseDocumentId: string; status: string }[];
    const statusByCourse = new Map(
      enrollments.map((row) => [row.courseDocumentId, row.status])
    );

    const doneItems = new Set(progress.map((row) => row.lessonItemDocumentId));

    const rows = courses.map((course) => {
      const courseItems = items.filter(
        (item) => item.course?.documentId === course.documentId
      );
      const courseAttempts = attempts.filter(
        (attempt) => attempt.course?.documentId === course.documentId
      );
      const completedItems = courseItems.filter((item) => doneItems.has(item.documentId)).length;

      const lastActive = [
        ...progress
          .filter((row) => row.courseDocumentId === course.documentId)
          .map((row) => row.completedAt),
        ...courseAttempts.map((attempt) => attempt.submittedAt ?? attempt.startedAt),
      ]
        .filter((value): value is string => !!value)
        .sort()
        .at(-1);

      return {
        courseId: course.documentId,
        name: course.name,
        label: course.label ?? null,
        slug: course.slug ?? null,
        progressStyle: course.progressStyle,
        enrollmentStatus: statusByCourse.get(course.documentId) ?? 'active',
        totalItems: courseItems.length,
        completedItems,
        reachPct: percent(completedItems, courseItems.length),
        assessmentsTotal: courseItems.filter((item) => item.itemType === 'assessment').length,
        assessmentsSubmitted: courseAttempts.filter(
          (attempt) => attempt.status !== 'in_progress'
        ).length,
        scorePct: scoreFromAttempts(courseAttempts),
        lastActiveAt: lastActive ?? null,
      };
    });

    const totalItems = rows.reduce((sum, row) => sum + row.totalItems, 0);
    const completedItems = rows.reduce((sum, row) => sum + row.completedItems, 0);
    const lastActiveAt = rows
      .map((row) => row.lastActiveAt)
      .filter((value): value is string => !!value)
      .sort()
      .at(-1) ?? null;

    ctx.body = {
      data: rows,
      meta: {
        studentId,
        scopedCourseCount: rows.length,
        totalItems,
        completedItems,
        reachPct: percent(completedItems, totalItems),
        scorePct: scoreFromAttempts(attempts),
        gradedAssessments: attempts.filter((attempt) => attempt.gradeState === 'graded').length,
        submittedAssessments: attempts.filter((attempt) => attempt.status !== 'in_progress')
          .length,
        lastActiveAt,
        daysSinceLastActivity: lastActiveAt
          ? Math.floor((Date.now() - Date.parse(lastActiveAt)) / 86_400_000)
          : null,
      },
    };
  },

  /** `GET /student-progress/:userId/heatmap?year=&tz=` — a year of daily activity. */
  async heatmap(ctx: Context) {
    const { studentId, courseIds } = await resolveScope(strapi, ctx);

    const timeZone = safeTimeZone(ctx.query.tz);
    const rawYear = Number(ctx.query.year);
    const year = Number.isInteger(rawYear) && rawYear > 1970 && rawYear < 3000 ? rawYear : null;

    const [progress, attempts] = await Promise.all([
      loadProgressRows(strapi, studentId, courseIds),
      loadAttempts(strapi, studentId, courseIds),
    ]);

    ctx.body = { data: buildHeatmap(progress, attempts, year, timeZone) };
  },

  /** `GET /student-progress/:userId/activity?tz=` — what they actually did, newest first. */
  async activity(ctx: Context) {
    const { studentId, courseIds } = await resolveScope(strapi, ctx);
    const timeZone = safeTimeZone(ctx.query.tz);

    const [courses, progress, attempts, items] = await Promise.all([
      loadCourses(strapi, courseIds),
      loadProgressRows(strapi, studentId, courseIds),
      loadAttempts(strapi, studentId, courseIds),
      loadItems(strapi, courseIds),
    ]);

    const courseNames = new Map(courses.map((course) => [course.documentId, course.name]));
    const itemById = new Map(items.map((item) => [item.documentId, item]));

    const named = progress.map((row: ProgressRow) => {
      const item = itemById.get(row.lessonItemDocumentId);
      return {
        ...row,
        title:
          item?.title ||
          item?.libraryFile?.title ||
          item?.assessment?.title ||
          'Lesson item',
        itemType: (item?.itemType ?? null) as 'file' | 'assessment' | null,
      };
    });

    const events = buildActivity(named, attempts as AttemptWithItem[], courseNames, 60);

    ctx.body = {
      data: events,
      meta: {
        itemsOpened: events.filter((event) => event.kind === 'item_opened').length,
        assessmentsSubmitted: events.filter((event) => event.kind === 'assessment_submitted')
          .length,
        weekdayCounts: weekdayCounts(events, timeZone),
      },
    };
  },

  /**
   * `GET /student-progress/:userId/results` — every assessment they have sat.
   *
   * The course list answers "how are they doing per course"; this answers "how
   * are they doing per PAPER", which is the only view where one bad result is
   * visible rather than averaged away.
   */
  async results(ctx: Context) {
    const { studentId, courseIds } = await resolveScope(strapi, ctx);

    const [courses, attempts] = await Promise.all([
      loadCourses(strapi, courseIds),
      loadAttempts(strapi, studentId, courseIds),
    ]);
    const courseNames = new Map(courses.map((course) => [course.documentId, course.name]));

    ctx.body = {
      data: attempts
        .filter((attempt) => attempt.status !== 'in_progress')
        .sort((a, b) => Date.parse(b.submittedAt ?? '') - Date.parse(a.submittedAt ?? ''))
        .map((attempt) => ({
          attemptId: attempt.documentId,
          itemId: attempt.lessonItemDocumentId,
          title: attempt.assessment?.title ?? attempt.snapshot?.title ?? 'Assessment',
          courseId: attempt.course?.documentId ?? null,
          courseName: courseNames.get(attempt.course?.documentId ?? '') ?? 'Course',
          status: attempt.status,
          gradeState: attempt.gradeState,
          submittedAt: attempt.submittedAt,
          pointsEarned: attempt.gradeState === 'graded' ? Number(attempt.pointsEarned) : null,
          maxPoints: Number(attempt.maxPoints),
          scorePct:
            attempt.gradeState === 'graded' && Number(attempt.maxPoints) > 0
              ? percent(Number(attempt.pointsEarned), Number(attempt.maxPoints))
              : null,
          isLate: attempt.isLate,
          resultPublished: attempt.resultPublished,
        })),
    };
  },

  /**
   * `GET /courses/:documentId/student-progress` — the course's roster with progress.
   *
   * Built from the ENROLMENT list rather than from progress rows: a student who
   * has done nothing is the row an instructor most needs to see, and a
   * progress-driven list cannot show someone with no progress.
   */
  async courseRoster(ctx: Context) {
    const courseId = ctx.params.documentId as string;
    /*
     * Admins and Content Managers hold this by role and short-circuit — asking
     * the database whether an admin staffs a course is wasted work and a chance
     * to get the answer wrong. Everyone else is course-scoped, so an instructor
     * reaches only the rosters of courses they actually mark.
     */
    const viewer = requireViewer(ctx);
    if (!canViewStudentProgress(viewer.role)) {
      await requireCourseCapability(strapi, ctx, courseId, 'grading.manage');
    }

    const [items, enrollments] = await Promise.all([
      loadItems(strapi, [courseId]),
      strapi.documents('api::course-enrollment.course-enrollment').findMany({
        filters: { courseDocumentId: courseId, status: { $in: ['active', 'paused'] } },
        fields: ['userId', 'status', 'enrolledAt'],
        limit: 2000,
      }) as Promise<
        { documentId: string; userId: string; status: string; enrolledAt: string }[]
      >,
    ]);

    const totalItems = items.length;
    const assessmentTotal = items.filter((item) => item.itemType === 'assessment').length;

    const rows = [];
    for (const enrollment of enrollments) {
      const [progress, attempts] = await Promise.all([
        loadProgressRows(strapi, enrollment.userId, [courseId]),
        loadAttempts(strapi, enrollment.userId, [courseId]),
      ]);

      const lastActive = [
        ...progress.map((row) => row.completedAt),
        ...attempts.map((attempt) => attempt.submittedAt ?? attempt.startedAt),
      ]
        .filter((value): value is string => !!value)
        .sort()
        .at(-1);

      rows.push({
        userId: enrollment.userId,
        // Carried so the roster can pause or remove a learner without a second
        // lookup. Changing a status still needs `enrollments.manage`, which
        // this endpoint does not grant — the id alone opens nothing.
        enrollmentId: enrollment.documentId,
        enrollmentStatus: enrollment.status,
        enrolledAt: enrollment.enrolledAt,
        totalItems,
        completedItems: progress.length,
        reachPct: percent(progress.length, totalItems),
        assessmentsTotal: assessmentTotal,
        assessmentsSubmitted: attempts.filter((attempt) => attempt.status !== 'in_progress')
          .length,
        scorePct: scoreFromAttempts(attempts),
        lastActiveAt: lastActive ?? null,
      });
    }

    ctx.body = {
      data: rows,
      meta: { courseId, totalItems, assessmentTotal, enrolled: rows.length },
    };
  },
});

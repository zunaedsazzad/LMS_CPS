/**
 * Student progress: what a learner has reached, how they scored, and when they
 * were working.
 *
 * ⚠️ **A progress row means the item was OPENED, not mastered.** Completion is
 * recorded the moment a learner opens a lesson item (an assessment on submit).
 * Every figure derived here inherits that meaning, and the wording in the UI has
 * to stay honest about it — "reached", not "finished". Calling it mastery would
 * make a video someone skipped through count the same as a paper they sat.
 */
import type { Core } from '@strapi/strapi';

import { finalizeIfExpired, ATTEMPT_FIELDS, type AttemptRow } from './attempts';
import type { LessonItemType } from './lesson-items';

// ──────────────────────────────────────────────────────────────────────────
// Raw reads
// ──────────────────────────────────────────────────────────────────────────

export interface ProgressRow {
  documentId: string;
  lessonItemDocumentId: string;
  courseDocumentId: string | null;
  completedAt: string;
}

export async function loadProgressRows(
  strapi: Core.Strapi,
  userId: string,
  courseIds?: string[]
): Promise<ProgressRow[]> {
  return (await strapi
    .documents('api::lesson-item-progress.lesson-item-progress')
    .findMany({
      filters: {
        userId,
        ...(courseIds ? { courseDocumentId: { $in: courseIds } } : {}),
      },
      fields: ['lessonItemDocumentId', 'courseDocumentId', 'completedAt'],
      limit: 5000,
    })) as unknown as ProgressRow[];
}

export interface AttemptWithItem extends AttemptRow {
  lessonItemDocumentId: string;
  courseDocumentId?: string | null;
  course?: { documentId: string } | null;
  assessment?: { documentId: string; title: string } | null;
}

export async function loadAttempts(
  strapi: Core.Strapi,
  userId: string,
  courseIds?: string[]
): Promise<AttemptWithItem[]> {
  const rows = (await strapi
    .documents('api::assessment-attempt.assessment-attempt')
    .findMany({
      filters: {
        userId,
        ...(courseIds ? { course: { documentId: { $in: courseIds } } } : {}),
      },
      fields: [...ATTEMPT_FIELDS, 'lessonItemDocumentId'],
      populate: {
        course: { fields: ['documentId'] },
        assessment: { fields: ['documentId', 'title'] },
      },
      limit: 2000,
    })) as unknown as AttemptWithItem[];

  // Settled on read, like everywhere else an attempt is looked at: a progress
  // page reporting "in progress" for a paper whose clock ran out last week is
  // reporting a state the learner cannot act on.
  const settled: AttemptWithItem[] = [];
  for (const row of rows) {
    const attempt = await finalizeIfExpired(strapi, row);
    settled.push({ ...row, ...attempt });
  }
  return settled;
}

/** The courses this learner is on, active or paused. */
export async function loadEnrolledCourseIds(
  strapi: Core.Strapi,
  userId: string
): Promise<string[]> {
  const rows = (await strapi
    .documents('api::course-enrollment.course-enrollment')
    .findMany({
      filters: { userId, status: { $in: ['active', 'paused'] } },
      fields: ['courseDocumentId'],
      limit: 500,
    })) as { courseDocumentId: string | null }[];

  return [...new Set(rows.map((row) => row.courseDocumentId).filter((id): id is string => !!id))];
}

// ──────────────────────────────────────────────────────────────────────────
// The heatmap
// ──────────────────────────────────────────────────────────────────────────

export interface HeatmapDay {
  total: number;
  opened: number;
  submitted: number;
}

export interface HeatmapData {
  year: number;
  /** Only years that actually hold something. Drives the pager. */
  years: number[];
  generatedAt: string;
  days: Record<string, HeatmapDay>;
  totalEvents: number;
  activeDays: number;
  longestStreak: number;
  busiestDay: string | null;
  busiestCount: number;
}

/**
 * A local calendar day key for an instant, in the viewer's zone.
 *
 * Bucketing in the VIEWER's timezone rather than UTC is the whole difference
 * between a heatmap that matches someone's memory of their week and one that
 * shifts their late-evening study onto the next day.
 */
function localDayKey(iso: string, timeZone: string): string | null {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return null;
  try {
    // `en-CA` renders as YYYY-MM-DD, which is the key format and sorts correctly.
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(time));
  } catch {
    return new Date(time).toISOString().slice(0, 10);
  }
}

export function safeTimeZone(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value });
    return value;
  } catch {
    // An unknown zone from a query string must not throw the whole panel.
    return 'UTC';
  }
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/**
 * A year of daily activity.
 *
 * Two event sources, deliberately kept apart in the output: opening a lesson
 * item and submitting an assessment are not the same effort, and a day of six
 * page-opens should not look identical to a day with a sat exam in it.
 */
export function buildHeatmap(
  progress: ProgressRow[],
  attempts: AttemptWithItem[],
  requestedYear: number | null,
  timeZone: string,
  now = new Date()
): HeatmapData {
  const events: { day: string; source: 'opened' | 'submitted' }[] = [];

  for (const row of progress) {
    const day = localDayKey(row.completedAt, timeZone);
    if (day) events.push({ day, source: 'opened' });
  }
  for (const attempt of attempts) {
    // A submitted attempt is dated by the submission; one still running is dated
    // by its start, so an exam begun today shows up today rather than nowhere.
    const at = attempt.submittedAt ?? attempt.startedAt;
    const day = at ? localDayKey(at, timeZone) : null;
    if (day) events.push({ day, source: 'submitted' });
  }

  const years = [...new Set(events.map((event) => Number(event.day.slice(0, 4))))].sort(
    (a, b) => a - b
  );

  /*
   * Defaults to the most recent year WITH DATA, not the calendar year. Opening
   * this in January on a learner who stopped in November should not present an
   * empty grid as if they had never done anything.
   */
  const year = requestedYear ?? years.at(-1) ?? now.getFullYear();

  const days: Record<string, HeatmapDay> = {};
  let totalEvents = 0;
  let busiestDay: string | null = null;
  let busiestCount = 0;

  for (const event of events) {
    if (Number(event.day.slice(0, 4)) !== year) continue;
    const bucket = (days[event.day] ??= { total: 0, opened: 0, submitted: 0 });
    bucket.total += 1;
    bucket[event.source] += 1;
    totalEvents += 1;
    if (bucket.total > busiestCount) {
      busiestCount = bucket.total;
      busiestDay = event.day;
    }
  }

  const active = Object.keys(days).sort();
  let longestStreak = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of active) {
    run = previous !== null && daysBetween(previous, day) === 1 ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    previous = day;
  }

  return {
    year,
    years,
    generatedAt: now.toISOString(),
    days,
    totalEvents,
    activeDays: active.length,
    longestStreak,
    busiestDay,
    busiestCount,
  };
}

// ──────────────────────────────────────────────────────────────────────────
// Per-course progress
// ──────────────────────────────────────────────────────────────────────────

export interface CourseProgressRow {
  courseId: string;
  name: string;
  label: string | null;
  slug: string | null;
  progressStyle: 'flexible' | 'sequential';
  enrollmentStatus: string;
  totalItems: number;
  completedItems: number;
  /** 0–100. Items REACHED, not mastered. */
  reachPct: number;
  assessmentsTotal: number;
  assessmentsSubmitted: number;
  /** Null when nothing is graded yet — a 0% would be a low score rather than no score. */
  scorePct: number | null;
  lastActiveAt: string | null;
}

export function percent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((part / whole) * 100)));
}

/**
 * Only GRADED attempts count towards a score.
 *
 * An ungraded paper is not a zero; averaging it in as one would let a marker's
 * backlog look like a failing student, and the number would silently rise as
 * marking caught up without the learner doing anything.
 */
export function scoreFromAttempts(attempts: AttemptRow[]): number | null {
  const graded = attempts.filter(
    (attempt) => attempt.gradeState === 'graded' && Number(attempt.maxPoints) > 0
  );
  if (graded.length === 0) return null;

  const earned = graded.reduce((sum, attempt) => sum + Number(attempt.pointsEarned), 0);
  const possible = graded.reduce((sum, attempt) => sum + Number(attempt.maxPoints), 0);
  return percent(earned, possible);
}

// ──────────────────────────────────────────────────────────────────────────
// Recent activity
// ──────────────────────────────────────────────────────────────────────────

export type ActivityKind = 'item_opened' | 'assessment_submitted' | 'assessment_started';

export interface ActivityEvent {
  id: string;
  kind: ActivityKind;
  at: string;
  title: string;
  courseId: string | null;
  courseName: string;
  itemType: LessonItemType | null;
  pointsEarned: number | null;
  maxPoints: number | null;
  isLate: boolean;
}

/** Newest first, capped. `item_opened` is the honest name for a progress row. */
export function buildActivity(
  progress: (ProgressRow & { title: string; itemType: LessonItemType | null })[],
  attempts: AttemptWithItem[],
  courseNames: Map<string, string>,
  limit = 50
): ActivityEvent[] {
  const events: ActivityEvent[] = [];

  for (const row of progress) {
    events.push({
      id: `open:${row.documentId}`,
      kind: 'item_opened',
      at: row.completedAt,
      title: row.title,
      courseId: row.courseDocumentId,
      courseName: courseNames.get(row.courseDocumentId ?? '') ?? 'Course',
      itemType: row.itemType,
      pointsEarned: null,
      maxPoints: null,
      isLate: false,
    });
  }

  for (const attempt of attempts) {
    const submitted = attempt.status !== 'in_progress' && attempt.submittedAt;
    const courseId = attempt.course?.documentId ?? null;
    events.push({
      id: `attempt:${attempt.documentId}`,
      kind: submitted ? 'assessment_submitted' : 'assessment_started',
      at: (submitted ? attempt.submittedAt : attempt.startedAt) as string,
      title: attempt.assessment?.title ?? attempt.snapshot?.title ?? 'Assessment',
      courseId,
      courseName: courseNames.get(courseId ?? '') ?? 'Course',
      itemType: 'assessment',
      // Reported only once marked — showing 0/20 on an unmarked paper reads as a
      // score of zero rather than as work still in the queue.
      pointsEarned: attempt.gradeState === 'graded' ? Number(attempt.pointsEarned) : null,
      maxPoints: attempt.gradeState === 'graded' ? Number(attempt.maxPoints) : null,
      isLate: attempt.isLate,
    });
  }

  return events
    .filter((event) => !!event.at)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, limit);
}

/** Events per weekday, Sunday-first — the rhythm a chronological list cannot show. */
export function weekdayCounts(events: ActivityEvent[], timeZone: string): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const event of events) {
    const day = localDayKey(event.at, timeZone);
    if (!day) continue;
    counts[new Date(`${day}T00:00:00Z`).getUTCDay()] += 1;
  }
  return counts;
}

export { localDayKey };

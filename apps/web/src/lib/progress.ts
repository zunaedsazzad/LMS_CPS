/**
 * Progress vocabulary for the browser.
 *
 * ⚠️ **A completion means an item was OPENED, not mastered.** The server records
 * a mark the moment a learner opens a lesson item (an assessment on submit), so
 * every figure here inherits that meaning. The UI says "reached" rather than
 * "completed" for exactly that reason — calling it mastery would make a video
 * someone skipped count the same as a paper they sat.
 */

import type { LessonItemType } from "@/lib/types";

export interface HeatmapDay {
  total: number;
  opened: number;
  submitted: number;
}

export interface HeatmapData {
  year: number;
  /** Only years that hold something. Drives the pager. */
  years: number[];
  generatedAt: string;
  /** Sparse `YYYY-MM-DD` → counts, in the viewer's timezone. */
  days: Record<string, HeatmapDay>;
  totalEvents: number;
  activeDays: number;
  longestStreak: number;
  busiestDay: string | null;
  busiestCount: number;
}

export interface CourseProgressRow {
  courseId: string;
  name: string;
  label: string | null;
  slug: string | null;
  progressStyle: "flexible" | "sequential";
  enrollmentStatus: string;
  totalItems: number;
  completedItems: number;
  reachPct: number;
  assessmentsTotal: number;
  assessmentsSubmitted: number;
  /** Null when nothing is marked yet — not a zero. */
  scorePct: number | null;
  lastActiveAt: string | null;
}

export interface ProgressSummary {
  studentId: string;
  scopedCourseCount: number;
  totalItems: number;
  completedItems: number;
  reachPct: number;
  scorePct: number | null;
  gradedAssessments: number;
  submittedAssessments: number;
  lastActiveAt: string | null;
  daysSinceLastActivity: number | null;
}

export type ActivityKind = "item_opened" | "assessment_submitted" | "assessment_started";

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

export interface ActivityMeta {
  itemsOpened: number;
  assessmentsSubmitted: number;
  /** Sunday-first. The same events read as a rhythm rather than a chronology. */
  weekdayCounts: number[];
}

export interface AssessmentResultRow {
  attemptId: string;
  itemId: string;
  title: string;
  courseId: string | null;
  courseName: string;
  status: "submitted" | "expired";
  gradeState: "pending" | "partial" | "graded";
  submittedAt: string | null;
  pointsEarned: number | null;
  maxPoints: number;
  scorePct: number | null;
  isLate: boolean;
  resultPublished: boolean;
}

export interface RosterProgressRow {
  userId: string;
  name: string | null;
  email: string | null;
  /** The enrollment row, so the roster can pause or remove without a lookup. */
  enrollmentId: string;
  enrollmentStatus: string;
  enrolledAt: string;
  totalItems: number;
  completedItems: number;
  reachPct: number;
  assessmentsTotal: number;
  assessmentsSubmitted: number;
  scorePct: number | null;
  lastActiveAt: string | null;
}

export const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  // "Opened", not "completed" — see the note at the top of this file.
  item_opened: "Opened",
  assessment_submitted: "Submitted",
  assessment_started: "Started",
};

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The viewer's zone, so days bucket against their wall clock rather than UTC. */
export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** `YYYY-MM-DD` for a local date, matching the server's key format. */
export function dayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Intensity relative to the student's OWN busiest day, not a fixed ladder.
 *
 * A learner whose peak is three items and one whose peak is forty both get a
 * readable spread. A fixed scale would render the first as a uniformly blank
 * year and tell them they had done nothing.
 */
export function intensityLevel(count: number, busiestCount: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  const peak = Math.max(1, busiestCount);
  if (peak <= 1) return 4;
  const ratio = count / peak;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

// ──────────────────────────────────────────────────────────────────────────
// Calendar geometry
// ──────────────────────────────────────────────────────────────────────────

export interface CalendarCell {
  key: string;
  inYear: boolean;
  date: Date;
}

/**
 * A year as week columns, Sunday-first.
 *
 * The grid starts on the Sunday on or before 1 January, so every column is a
 * full week and the weekday rows line up; the leading days belong to the
 * previous year and render as gaps.
 *
 * Each cell is built from a day OFFSET rather than by walking a cursor forward.
 * `new Date(y, 0, 1 + n)` normalises out-of-range day numbers — negative ones
 * roll back into December — so the whole grid comes out of pure construction
 * with no date mutated in place.
 */
export function buildCalendarWeeks(year: number): CalendarCell[][] {
  const jan1 = new Date(year, 0, 1);
  const dec31 = new Date(year, 11, 31);
  const lead = jan1.getDay();
  const yearDays = Math.round((dec31.getTime() - jan1.getTime()) / 86_400_000) + 1;
  const columnCount = Math.ceil((lead + yearDays) / 7);

  return Array.from({ length: columnCount }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const date = new Date(year, 0, 1 + (week * 7 + weekday - lead));
      return { key: dayKey(date), inYear: date.getFullYear() === year, date };
    }),
  );
}

export const MONTH_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/**
 * One label per month, over the first column holding a day OF THAT MONTH IN THE
 * SHOWN YEAR.
 *
 * Keying off `column[0]` instead puts the PREVIOUS December on column 0 — every
 * year that does not begin on a Sunday has leading days from it — and January
 * then lands on the same column, printing both labels on top of each other.
 */
export function monthLabelPositions(
  weeks: CalendarCell[][],
): { index: number; label: string }[] {
  const labels: { index: number; label: string }[] = [];
  let previous = -1;
  weeks.forEach((column, index) => {
    const first = column.find((cell) => cell.inYear);
    if (!first) return;
    const month = first.date.getMonth();
    if (month !== previous) {
      previous = month;
      labels.push({ index, label: MONTH_LABELS[month] });
    }
  });
  return labels;
}

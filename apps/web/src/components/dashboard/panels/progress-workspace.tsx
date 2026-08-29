"use client";

import {
  BookOpen,
  CalendarClock,
  CircleCheck,
  ClipboardList,
  FileText,
  GraduationCap,
  NotebookPen,
  Target,
  TrendingUp,
} from "lucide-react";
import * as React from "react";

import { ActivityHeatmap } from "@/components/dashboard/activity-heatmap";
import { PanelErrorState, PanelShell } from "@/components/dashboard/panel-shell";
import { Badge } from "@/components/ui/badge";
import { apiGet } from "@/lib/api-client";
import { useAsyncData } from "@/lib/hooks";
import {
  ACTIVITY_LABEL,
  browserTimeZone,
  WEEKDAY_LABELS,
  type ActivityEvent,
  type ActivityMeta,
  type AssessmentResultRow,
  type CourseProgressRow,
  type ProgressSummary,
} from "@/lib/progress";
import { cn, formatDate } from "@/lib/utils";

type Tab = "courses" | "activity" | "results";

/**
 * One learner's progress, whoever is looking.
 *
 * The same component serves the student's own dashboard and a staff member
 * viewing them, because the question is identical and only the scope differs —
 * the server narrows an instructor's view to the courses they staff, so nothing
 * here needs to know who is asking.
 *
 * ⚠️ Everything says "reached", never "completed" or "mastered". A completion is
 * recorded when an item is OPENED, and the wording has to stay honest about that.
 */
export function ProgressWorkspace({
  userId,
  heading,
  subheading,
}: {
  userId: string;
  heading: string;
  subheading?: string;
}) {
  const [tab, setTab] = React.useState<Tab>("courses");
  const timeZone = React.useMemo(() => browserTimeZone(), []);

  const { data, error, loading } = useAsyncData(
    `progress:${userId}`,
    () => apiGet<{ data: CourseProgressRow[]; meta: ProgressSummary }>(`/api/progress/${userId}`),
    "Could not load progress.",
  );

  const courses = data?.data ?? [];
  const summary = data?.meta ?? null;

  if (error) return <PanelErrorState message={error} />;

  return (
    <PanelShell>
      <div className="space-y-4 px-3 py-3">
        <header className="flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold tracking-tight text-foreground">{heading}</h2>
            {subheading && <p className="truncate text-xs text-text-subtle">{subheading}</p>}
          </div>
          {summary?.lastActiveAt && (
            <p className="text-[11px] text-text-subtle">
              Last active {formatDate(summary.lastActiveAt)}
              {summary.daysSinceLastActivity !== null && summary.daysSinceLastActivity > 0
                ? ` · ${summary.daysSinceLastActivity} day${summary.daysSinceLastActivity === 1 ? "" : "s"} ago`
                : ""}
            </p>
          )}
        </header>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile
            icon={Target}
            label="Reached"
            value={summary ? `${summary.reachPct}%` : "—"}
            detail={
              summary
                ? `${summary.completedItems} of ${summary.totalItems} items opened`
                : undefined
            }
          />
          <StatTile
            icon={TrendingUp}
            label="Average score"
            /* Null is not zero: no graded paper means no score, and printing 0%
               would read as failure rather than as nothing marked yet. */
            value={summary?.scorePct === null || summary?.scorePct === undefined ? "—" : `${summary.scorePct}%`}
            detail={
              summary
                ? summary.gradedAssessments > 0
                  ? `across ${summary.gradedAssessments} marked`
                  : "nothing marked yet"
                : undefined
            }
          />
          <StatTile
            icon={NotebookPen}
            label="Submitted"
            value={summary?.submittedAssessments ?? "—"}
            detail="assessments handed in"
          />
          <StatTile
            icon={BookOpen}
            label="Courses"
            value={summary?.scopedCourseCount ?? "—"}
            detail="enrolled"
          />
        </div>

        <ActivityHeatmap userId={userId} />

        <div className="rounded-xl border border-border bg-card">
          <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
            {(
              [
                ["courses", "Courses", BookOpen],
                ["activity", "Recent activity", CalendarClock],
                ["results", "Results", ClipboardList],
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                className={cn(
                  "flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  tab === value
                    ? "bg-primary text-primary-foreground"
                    : "text-text-subtle hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          {tab === "courses" && <CourseList courses={courses} loading={loading} />}
          {tab === "activity" && <ActivityFeed userId={userId} timeZone={timeZone} />}
          {tab === "results" && <ResultsList userId={userId} />}
        </div>
      </div>
    </PanelShell>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof Target;
  label: string;
  value: string | number;
  detail?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2.5">
      <div className="flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5 text-text-subtle" />
        <span className="text-[11px] font-semibold tracking-wide text-text-subtle uppercase">
          {label}
        </span>
      </div>
      <p className="mt-1 text-xl font-bold tabular-nums text-foreground">{value}</p>
      {detail && <p className="mt-0.5 text-[11px] text-text-subtle">{detail}</p>}
    </div>
  );
}

/** A thin bar, anchored to its track — magnitude read at a glance across rows. */
function ReachBar({ pct }: { pct: number }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
      <div
        className="h-full rounded-full bg-primary transition-all"
        style={{ width: `${Math.max(pct > 0 ? 2 : 0, pct)}%` }}
      />
    </div>
  );
}

function CourseList({ courses, loading }: { courses: CourseProgressRow[]; loading: boolean }) {
  if (loading && courses.length === 0) {
    return (
      <div className="space-y-2 p-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="h-16 animate-pulse rounded-lg bg-skeleton" />
        ))}
      </div>
    );
  }

  if (courses.length === 0) {
    return (
      <p className="px-4 py-10 text-center text-sm text-text-subtle">
        No enrolled courses in view.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {courses.map((course) => (
        <li key={course.courseId} className="px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-medium text-foreground">{course.name}</span>
                {course.label && (
                  <span className="shrink-0 text-[11px] text-text-subtle">{course.label}</span>
                )}
                {course.progressStyle === "sequential" && (
                  <Badge variant="secondary" className="shrink-0">
                    Sequential
                  </Badge>
                )}
                {course.enrollmentStatus === "paused" && (
                  <Badge variant="warning" className="shrink-0">
                    Paused
                  </Badge>
                )}
              </p>
              <p className="mt-0.5 text-[11px] text-text-subtle">
                {course.completedItems} of {course.totalItems} items ·{" "}
                {course.assessmentsSubmitted} of {course.assessmentsTotal} assessments submitted
                {course.lastActiveAt ? ` · last active ${formatDate(course.lastActiveAt)}` : ""}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-4">
              <div className="text-right">
                <p className="text-sm font-semibold tabular-nums text-foreground">
                  {course.reachPct}%
                </p>
                <p className="text-[10px] text-text-subtle">reached</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold tabular-nums text-foreground">
                  {course.scorePct === null ? "—" : `${course.scorePct}%`}
                </p>
                <p className="text-[10px] text-text-subtle">score</p>
              </div>
            </div>
          </div>
          <div className="mt-2">
            <ReachBar pct={course.reachPct} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function ActivityFeed({ userId, timeZone }: { userId: string; timeZone: string }) {
  const { data, error, loading } = useAsyncData(
    `activity:${userId}`,
    () =>
      apiGet<{ data: ActivityEvent[]; meta: ActivityMeta }>(
        `/api/progress/${userId}/activity?tz=${encodeURIComponent(timeZone)}`,
      ),
    "Could not load activity.",
  );

  const events = data?.data ?? [];
  const meta = data?.meta ?? null;

  if (loading && events.length === 0) {
    return (
      <div className="space-y-2 p-3">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-11 animate-pulse rounded-lg bg-skeleton" />
        ))}
      </div>
    );
  }

  if (error) return <p className="px-4 py-10 text-center text-sm text-text-subtle">{error}</p>;
  if (events.length === 0) {
    return <p className="px-4 py-10 text-center text-sm text-text-subtle">Nothing yet.</p>;
  }

  const peakWeekday = Math.max(1, ...(meta?.weekdayCounts ?? [1]));

  return (
    <div>
      {meta && (
        /*
          The same events read as a rhythm rather than a chronology — "when do
          they study?" is a question thirty reverse-chronological rows cannot
          answer at any length.
        */
        <div className="flex items-end gap-3 border-b border-border px-3 py-2.5">
          <div className="flex items-end gap-1">
            {(meta.weekdayCounts ?? []).map((count, index) => (
              <div key={index} className="flex flex-col items-center gap-1">
                <div
                  className="w-5 rounded-t-[2px] bg-primary/70"
                  style={{ height: Math.max(2, Math.round((count / peakWeekday) * 28)) }}
                  title={`${WEEKDAY_LABELS[index]}: ${count}`}
                />
                <span className="text-[9px] text-text-subtle">
                  {WEEKDAY_LABELS[index].slice(0, 1)}
                </span>
              </div>
            ))}
          </div>
          <p className="pb-4 text-[11px] text-text-subtle">
            {meta.itemsOpened} item{meta.itemsOpened === 1 ? "" : "s"} opened ·{" "}
            {meta.assessmentsSubmitted} submitted
          </p>
        </div>
      )}

      <ul className="divide-y divide-border">
        {events.map((event) => (
          <li key={event.id} className="flex items-center gap-2.5 px-3 py-2">
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                event.kind === "item_opened"
                  ? "bg-primary/10 text-primary"
                  : "bg-status-success-soft text-status-success",
              )}
            >
              {event.kind === "item_opened" ? (
                <FileText className="h-3.5 w-3.5" />
              ) : (
                <CircleCheck className="h-3.5 w-3.5" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-foreground">
                <span className="text-text-subtle">{ACTIVITY_LABEL[event.kind]}</span>{" "}
                {event.title}
              </p>
              <p className="truncate text-[11px] text-text-subtle">
                {event.courseName} · {formatDate(event.at)}
                {event.isLate ? " · late" : ""}
              </p>
            </div>
            {event.pointsEarned !== null && event.maxPoints !== null && (
              <span className="shrink-0 text-xs font-medium tabular-nums text-foreground">
                {event.pointsEarned}/{event.maxPoints}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ResultsList({ userId }: { userId: string }) {
  const { data, error, loading } = useAsyncData(
    `results:${userId}`,
    () => apiGet<{ data: AssessmentResultRow[] }>(`/api/progress/${userId}/results`),
    "Could not load results.",
  );

  const results = data?.data ?? [];

  if (loading && results.length === 0) {
    return (
      <div className="space-y-2 p-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="h-11 animate-pulse rounded-lg bg-skeleton" />
        ))}
      </div>
    );
  }

  if (error) return <p className="px-4 py-10 text-center text-sm text-text-subtle">{error}</p>;
  if (results.length === 0) {
    return (
      <p className="px-4 py-10 text-center text-sm text-text-subtle">
        No assessments submitted yet.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {results.map((result) => (
        <li key={result.attemptId} className="flex items-center gap-2.5 px-3 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <GraduationCap className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-sm font-medium text-foreground">{result.title}</span>
              {result.isLate && <Badge variant="warning">Late</Badge>}
              {result.status === "expired" && <Badge variant="secondary">Ran out of time</Badge>}
            </p>
            <p className="truncate text-[11px] text-text-subtle">
              {result.courseName}
              {result.submittedAt ? ` · ${formatDate(result.submittedAt)}` : ""}
              {result.gradeState !== "graded" ? " · awaiting a mark" : ""}
            </p>
          </div>
          <span className="shrink-0 text-right">
            <span className="block text-sm font-semibold tabular-nums text-foreground">
              {result.scorePct === null ? "—" : `${result.scorePct}%`}
            </span>
            {result.gradeState === "graded" && (
              <span className="block text-[10px] text-text-subtle tabular-nums">
                {result.pointsEarned}/{result.maxPoints}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

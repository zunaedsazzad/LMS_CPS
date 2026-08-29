"use client";

import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  GraduationCap,
  Search,
  Target,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import * as React from "react";

import {
  BandHeading,
  OverviewStats,
  PanelEmptyState,
  PanelErrorState,
  PanelShell,
} from "@/components/dashboard/panel-shell";
import { ProgressWorkspace } from "@/components/dashboard/panels/progress-workspace";
import { Pagination } from "@/components/dashboard/panels/users-panel";
import { EnrolStudentDialog } from "@/components/students/enrol-student-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, queryString } from "@/lib/api-client";
import type { MenuActionId, PendingAction } from "@/lib/dashboard-menu";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import type { RosterProgressRow } from "@/lib/progress";
import type { CourseCardData } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

/**
 * Which learners this panel is about.
 *
 * `by-course` is course-first — pick a course, then a learner — because "how is
 * this course going" is what staff open it with, and because an instructor's
 * reach IS a set of courses, so the first screen is already the boundary of
 * what they may see.
 *
 * `platform` is the flat roster: every learner, whatever they are enrolled in.
 * It exists only for Admins and Content Managers, who have no such boundary,
 * and it answers a different question — "who is here", not "how is this course
 * going". Both drill into the same `ProgressWorkspace`.
 */
export type StudentsScope = "by-course" | "platform";

export function StudentsPanel({
  scope = "by-course",
  canEnrol = false,
  pendingAction = null,
  onConsumeAction,
}: {
  scope?: StudentsScope;
  canEnrol?: boolean;
  pendingAction?: PendingAction | null;
  onConsumeAction?: (id: MenuActionId) => void;
}) {
  const [courseId, setCourseId] = React.useState<string | null>(null);
  const [courseName, setCourseName] = React.useState<string>("");
  const [student, setStudent] = React.useState<OpenStudent | null>(null);
  const [enrolling, setEnrolling] = React.useState(false);
  const [reloadKey, setReloadKey] = React.useState(0);

  /*
   * The nav's "Add a student" command arrives as a one-shot signal carrying a
   * monotonic nonce, so running it twice in a row still registers and an
   * unrelated re-render cannot reopen the dialog. Same shape as the courses
   * panel's create command.
   */
  const [handledNonce, setHandledNonce] = React.useState(0);
  const pendingNonce =
    pendingAction?.id === "invite-student" && canEnrol ? pendingAction.nonce : 0;

  if (pendingNonce > handledNonce) {
    // A render-phase update, which React applies before committing — the panel
    // opens with the dialog already showing rather than flashing without it.
    setHandledNonce(pendingNonce);
    setEnrolling(true);
  }

  React.useEffect(() => {
    if (pendingNonce > 0 && pendingNonce === handledNonce) onConsumeAction?.("invite-student");
  }, [pendingNonce, handledNonce, onConsumeAction]);

  const reload = React.useCallback(() => setReloadKey((key) => key + 1), []);

  const dialog = canEnrol ? (
    <EnrolStudentDialog
      open={enrolling}
      courseId={courseId}
      courseName={courseName}
      onOpenChange={setEnrolling}
      onEnrolled={reload}
    />
  ) : null;

  if (student) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="border-b border-border bg-surface-panel px-3 py-2">
          <button
            type="button"
            onClick={() => setStudent(null)}
            className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-text-subtle transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {student.backLabel}
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <ProgressWorkspace
            userId={student.userId}
            heading={student.name ?? student.email ?? student.userId}
            subheading={student.email ?? undefined}
          />
        </div>
      </div>
    );
  }

  if (scope === "platform") {
    return (
      <>
        <PlatformRoster
          reloadKey={reloadKey}
          canEnrol={canEnrol}
          onEnrol={() => setEnrolling(true)}
          onOpen={(row) =>
            setStudent({
              userId: row.userId,
              name: row.name,
              email: row.email,
              backLabel: "All students",
            })
          }
        />
        {dialog}
      </>
    );
  }

  if (courseId) {
    return (
      <>
        <Roster
          key={`${courseId}:${reloadKey}`}
          courseId={courseId}
          courseName={courseName}
          canEnrol={canEnrol}
          onEnrol={() => setEnrolling(true)}
          onBack={() => setCourseId(null)}
          onOpen={(row) =>
            setStudent({
              userId: row.userId,
              name: row.name,
              email: row.email,
              backLabel: courseName || "Roster",
            })
          }
        />
        {dialog}
      </>
    );
  }

  return (
    <>
      <CoursePicker
        onPick={(course) => {
          setCourseId(course.documentId);
          setCourseName(course.name);
        }}
      />
      {dialog}
    </>
  );
}

/** Whoever the workspace is currently open on, and where "back" goes. */
interface OpenStudent {
  userId: string;
  name: string | null;
  email: string | null;
  backLabel: string;
}

function CoursePicker({ onPick }: { onPick: (course: CourseCardData) => void }) {
  const [search, setSearch] = React.useState("");
  const debouncedSearch = useDebounced(search);

  const params = { search: debouncedSearch, scope: "managed", pageSize: 50 };
  const { data, error, loading } = useAsyncData(
    `progress-courses:${JSON.stringify(params)}`,
    () =>
      apiGet<{ data: CourseCardData[] }>(`/api/courses${queryString(params)}`),
    "Could not load your courses.",
  );

  const courses = data?.data ?? [];

  if (error) return <PanelErrorState message={error} />;

  return (
    <PanelShell scrollLocked={loading && courses.length === 0}>
      <div className="bg-card">
        <BandHeading title="Students" icon={Users} count={courses.length} />
      </div>

      <div className="sticky top-0 z-20 bg-surface-panel">
        <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
          <div className="relative min-w-40 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search your courses"
              className="h-9 pl-8"
            />
          </div>
        </div>
        <p className="border-b border-border px-3 py-1.5 text-[11px] text-text-subtle">
          Pick a course to see who is enrolled and how far each of them has got.
        </p>
      </div>

      {loading && courses.length === 0 ? (
        <RowSkeletons />
      ) : courses.length === 0 ? (
        <PanelEmptyState
          icon={BookOpen}
          title={debouncedSearch ? "Nothing matches" : "No courses yet"}
          hint={
            debouncedSearch
              ? "Try a broader search."
              : "You are not assigned to any course with student access."
          }
        />
      ) : (
        <ul>
          {courses.map((course) => (
            <li key={course.documentId}>
              <button
                type="button"
                onClick={() => onPick(course)}
                className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors even:bg-surface-panel/50 hover:bg-accent/40"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <BookOpen className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">
                    {course.name}
                    {course.label ? ` · ${course.label}` : ""}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
                    {course.enrolledStudentsCount} enrolled · {course.lessonCount} lessons
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-text-subtle" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </PanelShell>
  );
}

const PLATFORM_PAGE_SIZE = 20;

interface PlatformStudentRow {
  userId: string;
  name: string | null;
  email: string;
  joinedAt: string;
  enrollments: number;
  active: number;
}

/**
 * Every learner on the platform, whatever they are enrolled in.
 *
 * There is no "last active" column, and its absence is deliberate: the newest
 * progress row per learner is not something the CMS's REST layer can produce
 * for a page of them, and the plausible shortcuts all report the quietest
 * people as never active — the single most misleading thing this list could
 * say. Opening a learner answers it properly, with a heatmap and a feed.
 */
function PlatformRoster({
  reloadKey,
  canEnrol,
  onEnrol,
  onOpen,
}: {
  reloadKey: number;
  canEnrol: boolean;
  onEnrol: () => void;
  onOpen: (student: PlatformStudentRow) => void;
}) {
  const [query, setQuery] = React.useState({ search: "", page: 1 });
  const debouncedSearch = useDebounced(query.search);

  const params = { search: debouncedSearch, page: query.page, pageSize: PLATFORM_PAGE_SIZE };
  const { data, error, loading, staleData } = useAsyncData(
    `platform-students:${reloadKey}:${JSON.stringify(params)}`,
    () =>
      apiGet<{ data: PlatformStudentRow[]; meta: { total: number } }>(
        `/api/students${queryString(params)}`,
      ),
    "Could not load the roster.",
  );

  const shown = data ?? staleData;
  const rows = shown?.data ?? [];
  const total = shown?.meta.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PLATFORM_PAGE_SIZE));

  if (error) return <PanelErrorState message={error} />;

  return (
    <PanelShell
      scrollLocked={loading && rows.length === 0}
      footer={
        pageCount > 1 ? (
          <Pagination
            page={query.page}
            pageCount={pageCount}
            total={total}
            onChange={(page) => setQuery((current) => ({ ...current, page }))}
          />
        ) : undefined
      }
    >
      <div className="bg-card">
        <BandHeading title="All students" icon={GraduationCap} count={total} />
      </div>

      <div className="sticky top-0 z-20 bg-surface-panel">
        <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
          <div className="relative min-w-40 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
            <Input
              value={query.search}
              onChange={(event) =>
                setQuery({ search: event.target.value, page: 1 })
              }
              placeholder="Search by name or email"
              className="h-9 pl-8"
            />
          </div>
          {canEnrol && (
            <Button size="sm" variant="secondary" onClick={onEnrol} className="shrink-0">
              <UserPlus className="h-3.5 w-3.5" />
              Add a student
            </Button>
          )}
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <RowSkeletons />
      ) : rows.length === 0 ? (
        <PanelEmptyState
          icon={GraduationCap}
          title={debouncedSearch ? "Nobody matches" : "No students yet"}
          hint={
            debouncedSearch
              ? "Try a different name or email."
              : "Learners appear here as soon as they sign up."
          }
        />
      ) : (
        <ul>
          {rows.map((row) => (
            <li key={row.userId}>
              <button
                type="button"
                onClick={() => onOpen(row)}
                className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors even:bg-surface-panel/50 hover:bg-accent/40"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-text-subtle uppercase">
                  {(row.name ?? row.email).slice(0, 2)}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">
                    {row.name ?? "Unnamed"}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
                    {row.email} · joined {formatDate(row.joinedAt)}
                  </span>
                </span>

                <span className="hidden w-32 shrink-0 text-right text-[11px] text-text-subtle sm:block">
                  {row.enrollments === 0 ? (
                    "Not enrolled anywhere"
                  ) : (
                    <>
                      {row.enrollments} course{row.enrollments === 1 ? "" : "s"}
                      {/* Paused sits on the roster without being admitted, so
                          the two figures genuinely differ and only say so when
                          they do. */}
                      {row.active !== row.enrollments && ` · ${row.active} active`}
                    </>
                  )}
                </span>

                <ChevronRight className="h-4 w-4 shrink-0 text-text-subtle" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </PanelShell>
  );
}

function Roster({
  courseId,
  courseName,
  canEnrol,
  onEnrol,
  onBack,
  onOpen,
}: {
  courseId: string;
  courseName: string;
  canEnrol: boolean;
  onEnrol: () => void;
  onBack: () => void;
  onOpen: (student: RosterProgressRow) => void;
}) {
  const [search, setSearch] = React.useState("");
  const debouncedSearch = useDebounced(search);

  const { data, error, loading } = useAsyncData(
    `roster-progress:${courseId}`,
    () =>
      apiGet<{
        data: RosterProgressRow[];
        meta: { totalItems: number; assessmentTotal: number; enrolled: number };
      }>(`/api/courses/${courseId}/students`),
    "Could not load the roster.",
  );

  const rows = data?.data ?? [];
  const meta = data?.meta ?? null;

  const needle = debouncedSearch.trim().toLowerCase();
  const filtered = needle
    ? rows.filter(
        (row) =>
          (row.name ?? "").toLowerCase().includes(needle) ||
          (row.email ?? "").toLowerCase().includes(needle),
      )
    : rows;

  /*
   * Cohort averages over the students who HAVE a figure. Averaging a null score
   * in as zero would let an unmarked backlog look like a struggling cohort.
   */
  const withScore = rows.filter((row) => row.scorePct !== null);
  const averageScore =
    withScore.length > 0
      ? Math.round(
          withScore.reduce((sum, row) => sum + (row.scorePct ?? 0), 0) / withScore.length,
        )
      : null;
  const averageReach =
    rows.length > 0
      ? Math.round(rows.reduce((sum, row) => sum + row.reachPct, 0) / rows.length)
      : 0;

  if (error) return <PanelErrorState message={error} />;

  return (
    <PanelShell scrollLocked={loading && rows.length === 0}>
      <div className="sticky top-0 z-20 border-b border-border bg-surface-panel">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <button
            type="button"
            onClick={onBack}
            className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-text-subtle transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Courses
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">{courseName}</p>
            <p className="truncate text-[11px] text-text-subtle">
              {meta ? `${meta.enrolled} enrolled · ${meta.totalItems} items` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-border px-3 py-1.5">
          <div className="relative min-w-40 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search students"
              className="h-9 pl-8"
            />
          </div>
          {canEnrol && (
            <Button size="sm" variant="secondary" onClick={onEnrol} className="shrink-0">
              <UserPlus className="h-3.5 w-3.5" />
              Add
            </Button>
          )}
        </div>
      </div>

      <div className="bg-card">
        <OverviewStats
          columns={3}
          stats={[
            { label: "Enrolled", value: meta?.enrolled ?? 0, icon: Users, accent: "primary" },
            {
              label: "Average reach",
              value: `${averageReach}%`,
              icon: Target,
              accent: "sky",
              detail: "items opened",
            },
            {
              label: "Average score",
              value: averageScore === null ? "—" : `${averageScore}%`,
              icon: TrendingUp,
              accent: "green",
              detail:
                withScore.length > 0 ? `over ${withScore.length} marked` : "nothing marked yet",
            },
          ]}
        />
      </div>

      {loading && rows.length === 0 ? (
        <RowSkeletons />
      ) : filtered.length === 0 ? (
        <PanelEmptyState
          icon={GraduationCap}
          title={needle ? "Nobody matches" : "No students enrolled"}
          hint={needle ? "Try a different search." : "Nobody has enrolled in this course yet."}
        />
      ) : (
        <ul>
          {filtered.map((row) => (
            <li key={row.userId}>
              <button
                type="button"
                onClick={() => onOpen(row)}
                className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors even:bg-surface-panel/50 hover:bg-accent/40"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-text-subtle uppercase">
                  {(row.name ?? row.email ?? "?").slice(0, 2)}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">
                    {row.name ?? row.email ?? row.userId}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
                    {row.completedItems}/{row.totalItems} items ·{" "}
                    {row.assessmentsSubmitted}/{row.assessmentsTotal} submitted
                    {row.lastActiveAt ? ` · active ${formatDate(row.lastActiveAt)}` : " · never active"}
                  </span>
                </span>

                <span className="hidden w-28 shrink-0 sm:block">
                  <span className="mb-1 block text-right text-[11px] tabular-nums text-text-subtle">
                    {row.reachPct}% reached
                  </span>
                  <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{ width: `${Math.max(row.reachPct > 0 ? 2 : 0, row.reachPct)}%` }}
                    />
                  </span>
                </span>

                <span
                  className={cn(
                    "w-14 shrink-0 text-right text-sm font-semibold tabular-nums",
                    row.scorePct === null ? "text-text-subtle" : "text-foreground",
                  )}
                >
                  {row.scorePct === null ? "—" : `${row.scorePct}%`}
                </span>

                <ChevronRight className="h-4 w-4 shrink-0 text-text-subtle" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </PanelShell>
  );
}

function RowSkeletons() {
  return (
    <ul>
      {Array.from({ length: 8 }, (_, index) => (
        <li key={index} className="flex min-h-15 items-center gap-2.5 px-3 py-2.5">
          <span className="h-9 w-9 shrink-0 animate-pulse rounded-lg bg-skeleton-strong" />
          <span className="min-w-0 flex-1">
            <span className="block h-3 w-48 animate-pulse rounded bg-skeleton" />
            <span className="mt-2 block h-2.5 w-32 animate-pulse rounded bg-skeleton" />
          </span>
        </li>
      ))}
    </ul>
  );
}

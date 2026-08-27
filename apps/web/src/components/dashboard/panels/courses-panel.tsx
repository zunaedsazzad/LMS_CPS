"use client";

import {
  BookOpen,
  CalendarDays,
  Layers,
  Library,
  Pencil,
  Plus,
  Search,
  Type,
  Users,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";

import type { DashboardViewer } from "@/components/dashboard/dashboard-shell";
import {
  BandHeading,
  OverviewStats,
  PanelEmptyState,
  PanelErrorState,
  PanelShell,
  SortableHeader,
} from "@/components/dashboard/panel-shell";
import { Pagination } from "@/components/dashboard/panels/users-panel";
import { CourseCreateDialog } from "@/components/courses/course-create-dialog";
import { CourseEditDialog } from "@/components/courses/course-edit-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, queryString } from "@/lib/api-client";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import type { MenuActionId, PendingAction } from "@/lib/dashboard-menu";
import { canCreateCourse } from "@/lib/permissions";
import type { CourseCardData, CourseType } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

const PAGE_SIZE = 20;

type SortBy = "createdAt" | "name" | "students" | "startDate";
type Status = "all" | "public" | "private" | "archived";

/**
 * Which way the first click on each column sorts. Text ascends — an A-first
 * name list is what people expect. Quantities and dates descend: the biggest
 * and the newest are what anyone is looking for first.
 */
const FIRST_DIRECTION: Record<SortBy, "asc" | "desc"> = {
  name: "asc",
  students: "desc",
  createdAt: "desc",
  startDate: "asc",
};

interface ListResponse {
  data: CourseCardData[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    /** Resolved per course, because an instructor may hold `course.settings`
     *  on one and not another. */
    editableIds: string[];
  };
}

export function CoursesPanel({
  viewer,
  type,
  scope,
  pendingAction,
  onConsumeAction,
}: {
  viewer: DashboardViewer;
  /** Null means both kinds — a learner's list does not split them. */
  type: CourseType | null;
  scope: "managed" | "enrolled";
  pendingAction: PendingAction | null;
  onConsumeAction: (id: MenuActionId) => void;
}) {
  /*
   * Search, filters, sort and page live in ONE object so narrowing the list
   * resets the page in the same update — held apart, a filter change would
   * leave `page` at 4 for a result set that now has one page.
   */
  const [query, setQuery] = React.useState({
    search: "",
    status: "all" as Status,
    sortBy: (type === "batch" ? "startDate" : "createdAt") as SortBy,
    sortOrder: (type === "batch" ? "asc" : "desc") as "asc" | "desc",
    page: 1,
  });
  const debouncedSearch = useDebounced(query.search);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [reloadKey, setReloadKey] = React.useState(0);

  const canCreate = scope === "managed" && canCreateCourse(viewer.role);
  const noun = type === "batch" ? "batch" : "course";

  const params = {
    type,
    search: debouncedSearch,
    status: query.status,
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
    page: query.page,
    pageSize: PAGE_SIZE,
  };

  const { data, error, loading, staleData } = useAsyncData(
    `courses:${reloadKey}:${JSON.stringify(params)}`,
    () => apiGet<ListResponse>(`/api/courses${queryString(params)}`),
    "Could not load courses.",
  );

  const shown = data ?? staleData;
  // Memoised so the identity is stable across renders — the stat band derives
  // from it, and a fresh array each render would recompute on every keystroke.
  const courses = React.useMemo(() => shown?.data ?? [], [shown]);
  const total = shown?.meta.total ?? 0;
  const editableIds = React.useMemo(
    () => new Set(shown?.meta.editableIds ?? []),
    [shown],
  );

  const [editing, setEditing] = React.useState<CourseCardData | null>(null);

  /*
   * The nav's create command arrives as a one-shot signal carrying a monotonic
   * nonce. Opening the dialog is keyed to that nonce rather than to a boolean,
   * so running the same action twice in a row still registers and an unrelated
   * re-render cannot reopen it.
   */
  const wantedAction: MenuActionId = type === "batch" ? "create-batch" : "create-course";
  const [handledNonce, setHandledNonce] = React.useState(0);
  const pendingNonce =
    pendingAction?.id === wantedAction && canCreate ? pendingAction.nonce : 0;

  if (pendingNonce > handledNonce) {
    // A render-phase update, which React applies before committing — the panel
    // opens with the dialog already showing rather than flashing without it.
    setHandledNonce(pendingNonce);
    setCreateOpen(true);
  }

  React.useEffect(() => {
    if (pendingNonce > 0 && pendingNonce === handledNonce) onConsumeAction(wantedAction);
  }, [pendingNonce, handledNonce, wantedAction, onConsumeAction]);

  function sort(sortBy: SortBy, sortOrder: "asc" | "desc") {
    setQuery((current) => ({ ...current, sortBy, sortOrder, page: 1 }));
  }

  const stats = React.useMemo(() => {
    const published = courses.filter((c) => c.privacy === "public" && !c.archivedAt).length;
    const archived = courses.filter((c) => c.archivedAt).length;
    const students = courses.reduce((sum, c) => sum + c.enrolledStudentsCount, 0);
    const atCapacity = courses.filter(
      (c) => c.maximumStudents && c.maximumStudents > 0 && c.enrolledStudentsCount >= c.maximumStudents,
    ).length;
    return { published, archived, students, atCapacity };
  }, [courses]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = debouncedSearch !== "" || query.status !== "all";

  if (error) {
    return <PanelErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />;
  }

  return (
    <>
      <PanelShell
        scrollLocked={loading && courses.length === 0}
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
        {scope === "managed" && (
          <div className="bg-card">
            <BandHeading
              title={type === "batch" ? "Batches" : "Courses"}
              icon={type === "batch" ? Layers : Library}
              count={total}
            />
            <OverviewStats
              columns={4}
              stats={[
                {
                  label: "On this page",
                  value: courses.length,
                  icon: type === "batch" ? Layers : Library,
                  accent: "primary",
                },
                { label: "Published", value: stats.published, icon: BookOpen, accent: "green" },
                { label: "Students", value: stats.students, icon: Users, accent: "sky" },
                {
                  label: "At capacity",
                  value: stats.atCapacity,
                  icon: Users,
                  accent: "amber",
                  // Tone is reserved for bad news. A full course is a thing to
                  // act on; a healthy count is not, and colouring both would
                  // make neither mean anything.
                  tone: stats.atCapacity > 0 ? "text-status-warning-foreground" : undefined,
                  detail: stats.archived > 0 ? `${stats.archived} archived` : undefined,
                },
              ]}
            />
          </div>
        )}

        <div className="sticky top-0 z-20 bg-surface-panel">
          <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
              <Input
                value={query.search}
                onChange={(event) =>
                  setQuery((current) => ({ ...current, search: event.target.value, page: 1 }))
                }
                placeholder={`Search ${noun}s`}
                className="h-9 pl-8"
              />
            </div>

            {scope === "managed" && (
              <select
                value={query.status}
                onChange={(event) =>
                  setQuery((current) => ({
                    ...current,
                    status: event.target.value as Status,
                    page: 1,
                  }))
                }
                className="h-9 shrink-0 cursor-pointer rounded-md border border-input bg-input/30 px-2 text-sm text-foreground"
              >
                <option value="all">All</option>
                <option value="public">Published</option>
                <option value="private">Private</option>
                <option value="archived">Archived</option>
              </select>
            )}

            {canCreate && (
              <Button size="sm" className="h-9 shrink-0" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New {noun}</span>
              </Button>
            )}
          </div>

          <div className="flex h-10 items-center gap-2.5 bg-surface-panel px-3">
            <span className="w-16 shrink-0" />
            <SortableHeader
              column="name"
              label={type === "batch" ? "Batch" : "Course"}
              icon={Type}
              activeColumn={query.sortBy}
              direction={query.sortOrder}
              firstDirection={FIRST_DIRECTION.name}
              onSort={sort}
              className="min-w-0 flex-1"
            />
            <span className="hidden w-24 shrink-0 text-[11px] font-semibold tracking-wide text-text-subtle uppercase lg:block">
              Status
            </span>
            <SortableHeader
              column="students"
              label="Students"
              icon={Users}
              activeColumn={query.sortBy}
              direction={query.sortOrder}
              firstDirection={FIRST_DIRECTION.students}
              onSort={sort}
              className="hidden w-24 shrink-0 sm:flex"
            />
            <span className="hidden w-24 shrink-0 justify-end text-[11px] font-semibold tracking-wide text-text-subtle uppercase md:flex">
              Lessons
            </span>
            <SortableHeader
              column="createdAt"
              label="Added"
              icon={CalendarDays}
              activeColumn={query.sortBy}
              direction={query.sortOrder}
              firstDirection={FIRST_DIRECTION.createdAt}
              onSort={sort}
              className="hidden w-24 shrink-0 lg:flex"
            />
          </div>
        </div>

        {loading && courses.length === 0 ? (
          <RowSkeletons />
        ) : courses.length === 0 ? (
          <PanelEmptyState
            icon={type === "batch" ? Layers : Library}
            title={filtered ? `No ${noun}es match those filters` : `No ${noun}s yet`}
            hint={
              filtered
                ? "Try a different search or status."
                : scope === "enrolled"
                  ? "Courses you enrol in will appear here."
                  : canCreate
                    ? `Create your first ${noun} to get started.`
                    : `You are not assigned to any ${noun}s yet.`
            }
            action={
              !filtered && canCreate ? (
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  New {noun}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul>
            {courses.map((course) => (
              /*
               * The stripe lives on the `li`, not on the link inside it:
               * `even:` is `:nth-child(even)`, and a link that is its list
               * item's only child is always child one — so on the inner
               * element the banding never rendered at all.
               */
              <li
                key={course.documentId}
                className={cn(
                  "group flex min-h-15 items-center transition-colors even:bg-surface-panel/50 hover:bg-accent/40",
                  course.archivedAt && "opacity-60",
                )}
              >
                <Link
                  href={`/courses/${course.slug || course.documentId}`}
                  className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5 pl-3"
                >
                  <span className="flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded bg-muted/30">
                    {course.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- Strapi serves arbitrary hosts.
                      <img
                        src={course.coverUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <BookOpen className="h-4 w-4 text-text-subtle" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <p className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-primary">
                        {course.name || `Untitled ${noun}`}
                      </p>
                      {course.label && (
                        <span className="shrink-0 rounded-full bg-muted/40 px-1.5 py-0.5 text-[10px] font-bold text-text-subtle">
                          {course.label}
                        </span>
                      )}
                    </div>
                    {/* Phone-only: every trailing column is gone at this width,
                        so the figures come back into the identity block. */}
                    <p className="mt-0.5 truncate text-[11px] text-text-subtle sm:hidden">
                      {course.enrolledStudentsCount} students · {course.lessonCount} lessons
                    </p>
                    <p className="mt-0.5 hidden items-center gap-1.5 truncate text-[11px] text-text-subtle sm:flex">
                      {course.subject.length > 0 && (
                        <span className="truncate">{course.subject.join(" · ")}</span>
                      )}
                      <span className="truncate font-mono">/{course.slug}</span>
                    </p>
                  </div>

                  <div className="hidden w-24 shrink-0 lg:block">
                    {course.archivedAt ? (
                      <Badge variant="secondary">Archived</Badge>
                    ) : (
                      <Badge variant={course.privacy === "public" ? "default" : "secondary"}>
                        {course.privacy === "public" ? "Public" : "Private"}
                      </Badge>
                    )}
                  </div>

                  <span className="hidden w-24 shrink-0 items-center gap-1 text-xs text-text-subtle sm:flex">
                    <Users className="h-3 w-3" />
                    <span className="tabular-nums">
                      {course.enrolledStudentsCount}
                      {course.maximumStudents ? `/${course.maximumStudents}` : ""}
                    </span>
                  </span>

                  <span className="hidden w-24 shrink-0 items-center justify-end gap-1 text-xs text-text-subtle md:flex">
                    <BookOpen className="h-3 w-3" />
                    <span className="tabular-nums">{course.lessonCount}</span>
                  </span>

                  <span className="hidden w-24 shrink-0 text-xs text-text-subtle lg:block">
                    {formatDate(course.startDate)}
                  </span>
                </Link>

                {/*
                 * A sibling of the link, never nested inside it — a <button>
                 * within an <a> is invalid markup and swallows the click.
                 */}
                <div className="flex w-12 shrink-0 justify-end pr-3">
                  {editableIds.has(course.documentId) && (
                    <button
                      type="button"
                      title={`Edit ${course.name}`}
                      aria-label={`Edit ${course.name}`}
                      onClick={() => setEditing(course)}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-text-subtle transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </PanelShell>

      {editing && (
        <CourseEditDialog
          open
          onOpenChange={(next) => !next && setEditing(null)}
          courseId={editing.documentId}
          onSaved={() => {
            setEditing(null);
            setReloadKey((key) => key + 1);
          }}
        />
      )}

      {canCreate && (
        <CourseCreateDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          type={type ?? "course"}
          onCreated={() => setReloadKey((key) => key + 1)}
        />
      )}
    </>
  );
}

function RowSkeletons() {
  return (
    <ul>
      {Array.from({ length: 10 }, (_, index) => (
        <li key={index} className="flex min-h-15 items-center gap-2.5 px-3 py-2.5">
          <span className="h-10 w-16 shrink-0 animate-pulse rounded bg-skeleton-strong" />
          <span className="min-w-0 flex-1">
            <span className="block h-3 w-52 animate-pulse rounded bg-skeleton" />
            <span className="mt-2 block h-2.5 w-36 animate-pulse rounded bg-skeleton" />
          </span>
          <span className="hidden h-5 w-16 shrink-0 animate-pulse rounded-full bg-skeleton lg:block" />
        </li>
      ))}
    </ul>
  );
}

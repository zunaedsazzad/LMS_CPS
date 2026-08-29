"use client";

import {
  ArrowLeft,
  CircleCheck,
  ClipboardCheck,
  ClipboardPen,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Search,
  TriangleAlert,
  Users,
} from "lucide-react";
import * as React from "react";

import { GradingAttemptView } from "@/components/dashboard/panels/grading-attempt";
import {
  BandHeading,
  OverviewStats,
  PanelEmptyState,
  PanelErrorState,
  PanelShell,
} from "@/components/dashboard/panel-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiGet, apiPost } from "@/lib/api-client";
import { scorePercent } from "@/lib/assessments";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import type { GradingPlacement, RosterResult, RosterRow } from "@/lib/queries/grading";
import { cn, formatDate } from "@/lib/utils";

type Mode = "exam" | "assignment";

/**
 * The marking queue.
 *
 * Three depths, one panel: every placement this grader owns, then one
 * placement's roster, then one attempt. They are pushed rather than linked
 * because marking is a loop — mark, back, next student — and a route change per
 * step would reload the roster each time round.
 */
export function GradingPanel({ mode }: { mode: Mode }) {
  const [placementId, setPlacementId] = React.useState<string | null>(null);
  const [attemptId, setAttemptId] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);

  if (attemptId) {
    return (
      <GradingAttemptView
        attemptId={attemptId}
        onBack={() => {
          setAttemptId(null);
          // The roster's counts move as soon as a mark is saved, so it is
          // re-read rather than restored from memory.
          setReloadKey((key) => key + 1);
        }}
      />
    );
  }

  if (placementId) {
    return (
      <RosterView
        key={`${placementId}:${reloadKey}`}
        itemId={placementId}
        onBack={() => setPlacementId(null)}
        onOpenAttempt={setAttemptId}
      />
    );
  }

  return <PlacementList mode={mode} onOpen={setPlacementId} />;
}

function PlacementList({ mode, onOpen }: { mode: Mode; onOpen: (itemId: string) => void }) {
  const [search, setSearch] = React.useState("");
  const debouncedSearch = useDebounced(search);
  const [reloadKey, setReloadKey] = React.useState(0);

  const { data, error, loading } = useAsyncData(
    `grading:${mode}:${reloadKey}`,
    () => apiGet<{ data: GradingPlacement[] }>(`/api/grading/placements?mode=${mode}`),
    "Could not load the marking queue.",
  );

  const reload = React.useCallback(() => setReloadKey((key) => key + 1), []);

  const all = data?.data ?? [];
  const needle = debouncedSearch.trim().toLowerCase();
  const rows = needle
    ? all.filter(
        (row) =>
          row.title.toLowerCase().includes(needle) ||
          row.courseName.toLowerCase().includes(needle),
      )
    : all;

  const totals = all.reduce(
    (sum, row) => ({
      toGrade: sum.toGrade + row.stats.toGrade,
      submitted: sum.submitted + row.stats.submitted,
      unpublished: sum.unpublished + (row.stats.graded - row.stats.published),
    }),
    { toGrade: 0, submitted: 0, unpublished: 0 },
  );

  if (error) return <PanelErrorState message={error} onRetry={reload} />;

  const label = mode === "exam" ? "Exams" : "Assignments";

  return (
    <PanelShell scrollLocked={loading && rows.length === 0}>
      <div className="bg-card">
        <BandHeading
          title={`${label} to mark`}
          icon={mode === "exam" ? ClipboardCheck : ClipboardPen}
          count={all.length}
        />
        <OverviewStats
          columns={3}
          stats={[
            {
              label: "Waiting on you",
              value: totals.toGrade,
              icon: ClipboardCheck,
              accent: "amber",
              tone: totals.toGrade > 0 ? "text-status-warning-foreground" : undefined,
              detail: "submissions to mark",
            },
            {
              label: "Submitted",
              value: totals.submitted,
              icon: FileText,
              accent: "sky",
              detail: "across every placement",
            },
            {
              // Marked-but-unseen is the state that most often goes unnoticed:
              // the work is done and the student still has nothing.
              label: "Marked, unpublished",
              value: Math.max(0, totals.unpublished),
              icon: EyeOff,
              accent: "violet",
              detail: "students cannot see these yet",
            },
          ]}
        />
      </div>

      <div className="sticky top-0 z-20 bg-surface-panel">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-1.5">
          <div className="relative min-w-40 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={`Search ${label.toLowerCase()} or courses`}
              className="h-9 pl-8"
            />
          </div>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <RowSkeletons />
      ) : rows.length === 0 ? (
        <PanelEmptyState
          icon={mode === "exam" ? ClipboardCheck : ClipboardPen}
          title={needle ? "Nothing matches" : `No ${label.toLowerCase()} placed yet`}
          hint={
            needle
              ? "Try a broader search."
              : `Place an assessment into a lesson as ${mode === "exam" ? "an exam" : "an assignment"} and it will appear here.`
          }
        />
      ) : (
        <ul>
          {rows.map((row) => (
            <li key={row.itemId}>
              <button
                type="button"
                onClick={() => onOpen(row.itemId)}
                className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors even:bg-surface-panel/50 hover:bg-accent/40"
              >
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                    row.stats.toGrade > 0
                      ? "bg-status-warning-soft text-status-warning"
                      : "bg-primary/10 text-primary",
                  )}
                >
                  {mode === "exam" ? (
                    <ClipboardCheck className="h-4 w-4" />
                  ) : (
                    <ClipboardPen className="h-4 w-4" />
                  )}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-foreground">{row.title}</span>
                    {row.stats.toGrade > 0 && (
                      <span className="shrink-0 rounded bg-status-warning-soft px-1.5 py-0.5 text-[9px] font-bold text-status-warning uppercase">
                        {row.stats.toGrade} to mark
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
                    {row.courseName}
                    {row.courseLabel ? ` · ${row.courseLabel}` : ""} › {row.lessonName}
                    {row.submissionEndsAt ? ` · closes ${formatDate(row.submissionEndsAt)}` : ""}
                  </span>
                </span>

                <span className="hidden w-32 shrink-0 text-right text-xs text-text-subtle sm:block">
                  {row.stats.submitted}/{row.stats.enrolled} submitted
                </span>
                <span className="hidden w-24 shrink-0 text-right text-xs text-text-subtle md:block">
                  {row.stats.published} published
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </PanelShell>
  );
}

function RosterView({
  itemId,
  onBack,
  onOpenAttempt,
}: {
  itemId: string;
  onBack: () => void;
  onOpenAttempt: (attemptId: string) => void;
}) {
  const toast = useToast();
  const [reloadKey, setReloadKey] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [filter, setFilter] = React.useState<"all" | "to_grade" | "graded" | "not_attempted">("all");

  const { data, error, loading } = useAsyncData(
    `roster:${itemId}:${reloadKey}`,
    () => apiGet<{ data: RosterRow[]; meta: Omit<RosterResult, "rows"> }>(
      `/api/grading/items/${itemId}/roster`,
    ),
    "Could not load the roster.",
  );

  const reload = React.useCallback(() => setReloadKey((key) => key + 1), []);

  const rows = data?.data ?? [];
  const meta = data?.meta ?? null;

  const filtered = rows.filter((row) => {
    const attempt = row.attempt;
    switch (filter) {
      case "to_grade":
        return attempt && attempt.status !== "in_progress" && attempt.gradeState !== "graded";
      case "graded":
        return attempt?.gradeState === "graded";
      case "not_attempted":
        return !attempt || attempt.status === "in_progress";
      default:
        return true;
    }
  });

  async function publishAll(published: boolean) {
    setBusy(true);
    try {
      const result = await apiPost<{ updated: number }>(
        `/api/grading/items/${itemId}/publish`,
        { published },
      );
      reload();
      toast.add(
        "success",
        published
          ? `Released ${result.updated} result${result.updated === 1 ? "" : "s"}.`
          : `Withdrew ${result.updated} result${result.updated === 1 ? "" : "s"}.`,
      );
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not publish results.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (error) return <PanelErrorState message={error} onRetry={reload} />;

  return (
    <PanelShell scrollLocked={loading && rows.length === 0}>
      <div className="sticky top-0 z-20 border-b border-border bg-surface-panel">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <Button variant="ghost" size="sm" onClick={onBack} className="h-9 shrink-0">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {meta?.title ?? "Loading…"}
            </p>
            <p className="truncate text-[11px] text-text-subtle">
              {meta
                ? `${meta.stats.submitted}/${meta.stats.enrolled} submitted · ${meta.stats.toGrade} to mark · ${meta.stats.published} published`
                : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void publishAll(false)}>
              <EyeOff className="h-3.5 w-3.5" />
              Withdraw
            </Button>
            <Button size="sm" disabled={busy} onClick={() => void publishAll(true)}>
              <Eye className="h-3.5 w-3.5" />
              Publish all
            </Button>
          </div>
        </div>

        {/* Stated where the publish buttons are: whether marks reach students
            at all is a property of the placement, not of the marking. */}
        {meta && !meta.resultVisibility.requirePublish && (
          <p className="border-t border-border bg-accent/40 px-3 py-1.5 text-[11px] text-text-subtle">
            This placement releases results automatically — students see them without waiting to be
            published.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-1 border-t border-border px-3 py-1.5">
          {(
            [
              ["all", "Everyone"],
              ["to_grade", "To mark"],
              ["graded", "Marked"],
              ["not_attempted", "Not submitted"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                filter === value
                  ? "bg-primary text-primary-foreground"
                  : "text-text-subtle hover:bg-muted hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <RowSkeletons />
      ) : filtered.length === 0 ? (
        <PanelEmptyState
          icon={Users}
          title="Nobody here"
          hint={
            filter === "all"
              ? "No students are enrolled in this course yet."
              : "No students match that filter."
          }
        />
      ) : (
        <ul>
          {filtered.map((row) => (
            <RosterItem key={row.userId} row={row} onOpen={onOpenAttempt} />
          ))}
        </ul>
      )}
    </PanelShell>
  );
}

function RosterItem({ row, onOpen }: { row: RosterRow; onOpen: (attemptId: string) => void }) {
  const attempt = row.attempt;
  const percent = attempt ? scorePercent(attempt.pointsEarned, attempt.maxPoints) : null;

  const state = !attempt
    ? { label: "Not started", tone: "text-text-subtle", icon: Clock }
    : attempt.status === "in_progress"
      ? { label: "In progress", tone: "text-status-warning", icon: Clock }
      : attempt.gradeState !== "graded"
        ? { label: "To mark", tone: "text-status-warning", icon: TriangleAlert }
        : { label: "Marked", tone: "text-status-success", icon: CircleCheck };

  const StateIcon = state.icon;
  const openable = Boolean(attempt);

  return (
    <li>
      <button
        type="button"
        disabled={!openable}
        onClick={() => attempt && onOpen(attempt.attemptId)}
        className={cn(
          "flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors even:bg-surface-panel/50",
          openable ? "cursor-pointer hover:bg-accent/40" : "cursor-default opacity-70",
        )}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-text-subtle uppercase">
          {(row.name ?? row.email ?? "?").slice(0, 2)}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-medium text-foreground">
              {row.name ?? row.email ?? row.userId}
            </span>
            {attempt?.isLate && (
              <span className="shrink-0 rounded bg-status-warning-soft px-1.5 py-0.5 text-[9px] font-bold text-status-warning uppercase">
                Late
              </span>
            )}
            {attempt?.status === "expired" && (
              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[9px] font-bold text-text-subtle uppercase">
                Ran out of time
              </span>
            )}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
            {row.email ?? ""}
            {attempt?.submittedAt ? ` · submitted ${formatDate(attempt.submittedAt)}` : ""}
          </span>
        </span>

        <span className={cn("hidden w-24 shrink-0 items-center gap-1 text-xs sm:flex", state.tone)}>
          <StateIcon className="h-3.5 w-3.5" />
          {state.label}
        </span>

        <span className="w-20 shrink-0 text-right text-sm font-medium tabular-nums text-foreground">
          {attempt && attempt.status !== "in_progress"
            ? percent === null
              ? "—"
              : `${attempt.pointsEarned}/${attempt.maxPoints}`
            : "—"}
        </span>

        <span className="hidden w-20 shrink-0 justify-end md:flex">
          {attempt && attempt.status !== "in_progress" ? (
            attempt.resultPublished ? (
              <span className="flex items-center gap-1 text-[11px] text-status-success">
                <Eye className="h-3 w-3" />
                Published
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[11px] text-text-subtle">
                <EyeOff className="h-3 w-3" />
                Held
              </span>
            )
          ) : null}
        </span>
      </button>
    </li>
  );
}

function RowSkeletons() {
  return (
    <ul>
      {Array.from({ length: 10 }, (_, index) => (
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

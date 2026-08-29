"use client";

import {
  CalendarDays,
  ClipboardCheck,
  FileQuestion,
  Layers,
  ListChecks,
  Pencil,
  Plus,
  Search,
  SquarePen,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import * as React from "react";

import { AssessmentBuilder } from "@/components/dashboard/panels/assessment-builder";
import {
  BandHeading,
  OverviewStats,
  PanelEmptyState,
  PanelErrorState,
  PanelShell,
} from "@/components/dashboard/panel-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiDelete, apiGet, apiPatch, apiPost, queryString } from "@/lib/api-client";
import type { AssessmentOverview, AssessmentRow } from "@/lib/assessments";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import type { AssessmentPlacement } from "@/lib/queries/assessments";
import { cn, formatDate } from "@/lib/utils";

interface ListResponse {
  data: AssessmentRow[];
  meta: { total: number };
  overview: AssessmentOverview;
}

/**
 * The assessment library.
 *
 * An assessment is authored once and placed many times, exactly like a library
 * file — so this panel is its sibling, down to the overview band and the
 * placement count as the central metric. The one thing it adds is *readiness*:
 * a file is always usable, whereas an assessment with a half-written question
 * is not, and the list has to say so before someone places it into a lesson.
 */
export function AssessmentsPanel() {
  const toast = useToast();

  const [search, setSearch] = React.useState("");
  const debouncedSearch = useDebounced(search);
  const [reloadKey, setReloadKey] = React.useState(0);

  const [creating, setCreating] = React.useState(false);
  const [renaming, setRenaming] = React.useState<AssessmentRow | null>(null);
  const [deleting, setDeleting] = React.useState<AssessmentRow | null>(null);
  const [placementsFor, setPlacementsFor] = React.useState<AssessmentRow | null>(null);
  const [editingId, setEditingId] = React.useState<string | null>(null);

  const { data, error, loading, staleData } = useAsyncData(
    `assessments:${reloadKey}:${debouncedSearch}`,
    () =>
      apiGet<ListResponse>(
        `/api/assessments${queryString({ search: debouncedSearch })}`,
      ),
    "Could not load the assessment library.",
  );

  const reload = React.useCallback(() => setReloadKey((key) => key + 1), []);

  const shown = data ?? staleData;
  const rows = shown?.data ?? [];
  const overview = shown?.overview ?? null;

  /*
   * The builder replaces the panel rather than opening in a dialog. Authoring a
   * paper is the task, not an interruption to browsing the list — and a
   * question editor inside a modal fights the page for every scroll.
   */
  if (editingId) {
    return (
      <AssessmentBuilder
        assessmentId={editingId}
        onBack={() => {
          setEditingId(null);
          reload();
        }}
      />
    );
  }

  if (error) return <PanelErrorState message={error} onRetry={reload} />;

  return (
    <>
      <PanelShell scrollLocked={loading && rows.length === 0}>
        <div className="bg-card">
          <BandHeading
            title="Assessments"
            icon={ListChecks}
            count={overview?.totalAssessments ?? 0}
          />
          <OverviewStats
            columns={3}
            stats={[
              {
                label: "Assessments",
                value: overview?.totalAssessments ?? 0,
                icon: ListChecks,
                accent: "primary",
              },
              {
                label: "Questions",
                value: overview?.totalQuestions ?? 0,
                icon: FileQuestion,
                accent: "sky",
              },
              {
                label: "Placed",
                value: overview?.placed ?? 0,
                icon: Layers,
                accent: "green",
                detail: "in at least one lesson",
              },
              {
                label: "Unused",
                value: overview?.unused ?? 0,
                icon: ListChecks,
                accent: "amber",
                tone: (overview?.unused ?? 0) > 0 ? "text-status-warning-foreground" : undefined,
                detail: "nothing places these",
              },
              {
                // The band's most actionable number: work sitting in a queue.
                label: "To mark",
                value: overview?.awaitingGrading ?? 0,
                icon: ClipboardCheck,
                accent: "violet",
                tone:
                  (overview?.awaitingGrading ?? 0) > 0
                    ? "text-status-warning-foreground"
                    : undefined,
                detail: "submissions awaiting a mark",
              },
              {
                label: "Added",
                value: overview?.addedLast30 ?? 0,
                icon: CalendarDays,
                accent: "neutral",
                detail: "in the last 30 days",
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
                placeholder="Search assessments"
                className="h-9 pl-8"
              />
            </div>
            <Button size="sm" className="h-9 shrink-0" onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" />
              New assessment
            </Button>
          </div>

          <div className="flex items-center gap-2.5 border-b border-border bg-surface-panel px-3 py-2 text-[11px] font-semibold tracking-wide text-text-subtle uppercase">
            <span className="min-w-0 flex-1">Assessment</span>
            <span className="hidden w-20 shrink-0 text-right sm:block">Questions</span>
            <span className="hidden w-16 shrink-0 text-right md:block">Points</span>
            <span className="hidden w-20 shrink-0 text-right sm:block">Lessons</span>
            <span className="hidden w-24 shrink-0 lg:block">Updated</span>
            <span className="w-27 shrink-0" />
          </div>
        </div>

        {loading && rows.length === 0 ? (
          <RowSkeletons />
        ) : rows.length === 0 ? (
          <PanelEmptyState
            icon={ListChecks}
            title={debouncedSearch ? "No assessments match" : "No assessments yet"}
            hint={
              debouncedSearch
                ? "Try a different search."
                : "Write a set of questions once, then place it into as many lessons as you like."
            }
            action={
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" />
                New assessment
              </Button>
            }
          />
        ) : (
          <ul>
            {rows.map((row) => (
              <li
                key={row.documentId}
                className="group flex min-h-15 items-center gap-2.5 px-3 py-2.5 transition-colors even:bg-surface-panel/50 hover:bg-accent/40"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <ListChecks className="h-4 w-4" />
                </span>

                <button
                  type="button"
                  onClick={() => setEditingId(row.documentId)}
                  className="min-w-0 flex-1 cursor-pointer text-left"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-foreground">
                      {row.title}
                    </span>
                    {/* Stated on the row, not buried in the builder: this is
                        what stops someone placing a paper that cannot be sat. */}
                    {row.incompleteCount > 0 && (
                      <span className="flex shrink-0 items-center gap-1 rounded bg-status-warning-soft px-1.5 py-0.5 text-[9px] font-bold text-status-warning uppercase">
                        <TriangleAlert className="h-2.5 w-2.5" />
                        {row.incompleteCount} incomplete
                      </span>
                    )}
                    {row.questionCount === 0 && (
                      <span className="shrink-0 rounded bg-muted/40 px-1.5 py-0.5 text-[9px] font-bold text-text-subtle uppercase">
                        Empty
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
                    {row.submissionCount > 0
                      ? `${row.submissionCount} submission${row.submissionCount === 1 ? "" : "s"} · `
                      : ""}
                    Updated {formatDate(row.updatedAt)}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-text-subtle sm:hidden">
                    {row.questionCount} question{row.questionCount === 1 ? "" : "s"} ·{" "}
                    {row.totalPoints} point{row.totalPoints === 1 ? "" : "s"} ·{" "}
                    {row.placementCount || "no"} placements
                  </span>
                </button>

                <span className="hidden w-20 shrink-0 text-right text-xs text-text-subtle tabular-nums sm:block">
                  {row.questionCount}
                </span>
                <span className="hidden w-16 shrink-0 text-right text-xs text-text-subtle tabular-nums md:block">
                  {row.totalPoints}
                </span>
                <span
                  className={cn(
                    "hidden w-20 shrink-0 text-right text-xs tabular-nums sm:block",
                    row.placementCount > 0 ? "font-medium text-primary" : "text-text-subtle",
                  )}
                >
                  {row.placementCount || "—"}
                </span>
                <span className="hidden w-24 shrink-0 text-xs text-text-subtle lg:block">
                  {formatDate(row.updatedAt)}
                </span>

                <div className="flex w-27 shrink-0 justify-end gap-0.5">
                  <IconButton label="Edit questions" onClick={() => setEditingId(row.documentId)}>
                    <SquarePen className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton label="Rename" onClick={() => setRenaming(row)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton
                    label={row.placementCount > 0 ? "Where it's used" : "Not placed anywhere"}
                    disabled={row.placementCount === 0}
                    onClick={() => setPlacementsFor(row)}
                  >
                    <Layers className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton label="Delete" danger onClick={() => setDeleting(row)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </PanelShell>

      <CreateDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(id) => {
          setCreating(false);
          // Straight into the builder: an empty assessment is not a finished
          // act, and sending someone back to a list to find what they just
          // made is a step nobody wants.
          setEditingId(id);
        }}
      />

      <RenameDialog
        assessment={renaming}
        onClose={() => setRenaming(null)}
        onRenamed={() => {
          reload();
          toast.add("success", "Assessment renamed.");
        }}
      />

      <PlacementsDialog assessment={placementsFor} onClose={() => setPlacementsFor(null)} />

      <DeleteDialog
        assessment={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={(placements) => {
          reload();
          toast.add(
            "success",
            placements > 0
              ? `Assessment deleted, and removed from ${placements} ${placements === 1 ? "lesson" : "lessons"}.`
              : "Assessment deleted.",
          );
        }}
      />
    </>
  );
}

function IconButton({
  label,
  danger,
  disabled,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-text-subtle transition-colors",
        danger
          ? "hover:bg-status-danger-soft hover:text-status-danger"
          : "hover:bg-muted hover:text-foreground",
        "disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-text-subtle",
      )}
    >
      {children}
    </button>
  );
}

function CreateDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (id: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <CreateForm onOpenChange={onOpenChange} onCreated={onCreated} />}
    </Dialog>
  );
}

function CreateForm({
  onOpenChange,
  onCreated,
}: {
  onOpenChange: (open: boolean) => void;
  onCreated: (id: string) => void;
}) {
  const toast = useToast();
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    setBusy(true);
    try {
      const created = await apiPost<{ data: { documentId: string } }>("/api/assessments", {
        title,
        description,
      });
      onCreated(created.data.documentId);
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not create the assessment.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>New assessment</DialogTitle>
      </DialogHeader>
      <DialogBody className="space-y-4">
        <Field label="Title">
          <Input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Week 3 quiz"
          />
        </Field>
        <Field label="Description" hint="Optional. Shown to staff, not to students.">
          <Textarea
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={busy}>
          Cancel
        </Button>
        <Button size="sm" disabled={!title.trim() || busy} onClick={() => void submit()}>
          {busy ? "Creating…" : "Create and add questions"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function RenameDialog({
  assessment,
  onClose,
  onRenamed,
}: {
  assessment: AssessmentRow | null;
  onClose: () => void;
  onRenamed: () => void;
}) {
  return (
    <Dialog open={Boolean(assessment)} onOpenChange={(open) => !open && onClose()}>
      {assessment && (
        <RenameForm key={assessment.documentId} assessment={assessment} onClose={onClose} onRenamed={onRenamed} />
      )}
    </Dialog>
  );
}

function RenameForm({
  assessment,
  onClose,
  onRenamed,
}: {
  assessment: AssessmentRow;
  onClose: () => void;
  onRenamed: () => void;
}) {
  const toast = useToast();
  const [title, setTitle] = React.useState(assessment.title);
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    setBusy(true);
    try {
      await apiPatch(`/api/assessments/${assessment.documentId}`, { title });
      onRenamed();
      onClose();
    } catch (error) {
      toast.add("error", error instanceof ApiClientError ? error.message : "Could not rename it.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Rename assessment</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <Field label="Title">
          <Input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button size="sm" disabled={!title.trim() || busy} onClick={() => void submit()}>
          {busy ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function PlacementsDialog({
  assessment,
  onClose,
}: {
  assessment: AssessmentRow | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(assessment)} onOpenChange={(open) => !open && onClose()}>
      {assessment && <PlacementsList key={assessment.documentId} assessment={assessment} onClose={onClose} />}
    </Dialog>
  );
}

function PlacementsList({
  assessment,
  onClose,
}: {
  assessment: AssessmentRow;
  onClose: () => void;
}) {
  const { data, loading } = useAsyncData(`assessment-placements:${assessment.documentId}`, () =>
    apiGet<{ data: AssessmentPlacement[]; meta: { total: number; courseCount: number } }>(
      `/api/assessments/${assessment.documentId}/placements`,
    ),
  );

  const placements = data?.data ?? [];

  return (
    <DialogContent className="max-h-[80vh] max-w-2xl">
      <DialogHeader>
        <DialogTitle>Where “{assessment.title}” is used</DialogTitle>
      </DialogHeader>
      <DialogBody className="space-y-3">
        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-lg bg-skeleton" />
            ))}
          </div>
        ) : placements.length === 0 ? (
          <p className="py-8 text-center text-sm text-text-subtle">
            Nothing places this assessment yet.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {placements.map((placement) => (
              <li key={placement.itemId} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {placement.itemTitle || assessment.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-text-subtle">
                    {placement.courseName}
                    {placement.courseLabel ? ` · ${placement.courseLabel}` : ""} ›{" "}
                    {placement.lessonName}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-text-subtle capitalize">
                  {placement.mode}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DialogBody>
      <DialogFooter className="justify-end">
        <Button variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function DeleteDialog({
  assessment,
  onClose,
  onDeleted,
}: {
  assessment: AssessmentRow | null;
  onClose: () => void;
  onDeleted: (placements: number) => void;
}) {
  return (
    <Dialog open={Boolean(assessment)} onOpenChange={(open) => !open && onClose()}>
      {assessment && (
        <DeleteConfirm key={assessment.documentId} assessment={assessment} onClose={onClose} onDeleted={onDeleted} />
      )}
    </Dialog>
  );
}

function DeleteConfirm({
  assessment,
  onClose,
  onDeleted,
}: {
  assessment: AssessmentRow;
  onClose: () => void;
  onDeleted: (placements: number) => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = React.useState(false);

  /*
   * Counted live every time. A cached number would understate a cascade nobody
   * can undo — and a failed count must not block the delete, it just means the
   * confirmation has to say it could not work out the damage.
   */
  const { data, error, loading } = useAsyncData(`assessment-impact:${assessment.documentId}`, () =>
    apiGet<{
      data: { placements: number; courses: number; students: number; submitted: number };
    }>(`/api/assessments/${assessment.documentId}/deletion-impact`),
  );

  const impact = data?.data ?? null;

  async function confirm() {
    setBusy(true);
    try {
      const result = await apiDelete<{ placementsRemoved: number }>(
        `/api/assessments/${assessment.documentId}`,
      );
      onDeleted(result.placementsRemoved);
      onClose();
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not delete it.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Delete “{assessment.title}”?</DialogTitle>
      </DialogHeader>
      <DialogBody className="space-y-3">
        {loading ? (
          <div className="h-20 animate-pulse rounded-lg bg-skeleton" />
        ) : error || !impact ? (
          <p className="text-sm text-status-warning-foreground">
            The impact of this delete could not be worked out. It will still remove the assessment
            and everything attached to it.
          </p>
        ) : (
          <>
            <p className="text-sm text-foreground">This cannot be undone. It will delete:</p>
            <ul className="space-y-1 rounded-lg border border-border bg-surface-panel px-3 py-2.5 text-sm text-text-subtle">
              <li>
                Every question in this assessment
              </li>
              <li>
                <span className="font-medium text-foreground">{impact.placements}</span> placement
                {impact.placements === 1 ? "" : "s"} across{" "}
                <span className="font-medium text-foreground">{impact.courses}</span> course
                {impact.courses === 1 ? "" : "s"}
              </li>
              <li>
                <span className="font-medium text-foreground">{impact.submitted}</span> submitted
                attempt{impact.submitted === 1 ? "" : "s"} from{" "}
                <span className="font-medium text-foreground">{impact.students}</span> student
                {impact.students === 1 ? "" : "s"}, marks included
              </li>
            </ul>
          </>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button variant="destructive" size="sm" disabled={busy} onClick={() => void confirm()}>
          {busy ? "Deleting…" : "Delete permanently"}
        </Button>
      </DialogFooter>
    </DialogContent>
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

"use client";

import { BookOpen, Plus, Search, Settings2, UserCheck, UserMinus, Users } from "lucide-react";
import * as React from "react";

import {
  BandHeading,
  OverviewStats,
  PanelEmptyState,
  PanelErrorState,
  PanelShell,
} from "@/components/dashboard/panel-shell";
import {
  AssignInstructorDialog,
  type AssignTarget,
} from "@/components/staff/assign-instructor-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiDelete, apiGet, queryString } from "@/lib/api-client";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import { CAPABILITY_CATALOG, type CapabilityKey } from "@/lib/permissions";

interface Assignment {
  grantId: string;
  courseDocumentId: string;
  courseName: string;
  courseSlug: string | null;
  permissions: CapabilityKey[];
}

interface InstructorRow {
  id: string;
  name: string | null;
  email: string;
  createdAt: string;
  assignments: Assignment[];
}

interface ListResponse {
  data: InstructorRow[];
  meta: { total: number; unassigned: number; assignments: number };
}

const CAPABILITY_LABEL = new Map(
  CAPABILITY_CATALOG.map((capability) => [capability.key, capability.label]),
);

interface Revoking {
  instructor: InstructorRow;
  assignment: Assignment;
}

/**
 * Instructors — Admin only.
 *
 * The counterpart to Users & roles: that panel decides who *is* an instructor,
 * this one decides which courses they run and what they may do there. Until
 * both exist the Instructor role can be granted and then does nothing, because
 * a grant is what `getCoursePermissions` actually reads.
 *
 * Listed by PERSON rather than by course, because the question this panel is
 * opened with is "what does this instructor have?" — and because an instructor
 * with no courses at all is the row worth surfacing, which a course-first list
 * structurally cannot show.
 */
export function InstructorsPanel() {
  const toast = useToast();

  const [search, setSearch] = React.useState("");
  const debouncedSearch = useDebounced(search);
  const [reloadKey, setReloadKey] = React.useState(0);
  const [assigning, setAssigning] = React.useState<AssignTarget | null>(null);
  const [revoking, setRevoking] = React.useState<Revoking | null>(null);
  const [busy, setBusy] = React.useState(false);

  const { data, error, loading, staleData } = useAsyncData(
    `instructors:${reloadKey}:${debouncedSearch}`,
    () => apiGet<ListResponse>(`/api/instructors${queryString({ search: debouncedSearch })}`),
    "Could not load instructors.",
  );

  const shown = data ?? staleData;
  const instructors = shown?.data ?? [];
  const meta = shown?.meta;

  const reload = React.useCallback(() => setReloadKey((key) => key + 1), []);

  async function revoke() {
    if (!revoking) return;
    setBusy(true);
    try {
      await apiDelete(
        `/api/courses/${revoking.assignment.courseDocumentId}/staff/${revoking.assignment.grantId}`,
      );
      toast.add(
        "success",
        `${revoking.instructor.name ?? revoking.instructor.email} no longer staffs ${revoking.assignment.courseName}.`,
      );
      setRevoking(null);
      reload();
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not revoke that assignment.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (error) return <PanelErrorState message={error} onRetry={reload} />;

  return (
    <PanelShell scrollLocked={loading && instructors.length === 0}>
      <div className="bg-card">
        <BandHeading title="Instructors" icon={UserCheck} count={meta?.total ?? 0} />
        {/*
         * "Unassigned" leads the band on purpose: an instructor with no course
         * signs in to an empty dashboard and has no way to say so. It is the
         * one figure here that names something to fix.
         */}
        <OverviewStats
          columns={3}
          stats={[
            {
              label: "Instructors",
              value: meta?.total ?? 0,
              detail: "hold the role",
              icon: Users,
              accent: "sky",
            },
            {
              label: "Unassigned",
              value: meta?.unassigned ?? 0,
              detail: "no course yet",
              icon: UserMinus,
              accent: (meta?.unassigned ?? 0) > 0 ? "amber" : "neutral",
            },
            {
              label: "Assignments",
              value: meta?.assignments ?? 0,
              detail: "instructor–course grants",
              icon: BookOpen,
              accent: "violet",
            },
          ]}
        />
      </div>

      <div className="sticky top-0 z-20 bg-surface-panel">
        <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name or email"
              className="h-9 pl-8"
            />
          </div>
        </div>
      </div>

      {loading && instructors.length === 0 ? (
        <RowSkeletons />
      ) : instructors.length === 0 ? (
        <PanelEmptyState
          icon={UserCheck}
          title={debouncedSearch ? "No instructors match that search" : "No instructors yet"}
          hint={
            debouncedSearch
              ? "Try a different name or email."
              : "Give someone the Instructor role on Users & roles, then assign them a course here."
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {instructors.map((instructor) => (
            <li key={instructor.id} className="px-3 py-3">
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  {(instructor.name ?? instructor.email).slice(0, 2).toUpperCase()}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {instructor.name ?? "Unnamed"}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-text-subtle">
                    {instructor.email}
                  </p>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setAssigning({
                      userId: instructor.id,
                      name: instructor.name ?? instructor.email,
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Assign a course
                </Button>
              </div>

              {instructor.assignments.length === 0 ? (
                <p className="mt-2 ml-11.5 text-[11px] text-status-warning-foreground">
                  Not assigned to any course — they will see an empty dashboard.
                </p>
              ) : (
                <ul className="mt-2 ml-11.5 space-y-1.5">
                  {instructor.assignments.map((assignment) => (
                    <li
                      key={assignment.grantId}
                      className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface-panel/50 px-2.5 py-2"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium text-foreground">
                          {assignment.courseName}
                        </span>
                        <span className="mt-1 flex flex-wrap gap-1">
                          {assignment.permissions.length === 0 ? (
                            <span className="text-[11px] text-text-subtle">
                              Read-only — sees the curriculum, changes nothing
                            </span>
                          ) : (
                            assignment.permissions.map((key) => (
                              <Badge key={key} variant="secondary" className="text-[10px]">
                                {CAPABILITY_LABEL.get(key) ?? key}
                              </Badge>
                            ))
                          )}
                        </span>
                      </span>

                      <span className="flex shrink-0 items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Change what they may do here"
                          onClick={() =>
                            setAssigning({
                              userId: instructor.id,
                              name: instructor.name ?? instructor.email,
                              grantId: assignment.grantId,
                              courseDocumentId: assignment.courseDocumentId,
                              courseName: assignment.courseName,
                              permissions: assignment.permissions,
                            })
                          }
                        >
                          <Settings2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Revoke this assignment"
                          onClick={() => setRevoking({ instructor, assignment })}
                        >
                          <UserMinus className="h-3.5 w-3.5 text-status-danger-foreground" />
                        </Button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      <AssignInstructorDialog
        key={assigning ? `${assigning.userId}:${assigning.grantId ?? "new"}` : "idle"}
        target={assigning}
        onOpenChange={(open) => {
          if (!open) setAssigning(null);
        }}
        onSaved={reload}
      />

      <ConfirmDialog
        open={Boolean(revoking)}
        onOpenChange={(open) => {
          if (!open) setRevoking(null);
        }}
        title="Revoke this assignment?"
        confirmLabel="Revoke"
        busy={busy}
        onConfirm={() => void revoke()}
        description={
          revoking ? (
            <>
              <strong className="text-foreground">
                {revoking.instructor.name ?? revoking.instructor.email}
              </strong>{" "}
              will lose access to{" "}
              <strong className="text-foreground">{revoking.assignment.courseName}</strong> — its
              curriculum, its roster and anything waiting to be marked.
              <br />
              <br />
              Nothing they authored is deleted. Lessons, items and marks all survive; only the
              grant goes.
            </>
          ) : null
        }
      />
    </PanelShell>
  );
}

function RowSkeletons() {
  return (
    <ul className="divide-y divide-border">
      {Array.from({ length: 6 }, (_, index) => (
        <li key={index} className="flex items-start gap-2.5 px-3 py-3">
          <span className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-skeleton-strong" />
          <span className="min-w-0 flex-1">
            <span className="block h-3 w-40 animate-pulse rounded bg-skeleton" />
            <span className="mt-2 block h-2.5 w-56 animate-pulse rounded bg-skeleton" />
            <span className="mt-3 block h-8 w-full animate-pulse rounded bg-skeleton" />
          </span>
        </li>
      ))}
    </ul>
  );
}

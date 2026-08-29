"use client";

import { Search } from "lucide-react";
import * as React from "react";

import { CapabilityPicker } from "@/components/staff/capability-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiGet, apiPatch, apiPost, queryString } from "@/lib/api-client";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import { DEFAULT_STAFF_CAPABILITIES, type CapabilityKey } from "@/lib/permissions";
import type { CourseCardData } from "@/lib/types";
import { cn } from "@/lib/utils";

interface CoursesResponse {
  data: CourseCardData[];
  meta: { total: number };
}

export interface AssignTarget {
  userId: string;
  name: string;
  /** Present when editing an existing grant; absent when creating one. */
  grantId?: string;
  courseDocumentId?: string;
  courseName?: string;
  permissions?: CapabilityKey[];
}

/**
 * Assigns an instructor to a course, or edits what an existing assignment
 * grants.
 *
 * One dialog for both because they differ in exactly one thing: whether the
 * course is still being chosen. Editing locks the course — moving a grant from
 * one course to another is a revoke and an assign, and doing it silently under
 * an "edit" label would drop the old course's staff without saying so.
 */
export function AssignInstructorDialog({
  target,
  onOpenChange,
  onSaved,
}: {
  target: AssignTarget | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const editing = Boolean(target?.grantId);

  /*
   * Seeded once, on mount. The caller keys this dialog on its target, so
   * opening it for a different instructor mounts a fresh one and these
   * initialisers run again with the new values — no effect syncing props into
   * state, and no window on the first render where the picker reads defaults
   * that belong to the previous target.
   */
  const [courseId, setCourseId] = React.useState<string | null>(
    target?.courseDocumentId ?? null,
  );
  const [permissions, setPermissions] = React.useState<CapabilityKey[]>(
    target?.permissions ?? DEFAULT_STAFF_CAPABILITIES,
  );
  const [search, setSearch] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const debouncedSearch = useDebounced(search);

  // Only fetched when a course still has to be chosen — the edit path already
  // knows its course and would be listing the catalogue for nothing.
  const { data: courses, loading } = useAsyncData(
    target && !editing ? `assign-courses:${debouncedSearch}` : null,
    () =>
      apiGet<CoursesResponse>(
        `/api/courses${queryString({ search: debouncedSearch, pageSize: 50, sortBy: "name", sortOrder: "asc" })}`,
      ),
    "Could not load courses.",
  );

  async function save() {
    if (!target) return;
    if (!editing && !courseId) {
      toast.add("error", "Choose a course first.");
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await apiPatch(`/api/courses/${target.courseDocumentId}/staff/${target.grantId}`, {
          permissions,
        });
        toast.add("success", `Updated ${target.name} on ${target.courseName}.`);
      } else {
        await apiPost(`/api/courses/${courseId}/staff`, { userId: target.userId, permissions });
        toast.add("success", `${target.name} now staffs this course.`);
      }
      onSaved();
      onOpenChange(false);
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not save that assignment.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editing ? `${target?.name} on ${target?.courseName}` : `Assign ${target?.name ?? ""}`}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? "What this instructor may do on this course."
              : "Pick a course, then choose what they may do on it."}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {!editing && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search courses and batches"
                  className="h-9 pl-8"
                />
              </div>

              <div className="max-h-52 overflow-y-auto rounded-md border border-border">
                {loading && !courses ? (
                  <p className="px-3 py-6 text-center text-xs text-text-subtle">Loading…</p>
                ) : (courses?.data.length ?? 0) === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-text-subtle">
                    No courses match that search.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {courses?.data.map((course) => (
                      <li key={course.documentId}>
                        <button
                          type="button"
                          onClick={() => setCourseId(course.documentId)}
                          className={cn(
                            "flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-accent/40",
                            courseId === course.documentId && "bg-primary/10",
                          )}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-foreground">
                              {course.name}
                              {course.label && (
                                <span className="ml-1.5 text-xs font-normal text-text-subtle">
                                  {course.label}
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-text-subtle">
                              {course.type === "batch" ? "Batch" : "Course"} ·{" "}
                              {course.privacy === "private" ? "Private" : "Public"}
                              {course.archivedAt ? " · Archived" : ""}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <CapabilityPicker value={permissions} onChange={setPermissions} disabled={saving} />
        </DialogBody>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving || (!editing && !courseId)}>
            {saving ? "Saving…" : editing ? "Save capabilities" : "Assign"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { BookOpen, GraduationCap, Search } from "lucide-react";
import * as React from "react";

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
import { ApiClientError, apiGet, apiPost, queryString } from "@/lib/api-client";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import type { CourseCardData } from "@/lib/types";
import { cn } from "@/lib/utils";

interface StudentRow {
  userId: string;
  name: string | null;
  email: string;
}

/**
 * Puts a learner on a course by hand.
 *
 * The counterpart to self-enrolment, and the reason `source` is its own column
 * rather than something derived: a manual placement and a learner joining are
 * different events, and only the roster's own field can tell them apart later.
 *
 * The seat count and the enrolment window are deliberately NOT enforced on this
 * path (Strapi skips them for staff) — placing a late joiner into a closed
 * course is exactly what this is for.
 *
 * `courseId` fixes the course when the dialog is opened from a roster; leaving
 * it null asks for one.
 */
export function EnrolStudentDialog({
  open,
  courseId: fixedCourseId = null,
  courseName,
  onOpenChange,
  onEnrolled,
}: {
  open: boolean;
  courseId?: string | null;
  courseName?: string;
  onOpenChange: (open: boolean) => void;
  onEnrolled: () => void;
}) {
  const toast = useToast();

  const [courseId, setCourseId] = React.useState<string | null>(fixedCourseId);
  const [userId, setUserId] = React.useState<string | null>(null);
  const [courseSearch, setCourseSearch] = React.useState("");
  const [studentSearch, setStudentSearch] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const debouncedCourse = useDebounced(courseSearch);
  const debouncedStudent = useDebounced(studentSearch);

  const { data: courses, loading: coursesLoading } = useAsyncData(
    open && !fixedCourseId ? `enrol-courses:${debouncedCourse}` : null,
    () =>
      apiGet<{ data: CourseCardData[] }>(
        `/api/courses${queryString({ search: debouncedCourse, pageSize: 50, sortBy: "name", sortOrder: "asc" })}`,
      ),
    "Could not load courses.",
  );

  const { data: students, loading: studentsLoading } = useAsyncData(
    open ? `enrol-students:${debouncedStudent}` : null,
    () =>
      apiGet<{ data: StudentRow[] }>(
        `/api/students${queryString({ search: debouncedStudent, pageSize: 30 })}`,
      ),
    "Could not load learners.",
  );

  async function submit() {
    if (!courseId || !userId) return;
    setSaving(true);
    try {
      await apiPost(`/api/courses/${courseId}/enrollments`, { userId });
      toast.add("success", "Enrolled.");
      onEnrolled();
      onOpenChange(false);
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not enrol that learner.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a student</DialogTitle>
          <DialogDescription>
            {fixedCourseId
              ? `Place someone on ${courseName ?? "this course"}'s roster.`
              : "Pick a course and the learner to place on it."}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {!fixedCourseId && (
            <Picker
              icon={BookOpen}
              label="Course"
              placeholder="Search courses and batches"
              search={courseSearch}
              onSearch={setCourseSearch}
              loading={coursesLoading}
              empty="No courses match that search."
              items={(courses?.data ?? []).map((course) => ({
                id: course.documentId,
                title: course.name,
                subtitle: `${course.type === "batch" ? "Batch" : "Course"} · ${course.enrolledStudentsCount} enrolled`,
              }))}
              selectedId={courseId}
              onSelect={setCourseId}
            />
          )}

          <Picker
            icon={GraduationCap}
            label="Learner"
            placeholder="Search by name or email"
            search={studentSearch}
            onSearch={setStudentSearch}
            loading={studentsLoading}
            empty="No learners match that search."
            items={(students?.data ?? []).map((student) => ({
              id: student.userId,
              title: student.name ?? "Unnamed",
              subtitle: student.email,
            }))}
            selectedId={userId}
            onSelect={setUserId}
          />
          <p className="text-[11px] text-text-subtle">
            Only people holding the Student role appear here. Staff are not enrolled in the
            courses they run — they already reach every lesson by their own rights.
          </p>
        </DialogBody>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={saving || !courseId || !userId}>
            {saving ? "Enrolling…" : "Enrol"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface PickerItem {
  id: string;
  title: string;
  subtitle: string;
}

/** A searchable single-select list. Both halves of this dialog are one. */
function Picker({
  icon: Icon,
  label,
  placeholder,
  search,
  onSearch,
  loading,
  empty,
  items,
  selectedId,
  onSelect,
}: {
  icon: typeof BookOpen;
  label: string;
  placeholder: string;
  search: string;
  onSearch: (value: string) => void;
  loading: boolean;
  empty: string;
  items: PickerItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
        <Icon className="h-3.5 w-3.5 text-text-subtle" />
        {label}
      </p>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
        <Input
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder={placeholder}
          className="h-9 pl-8"
        />
      </div>
      <div className="max-h-44 overflow-y-auto rounded-md border border-border">
        {loading && items.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-text-subtle">Loading…</p>
        ) : items.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-text-subtle">{empty}</p>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className={cn(
                    "w-full cursor-pointer px-3 py-2 text-left transition-colors hover:bg-accent/40",
                    selectedId === item.id && "bg-primary/10",
                  )}
                >
                  <span className="block truncate text-sm font-medium text-foreground">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
                    {item.subtitle}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

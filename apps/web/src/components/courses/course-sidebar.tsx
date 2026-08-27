"use client";

import {
  BookOpen,
  CalendarClock,
  CircleCheck,
  Clock,
  DoorOpen,
  ListChecks,
  Pencil,
  Users,
} from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiPost } from "@/lib/api-client";
import type { CourseDetail } from "@/lib/queries/course-detail";
import type { CurriculumPermissions, CurriculumStats } from "@/lib/queries/curriculum";
import { cn, formatDate, formatDuration } from "@/lib/utils";

interface CourseSidebarProps {
  course: CourseDetail;
  stats: CurriculumStats;
  permissions: CurriculumPermissions;
  navbarHeight: number;
  /** From the shared clock, so every time-dependent line agrees. */
  now: number;
  /** Null for a signed-out visitor. */
  isSignedIn: boolean;
  courseSlug: string;
  onOpenCurriculum: () => void;
  onEditCourse: () => void;
}

export function CourseSidebar({
  course,
  stats,
  permissions,
  navbarHeight,
  now,
  isSignedIn,
  courseSlug,
  onOpenCurriculum,
  onEditCourse,
}: CourseSidebarProps) {
  const toast = useToast();
  const [enrolling, setEnrolling] = React.useState(false);

  const canManage = permissions.capabilities["course.settings"];
  const isStaff = permissions.isCourseStaff;

  async function enrol() {
    setEnrolling(true);
    try {
      await apiPost(`/api/courses/${course.documentId}/enroll`);
      toast.add("success", `You're enrolled in ${course.name}.`);
      // A full reload rather than a client refetch: enrolling changes what the
      // access ladder returns for every item, and the shaped tree is built on
      // the server.
      window.location.reload();
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not enrol you just now.",
      );
      setEnrolling(false);
    }
  }

  return (
    <div
      className="hidden overflow-hidden rounded-lg border border-border-strong bg-card shadow-2xl md:flex md:flex-col"
      style={{
        maxHeight: `calc(100vh - ${navbarHeight + 100}px)`,
        minHeight: "calc(100vh - 164px)",
      }}
    >
      <div className="scrollbar-hidden flex-1 space-y-6 overflow-y-auto p-5">
        <div className="group relative aspect-video w-full overflow-hidden rounded-md bg-black/40">
          {course.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- arbitrary storage hosts.
            <img
              src={course.coverUrl}
              alt=""
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-linear-to-br from-foreground/5 to-foreground/10">
              <BookOpen className="h-16 w-16 text-foreground/20" />
            </div>
          )}
        </div>

        {isStaff ? (
          <ManagePanel course={course} canManage={canManage} onEdit={onEditCourse} />
        ) : permissions.isEnrolled ? (
          <EnrolledPanel
            hasAccess={permissions.hasValidAccess}
            onOpenCurriculum={onOpenCurriculum}
          />
        ) : (
          <div className="space-y-3 px-1">
            <p className="text-3xl font-bold text-foreground">Free</p>
            {!isSignedIn ? (
              /*
               * A signed-out visitor can never satisfy `canEnroll` — there is
               * no account to enrol. Telling them enrolment is "closed" would
               * be flatly wrong; the thing standing in their way is the sign-in.
               */
              <Button asChild className="w-full rounded-full py-6 text-base font-semibold">
                <a href={`/sign-in?redirectTo=${encodeURIComponent(`/courses/${courseSlug}`)}`}>
                  Log in to enrol
                </a>
              </Button>
            ) : permissions.canEnroll ? (
              <Button
                className="w-full rounded-full py-6 text-base font-semibold"
                disabled={enrolling}
                onClick={() => void enrol()}
              >
                {enrolling ? "Enrolling…" : "Enrol now"}
              </Button>
            ) : (
              <>
                <Button
                  className="w-full cursor-not-allowed rounded-full py-6 text-base font-semibold"
                  variant="secondary"
                  disabled
                >
                  <CalendarClock className="h-4 w-4" />
                  Enrolment closed
                </Button>
                <p className="text-center text-xs font-medium text-muted-foreground">
                  {enrolmentBlockedReason(course, now)}
                </p>
              </>
            )}
          </div>
        )}

        <ScheduleInfo course={course} now={now} />

        <div className="space-y-5 px-1 pt-2">
          <h4 className="text-lg font-semibold text-muted-foreground">This course includes</h4>
          <ul className="space-y-4">
            <IncludeRow icon={BookOpen} label={`${stats.totalLessons} lessons`} />
            <IncludeRow icon={ListChecks} label={`${stats.totalItems} items`} />
            {stats.totalDurationSeconds > 0 && (
              <IncludeRow
                icon={Clock}
                label={`${formatDuration(stats.totalDurationSeconds)} of content`}
              />
            )}
            <IncludeRow
              icon={Users}
              label={`${course.enrolledStudentsCount} ${
                course.enrolledStudentsCount === 1 ? "student" : "students"
              } enrolled`}
            />
          </ul>
        </div>
      </div>
    </div>
  );
}

/**
 * Why enrolment is closed.
 *
 * Each cause gets its own sentence rather than one generic "unavailable" —
 * "the course is full" and "enrolment has not opened yet" call for completely
 * different responses from the reader.
 */
function enrolmentBlockedReason(course: CourseDetail, now: number): string {
  if (course.archivedAt) return "This course is closed to new enrolments.";
  if (course.privacy === "private") return "This course is private.";

  if (course.enrollmentStartDate && now < new Date(course.enrollmentStartDate).getTime()) {
    return `Enrolment opens ${formatDate(course.enrollmentStartDate)}.`;
  }
  if (course.enrollmentEndDate && now > new Date(course.enrollmentEndDate).getTime()) {
    return `Enrolment closed ${formatDate(course.enrollmentEndDate)}.`;
  }
  if (
    course.maximumStudents &&
    course.maximumStudents > 0 &&
    course.enrolledStudentsCount >= course.maximumStudents
  ) {
    return "Every seat is taken.";
  }
  return "You cannot enrol in this course.";
}

function ManagePanel({
  course,
  canManage,
  onEdit,
}: {
  course: CourseDetail;
  canManage: boolean;
  onEdit: () => void;
}) {
  const published = course.privacy === "public";
  return (
    <div className="space-y-3 px-1">
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            "mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full",
            published ? "bg-status-success" : "bg-status-warning",
          )}
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            {published ? "Published" : "Private"}
          </p>
          <p className="mt-0.5 text-xs text-text-subtle">
            {published
              ? "Listed in the catalogue and open to enrolment."
              : "Off the catalogue. Only staff and enrolled learners can reach it."}
          </p>
        </div>
      </div>

      {course.archivedAt && (
        <Badge variant="warning" className="w-full justify-center py-1.5">
          Archived — no new enrolments
        </Badge>
      )}

      {canManage && (
        <Button variant="outline" className="w-full" onClick={onEdit}>
          <Pencil className="h-4 w-4" />
          Edit {course.type === "batch" ? "batch" : "course"}
        </Button>
      )}
    </div>
  );
}

function EnrolledPanel({
  hasAccess,
  onOpenCurriculum,
}: {
  hasAccess: boolean;
  onOpenCurriculum: () => void;
}) {
  return (
    <div className="space-y-4 rounded-xl border border-border-strong bg-accent p-4">
      <div className="flex items-center gap-2">
        <CircleCheck className="h-6 w-6 text-accent-solid" />
        <p className="text-lg font-bold text-foreground">You&rsquo;re enrolled</p>
      </div>
      {hasAccess ? (
        <Button className="w-full rounded-full py-5 font-semibold" onClick={onOpenCurriculum}>
          Go to curriculum
        </Button>
      ) : (
        // Paused: on the roster, but not admitted. Saying so beats a dead button.
        <p className="text-sm text-text-subtle">
          Your enrolment is paused, so the lessons are locked. Ask an administrator to resume it.
        </p>
      )}
    </div>
  );
}

function ScheduleInfo({ course, now }: { course: CourseDetail; now: number }) {
  if (!course.startDate && !course.endDate) return null;

  const notStarted = course.startDate ? now < new Date(course.startDate).getTime() : false;
  const ended = course.endDate ? now > new Date(course.endDate).getTime() : false;

  return (
    <div className="space-y-2.5 px-1">
      <p className="text-[11px] font-semibold tracking-widest text-muted-foreground/80 uppercase">
        Schedule
      </p>

      {course.startDate && (
        <div
          className={cn(
            "flex items-start gap-2.5 rounded-xl border p-3",
            notStarted
              ? "border-status-warning-border bg-status-warning-soft"
              : "border-border bg-card",
          )}
        >
          <CalendarClock className="mt-0.5 h-4.5 w-4.5 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">
              {notStarted ? "Starts" : "Started"} {formatDate(course.startDate)}
            </p>
            {notStarted && (
              <p className="mt-0.5 text-xs text-text-subtle">
                Lessons stay locked until then.
              </p>
            )}
          </div>
        </div>
      )}

      {course.endDate && (
        <div
          className={cn(
            "flex items-start gap-2.5 rounded-xl border p-3",
            ended && !course.accessAfterEnd
              ? "border-status-warning-border bg-status-warning-soft"
              : "border-border bg-card",
          )}
        >
          <DoorOpen className="mt-0.5 h-4.5 w-4.5 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">
              {ended ? "Ended" : "Ends"} {formatDate(course.endDate)}
            </p>
            <p className="mt-0.5 text-xs text-text-subtle">
              {course.accessAfterEnd
                ? "You keep access afterwards."
                : "Content locks once it ends."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function IncludeRow({
  icon: Icon,
  label,
}: {
  icon: typeof BookOpen;
  label: string;
}) {
  return (
    <li className="flex items-center gap-4 text-muted-foreground transition-colors hover:text-foreground">
      <span className="flex h-6 w-6 items-center justify-center">
        <Icon className="h-6 w-6" />
      </span>
      <span className="text-base font-medium tracking-wide">{label}</span>
    </li>
  );
}

import { BookOpen, CalendarClock, Clock, Users } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { CourseCardData } from "@/lib/types";
import { formatDuration } from "@/lib/utils";

/**
 * The public catalogue card.
 *
 * Deliberately different from the dashboard's course row: a card sells the
 * course to someone deciding whether to open it, a row helps staff find one
 * among many. They share no markup on purpose.
 */
export function CourseCard({ course, href }: { course: CourseCardData; href: string }) {
  /*
   * `label` qualifies which run of a course this is ("2026 Morning"). It only
   * means something when the name is already on screen, so it sits under the
   * heading and is dropped when blank rather than rendering an empty line.
   */
  const label = course.label?.trim() || null;
  const seatsLeft =
    course.maximumStudents && course.maximumStudents > 0
      ? course.maximumStudents - course.enrolledStudentsCount
      : null;

  return (
    <Link
      href={href}
      className="group flex h-full flex-col overflow-hidden rounded-[12px] border border-border bg-card p-4 shadow-sm transition-all duration-300 hover:border-border-strong hover:bg-surface-panel hover:shadow-md lg:p-5"
    >
      <div className="relative mb-2.5 aspect-[1.4/1] w-full overflow-hidden rounded-[12px] bg-secondary lg:mb-3">
        {course.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Strapi serves arbitrary hosts; no loader configured.
          <img
            src={course.coverUrl}
            alt={course.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          /*
           * A solid surface with one tinted badge, not a multi-stop gradient —
           * a gradient reads as a smudge at card size and changes character
           * with every palette.
           */
          <div className="flex h-full w-full items-center justify-center rounded-[12px] bg-surface-panel ring-1 ring-border ring-inset">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/12 text-primary">
              <BookOpen className="h-8 w-8" />
            </span>
          </div>
        )}

        {seatsLeft !== null && seatsLeft <= 5 && seatsLeft > 0 && (
          <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-status-warning px-2.5 py-1 text-xs font-semibold text-white shadow-md">
            <CalendarClock className="h-3.5 w-3.5" />
            {seatsLeft} {seatsLeft === 1 ? "seat" : "seats"} left
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col px-0">
        <h3 className="mb-1 line-clamp-2 text-xl leading-[1.3] font-semibold tracking-[0.02em] text-foreground">
          {course.name.trim() || "Untitled course"}
        </h3>

        {label ? (
          <p className="mb-3 text-sm text-muted-foreground">{label}</p>
        ) : (
          <div className="mb-3" />
        )}

        {course.subject.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {course.subject.slice(0, 3).map((subject) => (
              <Badge key={subject} variant="outline" className="border-border">
                {subject}
              </Badge>
            ))}
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-text-subtle">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="h-4 w-4" />
            {course.lessonCount} {course.lessonCount === 1 ? "lesson" : "lessons"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-4 w-4" />
            {course.enrolledStudentsCount}
          </span>
          {course.totalDurationSeconds > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4" />
              {formatDuration(course.totalDurationSeconds)}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function CourseCardSkeleton() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[12px] border border-border bg-card p-4 shadow-sm lg:p-5">
      <div className="mb-2.5 aspect-[1.4/1] w-full animate-pulse rounded-[12px] bg-skeleton-strong lg:mb-3" />
      <div className="h-5 w-3/4 animate-pulse rounded bg-skeleton" />
      <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-skeleton" />
      <div className="mt-4 h-3 w-2/3 animate-pulse rounded bg-skeleton" />
    </div>
  );
}

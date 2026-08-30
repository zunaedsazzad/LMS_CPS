import { BookOpen, GraduationCap, Users } from "lucide-react";
import Link from "next/link";

import type { PublicInstructor } from "@/lib/queries/instructors";

/**
 * One instructor on the directory.
 *
 * The two figures count over **public, non-archived courses only** — the same
 * set the profile lists — so a number here can never disclose the existence, or
 * the enrolment volume, of a private or retired course.
 */
export function InstructorCard({ instructor }: { instructor: PublicInstructor }) {
  return (
    <Link
      href={`/instructors/${instructor.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-border-strong"
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-secondary">
        {instructor.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- arbitrary avatar hosts; no loader configured.
          <img
            src={instructor.image}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          /*
           * A portrait-shaped placeholder rather than a collapsed box: without
           * it a grid of instructors who have not uploaded a photo goes ragged.
           */
          <span className="flex h-full w-full items-center justify-center text-text-subtle/30">
            <GraduationCap className="h-16 w-16" />
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <h2 className="truncate text-lg font-semibold text-foreground">{instructor.name}</h2>

        {instructor.bio && (
          <p className="line-clamp-2 text-sm leading-relaxed text-text-subtle">{instructor.bio}</p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-[11px] text-text-subtle">
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5" />
            {instructor.studentCount} student{instructor.studentCount === 1 ? "" : "s"}
          </span>
          <span className="inline-flex items-center gap-1">
            <BookOpen className="h-3.5 w-3.5" />
            {instructor.courseCount} course{instructor.courseCount === 1 ? "" : "s"}
          </span>
        </div>
      </div>
    </Link>
  );
}

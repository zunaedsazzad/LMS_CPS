"use client";

import { ChevronRight, GraduationCap, Users } from "lucide-react";
import Link from "next/link";

import type { DetailViewer } from "@/components/courses/course-detail-view";
import { Card, CardContent } from "@/components/ui/card";
import type { CourseInstructor } from "@/lib/queries/course-detail";

export function InstructorsTab({
  instructors,
  viewer,
}: {
  instructors: CourseInstructor[];
  viewer: DetailViewer | null;
}) {
  return (
    <Card>
      <CardContent className="space-y-6 pt-6">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Instructors
          </h2>
          <p className="mt-2 text-muted-foreground">
            {instructors.length === 0
              ? "Nobody is assigned to this course yet."
              : `${instructors.length} ${instructors.length === 1 ? "person teaches" : "people teach"} this course.`}
          </p>
        </div>

        {instructors.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-muted/20 px-6 py-14 text-center">
            <Users className="h-8 w-8 text-muted-foreground/40" />
            <p className="text-sm font-medium text-foreground">No instructors assigned</p>
            <p className="max-w-sm text-xs text-muted-foreground">
              {/*
               * Assigning staff is an Admin decision about platform membership,
               * not an act of running the course — so there is deliberately no
               * capability an instructor could hold to do it here.
               */}
              An administrator assigns instructors from the dashboard.
            </p>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {instructors.map((instructor) => (
              <li key={instructor.grantId}>
                {/*
                 * Through to the public profile. The page 404s for anyone who
                 * is not a listed instructor, so a stale grant here cannot
                 * become a working link to a profile that should not exist.
                 */}
                <Link
                  href={`/instructors/${instructor.userId}`}
                  className="group flex items-center gap-3 rounded-xl border border-border bg-secondary/40 p-4 transition-colors hover:border-border-strong hover:bg-secondary/70"
                >
                {instructor.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- arbitrary avatar hosts.
                  <img
                    src={instructor.image}
                    alt=""
                    className="h-12 w-12 shrink-0 rounded-full border-2 border-primary/20 object-cover"
                  />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <GraduationCap className="h-6 w-6" />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-foreground">
                    {instructor.name ?? "Instructor"}
                    {viewer?.id === instructor.userId && (
                      <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                        (you)
                      </span>
                    )}
                  </p>
                  {instructor.email && (
                    <p className="truncate text-sm text-muted-foreground">{instructor.email}</p>
                  )}
                </div>
                <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

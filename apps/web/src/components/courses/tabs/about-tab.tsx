"use client";

import { BookOpen, Check } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import type { CourseDetail } from "@/lib/queries/course-detail";
import type { CurriculumStats } from "@/lib/queries/curriculum";

export function AboutTab({
  course,
  stats,
}: {
  course: CourseDetail;
  stats: CurriculumStats;
}) {
  return (
    <Card>
      <CardContent className="space-y-12 pt-6">
        <div className="overflow-hidden rounded-lg bg-black/5 shadow-2xl">
          {course.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- arbitrary storage hosts.
            <img
              src={course.coverUrl}
              alt={course.name}
              className="aspect-video w-full object-cover"
            />
          ) : (
            <div className="flex aspect-video w-full items-center justify-center bg-linear-to-br from-primary/5 to-primary/10">
              <BookOpen className="h-24 w-24 text-primary/20" />
            </div>
          )}
        </div>

        <section className="space-y-4">
          <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            About this {course.type === "batch" ? "batch" : "course"}
          </h2>
          {course.description?.trim() ? (
            /*
             * `whitespace-pre-wrap`, not `dangerouslySetInnerHTML`. The
             * description is author-supplied text; rendering it as markup would
             * hand every content manager a stored-XSS primitive.
             */
            <p className="text-lg whitespace-pre-wrap text-muted-foreground">
              {course.description}
            </p>
          ) : (
            <p className="text-muted-foreground italic">No description yet.</p>
          )}

          <dl className="grid gap-4 pt-2 sm:grid-cols-3">
            <Stat label="Lessons" value={stats.totalLessons} />
            <Stat label="Items" value={stats.totalItems} />
            <Stat label="Students" value={course.enrolledStudentsCount} />
          </dl>
        </section>

        {course.learningOutcomes.length > 0 && (
          <TickList title="What you'll learn" entries={course.learningOutcomes} />
        )}

        {course.prerequisites.length > 0 && (
          <TickList title="Before you start" entries={course.prerequisites} />
        )}

        {course.topics.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Topics
            </h2>
            <div className="flex flex-wrap gap-2">
              {course.topics.map((topic) => (
                <span
                  key={topic}
                  className="max-w-full rounded-full border border-primary/20 bg-primary/5 px-5 py-2 text-sm font-medium wrap-break-word text-primary transition-colors hover:bg-primary/10"
                >
                  {topic}
                </span>
              ))}
            </div>
          </section>
        )}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-secondary/40 px-4 py-3">
      <dt className="text-[11px] font-semibold tracking-wide text-text-subtle uppercase">
        {label}
      </dt>
      <dd className="mt-1 text-2xl leading-none font-bold text-foreground tabular-nums">
        {value}
      </dd>
    </div>
  );
}

function TickList({ title, entries }: { title: string; entries: string[] }) {
  return (
    <section className="space-y-8">
      <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{title}</h2>
      <ul className="grid gap-6">
        {entries.map((entry) => (
          <li key={entry} className="group flex min-w-0 items-start gap-4">
            <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/5 transition-colors group-hover:bg-primary/10">
              <Check className="h-3.5 w-3.5 text-primary" />
            </span>
            <span className="min-w-0 text-lg wrap-break-word text-muted-foreground transition-colors group-hover:text-foreground">
              {entry}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

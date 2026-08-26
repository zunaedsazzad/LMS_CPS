"use client";

import { MoveRight } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { CourseCard } from "@/components/courses/course-card";
import { Reveal } from "@/components/ui/reveal";
import type { CourseCardData } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * The one band with live data. Two filter rows: course/batch above, subject
 * pills below — narrowing by kind first, then by topic, which is the order a
 * visitor thinks in.
 */
export function FeaturedSection({ courses }: { courses: CourseCardData[] }) {
  const [kind, setKind] = React.useState<"all" | "course" | "batch">("all");
  const [subject, setSubject] = React.useState<string | null>(null);

  /*
   * Kinds are derived from what is actually present, so an academy running no
   * batches never sees a Batches tab that filters to nothing.
   */
  const kinds = React.useMemo(() => {
    const present = new Set(courses.map((course) => course.type));
    return (["course", "batch"] as const).filter((value) => present.has(value));
  }, [courses]);

  const subjects = React.useMemo(() => {
    const seen = new Set<string>();
    for (const course of courses) {
      if (kind !== "all" && course.type !== kind) continue;
      for (const value of course.subject) seen.add(value);
    }
    return [...seen].sort();
  }, [courses, kind]);

  /*
   * A subject that only existed under the previous kind is ignored rather than
   * cleared in an effect — switching to Batches must not silently filter the
   * list down to nothing because a Courses-only subject is still selected.
   * Deriving it means there is no moment where the two disagree.
   */
  const activeSubject = subject !== null && subjects.includes(subject) ? subject : null;

  const visible = React.useMemo(
    () =>
      courses.filter(
        (course) =>
          (kind === "all" || course.type === kind) &&
          (activeSubject === null || course.subject.includes(activeSubject)),
      ),
    [courses, kind, activeSubject],
  );

  if (courses.length === 0) return null;

  const tabs: { id: "all" | "course" | "batch"; label: string }[] = [
    { id: "all", label: "All" },
    ...kinds.map((value) => ({
      id: value,
      label: value === "batch" ? "Batches" : "Courses",
    })),
  ];

  return (
    <section id="featured" className="relative py-16 text-foreground lg:py-24">
      <div className="curstom-container mx-auto px-4 lg:px-8">
        <Reveal className="mb-6 flex flex-col gap-4 lg:mb-10 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[14px] font-normal tracking-wider text-text-subtle uppercase">
              Handpicked
            </p>
            <h2 className="mt-2 text-3xl font-medium tracking-[-3%] text-foreground sm:text-4xl lg:text-[48px] lg:leading-14.5 lg:tracking-[-1.44px]">
              Featured
            </h2>
          </div>
          <Link
            href="/courses"
            className="inline-flex w-fit items-center gap-2.5 rounded-[30px] border border-border-strong bg-card px-6 py-3 text-[16px] font-semibold text-foreground transition-all hover:bg-surface-panel"
          >
            <MoveRight className="h-4 w-4" />
            Explore all
          </Link>
        </Reveal>

        {tabs.length > 2 && (
          <div className="relative">
            <div className="scrollbar-hidden flex items-center gap-6 overflow-x-auto pb-3 lg:gap-8">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setKind(tab.id)}
                  className={cn(
                    "relative cursor-pointer pb-2 text-lg font-medium whitespace-nowrap transition-colors lg:text-[20px]",
                    kind === tab.id
                      ? "text-primary"
                      : "text-text-subtle hover:text-foreground",
                  )}
                >
                  {tab.label}
                  {kind === tab.id && (
                    <span className="absolute bottom-0 left-0 h-0.5 w-full bg-primary" />
                  )}
                </button>
              ))}
            </div>
            <div className="absolute bottom-3 left-0 h-px w-full bg-border" />
          </div>
        )}

        {subjects.length > 1 && (
          <div className="scrollbar-hidden mt-6 flex items-center gap-2 overflow-x-auto pb-1">
            <SubjectPill active={activeSubject === null} onClick={() => setSubject(null)}>
              All subjects
            </SubjectPill>
            {subjects.map((value) => (
              <SubjectPill
                key={value}
                active={activeSubject === value}
                onClick={() => setSubject(value)}
              >
                {value}
              </SubjectPill>
            ))}
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-y-6 2xl:grid-cols-4">
          {visible.map((course, index) => (
            <Reveal key={course.documentId} delay={Math.min(index, 5) * 80}>
              <CourseCard course={course} href={`/courses/${course.slug}`} />
            </Reveal>
          ))}

          {visible.length === 0 && (
            <div className="col-span-full flex min-h-100 flex-col items-center justify-center rounded-2xl bg-surface-panel p-12">
              <p className="text-xl text-text-subtle">Nothing matches that filter yet.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function SubjectPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "cursor-pointer rounded-full border border-border px-4 py-2 text-sm font-medium whitespace-nowrap transition-all lg:px-5 lg:text-[14px]",
        active
          ? "bg-primary text-primary-foreground"
          : "bg-transparent text-text-subtle hover:border-border-strong hover:bg-surface-panel",
      )}
    >
      {children}
    </button>
  );
}

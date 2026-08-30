import { BookOpen, Check, GraduationCap, Trophy, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Reveal } from "@/components/ui/reveal";
import { getPublicStats } from "@/lib/queries/courses";
import { listPublicInstructors } from "@/lib/queries/instructors";
import { SITE } from "@/lib/site";
import { formatCount } from "@/lib/utils";

export const metadata: Metadata = {
  title: "About",
  description: `What ${SITE.name} teaches, who teaches it, and how the platform is put together.`,
};

/** Reads live counts, so never prerendered. */
export const dynamic = "force-dynamic";

const PRINCIPLES = [
  {
    title: "Understanding over coverage",
    body: "A syllabus that lists forty topics and explains none of them is a table of contents. Every idea here is taught twice — once as something you could argue at a whiteboard, and once as code you have written and tested — because neither half on its own is understanding.",
  },
  {
    title: "Constraints before algorithms",
    body: "The single most transferable skill we teach is reading the limits first. It converts “how do I solve this” into “which of the approaches that fit do I need”, and that is a much easier question — in a contest and in production alike.",
  },
  {
    title: "Taught by people who still compete",
    body: "Our instructors set contest problems, judge olympiads and ship production systems. The examples are the ones they actually hit, which is why the courses spend as long on what loses points as on what wins them.",
  },
  {
    title: "Progress you can see",
    body: "Every lesson item records completion, every assessment records an attempt, and both the learner and the instructor see the same picture. Nobody should discover in week nine that they lost the thread in week three.",
  },
];

export default async function AboutPage() {
  // Independent reads — one round trip, not two in series.
  const [stats, instructors] = await Promise.all([getPublicStats(), listPublicInstructors()]);

  const tiles = [
    { icon: BookOpen, value: formatCount(stats.courseCount), label: "Courses and batches" },
    { icon: Users, value: formatCount(stats.studentCount), label: "Enrolled learners" },
    { icon: GraduationCap, value: formatCount(instructors.length), label: "Instructors teaching" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <section className="relative overflow-hidden bg-secondary py-14 lg:py-20">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <Reveal className="flex max-w-3xl flex-col items-start gap-4">
            <p className="text-xs font-normal tracking-wider text-text-subtle uppercase lg:text-[14px]">
              About {SITE.name}
            </p>
            <h1 className="text-4xl leading-[1.1] font-medium tracking-[-3%] text-foreground sm:text-5xl lg:text-[56px] lg:tracking-[-1.92px]">
              Computer science, taught{" "}
              <span className="text-primary underline decoration-solid underline-offset-10">
                properly
              </span>
            </h1>
            <p className="text-base leading-relaxed text-text-subtle lg:text-lg">
              {SITE.name} is a teaching academy for programming, algorithms and systems — from
              a first program in C to a five-hour contest at an ICPC regional. We run
              self-paced courses and fixed-cohort batches, and we teach the parts most
              curricula skip.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="py-10 lg:py-14">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 lg:gap-6">
            {tiles.map((tile, index) => (
              <Reveal key={tile.label} delay={index * 90}>
                <div className="flex h-full flex-col gap-3 rounded-[14px] border border-border bg-card p-6 shadow-sm lg:p-7">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <tile.icon className="h-5 w-5" />
                  </span>
                  <span className="text-3xl font-medium tracking-[-1px] text-foreground lg:text-[40px]">
                    {tile.value}
                  </span>
                  <span className="text-sm text-text-subtle">{tile.label}</span>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="py-10 lg:py-14">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <Reveal className="mb-8 flex max-w-2xl flex-col gap-3 lg:mb-12">
            <p className="text-[14px] font-normal tracking-wider text-text-subtle uppercase">
              How we teach
            </p>
            <h2 className="text-3xl leading-tight font-medium tracking-[-1.2px] text-foreground lg:text-[42px]">
              Four things we are opinionated about
            </h2>
          </Reveal>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:gap-6">
            {PRINCIPLES.map((principle, index) => (
              <Reveal key={principle.title} delay={index * 80}>
                <div className="flex h-full flex-col gap-3 rounded-[14px] border border-border bg-card p-6 shadow-sm lg:p-7">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/30 text-primary">
                    <Check className="h-4 w-4" />
                  </span>
                  <h3 className="text-lg font-semibold text-foreground">{principle.title}</h3>
                  <p className="text-[15px] leading-relaxed text-text-subtle">{principle.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="py-10 lg:py-14">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <Reveal className="flex flex-col items-start gap-6 rounded-[20px] border border-border bg-surface-panel/60 p-8 lg:flex-row lg:items-center lg:justify-between lg:p-12">
            <div className="flex max-w-2xl flex-col gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Trophy className="h-5 w-5" />
              </span>
              <h2 className="text-2xl leading-tight font-medium tracking-[-0.8px] text-foreground lg:text-[32px]">
                Contest training, not contest trivia
              </h2>
              <p className="text-[16px] leading-relaxed text-text-subtle">
                Our ICPC batches train the things that actually separate teams at a regional:
                how the first forty minutes are spent, when to hand over the machine, what
                belongs on a printed reference, and how to upsolve so the technique is still
                there a month later.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link
                href="/courses"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Browse courses
              </Link>
              <Link
                href="/instructors"
                className="inline-flex items-center gap-2 rounded-full border border-border-strong bg-card px-6 py-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface-panel"
              >
                Meet the instructors
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}

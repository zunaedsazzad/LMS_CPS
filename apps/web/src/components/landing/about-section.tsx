import { Check, GraduationCap, Mail, MoveRight, Phone } from "lucide-react";
import Link from "next/link";

import { Reveal } from "@/components/ui/reveal";
import { SITE } from "@/lib/site";
import { formatCount } from "@/lib/utils";

const POINTS = [
  "Structured tracks from first program to contest-level algorithms",
  "Quizzes and assignments graded where the learning happens",
  "Progress you can see, per student and per course",
];

/**
 * The image collage: a narrow column (portrait + stat tile) beside a taller
 * one, with a dashed ghost offset behind the tall frame. Aspect ratios are
 * fixed so the two columns stay in proportion at every width.
 */
export function AboutSection({ studentCount }: { studentCount: number }) {
  return (
    <section id="about" className="relative py-16 text-foreground lg:py-24">
      <div className="curstom-container mx-auto px-4 lg:px-8">
        <div className="grid items-center gap-16 lg:grid-cols-2 lg:gap-20 xl:gap-32">
          <Reveal
            animation="fade-right"
            className="relative flex w-full max-w-[520px] items-center gap-[5%] lg:max-w-none"
          >
            <div className="flex w-[42%] shrink-0 flex-col gap-4 sm:gap-6">
              <div className="flex aspect-273/296 w-full items-center justify-center overflow-hidden rounded-xl bg-linear-to-br from-primary/15 to-primary/5">
                <GraduationCap className="h-16 w-16 text-primary/40" />
              </div>
              <div className="flex aspect-285/225 w-full flex-col items-start justify-center rounded-[14px] bg-primary/60 p-4 text-primary-foreground sm:p-6">
                <span className="text-2xl font-medium tracking-[-1.44px] sm:text-4xl lg:text-[48px]">
                  {formatCount(studentCount)}
                </span>
                <span className="mt-2 text-sm leading-tight font-medium tracking-[-0.72px] sm:mt-4 sm:text-lg lg:text-[24px]">
                  Active students
                  <br />
                  enrolled
                </span>
              </div>
            </div>

            <div className="w-[53%] shrink-0">
              <div className="relative aspect-391/551 w-full rounded-[10px]">
                <div
                  aria-hidden="true"
                  className="absolute -top-3 -left-3 -z-10 hidden h-full w-full rounded-[10px] border border-dashed border-foreground/40 lg:block"
                />
                <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-[10px] bg-linear-to-br from-primary/10 to-primary/20">
                  <GraduationCap className="h-20 w-20 text-primary/40" />
                </div>
              </div>
            </div>
          </Reveal>

          <Reveal animation="fade-left" delay={100} className="flex flex-col gap-6">
            <p className="text-[14px] font-normal tracking-wider text-text-subtle uppercase">
              About {SITE.name}
            </p>
            <h2 className="text-4xl leading-[1.2] font-medium tracking-[-1.44px] text-foreground lg:text-[48px]">
              Everything a course needs, in one place
            </h2>
            <p className="text-[16px] leading-[26px] text-text-subtle lg:max-w-[520px]">
              Programming, algorithms and systems, taught by people who compete and ship.
              Build a curriculum from a library you upload once and reuse everywhere, set
              problems where the lesson sits, and watch each learner move through it — and
              step in before they fall behind.
            </p>

            <div className="flex flex-col gap-4">
              {POINTS.map((point) => (
                <div key={point} className="flex items-center gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/30 text-primary">
                    <Check className="h-4 w-4" />
                  </span>
                  <span className="text-[16px] font-medium text-foreground">{point}</span>
                </div>
              ))}
            </div>

            <div className="mt-2 flex flex-col gap-3">
              <div className="flex items-start gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/30 text-primary">
                  <Mail className="h-4 w-4" />
                </span>
                <a
                  href={`mailto:${SITE.email}`}
                  className="text-[16px] font-medium text-foreground transition-colors hover:text-primary"
                >
                  {SITE.email}
                </a>
              </div>
              <div className="flex items-start gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/30 text-primary">
                  <Phone className="h-4 w-4" />
                </span>
                <span className="text-[16px] font-medium text-foreground">{SITE.telephone}</span>
              </div>
            </div>

            <Link
              href="/about"
              className="inline-flex w-fit items-center gap-2.5 rounded-[30px] border border-foreground/20 px-6 py-3 text-[16px] font-semibold text-foreground transition-all hover:bg-foreground hover:text-secondary"
            >
              <MoveRight className="h-4 w-4" />
              About us
            </Link>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

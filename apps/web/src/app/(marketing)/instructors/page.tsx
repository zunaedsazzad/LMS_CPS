import { Users } from "lucide-react";
import type { Metadata } from "next";

import { InstructorCard } from "@/components/instructors/instructor-card";
import { Reveal } from "@/components/ui/reveal";
import { listPublicInstructors } from "@/lib/queries/instructors";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Instructors",
  description: `The people teaching on ${SITE.name}.`,
};

/** Reads the live directory, so never prerendered. */
export const dynamic = "force-dynamic";

export default async function InstructorsPage() {
  const instructors = await listPublicInstructors();

  return (
    <div className="min-h-screen bg-background">
      <section className="relative overflow-hidden bg-secondary py-14 lg:py-20">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <Reveal className="flex flex-col items-start gap-3">
            <p className="text-xs font-normal tracking-wider text-text-subtle uppercase lg:text-[14px]">
              Instructors
            </p>
            <h1 className="text-4xl leading-[1.1] font-medium tracking-[-3%] text-foreground sm:text-5xl lg:text-[56px] lg:tracking-[-1.92px]">
              The people{" "}
              <span className="text-primary underline decoration-solid underline-offset-10">
                who teach here
              </span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-text-subtle lg:text-lg">
              Every instructor running a course open to you. Open anyone to see what they
              teach and what they have done.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="py-10 lg:py-14">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          {instructors.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-surface-panel/60 px-8 py-20 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Users className="h-7 w-7" />
              </span>
              <h2 className="text-lg font-semibold text-foreground">No instructors yet</h2>
              {/*
               * An instructor appears here once they are assigned to a public
               * course — which is also what makes their counts non-zero. Saying
               * so is more useful than "nobody has signed up".
               */}
              <p className="max-w-sm text-sm text-text-subtle">
                Instructors appear here once they are running a course that is open to
                enrolment.
              </p>
            </div>
          ) : (
            <>
              <p className="mb-6 text-sm text-text-subtle">
                {instructors.length} instructor{instructors.length === 1 ? "" : "s"}
              </p>
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-y-6 2xl:grid-cols-4">
                {instructors.map((instructor, index) => (
                  <Reveal
                    key={instructor.id}
                    // Capped so the last card is not held back half a second
                    // after the first.
                    delay={Math.min(index, 5) * 80}
                  >
                    <InstructorCard instructor={instructor} />
                  </Reveal>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

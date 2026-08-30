import { ArrowLeft, BookOpen, GraduationCap, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CourseCard } from "@/components/courses/course-card";
import { SocialLinks } from "@/components/instructors/social-links";
import { Reveal } from "@/components/ui/reveal";
import { PROFICIENCY_LABEL, PROFICIENCY_PERCENT } from "@/lib/instructor-profile";
import { getPublicInstructor } from "@/lib/queries/instructors";
import { SITE } from "@/lib/site";

/** Reads live counts and a live course list, so never prerendered. */
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ instructorId: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { instructorId } = await params;
  const instructor = await getPublicInstructor(instructorId);
  if (!instructor) return { title: "Instructor not found" };

  const description =
    instructor.bio ?? `${instructor.name} teaches ${instructor.courseCount} course${instructor.courseCount === 1 ? "" : "s"} on ${SITE.name}.`;

  return {
    title: instructor.name,
    description,
    openGraph: {
      type: "profile",
      title: instructor.name,
      description,
      images: instructor.image ? [instructor.image] : undefined,
    },
  };
}

export default async function InstructorProfilePage({ params }: PageProps) {
  const { instructorId } = await params;
  const instructor = await getPublicInstructor(instructorId);

  /*
   * 404 for anyone who is not a listed instructor — a student's id must not
   * resolve to a public profile, and neither must an instructor who staffs
   * nothing public. It is also what stops this URL becoming a way to test
   * whether an id names a real account.
   */
  if (!instructor) notFound();

  const { profile } = instructor;

  return (
    <div className="min-h-screen bg-background">
      <section className="py-10 lg:py-16">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <Link
            href="/instructors"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-text-subtle transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            All instructors
          </Link>

          <Reveal className="mt-6 flex flex-col items-start gap-8 lg:flex-row lg:gap-14">
            <div className="w-full shrink-0 sm:max-w-xs lg:max-w-sm">
              <div className="aspect-[4/5] w-full overflow-hidden rounded-2xl border border-border bg-secondary">
                {instructor.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- arbitrary avatar hosts; no loader configured.
                  <img
                    src={instructor.image}
                    alt={instructor.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-text-subtle/30">
                    <GraduationCap className="h-20 w-20" />
                  </span>
                )}
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-5">
              <div>
                <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                  {instructor.name}
                </h1>
                <p className="mt-1 text-base text-text-subtle">Instructor</p>
              </div>

              <div className="h-px w-full max-w-xl bg-border" />

              {/* Both figures count over the same public, non-archived courses
                  listed below — see `queries/instructors.ts`. */}
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <span className="inline-flex items-center gap-2 text-sm text-foreground">
                  <Users className="h-4 w-4 text-text-subtle" />
                  {instructor.studentCount} student{instructor.studentCount === 1 ? "" : "s"}
                </span>
                <span className="inline-flex items-center gap-2 text-sm text-foreground">
                  <BookOpen className="h-4 w-4 text-text-subtle" />
                  {instructor.courseCount} course{instructor.courseCount === 1 ? "" : "s"}
                </span>
              </div>

              {instructor.bio ? (
                <p className="max-w-xl text-base leading-[1.8] whitespace-pre-wrap text-text-subtle">
                  {instructor.bio}
                </p>
              ) : (
                <p className="text-base text-muted-foreground italic">
                  This instructor has not written a bio yet.
                </p>
              )}

              <SocialLinks links={profile.socialLinks} />
            </div>
          </Reveal>
        </div>
      </section>

      {(profile.qualifications.length > 0 || profile.skills.length > 0) && (
        <section className="border-t border-border bg-secondary/30 py-12 lg:py-16">
          <div className="curstom-container mx-auto grid gap-10 px-4 lg:grid-cols-2 lg:gap-20 lg:px-8">
            {profile.qualifications.length > 0 && (
              <Reveal>
                <h2 className="text-2xl font-semibold text-foreground">Qualifications</h2>
                <ul className="mt-5 space-y-3">
                  {profile.qualifications.map((qualification) => (
                    <li key={qualification} className="flex gap-3">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      <span className="text-sm leading-relaxed text-text-subtle">
                        {qualification}
                      </span>
                    </li>
                  ))}
                </ul>
              </Reveal>
            )}

            {profile.skills.length > 0 && (
              <Reveal delay={100}>
                <h2 className="text-2xl font-semibold text-foreground">Skills</h2>
                <ul className="mt-5 space-y-4">
                  {profile.skills.map((skill) => (
                    <li key={skill.name}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm font-medium text-foreground">{skill.name}</span>
                        <span className="text-[11px] text-text-subtle">
                          {PROFICIENCY_LABEL[skill.proficiency]}
                        </span>
                      </div>
                      {/* A bar, not a percentage: the underlying value is a
                          four-step judgement, and printing "75%" would give it
                          a precision nobody entered. */}
                      <div
                        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
                        role="img"
                        aria-label={`${skill.name}: ${PROFICIENCY_LABEL[skill.proficiency]}`}
                      >
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${PROFICIENCY_PERCENT[skill.proficiency]}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </Reveal>
            )}
          </div>
        </section>
      )}

      {instructor.courses.length > 0 && (
        <section className="border-t border-border py-12 lg:py-16">
          <div className="curstom-container mx-auto px-4 lg:px-8">
            <h2 className="mb-6 text-2xl font-semibold text-foreground">
              Courses {instructor.name.split(" ")[0]} teaches
            </h2>
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {instructor.courses.map((course) => (
                <CourseCard
                  key={course.documentId}
                  course={course}
                  href={`/courses/${course.slug}`}
                />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

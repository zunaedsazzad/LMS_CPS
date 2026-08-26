import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { CourseDetailView } from "@/components/courses/course-detail-view";
import { auth } from "@/lib/auth";
import { isUserRole } from "@/lib/permissions";
import { getCourseBySlug, getCourseInstructors } from "@/lib/queries/course-detail";
import { getCurriculum } from "@/lib/queries/curriculum";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const course = await getCourseBySlug(slug);
  if (!course) return { title: "Course not found" };

  /*
   * The composed form keeps the label, because two runs of one course would
   * otherwise publish identical titles — duplicate <title> across URLs is a
   * real SEO fault, not a cosmetic one.
   */
  const title = course.label?.trim() ? `${course.name} — ${course.label.trim()}` : course.name;

  return {
    title,
    description: course.description?.slice(0, 160) ?? undefined,
    // A private course must not be indexed even if someone links to it.
    robots: course.privacy === "private" ? { index: false, follow: false } : undefined,
  };
}

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await auth.api.getSession({ headers: await headers() });

  const course = await getCourseBySlug(slug);
  if (!course) notFound();

  /*
   * The curriculum read is what enforces privacy: Strapi 404s a private course
   * for anyone who is not staff or enrolled, rather than 403-ing, so the page
   * never confirms that a private course exists.
   */
  const curriculum = await getCurriculum(course.documentId);
  if (!curriculum) {
    if (!session) redirect(`/sign-in?redirectTo=${encodeURIComponent(`/courses/${slug}`)}`);
    notFound();
  }

  // Contact details go only to staff — teaching a public course is not consent
  // to publish your address, and this is serialised into the page's HTML.
  const instructors = await getCourseInstructors(course.documentId, {
    includeContact: curriculum.permissions.isCourseStaff,
  });

  const rawRole = (session?.user as { role?: unknown } | undefined)?.role;

  return (
    <CourseDetailView
      course={course}
      lessons={curriculum.lessons}
      stats={curriculum.stats}
      permissions={curriculum.permissions}
      instructors={instructors}
      serverNow={curriculum.now}
      viewer={
        session
          ? {
              id: session.user.id,
              name: session.user.name ?? null,
              role: isUserRole(rawRole) ? rawRole : "student",
            }
          : null
      }
    />
  );
}

import { AboutSection } from "@/components/landing/about-section";
import { FaqSection } from "@/components/landing/faq-section";
import { FeaturedSection } from "@/components/landing/featured-section";
import { HeroSection } from "@/components/landing/hero-section";
import { TestimonialsSection } from "@/components/landing/testimonials-section";
import { getPublicStats, listPublicCourses } from "@/lib/queries/courses";

/** Reads the live catalogue, so never statically rendered. */
export const dynamic = "force-dynamic";

export default async function LandingPage() {
  // Independent reads — run them together rather than paying for two round
  // trips in series.
  const [courses, stats] = await Promise.all([listPublicCourses(12), getPublicStats()]);

  return (
    <>
      <HeroSection studentCount={stats.studentCount} courseCount={stats.courseCount} />
      <FeaturedSection courses={courses} />
      <AboutSection studentCount={stats.studentCount} />
      <TestimonialsSection />
      <FaqSection />
    </>
  );
}

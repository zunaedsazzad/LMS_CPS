import { BookOpen, SearchX } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";

import { CatalogueFilters } from "@/components/catalogue/catalogue-filters";
import { CataloguePagination } from "@/components/catalogue/catalogue-pagination";
import { CourseCard } from "@/components/courses/course-card";
import { Badge } from "@/components/ui/badge";
import { Reveal } from "@/components/ui/reveal";
import { auth } from "@/lib/auth";
import { isCatalogueSort, type CatalogueSort } from "@/lib/catalogue-sort";
import { listCatalogue } from "@/lib/queries/catalogue";
import type { CourseType } from "@/lib/types";

export const metadata: Metadata = {
  title: "Courses",
  description: "Browse every course open for enrolment.",
};

/** Reads the live catalogue and the viewer's session, so never prerendered. */
export const dynamic = "force-dynamic";

const PAGE_SIZE = 12;

type SearchParams = Record<string, string | string[] | undefined>;

/** First value only — a repeated param is a malformed URL, not a multi-select. */
function one(params: SearchParams, key: string): string | null {
  const value = params[key];
  const first = Array.isArray(value) ? value[0] : value;
  return first?.trim() ? first.trim() : null;
}

export default async function CoursesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const session = await auth.api.getSession({ headers: await headers() });

  const rawType = one(params, "type");
  const type: CourseType | "all" =
    rawType === "course" || rawType === "batch" ? rawType : "all";

  const rawSort = one(params, "sort");
  // Whitelisted, never cast: the value reaches a sort-field lookup, and an
  // unrecognised one must resolve to the default rather than be trusted through.
  const sort: CatalogueSort = isCatalogueSort(rawSort) ? rawSort : "newest";

  const rawPage = Number.parseInt(one(params, "page") ?? "1", 10);
  const page = Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1;

  const search = one(params, "q");

  const { courses, total, pageCount, facets, enrolledIds } = await listCatalogue(
    {
      search,
      type,
      subject: one(params, "subject"),
      level: one(params, "level"),
      sort,
      page,
      pageSize: PAGE_SIZE,
    },
    session?.user.id ?? null,
  );

  /** Preserves every active filter when paging. */
  function hrefForPage(target: number): string {
    const next = new URLSearchParams();
    if (search) next.set("q", search);
    if (type !== "all") next.set("type", type);
    const subject = one(params, "subject");
    const level = one(params, "level");
    if (subject) next.set("subject", subject);
    if (level) next.set("level", level);
    if (sort !== "newest") next.set("sort", sort);
    if (target > 1) next.set("page", String(target));
    const query = next.toString();
    return query ? `/courses?${query}` : "/courses";
  }

  const filtered = Boolean(search || type !== "all" || one(params, "subject") || one(params, "level"));

  return (
    <div className="min-h-screen bg-background">
      <section className="relative overflow-hidden bg-secondary py-14 lg:py-20">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <Reveal className="flex flex-col items-start gap-3">
            <p className="text-xs font-normal tracking-wider text-text-subtle uppercase lg:text-[14px]">
              Catalogue
            </p>
            <h1 className="text-4xl leading-[1.1] font-medium tracking-[-3%] text-foreground sm:text-5xl lg:text-[56px] lg:tracking-[-1.92px]">
              Every course{" "}
              <span className="text-primary underline decoration-solid underline-offset-10">
                open to you
              </span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-text-subtle lg:text-lg">
              Browse what is published, filter by subject or level, and open anything to see its
              curriculum before you enrol.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="py-10 lg:py-14">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <CatalogueFilters
            search={search ?? ""}
            type={type}
            subject={one(params, "subject")}
            level={one(params, "level")}
            sort={sort}
            subjects={facets.subjects}
            levels={facets.levels}
            kinds={facets.types}
            total={total}
          />

          {courses.length === 0 ? (
            <EmptyState filtered={filtered} />
          ) : (
            <>
              <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-y-6 2xl:grid-cols-4">
                {courses.map((course, index) => (
                  <Reveal
                    key={course.documentId}
                    // Capped so the last card in a long grid is not held back
                    // half a second after the first.
                    delay={Math.min(index, 5) * 80}
                    className="relative"
                  >
                    {enrolledIds.has(course.documentId) && (
                      <Badge
                        variant="success"
                        className="absolute top-2 right-2 z-10 shadow-sm"
                      >
                        Enrolled
                      </Badge>
                    )}
                    <CourseCard course={course} href={`/courses/${course.slug}`} />
                  </Reveal>
                ))}
              </div>

              <CataloguePagination
                page={page}
                pageCount={pageCount}
                buildHref={hrefForPage}
              />
            </>
          )}
        </div>
      </section>
    </div>
  );
}

/**
 * "Nothing matches" and "nothing published" are different problems and get
 * different copy — one needs a filter cleared, the other needs patience.
 */
function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <div className="mt-10 flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-surface-panel/60 px-8 py-20 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
        {filtered ? <SearchX className="h-7 w-7" /> : <BookOpen className="h-7 w-7" />}
      </span>
      <h2 className="text-lg font-semibold text-foreground">
        {filtered ? "Nothing matches those filters" : "No courses published yet"}
      </h2>
      <p className="max-w-sm text-sm text-text-subtle">
        {filtered
          ? "Try a broader search, or clear a filter to see everything on offer."
          : "Courses appear here once they are published. Check back soon."}
      </p>
      {filtered && (
        <Link
          href="/courses"
          className="mt-2 inline-flex items-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          Show all courses
        </Link>
      )}
    </div>
  );
}

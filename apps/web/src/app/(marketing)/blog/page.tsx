import { Newspaper, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { BlogFilters } from "@/components/blog/blog-filters";
import { PostCard } from "@/components/blog/post-card";
import { CataloguePagination } from "@/components/catalogue/catalogue-pagination";
import { Reveal } from "@/components/ui/reveal";
import { isBlogSort, type BlogSort } from "@/lib/blog-status";
import { listBlogCategories, listBlogPosts } from "@/lib/queries/blog";

export const metadata: Metadata = {
  title: "Blog",
  description: "Writing from the team — guides, updates and notes on how we teach.",
};

/** Reads live posts, and a scheduled one may cross its moment at any time. */
export const dynamic = "force-dynamic";

const PAGE_SIZE = 12;

type SearchParams = Record<string, string | string[] | undefined>;

/** First value only — a repeated param is a malformed URL, not a multi-select. */
function one(params: SearchParams, key: string): string | null {
  const value = params[key];
  const first = Array.isArray(value) ? value[0] : value;
  return first?.trim() ? first.trim() : null;
}

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;

  const search = one(params, "q");
  const category = one(params, "category");
  const tag = one(params, "tag");

  // Whitelisted, never cast: the value reaches a sort-field lookup, and an
  // unrecognised one must resolve to the default rather than be trusted through.
  const rawSort = one(params, "sort");
  const sort: BlogSort = isBlogSort(rawSort) ? rawSort : "newest";

  const rawPage = Number.parseInt(one(params, "page") ?? "1", 10);
  const page = Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1;

  /*
   * Both fetched without a session. Strapi's blog controller narrows an
   * anonymous read to published-and-past rows on its own, so drafts and
   * future-scheduled posts cannot appear here even if this page forgot to ask
   * for that — which is the point of putting the rule in the CMS.
   */
  const [{ posts, total, pageCount, tags }, categories] = await Promise.all([
    listBlogPosts({
      search,
      category,
      tag,
      status: "all",
      sort,
      page,
      pageSize: PAGE_SIZE,
    }),
    listBlogCategories(),
  ]);

  /** Preserves every active filter when paging. */
  function hrefForPage(target: number): string {
    const next = new URLSearchParams();
    if (search) next.set("q", search);
    if (category) next.set("category", category);
    if (tag) next.set("tag", tag);
    if (sort !== "newest") next.set("sort", sort);
    if (target > 1) next.set("page", String(target));
    const query = next.toString();
    return query ? `/blog?${query}` : "/blog";
  }

  const filtered = Boolean(search || category || tag);

  return (
    <div className="min-h-screen bg-background">
      <section className="relative overflow-hidden bg-secondary py-14 lg:py-20">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <Reveal className="flex flex-col items-start gap-3">
            <p className="text-xs font-normal tracking-wider text-text-subtle uppercase lg:text-[14px]">
              Blog
            </p>
            <h1 className="text-4xl leading-[1.1] font-medium tracking-[-3%] text-foreground sm:text-5xl lg:text-[56px] lg:tracking-[-1.92px]">
              Notes on{" "}
              <span className="text-primary underline decoration-solid underline-offset-10">
                teaching and learning
              </span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-text-subtle lg:text-lg">
              Guides, product updates and the thinking behind how our courses are built.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="py-10 lg:py-14">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          {/*
           * Facets come from the whole archive, not the current page: a control
           * that only offers what is already on screen cannot broaden a search,
           * and the category row would vanish the moment a filter emptied the
           * grid.
           */}
          <BlogFilters
            search={search ?? ""}
            category={category}
            tag={tag}
            sort={sort}
            categories={categories}
            tags={tags}
            total={total}
          />

          {posts.length === 0 ? (
            <EmptyState filtered={filtered} />
          ) : (
            <>
              <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-y-6">
                {posts.map((post, index) => (
                  <Reveal
                    key={post.documentId}
                    // Capped so the last card in a long grid is not held back
                    // half a second after the first.
                    delay={Math.min(index, 5) * 80}
                  >
                    <PostCard post={post} />
                  </Reveal>
                ))}
              </div>

              <CataloguePagination page={page} pageCount={pageCount} buildHref={hrefForPage} />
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
        {filtered ? <SearchX className="h-7 w-7" /> : <Newspaper className="h-7 w-7" />}
      </span>
      <h2 className="text-lg font-semibold text-foreground">
        {filtered ? "Nothing matches those filters" : "No posts published yet"}
      </h2>
      <p className="max-w-sm text-sm text-text-subtle">
        {filtered
          ? "Try a broader search, or clear a filter to see everything we have written."
          : "Posts appear here once they are published. Check back soon."}
      </p>
      {filtered && (
        <Link
          href="/blog"
          className="mt-2 inline-flex items-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          Show all posts
        </Link>
      )}
    </div>
  );
}

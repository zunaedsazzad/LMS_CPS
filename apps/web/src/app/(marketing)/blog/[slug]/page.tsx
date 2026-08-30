import { ArrowLeft, Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PostCard } from "@/components/blog/post-card";
import { Badge } from "@/components/ui/badge";
import { renderMarkdown } from "@/lib/markdown";
import { getBlogPostBySlug, listBlogPosts } from "@/lib/queries/blog";
import { formatDate } from "@/lib/utils";

/** A scheduled post may cross its moment at any time, so never prerendered. */
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * SEO fields fall back to the post's own, rather than being required of the
 * author: a description is better derived from the excerpt than left empty.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogPostBySlug(slug);
  if (!post) return { title: "Post not found" };

  const description = post.seoDescription ?? post.excerpt ?? undefined;

  return {
    title: post.seoTitle ?? post.title,
    description,
    openGraph: {
      type: "article",
      title: post.seoTitle ?? post.title,
      description,
      publishedTime: post.liveAt ?? undefined,
      images: post.coverUrl ? [post.coverUrl] : undefined,
    },
  };
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = await getBlogPostBySlug(slug);

  /*
   * 404, never 403. Strapi already refuses a draft or a future-scheduled post
   * to an anonymous reader — it comes back as no result, which is
   * indistinguishable from "no such post". That is the point: an unpublished
   * post must not confirm its own existence, and least of all its slug, which
   * is usually its headline.
   */
  if (!post) notFound();

  // Same category, most recent first. Excluding this post is done in memory
  // because Strapi has no "not equal to this documentId" that also survives the
  // controller's own scope merge cleanly.
  const related = post.category
    ? (
        await listBlogPosts({
          search: null,
          category: post.category.slug,
          tag: null,
          status: "all",
          sort: "newest",
          page: 1,
          pageSize: 4,
        })
      ).posts.filter((entry) => entry.documentId !== post.documentId).slice(0, 3)
    : [];

  return (
    <div className="min-h-screen bg-background">
      <article className="curstom-container mx-auto px-4 py-10 lg:px-8 lg:py-16">
        <Link
          href="/blog"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-text-subtle transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          All posts
        </Link>

        <header className="mx-auto mt-6 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            {post.category && (
              <Link href={`/blog?category=${post.category.slug}`}>
                <Badge variant="accent">{post.category.name}</Badge>
              </Link>
            )}
            <span className="inline-flex items-center gap-1 text-xs text-text-subtle">
              <Clock className="h-3.5 w-3.5" />
              {post.readingMinutes} min read
            </span>
            {post.liveAt && (
              <span className="text-xs text-text-subtle">{formatDate(post.liveAt)}</span>
            )}
          </div>

          <h1 className="mt-3 text-3xl leading-tight font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
            {post.title}
          </h1>

          {post.excerpt && (
            <p className="mt-4 text-lg leading-relaxed text-text-subtle">{post.excerpt}</p>
          )}
        </header>

        {post.coverUrl && (
          <div className="mx-auto mt-8 max-w-4xl overflow-hidden rounded-2xl border border-border">
            {/* eslint-disable-next-line @next/next/no-img-element -- Strapi serves arbitrary hosts; no loader configured. */}
            <img src={post.coverUrl} alt="" className="w-full object-cover" />
          </div>
        )}

        {/*
         * ⚠️ Markdown compiled to React elements — never an HTML string, and
         * `dangerouslySetInnerHTML` is never used. The body is authored by a
         * Content Manager, so it is not hostile, but every future way of
         * getting text into this column (an import, a paste, a migration) would
         * otherwise become an XSS question. Markup an author types is escaped
         * by React and shows as characters. See `lib/markdown.tsx`.
         */}
        <div className="mx-auto mt-8 max-w-3xl text-base leading-[1.85] text-foreground">
          {post.body ? (
            renderMarkdown(post.body)
          ) : (
            <p className="text-sm text-text-subtle">This post has no body yet.</p>
          )}
        </div>

        {post.tags.length > 0 && (
          <div className="mx-auto mt-8 flex max-w-3xl flex-wrap gap-1.5 border-t border-border pt-6">
            {post.tags.map((tag) => (
              <Link key={tag} href={`/blog?tag=${encodeURIComponent(tag)}`}>
                <Badge variant="secondary">#{tag}</Badge>
              </Link>
            ))}
          </div>
        )}
      </article>

      {related.length > 0 && (
        <section className="border-t border-border bg-secondary/40 py-12">
          <div className="curstom-container mx-auto px-4 lg:px-8">
            <h2 className="mb-6 text-xl font-semibold text-foreground">
              More in {post.category?.name}
            </h2>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((entry) => (
                <PostCard key={entry.documentId} post={entry} />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

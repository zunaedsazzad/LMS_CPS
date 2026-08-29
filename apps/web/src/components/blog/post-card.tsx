import { Clock } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { BlogPostCard } from "@/lib/queries/blog";
import { formatDate } from "@/lib/utils";

/**
 * One post on the archive.
 *
 * The whole card is one link rather than a title link inside a clickable box:
 * nesting an anchor in an anchor is invalid, and a card that only responds on
 * its title is a card people click and nothing happens.
 */
export function PostCard({ post }: { post: BlogPostCard }) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-border-strong"
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-secondary">
        {post.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Strapi serves arbitrary hosts; no loader configured.
          <img
            src={post.coverUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          /*
           * A post with no cover still needs the same card height, or the grid
           * goes ragged. The initial stands in for the image rather than
           * collapsing the space.
           */
          <span className="flex h-full w-full items-center justify-center text-4xl font-bold text-text-subtle/30">
            {post.title.slice(0, 1).toUpperCase()}
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {post.category && <Badge variant="accent">{post.category.name}</Badge>}
          <span className="inline-flex items-center gap-1 text-[11px] text-text-subtle">
            <Clock className="h-3 w-3" />
            {post.readingMinutes} min read
          </span>
        </div>

        <h2 className="line-clamp-2 text-lg leading-snug font-semibold text-foreground">
          {post.title}
        </h2>

        {post.excerpt && (
          <p className="line-clamp-3 text-sm leading-relaxed text-text-subtle">{post.excerpt}</p>
        )}

        <p className="mt-auto pt-2 text-[11px] text-text-subtle">
          {post.liveAt ? formatDate(post.liveAt) : "Unpublished"}
        </p>
      </div>
    </Link>
  );
}

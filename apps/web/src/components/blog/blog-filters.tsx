"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { BLOG_SORTS, BLOG_SORT_LABEL, type BlogSort } from "@/lib/blog-status";
import { cn } from "@/lib/utils";

interface Category {
  slug: string;
  name: string;
}

/**
 * The archive's filter bar.
 *
 * ⚠️ **This component owns no state that matters.** Every control rewrites the
 * query string and the server component re-renders from it, which is what makes
 * a filtered archive shareable, linkable and back-button-correct. Holding the
 * filters in React state instead would make all three impossible and gain
 * nothing.
 *
 * The one piece of local state is the search box, because a controlled input
 * cannot wait for a round trip between keystrokes — it is pushed on submit.
 *
 * Its vocabulary comes from `@/lib/blog-status`, never from `queries/blog.ts`:
 * that module is `server-only`, and importing a constant from it here would
 * drag `strapi.ts`, `auth.ts` and `env.ts` into the browser bundle. The build
 * refuses it, which is exactly what `server-only` is for.
 */
export function BlogFilters({
  search,
  category,
  tag,
  sort,
  categories,
  tags,
  total,
}: {
  search: string;
  category: string | null;
  tag: string | null;
  sort: BlogSort;
  categories: Category[];
  tags: string[];
  total: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const [term, setTerm] = React.useState(search);

  /** Rewrites one param and always drops the page — a filtered page 4 is empty. */
  function push(updates: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete("page");
    const query = next.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  }

  const filtered = Boolean(search || category || tag);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <form
          className="relative min-w-52 flex-1"
          onSubmit={(event) => {
            event.preventDefault();
            push({ q: term.trim() || null });
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
          <input
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search posts"
            aria-label="Search posts"
            className="h-11 w-full rounded-full border border-border-strong bg-background pr-4 pl-10 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />
        </form>

        <select
          value={sort}
          onChange={(event) => push({ sort: event.target.value })}
          aria-label="Sort posts"
          className="h-11 shrink-0 cursor-pointer rounded-full border border-border-strong bg-background px-4 text-sm text-foreground"
        >
          {BLOG_SORTS.map((option) => (
            <option key={option} value={option}>
              {BLOG_SORT_LABEL[option]}
            </option>
          ))}
        </select>
      </div>

      {categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <Pill active={!category} onClick={() => push({ category: null })}>
            All
          </Pill>
          {categories.map((entry) => (
            <Pill
              key={entry.slug}
              active={category === entry.slug}
              onClick={() => push({ category: entry.slug })}
            >
              {entry.name}
            </Pill>
          ))}
        </div>
      )}

      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.slice(0, 24).map((entry) => (
            <Pill
              key={entry}
              subtle
              active={tag?.toLowerCase() === entry.toLowerCase()}
              // Clicking the active tag clears it — a filter you cannot turn
              // off without hunting for a reset link is a trap.
              onClick={() =>
                push({ tag: tag?.toLowerCase() === entry.toLowerCase() ? null : entry })
              }
            >
              #{entry}
            </Pill>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-text-subtle">
          {total} post{total === 1 ? "" : "s"}
        </p>
        {filtered && (
          <button
            type="button"
            onClick={() => {
              setTerm("");
              push({ q: null, category: null, tag: null });
            }}
            className="inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            <X className="h-3.5 w-3.5" />
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}

function Pill({
  active,
  subtle = false,
  onClick,
  children,
}: {
  active: boolean;
  subtle?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "cursor-pointer rounded-full border transition-colors",
        subtle ? "px-2.5 py-1 text-[11px]" : "px-4 py-1.5 text-sm font-medium",
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-border-strong text-text-subtle hover:bg-surface-panel hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

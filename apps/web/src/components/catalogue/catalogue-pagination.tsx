import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * Real links, not buttons.
 *
 * A catalogue page is a place — it should be shareable, openable in a new tab
 * and crawlable. Client-side handlers would give up all three for nothing.
 */
export function CataloguePagination({
  page,
  pageCount,
  buildHref,
}: {
  page: number;
  pageCount: number;
  buildHref: (page: number) => string;
}) {
  if (pageCount <= 1) return null;

  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-2 pt-4">
      <PageLink
        href={buildHref(page - 1)}
        disabled={page <= 1}
        label="Previous page"
        rel="prev"
      >
        <ChevronLeft className="h-4 w-4" />
        <span className="hidden sm:inline">Previous</span>
      </PageLink>

      <span className="px-3 text-sm text-text-subtle tabular-nums">
        Page {page} of {pageCount}
      </span>

      <PageLink
        href={buildHref(page + 1)}
        disabled={page >= pageCount}
        label="Next page"
        rel="next"
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight className="h-4 w-4" />
      </PageLink>
    </nav>
  );
}

function PageLink({
  href,
  disabled,
  label,
  rel,
  children,
}: {
  href: string;
  disabled: boolean;
  label: string;
  rel: string;
  children: React.ReactNode;
}) {
  const className = cn(
    "inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition-colors",
    disabled
      ? "pointer-events-none border-border text-text-subtle/40"
      : "border-border-strong text-foreground hover:bg-surface-panel",
  );

  // A disabled control must not be a link at all — a greyed-out anchor is still
  // focusable and still navigates on Enter.
  if (disabled) {
    return (
      <span aria-disabled="true" className={className}>
        {children}
      </span>
    );
  }

  return (
    <Link href={href} rel={rel} aria-label={label} className={className}>
      {children}
    </Link>
  );
}

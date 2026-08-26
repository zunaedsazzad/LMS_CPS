"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { Input } from "@/components/ui/input";
import {
  CATALOGUE_SORTS,
  CATALOGUE_SORT_LABEL,
  type CatalogueSort,
} from "@/lib/catalogue-sort";
import { useDebounced } from "@/lib/hooks";
import type { CourseType } from "@/lib/types";
import { cn } from "@/lib/utils";

interface CatalogueFiltersProps {
  search: string;
  type: CourseType | "all";
  subject: string | null;
  level: string | null;
  sort: CatalogueSort;
  subjects: string[];
  levels: string[];
  /** Which kinds actually exist, so a Batches tab never filters to nothing. */
  kinds: CourseType[];
  total: number;
}

/**
 * Filters live in the URL, not in component state.
 *
 * That is what makes a filtered catalogue shareable, linkable and
 * back-button-correct — and it lets the page stay a server component, so the
 * grid is rendered rather than fetched.
 */
export function CatalogueFilters({
  search,
  type,
  subject,
  level,
  sort,
  subjects,
  levels,
  kinds,
  total,
}: CatalogueFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const [draftSearch, setDraftSearch] = React.useState(search);
  const debouncedSearch = useDebounced(draftSearch, 350);

  const apply = React.useCallback(
    (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(changes)) {
        if (value === null || value === "" || value === "all") next.delete(key);
        else next.set(key, value);
      }
      // Any narrowing returns to page 1: staying on page 4 of a result set that
      // now has one page shows an empty grid that reads as a bug.
      if (!("page" in changes)) next.delete("page");

      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  /*
   * The typed value drives the URL, never the other way round — reading it back
   * would fight the user's cursor on every keystroke. `search` is only the
   * initial value, which is why this compares before writing.
   */
  React.useEffect(() => {
    if (debouncedSearch !== search) apply({ q: debouncedSearch || null });
  }, [debouncedSearch, search, apply]);

  const activeCount =
    (search ? 1 : 0) + (type !== "all" ? 1 : 0) + (subject ? 1 : 0) + (level ? 1 : 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
          <Input
            value={draftSearch}
            onChange={(event) => setDraftSearch(event.target.value)}
            placeholder="Search courses"
            aria-label="Search courses"
            className="h-11 rounded-full pl-10"
          />
          {draftSearch && (
            <button
              type="button"
              onClick={() => setDraftSearch("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-text-subtle transition-colors hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {levels.length > 0 && (
            <select
              value={level ?? "all"}
              onChange={(event) => apply({ level: event.target.value })}
              aria-label="Filter by level"
              className="h-11 cursor-pointer rounded-full border border-border bg-card px-4 text-sm text-foreground"
            >
              <option value="all">All levels</option>
              {levels.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          )}

          <select
            value={sort}
            onChange={(event) => apply({ sort: event.target.value })}
            aria-label="Sort courses"
            className="h-11 cursor-pointer rounded-full border border-border bg-card px-4 text-sm text-foreground"
          >
            {CATALOGUE_SORTS.map((value) => (
              <option key={value} value={value}>
                {CATALOGUE_SORT_LABEL[value]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {kinds.length > 1 && (
        <div className="relative">
          <div className="scrollbar-hidden flex items-center gap-6 overflow-x-auto pb-3 lg:gap-8">
            {(["all", ...kinds] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => apply({ type: value })}
                className={cn(
                  "relative cursor-pointer pb-2 text-lg font-medium whitespace-nowrap transition-colors lg:text-[20px]",
                  type === value ? "text-primary" : "text-text-subtle hover:text-foreground",
                )}
              >
                {value === "all" ? "All" : value === "batch" ? "Batches" : "Courses"}
                {type === value && (
                  <span className="absolute bottom-0 left-0 h-0.5 w-full bg-primary" />
                )}
              </button>
            ))}
          </div>
          <div className="absolute bottom-3 left-0 h-px w-full bg-border" />
        </div>
      )}

      {subjects.length > 1 && (
        <div className="scrollbar-hidden flex items-center gap-2 overflow-x-auto pb-1">
          <SubjectPill active={!subject} onClick={() => apply({ subject: null })}>
            All subjects
          </SubjectPill>
          {subjects.map((value) => (
            <SubjectPill
              key={value}
              active={subject?.toLowerCase() === value.toLowerCase()}
              onClick={() => apply({ subject: value })}
            >
              {value}
            </SubjectPill>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-subtle">
          {total} {total === 1 ? "course" : "courses"}
          {activeCount > 0 && " matching"}
        </p>

        {activeCount > 0 && (
          <button
            type="button"
            onClick={() => {
              setDraftSearch("");
              apply({ q: null, type: null, subject: null, level: null });
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-text-subtle transition-colors hover:border-border-strong hover:text-foreground"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Clear {activeCount} {activeCount === 1 ? "filter" : "filters"}
          </button>
        )}
      </div>
    </div>
  );
}

function SubjectPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "cursor-pointer rounded-full border border-border px-4 py-2 text-sm font-medium whitespace-nowrap transition-all lg:px-5 lg:text-[14px]",
        active
          ? "bg-primary text-primary-foreground"
          : "bg-transparent text-text-subtle hover:border-border-strong hover:bg-surface-panel",
      )}
    >
      {children}
    </button>
  );
}

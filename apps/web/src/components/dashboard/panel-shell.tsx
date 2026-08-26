"use client";

import { ArrowDown, ArrowUp, type LucideIcon } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * The outer frame every list panel shares.
 *
 * One scroller holds the overview band, the sticky control block and the rows,
 * so the band scrolls away while search, filters and column headings stay put.
 */
export function PanelShell({
  children,
  className,
  banner,
  footer,
  scrollLocked = false,
}: {
  children: React.ReactNode;
  className?: string;
  banner?: React.ReactNode;
  footer?: React.ReactNode;
  /**
   * True while skeleton rows are showing: the surplus rows clip instead of
   * making the panel scrollable to a length the real data will not have.
   */
  scrollLocked?: boolean;
}) {
  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)}>
      {banner}
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col overscroll-contain px-1 lg:px-2",
          scrollLocked ? "overflow-hidden" : "overflow-y-auto",
        )}
      >
        {children}
      </div>
      {footer && <div className="sticky bottom-0 z-20 bg-surface-panel px-3 py-3">{footer}</div>}
    </div>
  );
}

/**
 * The 40px heading strip — the only boundary mark on the whole board.
 *
 * Its height is fixed rather than padded: two strips sit side by side in a grid
 * row, and a button must not be able to make one taller than the other.
 */
export function BandHeading({
  title,
  icon: Icon,
  count,
  action,
}: {
  title: string;
  icon: LucideIcon;
  count?: string | number;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex h-10 items-center gap-2 bg-surface-panel px-4 sm:px-6">
      <Icon className="h-3.5 w-3.5 shrink-0 text-primary" />
      <h3 className="truncate text-[11px] font-bold tracking-wide text-foreground uppercase">
        {title}
      </h3>
      {count !== undefined && (
        <span className="shrink-0 text-[11px] font-semibold text-text-subtle">{count}</span>
      )}
      {action && <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1.5">{action}</div>}
    </div>
  );
}

/**
 * Accents are a closed set of literal class pairs. Tailwind cannot see a
 * composed string like `bg-chart-${n}/15`, so every variant is spelled out.
 */
const ACCENT_CLASS = {
  primary: "bg-primary/10 text-primary",
  violet: "bg-chart-6/15 text-chart-6",
  teal: "bg-chart-8/15 text-chart-8",
  sky: "bg-chart-2/15 text-chart-2",
  amber: "bg-chart-4/15 text-chart-4",
  rose: "bg-chart-7/15 text-chart-7",
  green: "bg-chart-3/15 text-chart-3",
  neutral: "bg-secondary/60 text-text-subtle",
} as const;

export type StatAccent = keyof typeof ACCENT_CLASS;

export interface OverviewStat {
  label: string;
  value: string | number;
  detail?: string;
  icon: LucideIcon;
  accent?: StatAccent;
  /** Reserved for "this figure is bad news" — never for decoration. */
  tone?: string;
  onClick?: () => void;
}

export function OverviewStats({
  stats,
  columns = 3,
}: {
  stats: OverviewStat[];
  columns?: 2 | 3 | 4;
}) {
  return (
    <div
      className={cn(
        "grid auto-rows-fr grid-cols-2 gap-1 p-1 lg:gap-2 lg:p-2",
        columns === 2 && "sm:grid-cols-2",
        columns === 3 && "sm:grid-cols-3",
        columns === 4 && "sm:grid-cols-4",
      )}
    >
      {stats.map((stat) => {
        const Tag = stat.onClick ? "button" : "div";
        return (
          <Tag
            key={stat.label}
            {...(stat.onClick ? { type: "button" as const, onClick: stat.onClick } : {})}
            className={cn(
              "group flex min-w-0 flex-col justify-center rounded-md bg-surface-panel/50 px-4 py-3.5 text-left transition-colors sm:px-6",
              stat.onClick && "cursor-pointer hover:bg-accent",
            )}
          >
            <div className="mx-auto w-fit max-w-full min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-md",
                    ACCENT_CLASS[stat.accent ?? "primary"],
                  )}
                >
                  <stat.icon className="h-3.5 w-3.5" />
                </span>
                <span className="truncate text-[10px] font-semibold tracking-wide text-text-subtle uppercase">
                  {stat.label}
                </span>
              </div>
              {/* 24px tile + 8px gap: the label text and the figure share one
                  left edge rather than being visually offset by the icon. */}
              <div className="pl-8">
                <p
                  className={cn(
                    "truncate text-2xl leading-none font-bold",
                    stat.tone ?? "text-foreground",
                  )}
                >
                  {stat.value}
                </p>
                {stat.detail && (
                  <p className="mt-1 truncate text-[11px] text-text-subtle">{stat.detail}</p>
                )}
              </div>
            </div>
          </Tag>
        );
      })}
    </div>
  );
}

export function PanelEmptyState({
  icon: Icon,
  title,
  hint,
  action,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 py-14 text-center">
      <Icon className="h-8 w-8 text-text-subtle/50" />
      <p className="text-sm font-medium text-foreground">{title}</p>
      {hint && <p className="text-xs text-text-subtle">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function PanelErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex h-full items-center justify-center px-3 py-4 sm:px-4 sm:py-6">
      <div className="max-w-lg rounded-lg border border-status-danger-border bg-status-danger-soft p-4 text-center">
        <p className="text-sm text-status-danger-foreground">{message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 cursor-pointer text-xs font-semibold text-status-danger-foreground underline underline-offset-4"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * A sortable column heading.
 *
 * The icon renders at every breakpoint because it doubles as the sort
 * indicator — hiding it on small screens would remove the only cue that a
 * column is sorted at all.
 */
export function SortableHeader<T extends string>({
  column,
  label,
  icon: Icon,
  activeColumn,
  direction,
  firstDirection = "desc",
  onSort,
  className,
}: {
  column: T;
  label: string;
  icon: LucideIcon;
  activeColumn: T;
  direction: "asc" | "desc";
  /** Which way the first click sorts. Text ascends, quantities descend. */
  firstDirection?: "asc" | "desc";
  onSort: (column: T, direction: "asc" | "desc") => void;
  className?: string;
}) {
  const active = activeColumn === column;
  const next = active ? (direction === "asc" ? "desc" : "asc") : firstDirection;

  return (
    <button
      type="button"
      onClick={() => onSort(column, next)}
      className={cn(
        "flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase transition-colors",
        active ? "text-foreground" : "text-text-subtle hover:text-foreground",
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{label}</span>
      {active &&
        (direction === "asc" ? (
          <ArrowUp className="h-3 w-3 shrink-0" />
        ) : (
          <ArrowDown className="h-3 w-3 shrink-0" />
        ))}
    </button>
  );
}

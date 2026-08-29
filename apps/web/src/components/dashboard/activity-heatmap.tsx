"use client";

import { CalendarDays, ChevronLeft, ChevronRight, Flame } from "lucide-react";
import * as React from "react";

import { apiGet } from "@/lib/api-client";
import { useAsyncData } from "@/lib/hooks";
import {
  browserTimeZone,
  buildCalendarWeeks,
  dayKey,
  intensityLevel,
  monthLabelPositions,
  type HeatmapData,
} from "@/lib/progress";
import { cn, formatDate } from "@/lib/utils";

/**
 * A year of activity as a calendar.
 *
 * This shows the *shape* of someone's effort, which no total or average can. A
 * learner who worked hard for three weeks and stopped, and one who did a little
 * every week, both report the same "42 items opened".
 *
 * Sequential encoding — one hue, light to dark — because the value being shown
 * is a magnitude. A multi-hue ramp here would imply categories that do not
 * exist, and the ramp is the data, so nothing else may be encoded in the colour.
 */
/** Only alternating rows are labelled — seven stacked words is unreadable at this size. */
const WEEKDAYS = ["", "Mon", "", "Wed", "", "Fri", ""];

/**
 * Full literal class strings per level. Tailwind cannot see a composed
 * `bg-primary/${n}`, so the ramp has to be written out.
 *
 * Level 0 keeps a visible border, so an empty year still reads as a calendar
 * rather than as blank space where a chart failed to load.
 */
const SHADES = [
  "border-border/60 bg-foreground/[0.06]",
  "border-primary/20 bg-primary/30",
  "border-primary/25 bg-primary/55",
  "border-primary/30 bg-primary/80",
  "border-primary/40 bg-primary",
];

/**
 * Empty days alternate their tint by month, so the twelve blocks stay legible as
 * blocks. Months do not align to week columns — one routinely straddles two — so
 * there is no honest place to draw a dividing rule; banding the background never
 * lies about where a month starts.
 *
 * Only level 0 alternates. Days WITH activity keep the single ramp, because that
 * ramp is the data: shifting it per month would make identical effort read as
 * two different intensities.
 */
const EMPTY_SHADES = [
  "border-border/50 bg-foreground/[0.04]",
  "border-border/70 bg-foreground/[0.10]",
];

const CELL_MIN = 10;
const CELL_MAX = 20;
const CELL_GAP = 3;

export function ActivityHeatmap({ userId }: { userId: string }) {
  const [year, setYear] = React.useState<number | null>(null);
  const [hovered, setHovered] = React.useState<string | null>(null);
  const timeZone = React.useMemo(() => browserTimeZone(), []);

  const { data, error, loading } = useAsyncData(
    `heatmap:${userId}:${year ?? "latest"}`,
    () =>
      apiGet<{ data: HeatmapData }>(
        `/api/progress/${userId}/heatmap?tz=${encodeURIComponent(timeZone)}${
          year ? `&year=${year}` : ""
        }`,
      ),
    "Could not load activity.",
  );

  const heatmap = data?.data ?? null;
  const shownYear = heatmap?.year ?? new Date().getFullYear();

  /**
   * Weeks as columns, Sunday-first. The grid starts on the Sunday on or before
   * 1 January so every column is a full week and the weekday rows line up; the
   * leading days belong to the previous year and render as gaps.
   *
   * Each cell is built from a day OFFSET rather than by walking a cursor —
   * `new Date(y, 0, 1 + n)` normalises out-of-range day numbers, so the whole
   * grid comes out of pure construction with no date mutated in place.
   */
  const weeks = React.useMemo(
    () => (heatmap ? buildCalendarWeeks(shownYear) : []),
    [heatmap, shownYear],
  );

  const monthLabels = React.useMemo(() => monthLabelPositions(weeks), [weeks]);

  /*
   * The square size is measured rather than fixed: at a hardcoded size the
   * calendar sits in the left half of a wide panel with a dead gap beside it.
   * `CELL_MAX` stops "fill the space" becoming absurd on a very wide monitor,
   * where an unbounded square would stop reading as a calendar at all.
   */
  const [viewportWidth, setViewportWidth] = React.useState(0);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      setViewportWidth(entries[0]?.contentRect.width ?? 0);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const cellSize = React.useMemo(() => {
    if (weeks.length === 0 || viewportWidth === 0) return CELL_MIN;
    const usable = viewportWidth - 28 - CELL_GAP;
    const size = Math.floor((usable - (weeks.length - 1) * CELL_GAP) / weeks.length);
    return Math.max(CELL_MIN, Math.min(CELL_MAX, size));
  }, [weeks.length, viewportWidth]);

  const stride = cellSize + CELL_GAP;
  const years = heatmap?.years ?? [];
  const yearIndex = years.indexOf(shownYear);
  const today = dayKey(new Date());

  const hoveredDay = hovered ? (heatmap?.days[hovered] ?? null) : null;

  return (
    <section className="rounded-xl border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-text-subtle" />
          <h3 className="text-sm font-semibold text-foreground">Activity</h3>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous year"
            disabled={yearIndex <= 0}
            onClick={() => setYear(years[yearIndex - 1] ?? null)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-text-subtle transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-12 text-center text-xs font-semibold tabular-nums text-foreground">
            {shownYear}
          </span>
          <button
            type="button"
            aria-label="Next year"
            disabled={yearIndex === -1 || yearIndex >= years.length - 1}
            onClick={() => setYear(years[yearIndex + 1] ?? null)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-text-subtle transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {loading && !heatmap ? (
        <div className="p-4">
          <div className="h-28 animate-pulse rounded-lg bg-skeleton" />
        </div>
      ) : error ? (
        <p className="px-4 py-8 text-center text-sm text-text-subtle">{error}</p>
      ) : (
        <>
          <div ref={containerRef} className="overflow-x-auto px-3 py-3">
            <div className="flex gap-1.5" style={{ minWidth: "fit-content" }}>
              <div className="flex w-6 shrink-0 flex-col" style={{ paddingTop: 16, gap: CELL_GAP }}>
                {WEEKDAYS.map((label, index) => (
                  <span
                    key={index}
                    className="text-[9px] leading-none text-text-subtle"
                    style={{ height: cellSize, lineHeight: `${cellSize}px` }}
                  >
                    {label}
                  </span>
                ))}
              </div>

              <div className="min-w-0">
                <div className="relative mb-1 h-3.5">
                  {monthLabels.map((label) => (
                    <span
                      key={`${label.label}-${label.index}`}
                      className="absolute top-0 text-[9px] leading-none text-text-subtle"
                      style={{ left: label.index * stride }}
                    >
                      {label.label}
                    </span>
                  ))}
                </div>

                <div className="flex" style={{ gap: CELL_GAP }}>
                  {weeks.map((column, columnIndex) => (
                    <div key={columnIndex} className="flex flex-col" style={{ gap: CELL_GAP }}>
                      {column.map((cell) => {
                        if (!cell.inYear) {
                          return (
                            <span
                              key={cell.key}
                              style={{ width: cellSize, height: cellSize }}
                              aria-hidden
                            />
                          );
                        }

                        const day = heatmap?.days[cell.key];
                        const count = day?.total ?? 0;
                        const level = intensityLevel(count, heatmap?.busiestCount ?? 0);
                        const shade =
                          level === 0
                            ? EMPTY_SHADES[cell.date.getMonth() % 2]
                            : SHADES[level];

                        return (
                          <button
                            key={cell.key}
                            type="button"
                            onMouseEnter={() => setHovered(cell.key)}
                            onMouseLeave={() => setHovered((current) => (current === cell.key ? null : current))}
                            onFocus={() => setHovered(cell.key)}
                            onBlur={() => setHovered((current) => (current === cell.key ? null : current))}
                            title={`${formatDate(cell.key)} — ${count} ${count === 1 ? "event" : "events"}`}
                            className={cn(
                              "cursor-default rounded-[2px] border transition-transform",
                              shade,
                              hovered === cell.key && "scale-125",
                              cell.key === today && "ring-1 ring-foreground/40",
                            )}
                            style={{ width: cellSize, height: cellSize }}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/*
            The hover readout says WHAT happened, not just how much: six opened
            pages and one sat exam are different days, and a single total cannot
            tell them apart.
          */}
          <div className="flex min-h-9 flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2 text-[11px]">
            {hovered ? (
              <span className="text-foreground">
                <span className="font-medium">{formatDate(hovered)}</span>
                {hoveredDay ? (
                  <span className="text-text-subtle">
                    {" — "}
                    {hoveredDay.opened > 0 &&
                      `${hoveredDay.opened} item${hoveredDay.opened === 1 ? "" : "s"} opened`}
                    {hoveredDay.opened > 0 && hoveredDay.submitted > 0 && ", "}
                    {hoveredDay.submitted > 0 &&
                      `${hoveredDay.submitted} assessment${hoveredDay.submitted === 1 ? "" : "s"}`}
                  </span>
                ) : (
                  <span className="text-text-subtle"> — nothing</span>
                )}
              </span>
            ) : (
              <span className="flex flex-wrap items-center gap-3 text-text-subtle">
                <span>
                  <span className="font-medium text-foreground">{heatmap?.totalEvents ?? 0}</span>{" "}
                  events in {shownYear}
                </span>
                <span>
                  <span className="font-medium text-foreground">{heatmap?.activeDays ?? 0}</span>{" "}
                  active days
                </span>
                {(heatmap?.longestStreak ?? 0) > 1 && (
                  <span className="flex items-center gap-1">
                    <Flame className="h-3 w-3 text-status-warning" />
                    <span className="font-medium text-foreground">{heatmap?.longestStreak}</span> day
                    streak
                  </span>
                )}
              </span>
            )}

            {/* The scale legend a sequential ramp always needs. */}
            <span className="flex items-center gap-1 text-text-subtle">
              Less
              {SHADES.map((shade, level) => (
                <span
                  key={level}
                  className={cn("h-2.5 w-2.5 rounded-[2px] border", shade)}
                  aria-hidden
                />
              ))}
              More
            </span>
          </div>
        </>
      )}
    </section>
  );
}

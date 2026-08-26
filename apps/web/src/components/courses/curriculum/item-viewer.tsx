"use client";

import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Lock,
  NotebookPen,
} from "lucide-react";
import * as React from "react";

import { lockMessage } from "@/components/courses/curriculum/access";
import { itemTypeLabel } from "@/components/courses/curriculum/item-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DisplayLessonItem } from "@/lib/types";
import { cn, formatBytes, formatDate, formatDuration } from "@/lib/utils";

interface ItemViewerProps {
  item: DisplayLessonItem;
  canManage: boolean;
  prevItem: DisplayLessonItem | null;
  nextItem: DisplayLessonItem | null;
  onNavigate: (item: DisplayLessonItem) => void;
}

export function ItemViewer({
  item,
  canManage,
  prevItem,
  nextItem,
  onNavigate,
}: ItemViewerProps) {
  /*
   * A video's player renders FIRST with the header beneath it; everything else
   * gets the header on top. The player is what the learner came for, and
   * pushing it below a title strip wastes the fold on a heading they can read
   * anyway.
   */
  const headerBelow = item.canAccess && item.itemType === "file" && item.fileType === "video";

  const header = (
    <div className="border-b border-border-strong/50 px-4 py-3 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            {itemTypeLabel(item)}
            {item.durationSeconds ? ` · ${formatDuration(item.durationSeconds)}` : ""}
            {item.fileSizeBytes ? ` · ${formatBytes(item.fileSizeBytes)}` : ""}
          </p>
          <h2 className="mt-1 text-lg font-bold tracking-tight text-foreground sm:text-xl">
            {item.displayTitle}
          </h2>
          {item.description && (
            <p className="mt-1.5 text-sm whitespace-pre-wrap text-muted-foreground">
              {item.description}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {canManage && item.isHidden && <Badge variant="warning">Hidden</Badge>}
          {canManage && item.scheduledDate && (
            <Badge variant="info">Unlocks {formatDate(item.scheduledDate)}</Badge>
          )}
          {item.freePreview && <Badge variant="success">Free preview</Badge>}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1.5">
        <NavButton
          direction="prev"
          target={prevItem}
          canManage={canManage}
          onNavigate={onNavigate}
        />
        <NavButton
          direction="next"
          target={nextItem}
          canManage={canManage}
          onNavigate={onNavigate}
        />
      </div>
    </div>
  );

  return (
    <div className="flex min-h-[calc(100vh-164px)] flex-col overflow-hidden rounded-xl border border-border-strong bg-card shadow-sm">
      {!headerBelow && header}
      <div className="min-h-0 flex-1">
        <ItemBody item={item} />
      </div>
      {headerBelow && header}
    </div>
  );
}

function NavButton({
  direction,
  target,
  canManage,
  onNavigate,
}: {
  direction: "prev" | "next";
  target: DisplayLessonItem | null;
  canManage: boolean;
  onNavigate: (item: DisplayLessonItem) => void;
}) {
  // A learner cannot jump to something the ladder refused; staff can, because
  // they are editing rather than studying.
  const reachable = Boolean(target) && (target!.canAccess || canManage);
  const Icon = direction === "prev" ? ChevronLeft : ChevronRight;

  return (
    <button
      type="button"
      disabled={!reachable}
      title={target?.displayTitle}
      onClick={() => target && onNavigate(target)}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        reachable && target && !target.completed
          ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
          : "border-border text-muted-foreground hover:bg-accent hover:text-foreground",
      )}
    >
      {direction === "prev" && <Icon className="h-4 w-4" />}
      {direction === "prev" ? "Previous" : "Next"}
      {direction === "next" && <Icon className="h-4 w-4" />}
    </button>
  );
}

function ItemBody({ item }: { item: DisplayLessonItem }) {
  if (!item.canAccess) {
    return (
      <div className="flex h-full min-h-100 flex-col items-center justify-center p-8 text-center">
        <Lock className="h-12 w-12 text-muted-foreground" />
        <h3 className="mt-3 text-lg font-semibold text-foreground">Content locked</h3>
        {/* The reason, not a generic refusal — that is what the codes are for. */}
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
          {lockMessage(item.accessReason)}
        </p>
      </div>
    );
  }

  if (item.itemType === "assessment") {
    return (
      <div className="flex h-full min-h-100 flex-col items-center justify-center gap-3 p-8 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <NotebookPen className="h-7 w-7" />
        </span>
        <h3 className="text-lg font-semibold text-foreground">{item.displayTitle}</h3>
        <p className="max-w-sm text-sm text-muted-foreground">
          {item.assessmentMode === "assignment"
            ? "An assignment opens straight into the questions — there is no timer, and submitting is what completes it."
            : "An exam is timed and deliberately started, so begin it when you are ready."}
        </p>
        {item.submissionEndsAt && (
          <p className="text-xs text-status-warning-foreground">
            Submissions close {formatDate(item.submissionEndsAt)}
          </p>
        )}
        {/* The attempt flow is the next phase; saying so beats a dead button. */}
        <Badge variant="secondary" className="mt-1">
          Taking assessments is not built yet
        </Badge>
      </div>
    );
  }

  if (!item.url) {
    return (
      <div className="flex h-full min-h-100 items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">
          {item.uploadStatus === "pending"
            ? "This file is still processing."
            : "This item has no file attached."}
        </p>
      </div>
    );
  }

  switch (item.fileType) {
    case "video":
      return (
        <video src={item.url} controls className="aspect-video w-full bg-black" />
      );

    case "audio":
      return (
        <div className="flex h-full min-h-60 items-center justify-center p-8">
          <audio src={item.url} controls className="w-full max-w-lg" />
        </div>
      );

    case "photo":
      return (
        <div className="flex h-full min-h-100 items-center justify-center bg-black/5 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary storage hosts. */}
          <img
            src={item.url}
            alt={item.displayTitle}
            className="max-h-[70vh] max-w-full object-contain"
          />
        </div>
      );

    case "document":
      // A PDF renders inline; a .docx or .md has no browser viewer, so the
      // honest thing is a download rather than an empty frame.
      return item.url.toLowerCase().endsWith(".pdf") ? (
        <iframe
          src={item.url}
          title={item.displayTitle}
          className="h-[70vh] min-h-100 w-full border-0"
        />
      ) : (
        <DownloadPanel item={item} />
      );

    default:
      return <DownloadPanel item={item} />;
  }
}

function DownloadPanel({ item }: { item: DisplayLessonItem }) {
  return (
    <div className="flex h-full min-h-100 flex-col items-center justify-center gap-3 p-8 text-center">
      <p className="text-sm font-medium text-foreground">{item.displayTitle}</p>
      <p className="text-xs text-muted-foreground">
        {itemTypeLabel(item)}
        {item.fileSizeBytes ? ` · ${formatBytes(item.fileSizeBytes)}` : ""}
      </p>
      <div className="mt-2 flex gap-2">
        <Button asChild variant="outline" size="sm">
          <a href={item.url ?? "#"} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-4 w-4" />
            Open
          </a>
        </Button>
        <Button asChild size="sm">
          <a href={item.url ?? "#"} download>
            <Download className="h-4 w-4" />
            Download
          </a>
        </Button>
      </div>
    </div>
  );
}

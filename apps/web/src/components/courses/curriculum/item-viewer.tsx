"use client";

import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  ExternalLink,
  Lock,
  NotebookPen,
  Pencil,
} from "lucide-react";
import * as React from "react";

import { lockMessage } from "@/components/courses/curriculum/access";
import {
  AssessmentPreview,
  PreviewPaperButton,
} from "@/components/courses/curriculum/assessment-preview";
import { AssessmentTaker } from "@/components/courses/curriculum/assessment-taker";
import { ItemEditor } from "@/components/courses/curriculum/item-editor";
import { itemTypeLabel } from "@/components/courses/curriculum/item-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiDelete, apiPost } from "@/lib/api-client";
import { classifyExternalUrl } from "@/lib/external-media";
import { renderMarkdown } from "@/lib/markdown";
import type { DisplayLessonItem } from "@/lib/types";
import { cn, formatBytes, formatDate, formatDuration } from "@/lib/utils";

interface ItemViewerProps {
  item: DisplayLessonItem;
  courseId: string;
  /** Fired when an attempt is handed in, so the curriculum can re-read progress. */
  onCompleted: () => void;
  canManage: boolean;
  prevItem: DisplayLessonItem | null;
  nextItem: DisplayLessonItem | null;
  onNavigate: (item: DisplayLessonItem) => void;
}

export function ItemViewer({
  item,
  courseId,
  onCompleted,
  canManage,
  prevItem,
  nextItem,
  onNavigate,
}: ItemViewerProps) {
  const [editing, setEditing] = React.useState(false);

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

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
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
        {/*
          Everything except an assessment, which is completed by submitting it —
          a button here would let someone clear a sequential gate without sitting
          the paper. Staff have no progress of their own to record.

          ⚠️ Written as "not an assessment", not "is a file". Gated on `file`
          this would give a reading no way to be completed at all, and because
          only assessments can be marked optional, a reading in a sequential
          course would become a wall nothing after it could ever pass.
        */}
        {!canManage && item.canAccess && item.itemType !== "assessment" && (
          <ReachedButton item={item} courseId={courseId} onChanged={onCompleted} />
        )}
        {/* Before this there was no way to fix a placed item at all — the only
            correction available was delete and re-add. */}
        {canManage && (
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-[calc(100vh-164px)] flex-col overflow-hidden rounded-xl border border-border-strong bg-card shadow-sm">
      {!headerBelow && header}
      <div className="min-h-0 flex-1">
        <ItemBody item={item} courseId={courseId} canManage={canManage} onCompleted={onCompleted} />
      </div>
      {headerBelow && header}

      {canManage && editing && (
        <ItemEditor
          // Keyed so opening it for another item mounts a fresh form rather
          // than carrying the previous one's values across.
          key={item.documentId}
          item={item}
          courseId={courseId}
          open
          onOpenChange={(open) => {
            if (!open) setEditing(false);
          }}
          onSaved={onCompleted}
        />
      )}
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

function ItemBody({
  item,
  courseId,
  canManage,
  onCompleted,
}: {
  item: DisplayLessonItem;
  courseId: string;
  canManage: boolean;
  onCompleted: () => void;
}) {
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
    /*
     * Staff see the paper's settings, not a Start button. An instructor opening
     * an assessment from the curriculum is inspecting the placement, and
     * starting an attempt as themselves would put a staff row in the roster.
     */
    if (canManage) {
      return <AssessmentPlacementSummary item={item} courseId={courseId} />;
    }
    return (
      <AssessmentTaker
        item={item}
        courseId={courseId}
        onFinished={onCompleted}
      />
    );
  }

  /*
   * ⚠️ Both of these sit ABOVE the `!item.url` guard below. A reading has no
   * URL by definition, so placed after it a written lesson would dead-end at
   * "This item has no file attached."
   */
  if (item.itemType === "text") {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-6 sm:px-8 sm:py-8">
        {/* Markdown compiled to React elements — never an HTML string, so what
            an author typed can never become markup. See `lib/markdown.tsx`. */}
        <div className="text-foreground">{renderMarkdown(item.textBody)}</div>
      </div>
    );
  }

  if (item.url && item.urlSource === "external") {
    return <ExternalItem item={item} url={item.url} />;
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

  /*
   * Served through this app, never straight from `item.url`. That URL points at
   * the CMS, which sends `X-Frame-Options: SAMEORIGIN` on its uploads — framing
   * a PDF from there fails with "localhost refused to connect" no matter who
   * the viewer is. It is also a public path, and the ladder that decided this
   * item was readable would not apply to anyone who copied it.
   */
  const src = `/api/courses/${courseId}/items/${item.documentId}/content`;

  switch (item.fileType) {
    case "video":
      return <video src={src} controls className="aspect-video w-full bg-black" />;

    case "audio":
      return (
        <div className="flex h-full min-h-60 items-center justify-center p-8">
          <audio src={src} controls className="w-full max-w-lg" />
        </div>
      );

    case "photo":
      return (
        <div className="flex h-full min-h-100 items-center justify-center bg-black/5 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- an authenticated
              route on this origin, not something the optimiser can fetch. */}
          <img
            src={src}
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
          src={src}
          title={item.displayTitle}
          className="h-[70vh] min-h-100 w-full border-0"
        />
      ) : (
        <DownloadPanel item={item} src={src} />
      );

    default:
      return <DownloadPanel item={item} src={src} />;
  }
}

/**
 * A library entry that points somewhere else.
 *
 * ⚠️ The URL goes straight into the `iframe`/`video`/`href` and is **never**
 * fetched by our server. The content proxy exists to keep a stored asset's
 * storage path off the browser and to strip the CMS's `X-Frame-Options`;
 * a public third-party address needs neither, and routing it through the proxy
 * would turn that endpoint into a server-side request forgery primitive.
 *
 * `classifyExternalUrl` re-checks the protocol here rather than trusting the
 * stored value — the write path validates too, but a row could predate a rule.
 */
function ExternalItem({ item, url }: { item: DisplayLessonItem; url: string }) {
  const media = classifyExternalUrl(url);

  if (!media) {
    return (
      <div className="flex h-full min-h-100 items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">This link cannot be opened.</p>
      </div>
    );
  }

  if (media.embedUrl) {
    return (
      <iframe
        src={media.embedUrl}
        title={item.displayTitle}
        className="aspect-video w-full border-0 bg-black"
        // `allowFullScreen` alone is not enough for either provider's player.
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        // The embed is a third party: keep it from reading our URL, and from
        // navigating the page it is embedded in.
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        allowFullScreen
      />
    );
  }

  if (media.kind === "media") {
    return item.fileType === "audio" ? (
      <div className="flex h-full min-h-60 items-center justify-center p-8">
        <audio src={media.url} controls className="w-full max-w-lg" />
      </div>
    ) : (
      <video src={media.url} controls className="aspect-video w-full bg-black" />
    );
  }

  // Not something we can play, so the honest thing is to say where it goes.
  return (
    <div className="flex h-full min-h-100 flex-col items-center justify-center gap-3 p-8 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
        <ExternalLink className="h-7 w-7" />
      </span>
      <p className="text-sm font-medium text-foreground">{item.displayTitle}</p>
      <p className="max-w-sm text-xs text-muted-foreground">
        This opens {media.host} in a new tab.
      </p>
      <Button asChild size="sm" className="mt-1">
        <a href={media.url} target="_blank" rel="noopener noreferrer">
          <ExternalLink className="h-4 w-4" />
          Open the link
        </a>
      </Button>
    </div>
  );
}

function DownloadPanel({ item, src }: { item: DisplayLessonItem; src: string }) {
  return (
    <div className="flex h-full min-h-100 flex-col items-center justify-center gap-3 p-8 text-center">
      <p className="text-sm font-medium text-foreground">{item.displayTitle}</p>
      <p className="text-xs text-muted-foreground">
        {itemTypeLabel(item)}
        {item.fileSizeBytes ? ` · ${formatBytes(item.fileSizeBytes)}` : ""}
      </p>
      <div className="mt-2 flex gap-2">
        <Button asChild variant="outline" size="sm">
          <a href={src} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-4 w-4" />
            Open
          </a>
        </Button>
        <Button asChild size="sm">
          {/* `download` alone cannot rename a cross-document response, so the
              disposition is asked for at the route instead. */}
          <a href={`${src}?download=1`}>
            <Download className="h-4 w-4" />
            Download
          </a>
        </Button>
      </div>
    </div>
  );
}

/**
 * What staff see instead of a Start button.
 *
 * The settings that govern the attempt, stated plainly — an instructor opening
 * an assessment needs to know what they placed, and the one thing they must not
 * be able to do here is sit it.
 */
function AssessmentPlacementSummary({
  item,
  courseId,
}: {
  item: DisplayLessonItem;
  courseId: string;
}) {
  const config = item.placementConfig;
  const [previewing, setPreviewing] = React.useState(false);

  if (previewing) {
    return (
      <AssessmentPreview
        itemId={item.documentId}
        courseId={courseId}
        title={item.displayTitle}
        onBack={() => setPreviewing(false)}
      />
    );
  }

  const rows: [string, string][] = [
    ["Type", item.assessmentMode === "assignment" ? "Assignment" : "Exam"],
    [
      "Time limit",
      config.timeLimitMinutes ? formatDuration(config.timeLimitMinutes * 60) : "None",
    ],
    ["Closes", item.submissionEndsAt ? formatDate(item.submissionEndsAt) : "No deadline"],
    ["Late submission", config.allowLate ? "Allowed" : "Not allowed"],
    ["Question order", config.shuffleQuestions ? "Shuffled per student" : "As authored"],
    ["Required", config.requiredToAttempt ? "Blocks what follows" : "Can be skipped"],
  ];

  return (
    <div className="flex h-full min-h-100 flex-col items-center justify-center gap-4 p-8">
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <NotebookPen className="h-7 w-7" />
        </span>
        <h3 className="text-lg font-semibold text-foreground">{item.displayTitle}</h3>
        <p className="max-w-sm text-sm text-muted-foreground">
          You are viewing this as staff. Students see a start screen here; their submissions appear
          under Exams &amp; assignments.
        </p>
      </div>

      <dl className="w-full max-w-sm divide-y divide-border rounded-lg border border-border">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 px-3 py-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-xs font-medium text-foreground">{value}</dd>
          </div>
        ))}
      </dl>

      {/*
       * Reading the paper is the thing staff actually came here to do, and
       * before this it was only reachable by sitting it. The preview creates no
       * attempt — see `assessment-preview.tsx`.
       */}
      <PreviewPaperButton onClick={() => setPreviewing(true)} />
    </div>
  );
}

/**
 * Marks a file item as reached.
 *
 * "Reached", not "completed": the mark records that the learner opened this, and
 * nothing here can tell whether they watched the video or scrubbed to the end.
 * Naming it honestly is what keeps the progress figures downstream honest too.
 *
 * It is a toggle rather than a one-way latch — a learner who ticked the wrong
 * row must be able to put it back, and in a sequential course an accidental tick
 * would otherwise permanently unlock what follows it.
 */
function ReachedButton({
  item,
  courseId,
  onChanged,
}: {
  item: DisplayLessonItem;
  courseId: string;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [done, setDone] = React.useState(item.completed);
  const [busy, setBusy] = React.useState(false);

  async function toggle() {
    const next = !done;
    setBusy(true);
    // Flipped first so the click feels immediate, and rolled back if the write
    // is refused — the alternative is a button that does nothing for a moment
    // on every slow connection.
    setDone(next);
    try {
      const path = `/api/courses/${courseId}/items/${item.documentId}/progress`;
      if (next) await apiPost(path, {});
      else await apiDelete(path);
      onChanged();
    } catch (error) {
      setDone(!next);
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "That did not save.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      variant={done ? "secondary" : "outline"}
      size="sm"
      disabled={busy}
      onClick={() => void toggle()}
      className="ml-auto"
    >
      {done ? <CheckCircle2 className="h-4 w-4 text-status-success" /> : <Circle className="h-4 w-4" />}
      {done ? "Reached" : "Mark as reached"}
    </Button>
  );
}

import {
  Check,
  ClipboardList,
  ExternalLink,
  File,
  FileText,
  Headphones,
  ImageIcon,
  Lock,
  NotebookPen,
  Package,
  Play,
  Table,
  Text,
} from "lucide-react";

import type { DisplayLessonItem } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * The glyph for an item's kind.
 *
 * Written as an explicit switch returning elements rather than picking a
 * component into a variable and rendering `<Icon />`. A component chosen during
 * render is a fresh identity each pass, so React remounts it — and the linter
 * is right to object.
 */
export function TypeGlyph({
  item,
  className,
}: {
  item: DisplayLessonItem;
  className?: string;
}) {
  if (item.itemType === "assessment") {
    return item.assessmentMode === "assignment" ? (
      <ClipboardList className={className} />
    ) : (
      <NotebookPen className={className} />
    );
  }

  if (item.itemType === "text") return <Text className={className} />;

  /*
   * A link that is not a player gets its own glyph. A YouTube video and an
   * uploaded mp4 are the same thing to a learner and share the play icon, but
   * "this opens somewhere else" is worth saying before they click.
   */
  if (item.urlSource === "external" && item.fileType === "others") {
    return <ExternalLink className={className} />;
  }

  switch (item.fileType) {
    case "video":
      return <Play className={className} />;
    case "audio":
      return <Headphones className={className} />;
    case "photo":
      return <ImageIcon className={className} />;
    case "document":
    case "presentation":
      return <FileText className={className} />;
    case "spreadsheet":
      return <Table className={className} />;
    case "compressed":
      return <Package className={className} />;
    default:
      return <File className={className} />;
  }
}

export function itemTypeLabel(item: DisplayLessonItem): string {
  if (item.itemType === "assessment") {
    return item.assessmentMode === "assignment" ? "Assignment" : "Exam";
  }
  if (item.itemType === "text") return "Reading";
  // Named by where it lives rather than what it is: "Link" tells a learner the
  // one thing that distinguishes it — that it leaves the course.
  if (item.urlSource === "external" && item.fileType === "others") return "Link";
  switch (item.fileType) {
    case "video":
      return "Video";
    case "audio":
      return "Audio";
    case "photo":
      return "Image";
    case "presentation":
      return "Slides";
    case "spreadsheet":
      return "Spreadsheet";
    case "compressed":
      return "Archive";
    case "document":
      return "Document";
    default:
      return "File";
  }
}

/**
 * The item's icon well.
 *
 * The tint cascade is deliberate and ordered: locked beats completed beats
 * type. A learner scanning the list needs to see *state* first — what they can
 * open and what they have finished — and only then what kind of thing it is.
 */
export function ItemIconWell({
  item,
  active,
  className,
}: {
  item: DisplayLessonItem;
  active?: boolean;
  className?: string;
}) {
  const processing = item.uploadStatus === "pending";

  const tint = !item.canAccess
    ? "bg-muted text-muted-foreground"
    : item.completed
      ? "bg-status-success-soft text-status-success-foreground"
      : active || item.itemType !== "file" || item.fileType === "video"
        ? "bg-primary/15 text-primary"
        : "bg-muted text-muted-foreground";

  return (
    <span
      className={cn(
        "flex aspect-video w-12 shrink-0 items-center justify-center overflow-hidden rounded",
        tint,
        className,
      )}
    >
      {item.thumbnailUrl && item.canAccess ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary storage hosts.
        <img src={item.thumbnailUrl} alt="" className="h-full w-full object-cover" />
      ) : !item.canAccess ? (
        <Lock className="h-3.5 w-3.5" />
      ) : item.completed ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <TypeGlyph item={item} className={cn("h-3.5 w-3.5", processing && "opacity-50")} />
      )}
    </span>
  );
}

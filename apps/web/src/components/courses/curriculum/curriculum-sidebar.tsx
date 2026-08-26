"use client";

import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  Lock,
  Pencil,
  Plus,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import * as React from "react";

import { LOCK_LABEL } from "@/components/courses/curriculum/access";
import { ItemIconWell, itemTypeLabel } from "@/components/courses/curriculum/item-icon";
import { Input } from "@/components/ui/input";
import type { DisplayLesson, DisplayLessonItem } from "@/lib/types";
import { cn, formatDate, formatDuration } from "@/lib/utils";

interface CurriculumSidebarProps {
  lessons: DisplayLesson[];
  activeItemId: string | null;
  canManage: boolean;
  busy: boolean;
  onSelectItem: (item: DisplayLessonItem) => void;
  onAddLesson: (name: string) => void;
  onRenameLesson: (lessonId: string, name: string) => void;
  onDeleteLesson: (lesson: DisplayLesson) => void;
  onToggleLessonHidden: (lesson: DisplayLesson) => void;
  onAddItem: (lessonId: string) => void;
  onDeleteItem: (item: DisplayLessonItem, lessonId: string) => void;
  onMoveLesson: (lessonId: string, toIndex: number) => void;
  onMoveItem: (lessonId: string, itemId: string, toIndex: number) => void;
}

/**
 * A drill-down, not a nested accordion.
 *
 * The list shows lessons; picking one replaces the list with that lesson's
 * items and a back button. Nesting both levels at once produces a column too
 * narrow to read either in, at the width this rail actually gets.
 */
export function CurriculumSidebar(props: CurriculumSidebarProps) {
  const { lessons, canManage } = props;
  const [openLessonId, setOpenLessonId] = React.useState<string | null>(null);

  // A lesson can be deleted while open. Falling back to the list beats holding
  // a reference to something that no longer exists.
  const openLesson = lessons.find((lesson) => lesson.documentId === openLessonId) ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-border/60">
        {openLesson ? (
          <button
            type="button"
            onClick={() => setOpenLessonId(null)}
            className="flex w-full min-w-0 cursor-pointer items-center gap-2 px-3 py-3 text-left transition-colors hover:bg-accent/40"
          >
            <ArrowLeft className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="line-clamp-1 text-sm font-semibold">{openLesson.name}</span>
          </button>
        ) : (
          <div className="px-3 py-3">
            <p className="text-sm font-semibold text-foreground">Curriculum</p>
            <p className="text-[11px] text-muted-foreground">
              {lessons.length} {lessons.length === 1 ? "lesson" : "lessons"}
            </p>
          </div>
        )}
      </div>

      <div className="scrollbar-hidden min-h-0 flex-1 overflow-y-auto">
        {openLesson ? (
          <ItemList lesson={openLesson} {...props} />
        ) : (
          <LessonList {...props} onOpenLesson={setOpenLessonId} />
        )}
      </div>

      {canManage && !openLesson && <AddLessonRow onAdd={props.onAddLesson} busy={props.busy} />}
    </div>
  );
}

function LessonList({
  lessons,
  canManage,
  busy,
  onOpenLesson,
  onRenameLesson,
  onDeleteLesson,
  onToggleLessonHidden,
  onMoveLesson,
}: CurriculumSidebarProps & { onOpenLesson: (id: string) => void }) {
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [draftName, setDraftName] = React.useState("");

  if (lessons.length === 0) {
    return (
      <div className="px-4 py-12 text-center">
        <BookOpen className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm font-medium text-foreground">No lessons yet</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {canManage
            ? "Add one below to start building the curriculum."
            : "This course has no published lessons."}
        </p>
      </div>
    );
  }

  return (
    <ul>
      {lessons.map((lesson, index) => {
        const done = lesson.items.filter((item) => item.completed).length;
        const total = lesson.items.length;
        const duration = lesson.items.reduce(
          (sum, item) => sum + (item.durationSeconds ?? 0),
          0,
        );

        if (renamingId === lesson.documentId) {
          return (
            <li key={lesson.documentId}>
              <form
                className="flex items-center gap-1.5 border-b border-border/50 bg-primary/5 px-2.5 py-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const name = draftName.trim();
                  if (name) onRenameLesson(lesson.documentId, name);
                  setRenamingId(null);
                }}
              >
                <Input
                  value={draftName}
                  autoFocus
                  onChange={(event) => setDraftName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setRenamingId(null);
                  }}
                  className="h-8 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setRenamingId(null)}
                  aria-label="Cancel"
                  className="shrink-0 cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            </li>
          );
        }

        return (
          <li
            key={lesson.documentId}
            className="group flex items-stretch border-b border-border/50 transition-colors hover:bg-accent/40"
          >
            {canManage && (
              <div className="flex flex-col justify-center gap-0.5 pl-1.5">
                <button
                  type="button"
                  disabled={index === 0 || busy}
                  onClick={() => onMoveLesson(lesson.documentId, index - 1)}
                  aria-label="Move up"
                  className="cursor-pointer text-muted-foreground/50 transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <GripVertical className="h-4 w-4 rotate-180" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => onOpenLesson(lesson.documentId)}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-2.5 py-3 text-left"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "line-clamp-1 text-sm font-semibold wrap-anywhere",
                    total > 0 && done === total
                      ? "text-primary/60"
                      : done > 0
                        ? "text-primary"
                        : "text-foreground",
                  )}
                >
                  {lesson.name}
                </span>
                <span className="mt-0.5 block text-[11px] text-muted-foreground">
                  {done > 0 ? `${done} done of ${total}` : `${total} ${total === 1 ? "item" : "items"}`}
                  {duration > 0 && ` · ${formatDuration(duration)}`}
                  {lesson.isHidden && " · Hidden"}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>

            {canManage && (
              <div className="flex items-center gap-0.5 pr-1.5">
                <IconButton
                  label={lesson.isHidden ? "Show lesson" : "Hide lesson"}
                  disabled={busy}
                  onClick={() => onToggleLessonHidden(lesson)}
                >
                  {lesson.isHidden ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </IconButton>
                <IconButton
                  label="Rename"
                  disabled={busy}
                  onClick={() => {
                    setDraftName(lesson.name);
                    setRenamingId(lesson.documentId);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </IconButton>
                <IconButton label="Delete" danger disabled={busy} onClick={() => onDeleteLesson(lesson)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </IconButton>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ItemList({
  lesson,
  activeItemId,
  canManage,
  busy,
  onSelectItem,
  onAddItem,
  onDeleteItem,
  onMoveItem,
}: CurriculumSidebarProps & { lesson: DisplayLesson }) {
  return (
    <>
      <ul>
        {lesson.items.map((item, index) => {
          const active = activeItemId === item.documentId;
          const lockLabel = item.canAccess ? null : LOCK_LABEL[item.accessReason];

          return (
            <li
              key={item.documentId}
              className={cn(
                "group flex items-center gap-2 border-b border-border/50 px-2.5 py-2 transition-colors",
                active && "bg-primary/15",
                item.canAccess
                  ? "hover:bg-accent/40"
                  : "opacity-60",
              )}
            >
              {canManage && (
                <button
                  type="button"
                  disabled={index === 0 || busy}
                  onClick={() => onMoveItem(lesson.documentId, item.documentId, index - 1)}
                  aria-label="Move up"
                  className="shrink-0 cursor-pointer text-muted-foreground/50 transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <GripVertical className="h-4 w-4 rotate-180" />
                </button>
              )}

              <button
                type="button"
                // Staff can always open an item to edit it; a learner cannot
                // open what the access ladder refused.
                disabled={!item.canAccess && !canManage}
                onClick={() => onSelectItem(item)}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2 text-left",
                  item.canAccess || canManage ? "cursor-pointer" : "cursor-not-allowed",
                )}
              >
                <ItemIconWell item={item} active={active} />
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "line-clamp-1 text-sm font-medium",
                      active
                        ? "text-primary"
                        : item.completed
                          ? "text-primary/60"
                          : "text-foreground",
                    )}
                  >
                    {item.displayTitle}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    {itemTypeLabel(item)}
                    {item.durationSeconds ? ` · ${formatDuration(item.durationSeconds)}` : ""}
                  </span>
                </span>

                <span className="flex shrink-0 items-center gap-1">
                  {item.scheduledDate && (
                    <span
                      title={`Unlocks ${formatDate(item.scheduledDate)}`}
                      className="inline-flex items-center gap-0.5 rounded-full bg-status-info-soft px-1.5 py-0.5 text-[10px] font-semibold text-status-info-foreground"
                    >
                      <CalendarClock className="h-3 w-3" />
                    </span>
                  )}
                  {item.freePreview && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-status-success-soft px-1.5 py-0.5 text-[10px] font-semibold text-status-success-foreground">
                      <Tag className="h-3 w-3" />
                      Free
                    </span>
                  )}
                  {item.isHidden && (
                    <span className="inline-flex items-center rounded-full bg-status-warning-soft px-1.5 py-0.5 text-[10px] font-semibold text-status-warning-foreground">
                      Hidden
                    </span>
                  )}
                  {lockLabel && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground">
                      <Lock className="h-3 w-3" />
                      {lockLabel}
                    </span>
                  )}
                </span>
              </button>

              {canManage && (
                <IconButton
                  label="Remove from lesson"
                  danger
                  disabled={busy}
                  onClick={() => onDeleteItem(item, lesson.documentId)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </IconButton>
              )}
            </li>
          );
        })}
      </ul>

      {lesson.items.length === 0 && (
        <p className="px-4 py-10 text-center text-xs text-muted-foreground">
          Nothing in this lesson yet.
        </p>
      )}

      {canManage && (
        <button
          type="button"
          disabled={busy}
          onClick={() => onAddItem(lesson.documentId)}
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 border-b border-border/50 py-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-primary/5 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Add content
        </button>
      )}
    </>
  );
}

function AddLessonRow({ onAdd, busy }: { onAdd: (name: string) => void; busy: boolean }) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");

  if (!open) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => setOpen(true)}
        className="flex w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 border-t border-border/50 py-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-primary/5 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Plus className="h-4 w-4" />
        Add lesson
      </button>
    );
  }

  return (
    <form
      className="flex shrink-0 items-center gap-1.5 border-t border-border/50 bg-primary/5 px-2.5 py-2"
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) return;
        onAdd(trimmed);
        setName("");
        setOpen(false);
      }}
    >
      <Input
        value={name}
        autoFocus
        placeholder="Lesson name"
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            setName("");
          }
        }}
        className="h-8 text-sm"
      />
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          setName("");
        }}
        aria-label="Cancel"
        className="shrink-0 cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </form>
  );
}

function IconButton({
  label,
  danger,
  disabled,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "shrink-0 cursor-pointer rounded p-1 text-muted-foreground transition-colors",
        danger ? "hover:bg-destructive/10 hover:text-destructive" : "hover:bg-muted hover:text-foreground",
        "disabled:cursor-not-allowed disabled:opacity-40",
      )}
    >
      {children}
    </button>
  );
}

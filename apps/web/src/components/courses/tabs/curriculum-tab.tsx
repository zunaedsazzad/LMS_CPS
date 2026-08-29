"use client";

import { BookOpen, Lock, Plus, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { AddItemForm } from "@/components/courses/curriculum/add-item-form";
import { CurriculumSidebar } from "@/components/courses/curriculum/curriculum-sidebar";
import { ItemViewer } from "@/components/courses/curriculum/item-viewer";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiDelete, apiPatch, apiPost, apiPut } from "@/lib/api-client";
import type { CourseDetail } from "@/lib/queries/course-detail";
import type { CurriculumPermissions } from "@/lib/queries/curriculum";
import type { DisplayLesson, DisplayLessonItem } from "@/lib/types";

/**
 * What the left column is showing.
 *
 * A discriminated union rather than a handful of booleans: "viewing an item"
 * and "adding one" are mutually exclusive states, and separate flags allow
 * combinations that have no meaning and no markup.
 */
type Panel =
  | { type: "none" }
  | { type: "view"; itemId: string }
  | { type: "add-item"; lessonId: string };

interface CurriculumTabProps {
  course: CourseDetail;
  lessons: DisplayLesson[];
  permissions: CurriculumPermissions;
  navbarHeight: number;
  isVisible: boolean;
  onGoToAbout: () => void;
}

export function CurriculumTab({
  course,
  lessons,
  permissions,
  navbarHeight,
  isVisible,
  onGoToAbout,
}: CurriculumTabProps) {
  const router = useRouter();
  const toast = useToast();
  const [panel, setPanel] = React.useState<Panel>({ type: "none" });
  const [busy, setBusy] = React.useState(false);
  const [deletingLesson, setDeletingLesson] = React.useState<DisplayLesson | null>(null);

  const canManage = permissions.capabilities["curriculum.manage"];

  /*
   * The flat run of items, in lesson order then item order. Prev/next walk
   * this rather than the lesson they happen to sit in — a learner moving
   * through a course crosses lesson boundaries without thinking about it.
   */
  const flatItems = React.useMemo(
    () => lessons.flatMap((lesson) => lesson.items),
    [lessons],
  );

  const viewedItem =
    panel.type === "view"
      ? (flatItems.find((item) => item.documentId === panel.itemId) ?? null)
      : null;

  /*
   * A panel pointing at something that no longer exists resolves to `none`
   * rather than being cleared by an effect — the item may have been deleted, or
   * the lesson holding it may have gone with it.
   */
  const activePanel: Panel =
    panel.type === "view" && !viewedItem
      ? { type: "none" }
      : panel.type === "add-item" &&
          !lessons.some((lesson) => lesson.documentId === panel.lessonId)
        ? { type: "none" }
        : panel;

  const viewedIndex = viewedItem ? flatItems.indexOf(viewedItem) : -1;

  /** Refetches the shaped tree; the server owns access, so it must re-run. */
  const refresh = React.useCallback(() => router.refresh(), [router]);

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true);
    try {
      await action();
      refresh();
    } catch (error) {
      toast.add("error", error instanceof ApiClientError ? error.message : failure);
    } finally {
      setBusy(false);
    }
  }

  const addLesson = (name: string) =>
    run(async () => {
      await apiPost(`/api/courses/${course.documentId}/lessons`, { name });
      toast.add("success", `Added “${name}”.`);
    }, "Could not add that lesson.");

  const renameLesson = (lessonId: string, name: string) =>
    run(
      () => apiPatch(`/api/courses/${course.documentId}/lessons/${lessonId}`, { name }),
      "Could not rename that lesson.",
    );

  const toggleLessonHidden = (lesson: DisplayLesson) =>
    run(
      () =>
        apiPatch(`/api/courses/${course.documentId}/lessons/${lesson.documentId}`, {
          isHidden: !lesson.isHidden,
        }),
      "Could not change that lesson's visibility.",
    );

  const deleteLesson = (lesson: DisplayLesson) =>
    run(async () => {
      const result = await apiDelete<{ itemsRemoved: number }>(
        `/api/courses/${course.documentId}/lessons/${lesson.documentId}`,
      );
      setDeletingLesson(null);
      setPanel({ type: "none" });
      toast.add(
        "success",
        result.itemsRemoved > 0
          ? `Deleted “${lesson.name}” and ${result.itemsRemoved} ${
              result.itemsRemoved === 1 ? "item" : "items"
            }.`
          : `Deleted “${lesson.name}”.`,
      );
    }, "Could not delete that lesson.");

  const deleteItem = (item: DisplayLessonItem) =>
    run(async () => {
      await apiDelete(`/api/courses/${course.documentId}/items/${item.documentId}`);
      if (panel.type === "view" && panel.itemId === item.documentId) {
        setPanel({ type: "none" });
      }
      // The library file survives — only this placement of it is gone.
      toast.add("success", `Removed “${item.displayTitle}” from the lesson.`);
    }, "Could not remove that item.");

  const moveLesson = (lessonId: string, toIndex: number) =>
    run(
      () => apiPut(`/api/courses/${course.documentId}/lessons/reorder`, { lessonId, toIndex }),
      "Could not reorder those lessons.",
    );

  const moveItem = (lessonId: string, itemId: string, toIndex: number) =>
    run(
      () =>
        apiPut(`/api/courses/${course.documentId}/items/reorder`, {
          lessonId,
          itemId,
          toIndex,
        }),
      "Could not reorder those items.",
    );

  const activeLesson =
    activePanel.type === "add-item"
      ? lessons.find((lesson) => lesson.documentId === activePanel.lessonId)
      : undefined;

  return (
    <>
      {/*
       * The curriculum re-creates the page's own 1fr/sidebar split inside
       * itself, which is why the page collapsed to one column for this tab:
       * the lesson rail takes the slot the course sidebar would have had.
       */}
      <div className="grid gap-8 md:grid-cols-[1fr_350px] md:items-start lg:grid-cols-[1fr_400px]">
        <div className="min-w-0">
          {activePanel.type === "add-item" && activeLesson ? (
            <AddItemForm
              // Keyed so switching lessons starts a genuinely fresh form
              // rather than carrying the previous lesson's draft across.
              key={activeLesson.documentId}
              courseId={course.documentId}
              lessonId={activeLesson.documentId}
              lessonName={activeLesson.name}
              onCancel={() => setPanel({ type: "none" })}
              onPlaced={() => {
                setPanel({ type: "none" });
                refresh();
              }}
            />
          ) : activePanel.type === "view" && viewedItem ? (
            <ItemViewer
              item={viewedItem}
              courseId={course.documentId}
              canManage={canManage}
              // Submitting completes the item, which can unlock the next one in
              // a sequential course — so the tree is re-read, not patched.
              onCompleted={refresh}
              prevItem={viewedIndex > 0 ? flatItems[viewedIndex - 1] : null}
              nextItem={viewedIndex >= 0 ? (flatItems[viewedIndex + 1] ?? null) : null}
              onNavigate={(item) => setPanel({ type: "view", itemId: item.documentId })}
            />
          ) : (
            <EmptyPanel
              lessons={lessons}
              canManage={canManage}
              isEnrolled={permissions.isEnrolled}
              hasAccess={permissions.hasValidAccess}
              onGoToAbout={onGoToAbout}
            />
          )}
        </div>

        <div
          className="hidden md:sticky md:z-30 md:block"
          style={{ top: navbarHeight + 60 }}
        >
          <div
            className="flex flex-col overflow-hidden rounded-xl border border-border-strong bg-secondary shadow-sm"
            style={{
              maxHeight: `calc(100vh - ${navbarHeight + 100}px)`,
              minHeight: "calc(100vh - 164px)",
            }}
          >
            <CurriculumSidebar
              lessons={lessons}
              activeItemId={activePanel.type === "view" ? activePanel.itemId : null}
              canManage={canManage}
              busy={busy}
              onSelectItem={(item) => setPanel({ type: "view", itemId: item.documentId })}
              onAddLesson={addLesson}
              onRenameLesson={renameLesson}
              onDeleteLesson={setDeletingLesson}
              onToggleLessonHidden={toggleLessonHidden}
              onAddItem={(lessonId) => setPanel({ type: "add-item", lessonId })}
              onDeleteItem={(item) => void deleteItem(item)}
              onMoveLesson={moveLesson}
              onMoveItem={moveItem}
            />
          </div>
        </div>
      </div>

      {/* Below `md` the rail has nowhere to sit, so it becomes the page. */}
      <div className="mt-6 overflow-hidden rounded-xl border border-border-strong bg-secondary md:hidden">
        <CurriculumSidebar
          lessons={lessons}
          activeItemId={activePanel.type === "view" ? activePanel.itemId : null}
          canManage={canManage}
          busy={busy}
          onSelectItem={(item) => setPanel({ type: "view", itemId: item.documentId })}
          onAddLesson={addLesson}
          onRenameLesson={renameLesson}
          onDeleteLesson={setDeletingLesson}
          onToggleLessonHidden={toggleLessonHidden}
          onAddItem={(lessonId) => setPanel({ type: "add-item", lessonId })}
          onDeleteItem={(item) => void deleteItem(item)}
          onMoveLesson={moveLesson}
          onMoveItem={moveItem}
        />
      </div>

      <ConfirmDialog
        open={Boolean(deletingLesson)}
        onOpenChange={(open) => !open && setDeletingLesson(null)}
        title={`Delete “${deletingLesson?.name}”?`}
        busy={busy}
        confirmLabel="Delete lesson"
        onConfirm={() => deletingLesson && void deleteLesson(deletingLesson)}
        description={
          <div className="space-y-2">
            <p>
              This deletes the lesson and removes every item in it, along with any completions
              of those items.
            </p>
            {(deletingLesson?.items.length ?? 0) > 0 && (
              <p className="text-xs text-status-warning-foreground">
                {deletingLesson?.items.length}{" "}
                {deletingLesson?.items.length === 1 ? "item" : "items"} will be removed. The
                library files themselves are not deleted.
              </p>
            )}
          </div>
        }
      />

      {/* `isVisible` is threaded through so a future player can pause rather
          than unmount when the tab is switched away from. */}
      <span hidden aria-hidden="true" data-visible={isVisible} />
    </>
  );
}

function EmptyPanel({
  lessons,
  canManage,
  isEnrolled,
  hasAccess,
  onGoToAbout,
}: {
  lessons: DisplayLesson[];
  canManage: boolean;
  isEnrolled: boolean;
  hasAccess: boolean;
  onGoToAbout: () => void;
}) {
  const hasContent = lessons.some((lesson) => lesson.items.length > 0);

  return (
    <div className="flex min-h-[calc(100vh-164px)] flex-col justify-center rounded-xl border border-border bg-card p-6 shadow-sm">
      <div className="flex grow flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/20 px-8 py-16 text-center">
        {lessons.length === 0 && canManage ? (
          <>
            <span className="relative flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10 ring-2 ring-primary/20">
              <BookOpen className="h-10 w-10 text-primary/50" />
              <span className="absolute -right-1 -bottom-1 flex h-7 w-7 items-center justify-center rounded-full bg-primary shadow-lg">
                <Plus className="h-4 w-4 text-primary-foreground" />
              </span>
            </span>
            <h3 className="mt-5 text-lg font-semibold text-foreground">
              Start with a lesson
            </h3>
            <p className="mt-2 max-w-sm text-sm text-muted-foreground">
              Lessons are the sections of your course. Add one on the right, then place files
              from the content library into it.
            </p>
          </>
        ) : isEnrolled && !hasAccess ? (
          <>
            <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10 ring-2 ring-primary/20">
              <Lock className="h-10 w-10 text-primary/50" />
            </span>
            <h3 className="mt-5 text-lg font-semibold text-foreground">Your enrolment is paused</h3>
            <p className="mt-2 max-w-sm text-sm text-muted-foreground">
              The lessons are locked until an administrator resumes it.
            </p>
          </>
        ) : !hasContent ? (
          <>
            <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10 ring-2 ring-primary/20">
              <BookOpen className="h-10 w-10 text-primary/50" />
            </span>
            <h3 className="mt-5 text-lg font-semibold text-foreground">Nothing here yet</h3>
            <p className="mt-2 max-w-sm text-sm text-muted-foreground">
              This course has no lessons you can open yet. Check back soon.
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={onGoToAbout}>
              Read about the course
            </Button>
          </>
        ) : (
          <>
            <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10 ring-2 ring-primary/20">
              <Sparkles className="h-10 w-10 text-primary/50" />
            </span>
            <h3 className="mt-5 text-lg font-semibold text-foreground">Pick something to open</h3>
            <p className="mt-2 max-w-sm text-sm text-muted-foreground">
              Choose a lesson on the right, then an item inside it.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

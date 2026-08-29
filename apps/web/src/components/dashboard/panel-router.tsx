"use client";

import { Construction } from "lucide-react";
import * as React from "react";

import type { DashboardViewer } from "@/components/dashboard/dashboard-shell";
import { AssessmentsPanel } from "@/components/dashboard/panels/assessments-panel";
import { BlogPanel } from "@/components/dashboard/panels/blog-panel";
import { CoursesPanel } from "@/components/dashboard/panels/courses-panel";
import { GradingPanel } from "@/components/dashboard/panels/grading-panel";
import { InstructorsPanel } from "@/components/dashboard/panels/instructors-panel";
import { ProgressWorkspace } from "@/components/dashboard/panels/progress-workspace";
import { StudentsPanel } from "@/components/dashboard/panels/students-panel";
import { LibraryPanel } from "@/components/dashboard/panels/library-panel";
import { OverviewPanel } from "@/components/dashboard/panels/overview-panel";
import { ProfilePanel } from "@/components/dashboard/panels/profile-panel";
import { UsersPanel } from "@/components/dashboard/panels/users-panel";
import type { MenuActionId, MenuItemId, MenuLeaf, PendingAction } from "@/lib/dashboard-menu";
import { canEnrolStudents } from "@/lib/permissions";
import { cn } from "@/lib/utils";

interface PanelRouterProps {
  className?: string;
  viewer: DashboardViewer;
  selectedItem: MenuLeaf | null;
  selectedItemId: MenuItemId | null;
  pendingAction: PendingAction | null;
  onConsumeAction: (id: MenuActionId) => void;
  onSelect: (id: MenuItemId) => void;
}

/**
 * Panels that draw their own header. Everything else gets the sticky one below.
 * A list panel's search row and column headings already say where you are;
 * stacking a title strip on top of them wastes the first 60px of every screen.
 */
const SELF_HEADED = new Set<MenuItemId>([
  "overview",
  "manage-courses",
  "batches",
  "courses",
  "contents",
  "assessment-management",
  "my-progress",
  "students-by-course",
  "exam-grading",
  "assignment-grading",
  "manage-users",
  "manage-students",
  "manage-instructors",
  "manage-blog",
]);

export function PanelRouter({
  className,
  viewer,
  selectedItem,
  selectedItemId,
  pendingAction,
  onConsumeAction,
  onSelect,
}: PanelRouterProps) {
  const scrollRef = React.useRef<HTMLDivElement>(null);

  // A new panel starts at the top. Without this it inherits the previous
  // panel's scroll offset and opens halfway down its own list.
  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [selectedItemId]);

  const showHeader = selectedItemId !== null && !SELF_HEADED.has(selectedItemId);

  return (
    <section className={cn("flex min-h-0 flex-col overflow-hidden bg-card", className)}>
      {showHeader && selectedItem && (
        <header className="sticky top-0 z-20 border-b border-border-strong bg-surface-panel/95 px-2.5 py-2 backdrop-blur md:px-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-strong bg-secondary text-foreground">
              <selectedItem.icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-xs font-semibold text-foreground sm:text-sm">
                {selectedItem.label}
              </h2>
              <p className="line-clamp-1 text-[11px] leading-snug text-text-subtle sm:line-clamp-2 sm:text-xs">
                {selectedItem.description}
              </p>
            </div>
          </div>
        </header>
      )}

      <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col overscroll-contain">
        <Panel
          viewer={viewer}
          selectedItem={selectedItem}
          selectedItemId={selectedItemId}
          pendingAction={pendingAction}
          onConsumeAction={onConsumeAction}
          onSelect={onSelect}
        />
      </div>
    </section>
  );
}

function Panel({
  viewer,
  selectedItem,
  selectedItemId,
  pendingAction,
  onConsumeAction,
  onSelect,
}: Omit<PanelRouterProps, "className">) {
  switch (selectedItemId) {
    case "overview":
      return <OverviewPanel viewer={viewer} onSelect={onSelect} />;

    /*
     * Three separate cases on purpose. They render the same component, but as
     * distinct elements with distinct keys so switching between them MOUNTS a
     * fresh panel: `type` and `scope` seed internal state (filters, page,
     * sort) that a live prop change would not re-seed.
     */
    case "manage-courses":
      return <CoursesPanel key="manage-courses" viewer={viewer} type="course" scope="managed" pendingAction={pendingAction} onConsumeAction={onConsumeAction} />;
    case "batches":
      return <CoursesPanel key="batches" viewer={viewer} type="batch" scope="managed" pendingAction={pendingAction} onConsumeAction={onConsumeAction} />;
    case "courses":
      // A learner's list spans both types deliberately: course-versus-batch is
      // a staff filing decision and means nothing to the person studying it.
      return <CoursesPanel key="my-courses" viewer={viewer} type={null} scope="enrolled" pendingAction={pendingAction} onConsumeAction={onConsumeAction} />;

    case "contents":
      return <LibraryPanel />;

    case "assessment-management":
      return <AssessmentsPanel />;

    /*
     * Two cases, two keys, one component. Exams and assignments are separate
     * jobs on separate screens, and mounting fresh means switching between them
     * does not carry the other's roster, filter or open attempt across.
     */
    case "exam-grading":
      return <GradingPanel key="exam-grading" mode="exam" />;
    case "assignment-grading":
      return <GradingPanel key="assignment-grading" mode="assignment" />;

    case "my-progress":
      return (
        <ProgressWorkspace
          userId={viewer.id}
          heading="My progress"
          subheading="Items you have opened, assessments you have sat, and when you were working."
        />
      );

    /*
     * Two cases, two keys, one component — the same shape as the courses
     * panel above. `scope` seeds internal state (which course is open, which
     * learner), so switching between them must MOUNT rather than re-render.
     *
     * Only an Admin gets the enrol affordance: a Content Manager reads the
     * roster and does not set it.
     */
    case "students-by-course":
      return (
        <StudentsPanel
          key="students-by-course"
          scope="by-course"
          canEnrol={canEnrolStudents(viewer.role)}
          pendingAction={pendingAction}
          onConsumeAction={onConsumeAction}
        />
      );
    case "manage-students":
      return (
        <StudentsPanel
          key="manage-students"
          scope="platform"
          canEnrol={canEnrolStudents(viewer.role)}
          pendingAction={pendingAction}
          onConsumeAction={onConsumeAction}
        />
      );

    case "manage-blog":
      return <BlogPanel pendingAction={pendingAction} onConsumeAction={onConsumeAction} />;

    case "manage-instructors":
      return <InstructorsPanel />;

    case "manage-users":
      return <UsersPanel viewerId={viewer.id} />;

    case "profile":
      return <ProfilePanel viewer={viewer} />;

    default:
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Construction className="h-6 w-6" />
          </span>
          <h2 className="text-lg font-semibold text-foreground">
            {selectedItem?.label ?? "Coming soon"}
          </h2>
          <p className="max-w-sm text-sm text-text-subtle">
            {selectedItem?.description ?? "This section is not built yet."}
          </p>
        </div>
      );
  }
}

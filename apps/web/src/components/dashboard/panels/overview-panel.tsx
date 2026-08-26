"use client";

import {
  BookOpen,
  FileStack,
  GraduationCap,
  LayoutDashboard,
  Library,
  Sparkles,
  Users,
} from "lucide-react";
import * as React from "react";

import type { DashboardViewer } from "@/components/dashboard/dashboard-shell";
import { BandHeading, OverviewStats } from "@/components/dashboard/panel-shell";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api-client";
import type { MenuItemId } from "@/lib/dashboard-menu";
import { ROLE_DESCRIPTION, ROLE_LABEL } from "@/lib/permissions";
import type { CourseCardData } from "@/lib/types";

interface OverviewData {
  courses: number;
  students: number;
  files: number;
  recentCourses: CourseCardData[];
}

/** Greets by time of day — a dashboard opened at 7am should not say "evening". */
function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function OverviewPanel({
  viewer,
  onSelect,
}: {
  viewer: DashboardViewer;
  onSelect: (id: MenuItemId) => void;
}) {
  const [data, setData] = React.useState<OverviewData | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    apiGet<{ data: OverviewData }>("/api/overview")
      .then((response) => {
        if (!cancelled) setData(response.data);
      })
      .catch(() => {
        // The overview is a summary, not a gate. If it cannot load, the panel
        // still shows the masthead and the quick links that actually navigate.
        if (!cancelled) setData({ courses: 0, students: 0, files: 0, recentCourses: [] });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const isStaff = viewer.role !== "student";
  const firstName = viewer.name?.split(" ")[0] ?? viewer.email.split("@")[0];

  const quickLinks: { id: MenuItemId; label: string }[] =
    viewer.role === "admin"
      ? [
          { id: "manage-courses", label: "Courses" },
          { id: "manage-students", label: "Students" },
          { id: "contents", label: "Library" },
          { id: "manage-users", label: "Users" },
        ]
      : viewer.role === "content_manager"
        ? [
            { id: "manage-courses", label: "Courses" },
            { id: "contents", label: "Library" },
            { id: "assessment-management", label: "Assessments" },
          ]
        : viewer.role === "instructor"
          ? [
              { id: "manage-courses", label: "My courses" },
              { id: "exam-grading", label: "Grading" },
            ]
          : [{ id: "courses", label: "My courses" }];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1 lg:px-2">
      <div className="relative isolate -mx-1 mb-1 overflow-hidden px-1 py-6 lg:-mx-2 lg:mb-2 lg:px-2">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-br from-primary/10 via-transparent to-transparent"
        />
        <div className="px-3 sm:px-5">
          <span className="inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold tracking-wider text-primary uppercase">
            {ROLE_LABEL[viewer.role]}
          </span>
          <h1 className="mt-2 text-xl font-bold text-foreground sm:text-2xl">
            {greeting()}, <span className="text-primary">{firstName}</span>
          </h1>
          <p className="mt-1 max-w-xl text-sm text-text-subtle">
            {ROLE_DESCRIPTION[viewer.role]}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {quickLinks.map((link) => (
              <Button
                key={link.id}
                variant="outline"
                size="sm"
                onClick={() => onSelect(link.id)}
                className="h-8"
              >
                {link.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-card">
        <BandHeading title="At a glance" icon={LayoutDashboard} />
        <OverviewStats
          columns={3}
          stats={
            isStaff
              ? [
                  {
                    label: viewer.role === "instructor" ? "My courses" : "Courses",
                    value: data?.courses ?? "—",
                    icon: Library,
                    accent: "primary",
                  },
                  {
                    label: "Students",
                    value: data?.students ?? "—",
                    icon: Users,
                    accent: "sky",
                    detail: "enrolled across them",
                  },
                  {
                    label: "Library files",
                    value: data?.files ?? "—",
                    icon: FileStack,
                    accent: "violet",
                  },
                ]
              : [
                  {
                    label: "Enrolled",
                    value: data?.courses ?? "—",
                    icon: GraduationCap,
                    accent: "primary",
                    onClick: () => onSelect("courses"),
                  },
                  {
                    label: "Lessons",
                    value: data?.files ?? "—",
                    icon: BookOpen,
                    accent: "sky",
                    detail: "available to you",
                  },
                ]
          }
        />
      </div>

      {data && data.recentCourses.length > 0 && (
        <div className="mt-2 bg-card">
          <BandHeading
            title={isStaff ? "Recently added" : "Continue learning"}
            icon={Sparkles}
            count={data.recentCourses.length}
          />
          <ul className="divide-y divide-border">
            {data.recentCourses.map((course) => (
              <li key={course.documentId}>
                <a
                  href={`/courses/${course.slug || course.documentId}`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40 sm:px-6"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <BookOpen className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {course.name}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
                      {course.lessonCount} lessons · {course.enrolledStudentsCount} students
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

"use client";

import { ChevronLeft, ChevronRight, GraduationCap } from "lucide-react";
import * as React from "react";

import { AboutTab } from "@/components/courses/tabs/about-tab";
import { CurriculumTab } from "@/components/courses/tabs/curriculum-tab";
import { InstructorsTab } from "@/components/courses/tabs/instructors-tab";
import { CourseEditDialog } from "@/components/courses/course-edit-dialog";
import { CourseSidebar } from "@/components/courses/course-sidebar";
import { Reveal } from "@/components/ui/reveal";
import { useNow } from "@/lib/hooks";
import type { CurriculumPermissions, CurriculumStats } from "@/lib/queries/curriculum";
import type { CourseDetail, CourseInstructor } from "@/lib/queries/course-detail";
import type { UserRole } from "@/lib/permissions";
import type { DisplayLesson } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface DetailViewer {
  id: string;
  name: string | null;
  role: UserRole;
}

interface CourseDetailViewProps {
  course: CourseDetail;
  lessons: DisplayLesson[];
  stats: CurriculumStats;
  permissions: CurriculumPermissions;
  instructors: CourseInstructor[];
  viewer: DetailViewer | null;
  /** The server's clock at render time; the shared clock starts from it. */
  serverNow: number;
}

type TabId = "about" | "curriculum" | "instructors";

/** Falls back to the design's own breakpoint heights if no navbar is found. */
function measureNavbar(): number {
  const navbar = document.querySelector("nav");
  if (navbar) return navbar.offsetHeight;
  return window.innerWidth >= 1024 ? 80 : 64;
}

export function CourseDetailView({
  course,
  lessons,
  stats,
  permissions,
  instructors,
  viewer,
  serverNow,
}: CourseDetailViewProps) {
  // One clock for the whole page, so the sidebar's "starts Tuesday" and a
  // schedule badge can never disagree by a few seconds.
  const now = useNow(serverNow);
  const [activeTab, setActiveTab] = React.useState<TabId>("about");
  const [editOpen, setEditOpen] = React.useState(false);
  const [navbarHeight, setNavbarHeight] = React.useState(64);
  const [tabNavStuck, setTabNavStuck] = React.useState(false);
  const tabNavRef = React.useRef<HTMLDivElement>(null);

  /*
   * The sticky offset is measured from the live navbar rather than hard-coded:
   * it is 64px on mobile and 80px above `lg`, and a wrong value leaves the tab
   * row either floating below the navbar or tucked underneath it.
   */
  React.useEffect(() => {
    const sync = () => {
      const height = measureNavbar();
      setNavbarHeight(height);
      const node = tabNavRef.current;
      setTabNavStuck(
        Boolean(node) && window.scrollY > 0 && node!.getBoundingClientRect().top <= height + 0.5,
      );
    };

    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    return () => {
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  const scrollToTabNav = React.useCallback(() => {
    const container = tabNavRef.current?.parentElement;
    if (!container) return;
    window.scrollTo({
      top: container.getBoundingClientRect().top + window.scrollY - measureNavbar(),
      behavior: "smooth",
    });
  }, []);

  function switchTab(tab: TabId) {
    setActiveTab(tab);
    // After paint, so the tab row has settled at its new height first.
    requestAnimationFrame(scrollToTabNav);
  }

  const tabs: { id: TabId; label: string }[] = [
    { id: "about", label: "About" },
    { id: "curriculum", label: "Curriculum" },
    { id: "instructors", label: "Instructors" },
  ];

  /*
   * `label` says which RUN of a course this is; `name` is the identity a
   * learner recognises. So the name is the heading and the label sits beneath
   * it — never the other way round.
   */
  const qualifier = course.label?.trim() || null;

  return (
    <div className="min-h-screen bg-background">
      <div className="relative overflow-hidden py-12 lg:py-20">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <Reveal className="flex flex-col items-center text-center">
            <p className="mb-4 text-xs font-semibold tracking-widest text-primary/80 uppercase sm:text-sm">
              {course.type === "batch" ? "Batch details" : "Course details"}
            </p>
            <h1 className="w-full text-3xl leading-tight font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl lg:text-6xl">
              {course.name}
            </h1>
            {qualifier && (
              <p className="mt-3 text-sm text-muted-foreground sm:text-base">{qualifier}</p>
            )}

            {instructors.length > 0 && (
              <InstructorCarousel instructors={instructors} />
            )}
          </Reveal>
        </div>
      </div>

      <div className="pb-32 md:pb-20">
        <div className="curstom-container mx-auto space-y-4 px-2 sm:px-4 lg:px-8">
          <div
            ref={tabNavRef}
            className={cn(
              "sticky z-40 p-2 transition-colors",
              tabNavStuck && "border-x-2 border-b-2 border-primary/45 bg-card",
            )}
            style={{ top: navbarHeight }}
          >
            {/*
             * The entrance animation lives on this INNER wrapper, never on the
             * sticky element: `fade-up` leaves a lingering transform, and a
             * transform on a `position: sticky` element disables stickiness on
             * mobile WebKit — the row silently scrolls away after a tap.
             */}
            <Reveal delay={100}>
              <div className="scrollbar-hidden flex gap-4 overflow-x-auto pb-0.5 md:gap-6 lg:gap-8">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => switchTab(tab.id)}
                    className={cn(
                      "group cursor-pointer text-base font-medium whitespace-nowrap transition-all duration-300",
                      activeTab === tab.id
                        ? "scale-105 text-primary"
                        : "text-foreground hover:scale-105 hover:text-primary",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="mt-1 h-[0.1rem] w-full max-w-72 bg-linear-to-r from-primary via-primary/50 to-transparent shadow-lg shadow-primary/20 md:max-w-md" />
            </Reveal>
          </div>

          <div
            className={cn(
              "grid gap-8 md:items-start",
              // The curriculum tab re-creates this split INSIDE itself, so the
              // page collapses to one column and lets it own the whole width.
              activeTab === "curriculum"
                ? "md:grid-cols-1"
                : "md:grid-cols-[1fr_350px] lg:grid-cols-[1fr_400px]",
            )}
          >
            {/*
             * Every tab stays mounted and is hidden with a class rather than
             * conditionally rendered. That is what preserves per-tab state —
             * the curriculum's open item, a half-filled form, scroll position —
             * across a tab switch.
             */}
            <div className="min-w-0">
              <div className={cn(activeTab !== "about" && "hidden")}>
                <AboutTab course={course} stats={stats} />
              </div>

              <div className={cn("min-h-[60vh]", activeTab !== "curriculum" && "hidden")}>
                <CurriculumTab
                  course={course}
                  lessons={lessons}
                  permissions={permissions}
                  navbarHeight={navbarHeight}
                  isVisible={activeTab === "curriculum"}
                  onGoToAbout={() => switchTab("about")}
                />
              </div>

              <div className={cn("min-h-[60vh]", activeTab !== "instructors" && "hidden")}>
                <InstructorsTab instructors={instructors} viewer={viewer} />
              </div>
            </div>

            {activeTab !== "curriculum" && (
              <div className="md:sticky md:z-30" style={{ top: navbarHeight + 60 }}>
                <CourseSidebar
                  course={course}
                  stats={stats}
                  permissions={permissions}
                  navbarHeight={navbarHeight}
                  now={now}
                  isSignedIn={Boolean(viewer)}
                  courseSlug={course.slug}
                  onOpenCurriculum={() => switchTab("curriculum")}
                  onEditCourse={() => setEditOpen(true)}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {permissions.capabilities["course.settings"] && (
        <CourseEditDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          courseId={course.documentId}
          // A full reload rather than a client refetch: privacy, dates and the
          // progress style all change what the access ladder returns for every
          // item, and that tree is shaped on the server.
          onSaved={() => window.location.reload()}
        />
      )}
    </div>
  );
}

function InstructorCarousel({ instructors }: { instructors: CourseInstructor[] }) {
  const [index, setIndex] = React.useState(0);
  const touchStartX = React.useRef(0);
  const count = instructors.length;

  const prev = () => setIndex((current) => (current - 1 + count) % count);
  const next = () => setIndex((current) => (current + 1) % count);

  return (
    <>
      <Reveal
        delay={150}
        className="mt-8 flex w-full max-w-xl items-center justify-center gap-3"
      >
        {count > 1 && (
          <button
            type="button"
            onClick={prev}
            aria-label="Previous instructor"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary/10 text-primary transition-colors hover:bg-primary/20"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}

        <div
          className="min-w-0 flex-1 overflow-hidden"
          onTouchStart={(event) => {
            touchStartX.current = event.touches[0].clientX;
          }}
          onTouchEnd={(event) => {
            const dx = event.changedTouches[0].clientX - touchStartX.current;
            // 40px, so a slightly wobbly tap is not read as a swipe.
            if (Math.abs(dx) <= 40) return;
            if (dx < 0) next();
            else prev();
          }}
        >
          <div
            className="flex transition-transform duration-300 ease-in-out"
            style={{ transform: `translateX(-${index * 100}%)` }}
          >
            {instructors.map((instructor) => (
              <div
                key={instructor.grantId}
                className="group flex w-full shrink-0 items-center justify-center gap-3"
              >
                {instructor.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- arbitrary avatar hosts.
                  <img
                    src={instructor.image}
                    alt=""
                    className="h-12 w-12 shrink-0 rounded-full border-2 border-primary/20 object-cover"
                  />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <GraduationCap className="h-6 w-6" />
                  </span>
                )}
                <div className="min-w-0 text-left">
                  <p className="truncate text-base font-semibold text-foreground">
                    {instructor.name ?? "Instructor"}
                  </p>
                  {instructor.email && (
                    <p className="truncate text-sm text-muted-foreground">{instructor.email}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {count > 1 && (
          <button
            type="button"
            onClick={next}
            aria-label="Next instructor"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary/10 text-primary transition-colors hover:bg-primary/20"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </Reveal>

      {count > 1 && (
        <div className="mt-3 flex items-center justify-center gap-1.5">
          {instructors.map((instructor, position) => (
            <button
              key={instructor.grantId}
              type="button"
              onClick={() => setIndex(position)}
              aria-label={`Go to instructor ${position + 1}`}
              className={cn(
                "h-1.5 cursor-pointer rounded-full transition-all duration-300",
                position === index ? "w-5 bg-primary" : "w-1.5 bg-primary/30 hover:bg-primary/50",
              )}
            />
          ))}
        </div>
      )}
    </>
  );
}

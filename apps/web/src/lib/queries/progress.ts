import "server-only";

import { forbidden, requireViewer, type RequestViewer } from "@/lib/api";
import { canViewStudentProgress, hasGlobalCapability } from "@/lib/permissions";
import type {
  ActivityEvent,
  ActivityMeta,
  AssessmentResultRow,
  CourseProgressRow,
  HeatmapData,
  ProgressSummary,
  RosterProgressRow,
} from "@/lib/progress";
import { listUsersByIds } from "@/lib/queries/users";
import { staffedCapabilityUnion } from "@/lib/queries/staff";
import { strapiFetch } from "@/lib/strapi";

/**
 * Who may look at whose progress.
 *
 * Reading your own is always allowed. Admins and Content Managers hold it by
 * role. An instructor needs `grading.manage` somewhere, and the CMS then
 * narrows the answer to the courses they actually staff — so one who teaches
 * one of a student's five courses sees that one rather than a refusal.
 *
 * Every progress endpoint is a read, which is what makes the Content Manager
 * safe here: they gain the picture, not the marking.
 */
export async function requireProgressAccess(studentId: string): Promise<RequestViewer> {
  const viewer = await requireViewer();
  if (viewer.id === studentId) return viewer;
  if (canViewStudentProgress(viewer.role)) return viewer;

  const union = viewer.role === "instructor" ? await staffedCapabilityUnion(viewer) : null;
  if (!hasGlobalCapability(viewer.role, "grading.manage", union)) {
    throw forbidden("You cannot view this student's progress.");
  }
  return viewer;
}

export async function getProgressSummary(studentId: string): Promise<{
  courses: CourseProgressRow[];
  summary: ProgressSummary;
}> {
  const response = await strapiFetch<{ data: CourseProgressRow[]; meta: ProgressSummary }>(
    `/student-progress/${studentId}`,
  );
  return { courses: response.data, summary: response.meta };
}

export async function getHeatmap(
  studentId: string,
  year: number | null,
  timeZone: string,
): Promise<HeatmapData> {
  const response = await strapiFetch<{ data: HeatmapData }>(
    `/student-progress/${studentId}/heatmap`,
    { query: { tz: timeZone, ...(year ? { year } : {}) } },
  );
  return response.data;
}

export async function getActivity(
  studentId: string,
  timeZone: string,
): Promise<{ events: ActivityEvent[]; meta: ActivityMeta }> {
  const response = await strapiFetch<{ data: ActivityEvent[]; meta: ActivityMeta }>(
    `/student-progress/${studentId}/activity`,
    { query: { tz: timeZone } },
  );
  return { events: response.data, meta: response.meta };
}

export async function getResults(studentId: string): Promise<AssessmentResultRow[]> {
  const response = await strapiFetch<{ data: AssessmentResultRow[] }>(
    `/student-progress/${studentId}/results`,
  );
  return response.data;
}

/**
 * A course's roster with each learner's progress.
 *
 * The CMS returns user ids only — names and emails live in Better Auth, which is
 * this app's database and not Strapi's — so the join happens here rather than
 * duplicating identity into the CMS and giving a person's name two places to be
 * wrong.
 */
export async function getCourseRoster(courseId: string): Promise<{
  rows: RosterProgressRow[];
  meta: { totalItems: number; assessmentTotal: number; enrolled: number };
}> {
  const response = await strapiFetch<{
    data: Omit<RosterProgressRow, "name" | "email">[];
    meta: { totalItems: number; assessmentTotal: number; enrolled: number };
  }>(`/courses/${courseId}/student-progress`);

  const users = await listUsersByIds(response.data.map((row) => row.userId));
  const byId = new Map(users.map((user) => [user.id, user]));

  return {
    rows: response.data.map((row) => ({
      ...row,
      name: byId.get(row.userId)?.name ?? null,
      email: byId.get(row.userId)?.email ?? null,
    })),
    meta: response.meta,
  };
}

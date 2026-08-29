import "server-only";

import { hasGlobalCapability } from "@/lib/permissions";
import { staffedCapabilityUnion } from "@/lib/queries/staff";
import { strapiFetch } from "@/lib/strapi";
import { forbidden, requireViewer, type RequestViewer } from "@/lib/api";
import type { AssessmentOverview, AssessmentRow, BuilderQuestion } from "@/lib/assessments";

/**
 * Platform-level `curriculum.manage` — the same gate the content library uses.
 *
 * The two libraries are one permission on purpose: an author who may place a
 * video into a lesson may place a quiz into it too, and splitting them would
 * invent a distinction the capability catalogue does not make.
 */
export async function requireAssessmentAccess(): Promise<RequestViewer> {
  const viewer = await requireViewer();
  const union = viewer.role === "instructor" ? await staffedCapabilityUnion(viewer) : null;
  if (!hasGlobalCapability(viewer.role, "curriculum.manage", union)) {
    throw forbidden("You do not have access to the assessment library.");
  }
  return viewer;
}

export interface AssessmentListResult {
  rows: AssessmentRow[];
  total: number;
  overview: AssessmentOverview;
}

/**
 * The library list.
 *
 * Shaped by the CMS rather than here — unlike the content library, which this
 * app queries and shapes itself. The difference is the answer key: judging
 * whether an assessment is ready to sit needs it, and it is `private` so that
 * it never crosses this boundary. See the `library` handler in the CMS.
 */
export async function listAssessments(search: string | null): Promise<AssessmentListResult> {
  const response = await strapiFetch<{
    data: AssessmentRow[];
    meta: { total: number; overview: AssessmentOverview };
  }>("/assessments/library", { query: search ? { search } : undefined });

  return { rows: response.data, total: response.meta.total, overview: response.meta.overview };
}

export interface BuilderView {
  documentId: string;
  title: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  questions: BuilderQuestion[];
  placementCount: number;
}

export async function getBuilderView(assessmentId: string): Promise<BuilderView> {
  const response = await strapiFetch<{ data: BuilderView }>(
    `/assessments/${assessmentId}/builder`,
  );
  return response.data;
}

export interface AssessmentPlacement {
  itemId: string;
  itemTitle: string | null;
  mode: "exam" | "assignment";
  submissionEndsAt: string | null;
  lessonId: string | null;
  lessonName: string;
  courseId: string | null;
  courseName: string;
  courseLabel: string | null;
  courseSlug: string | null;
  courseArchivedAt: string | null;
  createdAt: string;
}

export async function listAssessmentPlacements(assessmentId: string) {
  return strapiFetch<{
    data: AssessmentPlacement[];
    meta: { total: number; courseCount: number };
  }>(`/assessments/${assessmentId}/placements`);
}

export interface DeletionImpact {
  placements: number;
  courses: number;
  lessons: number;
  attempts: number;
  students: number;
  submitted: number;
}

export async function getDeletionImpact(assessmentId: string) {
  const response = await strapiFetch<{ data: DeletionImpact }>(
    `/assessments/${assessmentId}/deletion-impact`,
  );
  return response.data;
}

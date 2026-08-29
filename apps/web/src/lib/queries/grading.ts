import "server-only";

import { forbidden, requireViewer, type RequestViewer } from "@/lib/api";
import type { AttemptGradeState, AttemptStatus, ResultVisibility } from "@/lib/assessments";
import { hasGlobalCapability } from "@/lib/permissions";
import { listUsersByIds } from "@/lib/queries/users";
import { staffedCapabilityUnion } from "@/lib/queries/staff";
import { strapiFetch } from "@/lib/strapi";

/**
 * Platform-level `grading.manage`.
 *
 * A Content Manager fails this deliberately, even though they can author the
 * assessment being marked: the role is content authority WITHOUT people
 * authority, and a mark is a statement about a person.
 *
 * This gate only decides whether the grading screens render at all. Whether
 * this grader may touch a particular attempt is decided per course, by the CMS,
 * against the course that attempt actually belongs to.
 */
export async function requireGradingAccess(): Promise<RequestViewer> {
  const viewer = await requireViewer();
  const union = viewer.role === "instructor" ? await staffedCapabilityUnion(viewer) : null;
  if (!hasGlobalCapability(viewer.role, "grading.manage", union)) {
    throw forbidden("You do not have access to grading.");
  }
  return viewer;
}

export interface PlacementStats {
  enrolled: number;
  attempted: number;
  inProgress: number;
  submitted: number;
  toGrade: number;
  graded: number;
  published: number;
}

export interface GradingPlacement {
  itemId: string;
  title: string;
  assessmentId: string | null;
  assessmentTitle: string | null;
  mode: "exam" | "assignment";
  courseId: string;
  courseName: string;
  courseLabel: string | null;
  courseArchivedAt: string | null;
  lessonId: string | null;
  lessonName: string;
  submissionEndsAt: string | null;
  scheduledDate: string | null;
  createdAt: string;
  stats: PlacementStats;
}

export async function listGradingPlacements(
  mode: "exam" | "assignment" | null,
): Promise<GradingPlacement[]> {
  const response = await strapiFetch<{ data: GradingPlacement[] }>("/grading/placements", {
    query: mode ? { mode } : undefined,
  });
  return response.data;
}

export interface RosterAttempt {
  attemptId: string;
  status: AttemptStatus;
  gradeState: AttemptGradeState;
  pointsEarned: number;
  maxPoints: number;
  answeredQuestions: number;
  totalQuestions: number;
  submittedAt: string | null;
  resultPublished: boolean;
  isLate: boolean;
}

export interface RosterRow {
  userId: string;
  name: string | null;
  email: string | null;
  attempt: RosterAttempt | null;
}

export interface RosterResult {
  rows: RosterRow[];
  mode: "exam" | "assignment";
  title: string;
  courseId: string | null;
  submissionEndsAt: string | null;
  resultVisibility: ResultVisibility;
  stats: PlacementStats;
}

/**
 * The roster, joined to identities.
 *
 * The CMS returns user ids and nothing else — names and emails live in Better
 * Auth, which is this app's database and not Strapi's. The join happens here
 * rather than duplicating identity into the CMS to save a hop, which would give
 * two places a person's name can be wrong.
 */
export async function getRoster(itemId: string): Promise<RosterResult> {
  const response = await strapiFetch<{
    data: { userId: string; attempt: RosterAttempt | null }[];
    meta: Omit<RosterResult, "rows">;
  }>(`/lesson-items/${itemId}/roster`);

  const users = await listUsersByIds(response.data.map((row) => row.userId));
  const byId = new Map(users.map((user) => [user.id, user]));

  return {
    rows: response.data.map((row) => ({
      userId: row.userId,
      name: byId.get(row.userId)?.name ?? null,
      email: byId.get(row.userId)?.email ?? null,
      attempt: row.attempt,
    })),
    ...response.meta,
  };
}

export interface GraderResponse {
  responseId: string;
  questionId: string;
  questionType: "mcq" | "written" | "file_upload";
  responseText: string | null;
  selectedOptionIds: string[];
  files: { id: number; url: string; fileName: string; mime: string | null; bytes: number }[];
  gradeState: "ungraded" | "auto_graded" | "manually_graded";
  isCorrect: boolean | null;
  pointsEarned: number | null;
  maxPoints: number;
  graderNote: string | null;
  gradedAt: string | null;
}

export interface GraderAttempt {
  attemptId: string;
  userId: string;
  studentName: string | null;
  studentEmail: string | null;
  status: AttemptStatus;
  gradeState: AttemptGradeState;
  pointsEarned: number;
  maxPoints: number;
  submittedAt: string | null;
  startedAt: string;
  isLate: boolean;
  resultPublished: boolean;
  answeredQuestions: number;
  totalQuestions: number;
  mode: "exam" | "assignment";
  itemId: string | null;
  title: string;
  /** The full snapshot, answer keys included — this screen is why they exist. */
  questions: unknown[];
  responses: GraderResponse[];
}

export async function getGraderAttempt(attemptId: string): Promise<GraderAttempt> {
  const response = await strapiFetch<{ data: Omit<GraderAttempt, "studentName" | "studentEmail"> }>(
    `/grading/attempts/${attemptId}`,
  );

  const [user] = await listUsersByIds([response.data.userId]);
  return {
    ...response.data,
    studentName: user?.name ?? null,
    studentEmail: user?.email ?? null,
  };
}

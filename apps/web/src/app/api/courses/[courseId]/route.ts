import type { NextRequest } from "next/server";

import { ApiError, badRequest, forbidden, notFound, requireViewer, respond } from "@/lib/api";
import { canCreateCourse } from "@/lib/permissions";
import { resolveCoursePermissions } from "@/lib/queries/course-permissions";
import { mediaUrl, strapiFetch, type StrapiResponse } from "@/lib/strapi";
import type { CourseType } from "@/lib/types";
import { slugify } from "@/lib/utils";

/**
 * The course as the editor needs it — every field the form can change.
 *
 * Gated on `course.settings` for this course, because that is the only thing
 * that opens the editor. The list rows carry a trimmed shape (no description,
 * topics, outcomes or prerequisites), so the editor refetches rather than
 * seeding from a row that is both incomplete and possibly stale.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ courseId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    const { courseId } = await params;

    const permissions = await resolveCoursePermissions(viewer, courseId);
    if (!permissions.found) throw notFound("Course not found.");
    if (!permissions.capabilities["course.settings"]) {
      throw forbidden("You cannot edit this course.");
    }

    const response = await strapiFetch<
      StrapiResponse<{
        documentId: string;
        type: CourseType;
        name: string;
        label: string | null;
        slug: string;
        description: string | null;
        subject: string[] | null;
        level: string | null;
        topics: string[] | null;
        learningOutcomes: string[] | null;
        prerequisites: string[] | null;
        maximumStudents: number | null;
        startDate: string | null;
        endDate: string | null;
        accessAfterEnd: boolean;
        enrollmentStartDate: string | null;
        enrollmentEndDate: string | null;
        progressStyle: "flexible" | "sequential";
        privacy: "public" | "private";
        archivedAt: string | null;
        cover: { id: number; url: string } | null;
      }>
    >(`/courses/${courseId}`, {
      // The editor needs the numeric id to send back, and the URL to show what
      // is currently set. `fields` is deliberately not narrowed here — the
      // editor loads the whole record.
      query: { "populate[cover][fields][0]": "url" },
    });

    const course = response.data;
    if (!course) throw notFound("Course not found.");

    return {
      data: {
        ...course,
        // Normalised to arrays here so the form never has to guard a null.
        subject: course.subject ?? [],
        topics: course.topics ?? [],
        learningOutcomes: course.learningOutcomes ?? [],
        prerequisites: course.prerequisites ?? [],
        coverId: course.cover?.id ?? null,
        // Absolutised: Strapi serves a host-relative path for local storage,
        // and the dashboard is on a different origin in development.
        coverUrl: mediaUrl(course.cover?.url),
      },
    };
  });
}

interface PatchBody {
  name?: unknown;
  label?: unknown;
  slug?: unknown;
  description?: unknown;
  privacy?: unknown;
  level?: unknown;
  subject?: unknown;
  topics?: unknown;
  learningOutcomes?: unknown;
  prerequisites?: unknown;
  maximumStudents?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  enrollmentStartDate?: unknown;
  enrollmentEndDate?: unknown;
  accessAfterEnd?: unknown;
  progressStyle?: unknown;
  archivedAt?: unknown;
  coverId?: unknown;
}

function readStringArray(value: unknown, max: number): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, max);
}

function readDate(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  if (!value.trim()) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? undefined : new Date(time).toISOString();
}

/**
 * Edits a course. Gated on the `course.settings` capability for THIS course.
 *
 * Not a role check: an instructor may hold the capability on one course and not
 * another, so the decision cannot be made without knowing which course is being
 * edited.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ courseId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    const { courseId } = await params;

    const permissions = await resolveCoursePermissions(viewer, courseId);
    if (!permissions.found) throw notFound("No such course.");
    if (!permissions.capabilities["course.settings"]) {
      throw forbidden("You cannot change this course's settings.");
    }

    const body = ((await request.json().catch(() => null)) ?? {}) as PatchBody;
    const data: Record<string, unknown> = {};

    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (name.length < 3) throw badRequest("A course name needs at least 3 characters.");
      data.name = name;
    }

    if (typeof body.slug === "string") {
      const slug = slugify(body.slug);
      if (!slug) throw badRequest("That URL is empty.");

      const clash = await strapiFetch<StrapiResponse<{ documentId: string }[]>>("/courses", {
        query: { "filters[slug][$eq]": slug, "fields[0]": "documentId", "pagination[pageSize]": 1 },
      });
      // A course always matches its own slug, so excluding itself is what makes
      // "save without changing the URL" work at all.
      if (clash.data.some((row) => row.documentId !== courseId)) {
        throw new ApiError(409, "That URL is already taken.");
      }
      data.slug = slug;
    }

    // `label` only qualifies a batch, and an empty string clears it rather than
    // leaving a stale qualifier behind when a batch is renamed.
    if (typeof body.label === "string") data.label = body.label.trim() || null;
    if (typeof body.description === "string") data.description = body.description || null;
    if (body.privacy === "public" || body.privacy === "private") data.privacy = body.privacy;
    if (typeof body.level === "string") data.level = body.level.trim() || null;
    if (typeof body.accessAfterEnd === "boolean") data.accessAfterEnd = body.accessAfterEnd;
    if (body.progressStyle === "sequential" || body.progressStyle === "flexible") {
      data.progressStyle = body.progressStyle;
    }

    const subject = readStringArray(body.subject, 20);
    if (subject) data.subject = subject;
    for (const key of ["topics", "learningOutcomes", "prerequisites"] as const) {
      const list = readStringArray(body[key], 50);
      if (list) data[key] = list;
    }

    if (body.maximumStudents === null) data.maximumStudents = null;
    else if (typeof body.maximumStudents === "number" && Number.isFinite(body.maximumStudents)) {
      // Zero means unlimited, same as null — normalised here so the access rules
      // downstream only ever have one representation to reason about.
      data.maximumStudents = body.maximumStudents > 0 ? Math.floor(body.maximumStudents) : null;
    }

    for (const key of [
      "startDate",
      "endDate",
      "enrollmentStartDate",
      "enrollmentEndDate",
      "archivedAt",
    ] as const) {
      const value = readDate(body[key]);
      if (value !== undefined) data[key] = value;
    }

    /*
     * Three-way, like the dates: a number sets the cover, `null` clears it, and
     * an absent key leaves it alone. Collapsing the last two would make every
     * partial save from a form that does not carry the field wipe the image.
     *
     * Only an id is accepted — never a URL. See the note in `POST /api/courses`.
     */
    if (body.coverId === null) data.cover = null;
    else if (typeof body.coverId === "number" && Number.isInteger(body.coverId) && body.coverId > 0) {
      data.cover = body.coverId;
    }

    const start = (data.startDate ?? permissions.course?.startDate) as string | null;
    const end = (data.endDate ?? permissions.course?.endDate) as string | null;
    if (start && end && start >= end) throw badRequest("The end date must come after the start date.");

    if (Object.keys(data).length === 0) throw badRequest("Nothing to update.");

    const updated = await strapiFetch<StrapiResponse<{ documentId: string; slug: string }>>(
      `/courses/${courseId}`,
      { method: "PUT", body: { data } },
    );

    return { data: updated.data };
  });
}

/**
 * Deletes a course outright. Admin or Content Manager only.
 *
 * ⚠️ Distinct from archiving. Archiving closes a course to new business while
 * the existing roster keeps access and the page keeps resolving; this destroys
 * it. Anything that should merely be retired should be archived via PATCH.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ courseId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    if (!canCreateCourse(viewer.role)) {
      throw forbidden("Only an admin or content manager can delete a course.");
    }

    const { courseId } = await params;
    await strapiFetch(`/courses/${courseId}`, { method: "DELETE" });
    return { deleted: true };
  });
}

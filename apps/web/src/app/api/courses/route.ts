import type { NextRequest } from "next/server";

import {
  ApiError,
  badRequest,
  forbidden,
  readEnum,
  readPaging,
  readSearch,
  requireViewer,
  respond,
} from "@/lib/api";
import { canCreateCourse } from "@/lib/permissions";
import {
  listDashboardCourses,
  type CourseSortBy,
  type CourseStatusFilter,
} from "@/lib/queries/dashboard-courses";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";
import type { CourseType } from "@/lib/types";
import { slugify } from "@/lib/utils";

const SORT_BY: readonly CourseSortBy[] = ["createdAt", "name", "students", "startDate"];
const STATUS: readonly CourseStatusFilter[] = ["all", "public", "private", "archived"];
const TYPES: readonly CourseType[] = ["course", "batch"];

export async function GET(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireViewer();
    const params = request.nextUrl.searchParams;
    const { page, pageSize } = readPaging(params);

    const typeParam = params.get("type");
    const type = typeParam && TYPES.includes(typeParam as CourseType) ? (typeParam as CourseType) : null;

    const { courses, total, editableIds } = await listDashboardCourses(viewer, {
      type,
      search: readSearch(params.get("search")),
      status: readEnum(params.get("status"), STATUS, "all"),
      sortBy: readEnum(params.get("sortBy"), SORT_BY, "createdAt"),
      sortOrder: readEnum(params.get("sortOrder"), ["asc", "desc"] as const, "desc"),
      page,
      pageSize,
    });

    return { data: courses, meta: { page, pageSize, total, editableIds } };
  });
}

interface CreateCourseBody {
  name?: unknown;
  slug?: unknown;
  type?: unknown;
  label?: unknown;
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
  coverId?: unknown;
}

/**
 * The media id an upload returned, or null.
 *
 * ⚠️ Only the id crosses this boundary — never a URL. Storing an
 * author-supplied address in a media relation would put an arbitrary origin on
 * every card that renders the course; an id can only ever name something
 * already in our own media library.
 */
function readCoverId(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
}

function readStringArray(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, max);
}

function readDate(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

/**
 * Creates a course. Admin or Content Manager only.
 *
 * Validation runs to completion **before the first write**, so a rejected
 * request never leaves a half-made course behind. The slug is required here
 * rather than backfilled later: a row that can exist without one is reachable
 * only at its id, and adding a slug afterwards leaves two indexable URLs
 * resolving to one page.
 */
export async function POST(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireViewer();
    // 403, not 400: the request is well-formed, the caller is simply not
    // allowed to make it. Reporting a permission failure as a bad request
    // sends people looking for a typo that is not there.
    if (!canCreateCourse(viewer.role)) {
      throw forbidden("Only an admin or content manager can create a course.");
    }

    const body = ((await request.json().catch(() => null)) ?? {}) as CreateCourseBody;

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 3) throw badRequest("A course name needs at least 3 characters.");

    const type: CourseType = body.type === "batch" ? "batch" : "course";
    const slug = slugify(typeof body.slug === "string" && body.slug.trim() ? body.slug : name);
    if (!slug) throw badRequest("That name produces an empty URL. Please set one manually.");

    const existing = await strapiFetch<StrapiResponse<{ documentId: string }[]>>("/courses", {
      query: { "filters[slug][$eq]": slug, "fields[0]": "documentId", "pagination[pageSize]": 1 },
    });
    if (existing.data.length > 0) {
      throw new ApiError(409, "That URL is already taken.");
    }

    const startDate = readDate(body.startDate);
    const endDate = readDate(body.endDate);
    if (startDate && endDate && startDate >= endDate) {
      // Reported against the end date: it is the one the user can move without
      // invalidating anything else.
      throw badRequest("The end date must come after the start date.");
    }

    const enrollmentStartDate = readDate(body.enrollmentStartDate);
    const enrollmentEndDate = readDate(body.enrollmentEndDate);
    if (enrollmentStartDate && enrollmentEndDate && enrollmentStartDate >= enrollmentEndDate) {
      throw badRequest("Enrolment must close after it opens.");
    }

    const rawSeats = body.maximumStudents;
    const seats =
      typeof rawSeats === "number" && Number.isFinite(rawSeats) && rawSeats > 0
        ? Math.floor(rawSeats)
        : null;

    const created = await strapiFetch<StrapiResponse<{ documentId: string; slug: string }>>(
      "/courses",
      {
        method: "POST",
        body: {
          data: {
            type,
            name,
            // A label only qualifies a batch. A course posts an empty one so
            // the field is cleared rather than left holding a stale value.
            label: type === "batch" && typeof body.label === "string" ? body.label.trim() : null,
            slug,
            description: typeof body.description === "string" ? body.description : null,
            privacy: body.privacy === "public" ? "public" : "private",
            level: typeof body.level === "string" ? body.level.trim() : null,
            subject: readStringArray(body.subject, 20),
            topics: readStringArray(body.topics, 50),
            learningOutcomes: readStringArray(body.learningOutcomes, 50),
            prerequisites: readStringArray(body.prerequisites, 50),
            maximumStudents: seats,
            enrolledStudentsCount: 0,
            startDate,
            endDate,
            enrollmentStartDate,
            enrollmentEndDate,
            accessAfterEnd: body.accessAfterEnd !== false,
            progressStyle: body.progressStyle === "sequential" ? "sequential" : "flexible",
            cover: readCoverId(body.coverId),
          },
        },
      },
    );

    return { data: created.data };
  });
}

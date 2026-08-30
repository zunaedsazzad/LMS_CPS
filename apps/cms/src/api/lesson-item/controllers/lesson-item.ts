/**
 * Lesson-item controller — placements of a library file or an assessment.
 *
 * ⚠️ Every mutating path binds `lessonId` to `courseId` **before it reads the
 * request body**. The capability proves the caller manages `courseId`; it says
 * nothing whatever about `lessonId`. There is no composite foreign key tying a
 * lesson to a course, so this check is the only thing standing between a
 * well-formed request and an item inserted into someone else's lesson — where
 * it would then render on their course page.
 */
import { factories } from "@strapi/strapi";
import type { Core } from "@strapi/strapi";
import { errors } from "@strapi/utils";
import type { Context } from "koa";

import { getViewer, refuse, requireCourseCapability } from "../../../lib/guards";
import { isLessonItemType, LESSON_ITEM_TYPES } from "../../../lib/lesson-items";
import { managedCourseFilter } from "../../../lib/permissions";
import { appendKey, keyForMove, sortByOrder } from "../../../lib/sort-order";

const { ValidationError, NotFoundError } = errors;

/** Resolves the lesson and asserts it belongs to `courseDocumentId`. */
async function bindLesson(
  strapi: Core.Strapi,
  lessonId: string,
  courseDocumentId: string,
) {
  const lesson = await strapi.documents("api::lesson.lesson").findOne({
    documentId: lessonId,
    fields: ["name"],
    populate: { course: { fields: ["documentId"] } },
  });

  const owner = (lesson as { course?: { documentId?: string } } | null)?.course
    ?.documentId;
  // A 404, not a 403: confirming the lesson exists but belongs elsewhere is
  // itself a small leak about another course's structure.
  if (!lesson || owner !== courseDocumentId) {
    throw new NotFoundError("Lesson not found in this course");
  }
  return lesson;
}

/** The (lesson, course, kind) a lesson item belongs to. */
async function locate(strapi: Core.Strapi, itemId: string) {
  const item = await strapi.documents("api::lesson-item.lesson-item").findOne({
    documentId: itemId,
    fields: ["itemType"],
    populate: {
      lesson: { fields: ["documentId"] },
      course: { fields: ["documentId"] },
    },
  });
  if (!item) return null;
  const typed = item as {
    itemType?: string;
    lesson?: { documentId?: string };
    course?: { documentId?: string };
  };
  return {
    lessonId: typed.lesson?.documentId ?? null,
    courseId: typed.course?.documentId ?? null,
    // Carried so `update` can refuse a body on something that is not a written
    // lesson, without a second read.
    itemType: typed.itemType ?? null,
  };
}

function readDate(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  if (!value.trim()) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? undefined : new Date(time).toISOString();
}

export default factories.createCoreController(
  "api::lesson-item.lesson-item",
  ({ strapi }) => ({
    /**
     * `GET /lesson-items` — narrowed to the courses this caller manages.
     *
     * This is where `isHidden`, `scheduledDate` and the file URL live, so an
     * unnarrowed read hands an instructor every other course's staff-only
     * material. The mutating paths already resolve the capability per course.
     */
    async find(ctx: Context) {
      const scope = await managedCourseFilter(strapi, getViewer(ctx));
      if (scope) {
        const query = ctx.query as Record<string, unknown>;
        query.filters = query.filters ? { $and: [query.filters, scope] } : scope;
      }
      return super.find(ctx);
    },

    /** `GET /lesson-items/:id` — 404s on an item outside the caller's courses. */
    async findOne(ctx: Context) {
      const documentId = ctx.params.id as string | undefined;
      if (!documentId) throw new NotFoundError("Item not found");

      const scope = await managedCourseFilter(strapi, getViewer(ctx));
      if (scope) {
        const matches = await strapi
          .documents("api::lesson-item.lesson-item")
          .findMany({
            filters: { $and: [{ documentId }, scope] },
            fields: ["documentId"],
            limit: 1,
          });
        if (matches.length === 0) throw new NotFoundError("Item not found");
      }

      return super.findOne(ctx);
    },

    /** `POST /lesson-items` — places a library file or an assessment. */
    async create(ctx: Context) {
      const body =
        (ctx.request.body as { data?: Record<string, unknown> })?.data ?? {};

      const courseDocumentId =
        typeof body.course === "string" ? body.course : undefined;
      const lessonId =
        typeof body.lesson === "string" ? body.lesson : undefined;
      if (!courseDocumentId || !lessonId) {
        throw new ValidationError("A course and a lesson are required");
      }

      await requireCourseCapability(
        strapi,
        ctx,
        courseDocumentId,
        "curriculum.manage",
      );
      // Bound BEFORE anything else in the body is looked at.
      await bindLesson(strapi, lessonId, courseDocumentId);

      /*
       * ⚠️ An allowlist, NOT a coercion.
       *
       * This used to read `body.itemType === "assessment" ? "assessment" :
       * "file"`, which silently turned every unrecognised value into a file and
       * then rejected it with "A library file is required" — a baffling error
       * for a correct request naming a type this did not know about yet.
       */
      if (!isLessonItemType(body.itemType)) {
        throw new ValidationError(
          `itemType must be one of: ${LESSON_ITEM_TYPES.join(", ")}`,
        );
      }
      const itemType = body.itemType;

      const libraryFile =
        typeof body.libraryFile === "string" ? body.libraryFile : null;
      const assessment =
        typeof body.assessment === "string" ? body.assessment : null;
      const textBody =
        typeof body.textBody === "string" ? body.textBody.trim() : "";

      // Exactly the one thing that gives this row its content must be present.
      // A row that carries none renders as a blank line nobody can open.
      if (itemType === "file" && !libraryFile) {
        throw new ValidationError("A library file is required");
      }
      if (itemType === "assessment" && !assessment) {
        throw new ValidationError("An assessment is required");
      }
      if (itemType === "text" && !textBody) {
        throw new ValidationError("A written lesson needs a body");
      }

      /*
       * Free preview is offered to everything that is not an assessment, which
       * is what `lib/item-access.ts` has always honoured. It used to be gated on
       * `file` here, so the ladder would have admitted a preview the create path
       * could never set — one rule, stated the same way in both places.
       */
      const freePreview = itemType !== "assessment" && body.freePreview === true;
      // Mutually exclusive in practice: a free preview is a teaser for
      // outsiders, so it cannot also be staff-only.
      const isHidden = !freePreview && body.isHidden === true;
      const scheduledDate = readDate(body.scheduledDate) ?? null;

      const siblings = (await strapi
        .documents("api::lesson-item.lesson-item")
        .findMany({
          filters: { lesson: { documentId: lessonId } },
          fields: ["sortOrder"],
          limit: 500,
        })) as { documentId: string; sortOrder: string }[];

      const data: Record<string, unknown> = {
        itemType,
        lesson: lessonId,
        course: courseDocumentId,
        libraryFile: itemType === "file" ? libraryFile : null,
        assessment: itemType === "assessment" ? assessment : null,
        textBody: itemType === "text" ? textBody : null,
        title:
          typeof body.title === "string" ? body.title.trim() || null : null,
        description:
          typeof body.description === "string"
            ? body.description.trim() || null
            : null,
        /*
         * `assessmentMode` is set here and has no PATCH path. Changing it
         * mid-flight would pull the timer out from under students already
         * sitting the exam.
         */
        assessmentMode:
          itemType === "assessment"
            ? body.assessmentMode === "assignment"
              ? "assignment"
              : "exam"
            : null,
        submissionEndsAt: readDate(body.submissionEndsAt) ?? null,
        placementConfig:
          itemType === "assessment" ? (body.placementConfig ?? null) : null,
        resultVisibility:
          itemType === "assessment" ? (body.resultVisibility ?? null) : null,
        freePreview,
        isHidden,
        scheduledDate,
        // Released now unless it is scheduled for later or held back.
        releasedAt:
          !scheduledDate && !isHidden ? new Date().toISOString() : null,
        sortOrder: appendKey(siblings),
      };

      const created = await strapi
        .documents("api::lesson-item.lesson-item")
        .create({ data: data as never });

      ctx.body = { data: created };
    },

    async update(ctx: Context) {
      const itemId = ctx.params.id as string;
      const located = await locate(strapi, itemId);
      if (!located?.courseId || !located.lessonId)
        throw new NotFoundError("Item not found");

      await requireCourseCapability(
        strapi,
        ctx,
        located.courseId,
        "curriculum.manage",
      );

      const body =
        (ctx.request.body as { data?: Record<string, unknown> })?.data ?? {};

      // Write-once, so a request naming it is refused outright rather than
      // having the field quietly dropped.
      if (body.assessmentMode !== undefined) {
        throw refuse(
          "An assessment placement cannot change between exam and assignment",
        );
      }

      const data: Record<string, unknown> = {};

      if (typeof body.title === "string")
        data.title = body.title.trim() || null;
      if (typeof body.description === "string") {
        data.description = body.description.trim() || null;
      }
      if (typeof body.freePreview === "boolean")
        data.freePreview = body.freePreview;
      if (typeof body.isHidden === "boolean") data.isHidden = body.isHidden;

      /*
       * The body of a written lesson IS its content, so unlike `libraryFile`
       * and `assessment` — whose targets are deliberately immutable — it has to
       * be editable. A lesson nobody can correct a typo in is not usable.
       *
       * Emptying it is refused rather than accepted: a text item with no body
       * is the blank unopenable row the create path already rejects.
       */
      if (typeof body.textBody === "string") {
        const textBody = body.textBody.trim();
        if (!textBody) throw new ValidationError("A written lesson needs a body");
        if (located.itemType !== "text") {
          throw new ValidationError("Only a written lesson has a body");
        }
        data.textBody = textBody;
      }

      const scheduledDate = readDate(body.scheduledDate);
      if (scheduledDate !== undefined) data.scheduledDate = scheduledDate;

      const submissionEndsAt = readDate(body.submissionEndsAt);
      if (submissionEndsAt !== undefined)
        data.submissionEndsAt = submissionEndsAt;

      if (body.placementConfig !== undefined)
        data.placementConfig = body.placementConfig;
      if (body.resultVisibility !== undefined)
        data.resultVisibility = body.resultVisibility;

      // Free preview wins: it is a teaser for outsiders, so it cannot coexist
      // with staff-only. Re-derived here because either flag may have moved.
      if (data.freePreview === true) data.isHidden = false;

      if (Object.keys(data).length === 0)
        throw new ValidationError("Nothing to update");

      const nextHidden = (data.isHidden ?? undefined) as boolean | undefined;
      const nextScheduled = (data.scheduledDate ?? undefined) as
        | string
        | null
        | undefined;
      if (nextHidden !== undefined || nextScheduled !== undefined) {
        data.releasedAt =
          !nextScheduled && nextHidden !== true
            ? new Date().toISOString()
            : null;
      }

      ctx.body = {
        data: await strapi
          .documents("api::lesson-item.lesson-item")
          .update({ documentId: itemId, data }),
      };
    },

    async delete(ctx: Context) {
      const itemId = ctx.params.id as string;
      const located = await locate(strapi, itemId);
      if (!located?.courseId) throw new NotFoundError("Item not found");

      await requireCourseCapability(
        strapi,
        ctx,
        located.courseId,
        "curriculum.manage",
      );

      // Progress rows first: they reference the item, and Strapi will not
      // cascade the relation for us.
      const progress = await strapi
        .documents("api::lesson-item-progress.lesson-item-progress")
        .findMany({
          filters: { lessonItem: { documentId: itemId } },
          fields: ["documentId"],
          limit: 1000,
        });

      for (const row of progress) {
        await strapi
          .documents("api::lesson-item-progress.lesson-item-progress")
          .delete({ documentId: row.documentId });
      }

      await strapi
        .documents("api::lesson-item.lesson-item")
        .delete({ documentId: itemId });
      ctx.body = {
        data: { deleted: true, completionsRemoved: progress.length },
      };
    },

    /** `PUT /lesson-items/reorder` — moves one item within its lesson. */
    async reorder(ctx: Context) {
      const body = ctx.request.body as {
        courseId?: unknown;
        lessonId?: unknown;
        itemId?: unknown;
        toIndex?: unknown;
      };

      const courseDocumentId =
        typeof body.courseId === "string" ? body.courseId : undefined;
      const lessonId =
        typeof body.lessonId === "string" ? body.lessonId : undefined;
      const itemId = typeof body.itemId === "string" ? body.itemId : undefined;
      const toIndex =
        typeof body.toIndex === "number" ? body.toIndex : undefined;

      if (!courseDocumentId || !lessonId || !itemId || toIndex === undefined) {
        throw new ValidationError(
          "courseId, lessonId, itemId and toIndex are required",
        );
      }

      await requireCourseCapability(
        strapi,
        ctx,
        courseDocumentId,
        "curriculum.manage",
      );
      await bindLesson(strapi, lessonId, courseDocumentId);

      const siblings = (await strapi
        .documents("api::lesson-item.lesson-item")
        .findMany({
          filters: { lesson: { documentId: lessonId } },
          fields: ["sortOrder"],
          limit: 500,
        })) as { documentId: string; sortOrder: string }[];

      const sortOrder = keyForMove(siblings, itemId, toIndex);
      if (!sortOrder) throw new NotFoundError("Item not found in this lesson");

      await strapi
        .documents("api::lesson-item.lesson-item")
        .update({ documentId: itemId, data: { sortOrder } });

      ctx.body = {
        data: sortByOrder(
          siblings.map((row) =>
            row.documentId === itemId ? { ...row, sortOrder } : row,
          ),
        ).map((row) => row.documentId),
      };
    },
  }),
);

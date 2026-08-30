/**
 * Turns the fixtures into rows.
 *
 * Everything here goes through `strapi.documents()`, which bypasses the custom
 * controllers — so every invariant those controllers enforce has to be upheld
 * here instead. They are called out at the point each one applies rather than
 * listed in one place, because a rule stated next to the code that could break
 * it is a rule that survives an edit.
 *
 * Writes are **flattened before they are issued**: every course first, then
 * every lesson, then every item. Nesting the loops would serialise the whole
 * tree behind one course at a time, and against a remote database the round
 * trips, not the work, are what the seed spends its life on.
 */
import type { Core } from '@strapi/strapi';

import { normalizeQuestion } from '../../src/lib/assessment-content';
import { defaultResultVisibility } from '../../src/lib/assessment-types';
import { readingMinutesFor, sanitizeTags } from '../../src/lib/blog';
import { sanitizeCapabilityKeys } from '../../src/lib/capabilities';
import { appendKeys } from '../../src/lib/sort-order';
import { BLOG_CATEGORIES, BLOG_POSTS } from '../seed-data/blog';
import { ASSESSMENTS } from '../seed-data/assessments';
import { COURSES } from '../seed-data/courses';
import { LIBRARY_FILES } from '../seed-data/library';
import type { SeedCourse, SeedItem } from '../seed-data/types';
import { inBatches, resilient } from './db';
import { dayOffset, Rng } from './rng';
import { requireUser, type Roster } from './users';

/** What the activity pass needs to know about one placed item. */
export interface WrittenItem {
  documentId: string;
  itemType: 'file' | 'assessment' | 'text';
  title: string;
  /** Assessment placements only. */
  assessmentDocumentId: string | null;
  assessmentMode: 'exam' | 'assignment' | null;
  submissionEndsAt: string | null;
  timeLimitMinutes: number | null;
  /** Hidden and future-scheduled items are not reachable, so never completed. */
  reachable: boolean;
}

export interface WrittenCourse {
  key: string;
  documentId: string;
  name: string;
  privacy: 'public' | 'private';
  archived: boolean;
  maximumStudents: number;
  fillRatio: number;
  startsInDays: number;
  staffUserIds: string[];
  /** In curriculum order — lesson by lesson, item by item. */
  items: WrittenItem[];
}

// ──────────────────────────────────────────────────────────────── library

export async function writeLibrary(
  strapi: Core.Strapi,
  roster: Roster
): Promise<Map<string, string>> {
  const curator = requireUser(roster, 'content_manager_2@gmail.com');

  const created = await inBatches(LIBRARY_FILES, (file) =>
    resilient(`library "${file.title}"`, async () => {
      /*
       * `sourceUrl` and no `asset`. The library-file controller's rule is that
       * a row is an upload or a link and never both — `curriculum.ts` resolves
       * `sourceUrl ?? asset.url`, so a row carrying neither renders as a lesson
       * item nobody can open.
       */
      const row = (await strapi.documents('api::library-file.library-file').create({
        data: {
          title: file.title,
          sourceUrl: file.sourceUrl,
          fileType: file.fileType,
          fileSizeBytes: file.fileSizeBytes ?? null,
          durationSeconds: file.durationSeconds ?? null,
          uploadStatus: 'complete',
          createdByUserId: curator.id,
        } as never,
      })) as unknown as { documentId: string };
      return [file.key, row.documentId] as const;
    })
  );

  return new Map(created);
}

// ────────────────────────────────────────────────────────────── assessments

export async function writeAssessments(
  strapi: Core.Strapi,
  roster: Roster
): Promise<Map<string, string>> {
  const created = await inBatches(ASSESSMENTS, (assessment) =>
    resilient(`assessment "${assessment.title}"`, async () => {
      const author = requireUser(roster, assessment.authorEmail);
      const row = (await strapi.documents('api::assessment.assessment').create({
        data: {
          title: assessment.title,
          description: assessment.description,
          createdByUserId: author.id,
        } as never,
      })) as unknown as { documentId: string };
      return [assessment.key, row.documentId] as const;
    })
  );

  const byKey = new Map(created);

  // Flattened across every assessment, so the questions of fourteen papers are
  // written a few at a time rather than one paper at a time.
  const questions = ASSESSMENTS.flatMap((assessment) => {
    // One call, n keys, already in order — `appendKey` in a loop would re-read
    // the siblings each time, which the controller must do and a seed need not.
    const keys = appendKeys([], assessment.questions.length);
    return assessment.questions.map((question, index) => ({
      assessmentId: byKey.get(assessment.key)!,
      question,
      sortOrder: keys[index],
    }));
  });

  await inBatches(questions, ({ assessmentId, question, sortOrder }) =>
    resilient(`question "${question.prompt.slice(0, 40)}…"`, async () => {
      /*
       * Through `normalizeQuestion` rather than hand-built, so a seeded
       * question is identical to one saved from the builder: option ids minted
       * the same way, `settings` and `scoringKey` in the same shape, and
       * correct-option ids dropped if they do not name a live option.
       */
      const normalized = normalizeQuestion({
        type: question.questionType,
        prompt: question.prompt,
        options: question.options ?? [],
        answerMode: question.answerMode ?? 'single',
        settings:
          question.questionType === 'written'
            ? { written: { maxWords: question.maxWords ?? null } }
            : question.questionType === 'file_upload'
              ? { file: question.file }
              : {},
        scoringKey:
          question.questionType === 'mcq'
            ? { mcq: { correctOptionIds: question.correct ?? [] } }
            : question.questionType === 'written'
              ? { written: { modelAnswer: question.modelAnswer ?? null } }
              : {},
      });

      await strapi.documents('api::assessment-question.assessment-question').create({
        data: {
          assessment: assessmentId,
          questionType: question.questionType,
          prompt: normalized.prompt,
          options: normalized.options,
          answerMode: normalized.answerMode,
          settings: normalized.settings,
          scoringKey: normalized.scoringKey,
          feedback: question.feedback ?? null,
          required: question.required ?? true,
          graded: question.graded ?? true,
          points: question.points ?? 1,
          sortOrder,
        } as never,
      });
    })
  );

  return byKey;
}

// ───────────────────────────────────────────────────────────────── courses

/**
 * One lesson item's payload, built by the same rules as the create controller.
 *
 * The rules are not decoration: `freePreview` on an assessment would offer a
 * signed-out visitor a paper to sit; `isHidden` together with `freePreview` is
 * a contradiction (staff-only *and* public); and `releasedAt` is what
 * `item-access.ts` reads to decide whether an item exists yet for a learner.
 */
function buildItemData(
  item: SeedItem,
  context: {
    lessonId: string;
    courseId: string;
    libraryIds: Map<string, string>;
    assessmentIds: Map<string, string>;
    sortOrder: string;
  }
): Record<string, unknown> {
  const freePreview = item.itemType !== 'assessment' && item.freePreview === true;
  const isHidden = !freePreview && item.isHidden === true;
  const scheduledDate =
    item.scheduledInDays === undefined ? null : dayOffset(item.scheduledInDays);

  const libraryFile =
    item.itemType === 'file' && item.libraryKey
      ? (context.libraryIds.get(item.libraryKey) ?? null)
      : null;
  const assessment =
    item.itemType === 'assessment' && item.assessmentKey
      ? (context.assessmentIds.get(item.assessmentKey) ?? null)
      : null;

  if (item.itemType === 'file' && !libraryFile) {
    throw new Error(`Lesson item "${item.title}" names an unknown library key: ${item.libraryKey}`);
  }
  if (item.itemType === 'assessment' && !assessment) {
    throw new Error(
      `Lesson item "${item.title}" names an unknown assessment key: ${item.assessmentKey}`
    );
  }

  return {
    itemType: item.itemType,
    lesson: context.lessonId,
    course: context.courseId,
    libraryFile,
    assessment,
    textBody: item.itemType === 'text' ? (item.textBody ?? null) : null,
    title: item.title,
    description: item.description ?? null,
    assessmentMode: item.itemType === 'assessment' ? (item.assessmentMode ?? 'exam') : null,
    submissionEndsAt:
      item.submissionEndsInDays === undefined ? null : dayOffset(item.submissionEndsInDays),
    placementConfig: item.itemType === 'assessment' ? (item.placementConfig ?? null) : null,
    resultVisibility:
      item.itemType === 'assessment' ? (item.resultVisibility ?? defaultResultVisibility()) : null,
    freePreview,
    isHidden,
    scheduledDate,
    // Released now unless it is scheduled for later or held back.
    releasedAt: !scheduledDate && !isHidden ? new Date().toISOString() : null,
    sortOrder: context.sortOrder,
  };
}

export async function writeCourses(
  strapi: Core.Strapi,
  roster: Roster,
  libraryIds: Map<string, string>,
  assessmentIds: Map<string, string>
): Promise<WrittenCourse[]> {
  // ── 1. the courses themselves
  const courseIds = await inBatches(COURSES, (course: SeedCourse) =>
    resilient(`course "${course.name}"`, async () => {
      const row = (await strapi.documents('api::course.course').create({
        data: {
          type: course.type,
          name: course.name,
          label: course.label ?? null,
          // `uid` fields are not auto-generated by the document service — the
          // admin panel's slug helper is a UI feature, not a schema one.
          slug: course.slug,
          description: course.description,
          subject: course.subject,
          level: course.level,
          topics: course.topics,
          learningOutcomes: course.learningOutcomes,
          prerequisites: course.prerequisites,
          maximumStudents: course.maximumStudents,
          // Recomputed from the roster once enrolments exist. Never incremented.
          enrolledStudentsCount: 0,
          startDate: dayOffset(course.startsInDays),
          endDate: dayOffset(course.endsInDays),
          enrollmentStartDate: dayOffset(course.enrollmentOpensInDays),
          enrollmentEndDate: dayOffset(course.enrollmentClosesInDays),
          accessAfterEnd: course.accessAfterEnd,
          progressStyle: course.progressStyle,
          privacy: course.privacy,
          reviewsEnabled: course.reviewsEnabled,
          archivedAt:
            course.archivedDaysAgo === undefined ? null : dayOffset(-course.archivedDaysAgo),
        } as never,
      })) as unknown as { documentId: string };
      return row.documentId;
    })
  );

  // ── 2. every lesson of every course, in one flat pass
  const lessonPlan = COURSES.flatMap((course, courseIndex) => {
    const keys = appendKeys([], course.lessons.length);
    return course.lessons.map((lesson, lessonIndex) => ({
      courseIndex,
      lessonIndex,
      lesson,
      courseId: courseIds[courseIndex],
      sortOrder: keys[lessonIndex],
    }));
  });

  const lessonIds = await inBatches(lessonPlan, (entry) =>
    resilient(`lesson "${entry.lesson.name}"`, async () => {
      const row = (await strapi.documents('api::lesson.lesson').create({
        data: {
          name: entry.lesson.name,
          course: entry.courseId,
          isHidden: entry.lesson.isHidden === true,
          sortOrder: entry.sortOrder,
        } as never,
      })) as unknown as { documentId: string };
      return row.documentId;
    })
  );

  // ── 3. every item of every lesson, likewise
  const itemPlan = lessonPlan.flatMap((entry, planIndex) => {
    const keys = appendKeys([], entry.lesson.items.length);
    return entry.lesson.items.map((item, itemIndex) => ({
      courseIndex: entry.courseIndex,
      item,
      lessonHidden: entry.lesson.isHidden === true,
      data: buildItemData(item, {
        lessonId: lessonIds[planIndex],
        courseId: entry.courseId,
        libraryIds,
        assessmentIds,
        sortOrder: keys[itemIndex],
      }),
    }));
  });

  const writtenItems = await inBatches(itemPlan, (entry) =>
    resilient(`lesson item "${entry.item.title}"`, async () => {
      const row = (await strapi.documents('api::lesson-item.lesson-item').create({
        data: entry.data as never,
      })) as unknown as { documentId: string };

      const scheduled = entry.data.scheduledDate as string | null;
      const written: WrittenItem = {
        documentId: row.documentId,
        itemType: entry.item.itemType,
        title: entry.item.title,
        assessmentDocumentId: (entry.data.assessment as string | null) ?? null,
        assessmentMode: (entry.data.assessmentMode as 'exam' | 'assignment' | null) ?? null,
        submissionEndsAt: (entry.data.submissionEndsAt as string | null) ?? null,
        timeLimitMinutes: entry.item.placementConfig?.timeLimitMinutes ?? null,
        reachable:
          !entry.lessonHidden &&
          entry.data.isHidden !== true &&
          (!scheduled || Date.parse(scheduled) <= Date.now()),
      };
      return written;
    })
  );

  // ── 4. the staff grants
  const staffPlan = COURSES.flatMap((course, courseIndex) =>
    course.staff.map((grant) => ({ courseIndex, grant, courseId: courseIds[courseIndex] }))
  );

  const staffUserIds = await inBatches(staffPlan, (entry) =>
    resilient(`staff grant on "${COURSES[entry.courseIndex].name}"`, async () => {
      const user = requireUser(roster, entry.grant.email);
      await strapi.documents('api::course-staff.course-staff').create({
        data: {
          userId: user.id,
          course: entry.courseId,
          // Sanitised and canonically ordered, exactly as the staff controller
          // stores them — the renderer looks keys up by position.
          permissions: sanitizeCapabilityKeys(entry.grant.permissions),
        } as never,
      });
      return user.id;
    })
  );

  // ── regroup: the activity pass wants each course's items in curriculum order
  return COURSES.map((course, courseIndex) => ({
    key: course.key,
    documentId: courseIds[courseIndex],
    name: course.name,
    privacy: course.privacy,
    archived: course.archivedDaysAgo !== undefined,
    maximumStudents: course.maximumStudents,
    fillRatio: course.fillRatio,
    startsInDays: course.startsInDays,
    staffUserIds: staffPlan
      .map((entry, index) => (entry.courseIndex === courseIndex ? staffUserIds[index] : null))
      .filter((id): id is string => id !== null),
    items: itemPlan
      .map((entry, index) => (entry.courseIndex === courseIndex ? writtenItems[index] : null))
      .filter((item): item is WrittenItem => item !== null),
  }));
}

// ──────────────────────────────────────────────────────────────────── blog

export async function writeBlog(strapi: Core.Strapi, roster: Roster): Promise<number> {
  const categoryIds = new Map(
    await inBatches(BLOG_CATEGORIES, (category) =>
      resilient(`blog category "${category.name}"`, async () => {
        const row = (await strapi.documents('api::blog-category.blog-category').create({
          data: {
            name: category.name,
            slug: category.slug,
            description: category.description,
          } as never,
        })) as unknown as { documentId: string };
        return [category.key, row.documentId] as const;
      })
    )
  );

  // Dates are drawn before the writes fan out, so a run's post dates do not
  // depend on the order the concurrent writes happen to finish in.
  const rng = new Rng(0x51ed);
  const dated = BLOG_POSTS.map((post) => ({
    post,
    liveAt: dayOffset(post.liveInDays, rng),
    archivedAt: post.archived ? dayOffset(post.liveInDays + 30, rng) : null,
  }));

  await inBatches(dated, ({ post, liveAt, archivedAt }) =>
    resilient(`blog post "${post.slug}"`, async () => {
      const author = requireUser(roster, post.authorEmail);
      const category = categoryIds.get(post.categoryKey);
      if (!category) {
        throw new Error(`Post "${post.slug}" names an unknown category: ${post.categoryKey}`);
      }

      await strapi.documents('api::blog-post.blog-post').create({
        data: {
          title: post.title,
          slug: post.slug,
          excerpt: post.excerpt,
          body: post.body,
          // Trimmed, de-duplicated and capped by the same helper the controller
          // uses, so a seeded tag matches a typed one exactly.
          tags: sanitizeTags(post.tags),
          status: post.status,
          /*
           * ⚠️ `liveAt`, never `publishedAt`. Strapi reserves that name even
           * with draft-and-publish off and overwrites it with the row's
           * creation time — which would put every scheduled post live the
           * moment it is seeded.
           */
          liveAt,
          seoTitle: post.seoTitle ?? null,
          seoDescription: post.seoDescription ?? post.excerpt.slice(0, 200),
          readingMinutes: readingMinutesFor(post.body),
          authorUserId: author.id,
          archivedAt,
          category,
        } as never,
      });
    })
  );

  return BLOG_POSTS.length;
}

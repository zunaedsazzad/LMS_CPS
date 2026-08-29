import type { Core } from '@strapi/strapi';

/**
 * Constraints Strapi's schema cannot express, applied after the schema sync.
 *
 * ⚠️ **These belong in `bootstrap()`, not in `database/migrations/`.** Strapi
 * runs that directory *before* it creates or alters any content-type table, so
 * a migration referencing `course_enrollments` finds nothing there, quietly
 * does nothing — and is then recorded as applied, so it never runs again. That
 * failure is silent and permanent, which is exactly the wrong shape for a
 * constraint whose whole job is to be the last line of defence.
 *
 * Everything here is `IF NOT EXISTS` and re-runs on every boot.
 */

const ENROLLMENT_INDEX = 'course_enrollments_one_live_per_user_course';
const ATTEMPT_INDEX = 'assessment_attempts_one_per_user_placement';
const PROGRESS_INDEX = 'lesson_item_progress_one_per_user_item';

/**
 * One live enrollment per (user, course).
 *
 * This cannot be an application-level check. Two concurrent enrol requests both
 * read "not enrolled", both pass, and both insert — a race no read-then-write
 * closes. Only the database can refuse the second one.
 *
 * It indexes `course_document_id` rather than the relation because Strapi 5
 * keeps a `manyToOne` in a separate link table, so there is no `course_id`
 * column here to pair with `user_id`. A unique index on the link table would be
 * the wrong constraint anyway — it knows nothing about `status`, so it could
 * not allow a re-enrolment after someone was removed. The enrollment therefore
 * carries `courseDocumentId` as a plain column alongside the relation: the
 * relation is what `populate` traverses, the column is what this can constrain.
 *
 * PARTIAL on `status <> 'removed'`, because a removed enrollment is history.
 * Someone who left a course must be able to re-join, and a full unique index
 * would block that permanently.
 */
export async function ensureDatabaseConstraints(strapi: Core.Strapi) {
  const knex = strapi.db.connection;

  if (!(await knex.schema.hasTable('course_enrollments'))) {
    strapi.log.warn('[constraints] course_enrollments is missing; skipping');
    return;
  }
  if (!(await knex.schema.hasColumn('course_enrollments', 'course_document_id'))) {
    strapi.log.warn('[constraints] course_enrollments.course_document_id is missing; skipping');
    return;
  }

  await knex.raw(`
    create unique index if not exists ${ENROLLMENT_INDEX}
      on course_enrollments (user_id, course_document_id)
      where status <> 'removed'
  `);

  const { rows } = await knex.raw(
    `select 1 from pg_indexes where indexname = ? and tablename = 'course_enrollments'`,
    [ENROLLMENT_INDEX]
  );

  // Verified rather than assumed: a `create index` that no-ops because the
  // guard above was wrong would otherwise look identical to success.
  if (rows.length === 0) {
    strapi.log.error(`[constraints] ${ENROLLMENT_INDEX} was not created`);
    return;
  }

  strapi.log.info(`[constraints] ${ENROLLMENT_INDEX} in place`);

  await ensureOneAttemptPerPlacement(strapi);
}

/**
 * One attempt per (user, placement).
 *
 * Read-then-insert cannot close this. Two requests both find no attempt, both
 * pass the check, and both insert — and it does not take a determined user to
 * get there: an ASSIGNMENT starts itself the moment the item is opened, so a
 * second tab or a quick back-and-forward is enough. Two attempts for one
 * student means two snapshots, two sets of answers and a grader with no way to
 * tell which one counts.
 *
 * It indexes `lesson_item_document_id` rather than the relation for the same
 * reason the enrollment index does: Strapi 5 keeps a `manyToOne` in a separate
 * link table, so there is no column here to pair with `user_id`.
 *
 * NOT partial. Unlike an enrollment, a finished attempt is not history to be
 * superseded — it IS the record, and a second one must never be created.
 */
async function ensureOneAttemptPerPlacement(strapi: Core.Strapi) {
  const knex = strapi.db.connection;

  if (!(await knex.schema.hasTable('assessment_attempts'))) {
    strapi.log.warn('[constraints] assessment_attempts is missing; skipping');
    return;
  }
  if (!(await knex.schema.hasColumn('assessment_attempts', 'lesson_item_document_id'))) {
    strapi.log.warn('[constraints] assessment_attempts.lesson_item_document_id is missing; skipping');
    return;
  }

  await knex.raw(`
    create unique index if not exists ${ATTEMPT_INDEX}
      on assessment_attempts (user_id, lesson_item_document_id)
  `);

  const { rows } = await knex.raw(
    `select 1 from pg_indexes where indexname = ? and tablename = 'assessment_attempts'`,
    [ATTEMPT_INDEX]
  );

  if (rows.length === 0) {
    strapi.log.error(`[constraints] ${ATTEMPT_INDEX} was not created`);
    return;
  }

  strapi.log.info(`[constraints] ${ATTEMPT_INDEX} in place`);

  await ensureOneProgressPerItem(strapi);
}

/**
 * One completion mark per (user, lesson item).
 *
 * The row's existence IS the completion, so a duplicate is not a harmless extra
 * write — it double-counts. Every progress figure in the product is a COUNT of
 * these rows, so one duplicate reports 11 of 10 items done and a course at 110%.
 *
 * Reachable without any malice: the taker marks an item on open, and opening the
 * same item in two tabs issues two inserts that both pass a read-then-write
 * check. Only the database can refuse the second.
 */
async function ensureOneProgressPerItem(strapi: Core.Strapi) {
  const knex = strapi.db.connection;

  if (!(await knex.schema.hasTable('lesson_item_progress'))) {
    strapi.log.warn('[constraints] lesson_item_progress is missing; skipping');
    return;
  }
  if (!(await knex.schema.hasColumn('lesson_item_progress', 'lesson_item_document_id'))) {
    strapi.log.warn(
      '[constraints] lesson_item_progress.lesson_item_document_id is missing; skipping'
    );
    return;
  }

  /*
   * Pre-existing duplicates would make `create unique index` fail outright, and a
   * constraint that silently never applies is the failure mode this whole module
   * exists to avoid. The oldest row wins: it is when the learner actually first
   * got there, which is what `completedAt` is supposed to mean.
   */
  await knex.raw(`
    delete from lesson_item_progress a
    using lesson_item_progress b
    where a.user_id = b.user_id
      and a.lesson_item_document_id = b.lesson_item_document_id
      and a.lesson_item_document_id is not null
      and a.completed_at > b.completed_at
  `);

  await knex.raw(`
    create unique index if not exists ${PROGRESS_INDEX}
      on lesson_item_progress (user_id, lesson_item_document_id)
  `);

  const { rows } = await knex.raw(
    `select 1 from pg_indexes where indexname = ? and tablename = 'lesson_item_progress'`,
    [PROGRESS_INDEX]
  );

  if (rows.length === 0) {
    strapi.log.error(`[constraints] ${PROGRESS_INDEX} was not created`);
    return;
  }

  strapi.log.info(`[constraints] ${PROGRESS_INDEX} in place`);
}

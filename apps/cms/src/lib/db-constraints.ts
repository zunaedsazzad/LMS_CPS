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
}

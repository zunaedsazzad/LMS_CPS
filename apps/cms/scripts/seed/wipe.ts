/**
 * Clears the content the seed owns, and nothing else.
 *
 * **Not** cleared: Better Auth's `public."user"` table, the users-permissions
 * roles and their grants, the Strapi admin accounts, and the upload plugin's
 * `files` rows. Deleting a user would cascade its sessions and sign the
 * operator out mid-seed; deleting an upload means removing bytes from a storage
 * provider, which is a different job with a different failure mode.
 *
 * ⚠️ **Order is not an FK question here.** Strapi 5 keeps every relation in its
 * own `*_lnk` table, so no content table holds a foreign key into another —
 * only the link tables do, and those are `ON DELETE CASCADE`. The list below
 * reads leaf-to-root anyway, because that is the order a person checks it in.
 *
 * ⚠️ A `TRUNCATE` does not emit `entry.delete` on the event hub, so webhooks
 * configured in the admin panel will not fire for the wipe. That is almost
 * certainly what you want from a seed, but it is worth knowing rather than
 * discovering.
 */
import type { Core } from '@strapi/strapi';

const SEEDED_UIDS = [
  'api::assessment-response.assessment-response',
  'api::assessment-attempt.assessment-attempt',
  'api::lesson-item-progress.lesson-item-progress',
  'api::lesson-item.lesson-item',
  'api::lesson.lesson',
  'api::course-staff.course-staff',
  'api::course-enrollment.course-enrollment',
  'api::assessment-question.assessment-question',
  'api::assessment.assessment',
  'api::library-file.library-file',
  'api::blog-post.blog-post',
  'api::blog-category.blog-category',
  'api::course.course',
] as const;

/**
 * The media join table is **polymorphic**, so it cannot carry a foreign key
 * back to what it points at — `related_id` may name a row in any table. Strapi
 * gives it an FK on `file_id` only, which means truncating a content table
 * leaves its media links behind, pointing at ids that `RESTART IDENTITY` is
 * about to hand straight back out. Left alone, the first library entry a seed
 * creates silently inherits a deleted one's attachment.
 */
const MORPH_OWNERS = SEEDED_UIDS.filter((uid) =>
  [
    'api::library-file.library-file',
    'api::blog-post.blog-post',
    'api::lesson-item.lesson-item',
    'api::assessment-response.assessment-response',
    'api::course.course',
  ].includes(uid)
);

export async function wipeContent(strapi: Core.Strapi): Promise<number> {
  const knex = strapi.db.connection;

  /*
   * Table names come from the metadata rather than from string literals: a
   * `collectionName` can be renamed in a schema, and a hardcoded list that
   * misses the rename fails by clearing nothing at all — silently.
   */
  const tables = SEEDED_UIDS.map((uid) => strapi.db.metadata.get(uid).tableName);

  await knex('files_related_mph').whereIn('related_type', [...MORPH_OWNERS]).del();

  // Unqualified names resolve against `strapi` — the dialect sets the search
  // path per connection. CASCADE reaches the generated `*_lnk` tables, which
  // are the only tables holding a foreign key into these.
  await knex.raw(
    `truncate table ${tables.map((table) => `"${table}"`).join(', ')} restart identity cascade`
  );

  return tables.length;
}

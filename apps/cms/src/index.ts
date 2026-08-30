import type { Core } from '@strapi/strapi';

import { createBetterAuthStrategy } from './lib/better-auth-strategy';
import { ensureDatabaseConstraints } from './lib/db-constraints';

/**
 * Actions the Public (signed-out) role is granted on boot.
 *
 * Deliberately only reads, and only on the two things a visitor is meant to
 * browse without an account: the course catalogue and the blog. Nothing else is
 * opened up — the library, the roster, staff grants, assessments and progress
 * all stay closed — and each controller still narrows its own rows, so what a
 * signed-out caller can list is not the same as what the table holds.
 *
 * Granted in code rather than left as a manual step in the Strapi admin,
 * because a fresh database otherwise boots with a landing page that silently
 * shows no courses and no indication why.
 */
const PUBLIC_ACTIONS = [
  'api::course.course.find',
  'api::course.course.findOne',
  // The shaped curriculum. Safe to expose: the controller resolves the viewer
  // and 404s a private course for outsiders, hides staff-only items and nulls
  // the URL of anything the access ladder locked.
  'api::course.course.curriculum',
  // The blog. Its controller drops drafts and future-scheduled posts for anyone
  // who cannot manage the blog, and 404s a direct hit on one.
  'api::blog-post.blog-post.find',
  'api::blog-post.blog-post.findOne',
  // Categories are shelf labels, public the moment they exist. The archive's
  // facet bar needs the whole list, not just what the current page happens to
  // use — a filter that can only offer what is already on screen cannot broaden
  // a search.
  'api::blog-category.blog-category.find',
  // The public instructor directory. Aggregates over public, non-archived
  // courses only — the `course-staff` and `course-enrollment` tables it reads
  // stay closed, which is exactly why this endpoint has to exist.
  'api::instructor-directory.instructor-directory.directory',
  'api::instructor-directory.instructor-directory.profile',
];

async function grantPublicCatalogueAccess(strapi: Core.Strapi) {
  const publicRole = await strapi
    .query('plugin::users-permissions.role')
    .findOne({ where: { type: 'public' } });

  if (!publicRole) return;

  for (const action of PUBLIC_ACTIONS) {
    const existing = await strapi
      .query('plugin::users-permissions.permission')
      .findOne({ where: { action, role: publicRole.id } });

    // Only ever creates what is missing. An administrator who deliberately
    // revoked one of these in the admin panel would find it silently restored
    // on the next restart if this updated instead.
    if (existing) continue;

    await strapi
      .query('plugin::users-permissions.permission')
      .create({ data: { action, role: publicRole.id } });

    strapi.log.info(`[bootstrap] granted Public: ${action}`);
  }
}

export default {
  /**
   * Runs before the application is initialized.
   */
  register({ strapi }: { strapi: Core.Strapi }) {
    // Registered after the users-permissions strategy (plugins register first),
    // so public routes keep working and only requests carrying a Better Auth
    // JWT reach this strategy.
    strapi.get('auth').register('content-api', createBetterAuthStrategy(strapi));
  },

  /**
   * Runs once the application has started.
   */
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    // Runs here rather than in `database/migrations/`, which Strapi executes
    // BEFORE the content-type tables exist — see `lib/db-constraints.ts`.
    await ensureDatabaseConstraints(strapi);

    try {
      await grantPublicCatalogueAccess(strapi);
    } catch (error) {
      // Best-effort: a permissions table that is not ready yet must not stop
      // the server from booting. The grant retries on the next start.
      strapi.log.warn(`[bootstrap] could not grant public catalogue access: ${error}`);
    }
  },
};

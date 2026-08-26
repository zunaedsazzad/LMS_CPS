import type { Core } from '@strapi/strapi';

import { createBetterAuthStrategy } from './lib/better-auth-strategy';
import { ensureDatabaseConstraints } from './lib/db-constraints';

/**
 * Actions the Public (signed-out) role is granted on boot.
 *
 * Deliberately only the course catalogue's two read actions. A visitor must be
 * able to browse public courses without an account — that is what the landing
 * page and the catalogue are — but nothing else is opened up. The library, the
 * roster, staff grants, assessments and progress all stay closed, and the
 * course controller still hides private and archived rows from outsiders.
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

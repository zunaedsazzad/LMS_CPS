/**
 * Fills the CMS with demo content: courses and their curricula, the content
 * library, the assessment library, the blog, and the enrolment, progress and
 * grading rows that make every dashboard non-empty.
 *
 * Run `npm run seed:users` first — this script reads the Better Auth accounts
 * it needs and refuses to invent them.
 *
 *   npm run seed:content
 *
 * ## Why it boots Strapi rather than calling the API
 *
 * The routes that create enrolments, progress and attempts all take `userId`
 * **from the session**, deliberately: over HTTP nobody can write a progress row
 * for somebody else, which is the correct rule and makes an HTTP seed
 * impossible. Booting in-process gives the Document Service directly.
 *
 * ⚠️ It also means every controller is bypassed, so the invariants they enforce
 * are upheld by `seed/write-content.ts` and `seed/write-activity.ts` instead.
 *
 * ## Idempotency
 *
 * Content is wiped and rebuilt rather than reconciled. `sortOrder` is a
 * fractional index and `documentId`s are generated, so matching an existing
 * tree against the fixtures would be far more code than rebuilding it and would
 * drift anyway. **Consequence: documentIds change on every run** — nothing
 * outside the CMS may hard-code one.
 *
 * Accounts are the opposite: `seed:users` skips what already exists, because
 * deleting a Better Auth user cascades its sessions and would sign the operator
 * out mid-seed.
 */
import { compileStrapi, createStrapi } from '@strapi/strapi';
import type { Core } from '@strapi/strapi';

/*
 * ⚠️ Set before anything reads the config.
 *
 * Supabase's **session** pooler allows fifteen client connections for the whole
 * project, and in session mode each one pins a server connection for its whole
 * life. A seed run alongside a dev server — or after a previous run that was
 * interrupted before its connections were released — exhausts the pooler and
 * fails at boot with `EMAXCONNSESSION`: before a single row is written, and
 * with nothing to say about who took the slots.
 *
 * Four is enough for `WRITE_CONCURRENCY` plus the relation reads each write
 * makes, and leaves the rest of the pooler to whatever else is running. Even
 * so, do not run this alongside `npm run dev` unless you know the budget adds
 * up — the seed takes half an hour and the dev server will be the one that
 * fails to boot.
 *
 * dotenv does not overwrite a variable that is already set, so this wins over
 * `apps/cms/.env` without editing it.
 */
process.env.DATABASE_POOL_MIN = '0';
process.env.DATABASE_POOL_MAX = '4';

import { Rng } from './seed/rng';
import { loadRoster } from './seed/users';
import { wipeContent } from './seed/wipe';
import {
  syncEnrolledCounts,
  writeActivity,
  writeEnrolments,
} from './seed/write-activity';
import {
  writeAssessments,
  writeBlog,
  writeCourses,
  writeLibrary,
} from './seed/write-content';

/** Fixed, so two runs produce the same platform. */
const SEED = 20260830;

function step(message: string): void {
  console.log(`  ${message}`);
}

async function main() {
  /*
   * ⚠️ `compileStrapi()` is mandatory, not an optimisation.
   *
   * Strapi loads the COMPILED application — `dist/src/index.js`, never
   * `src/index.ts` — so without this the `bootstrap()` that creates the unique
   * indexes and grants the Public role its catalogue permissions would be
   * stale or missing, silently. It runs `tsc` over the whole of `apps/cms`
   * with `noEmitOnError`, so a type error anywhere here fails the seed: if this
   * exits with only compiler output, run `npm run typecheck` first.
   *
   * `appDir` defaults to `process.cwd()`, and the config loader reads
   * `${cwd}/.env` — so this must run from `apps/cms`, which `npm --prefix`
   * guarantees.
   */
  const context = await compileStrapi();
  const strapi = (await createStrapi(context).load()) as Core.Strapi;

  // `.load()` is register + bootstrap. Deliberately not `.start()`: that binds
  // :1337 and would collide with a dev server that is already running.

  try {
    const rng = new Rng(SEED);

    const roster = await loadRoster(strapi);
    if (roster.students.length === 0) {
      throw new Error('No student accounts found. Run `npm run seed:users` first.');
    }
    step(`Found ${roster.byEmail.size} accounts (${roster.students.length} learners).`);

    const wiped = await wipeContent(strapi);
    step(`Cleared ${wiped} content tables.`);

    const libraryIds = await writeLibrary(strapi, roster);
    step(`Library: ${libraryIds.size} entries.`);

    const assessmentIds = await writeAssessments(strapi, roster);
    step(`Assessments: ${assessmentIds.size}.`);

    const courses = await writeCourses(strapi, roster, libraryIds, assessmentIds);
    const lessonItems = courses.reduce((sum, course) => sum + course.items.length, 0);
    step(`Courses: ${courses.length}, with ${lessonItems} lesson items.`);

    const posts = await writeBlog(strapi, roster);
    step(`Blog: ${posts} posts.`);

    const enrolments = await writeEnrolments(strapi, courses, roster, rng);
    step(`Enrolments: ${enrolments.length}.`);

    const activity = await writeActivity(strapi, enrolments, roster, rng);
    step(`Progress: ${activity.progress} completions.`);
    step(`Attempts: ${activity.attempts}, with ${activity.responses} responses.`);

    // Last, so the figure counts every seat the run actually created.
    await syncEnrolledCounts(strapi, courses);
    step('Seat counts recomputed.');

    console.log('\nSeeded. Start the apps with `npm run dev`.');
  } finally {
    // Runs the destroy lifecycles and drains the knex pool. The http server was
    // never listening, so closing it is a no-op.
    await strapi.destroy();
  }
}

main()
  // An idle pool holds the event loop open; the same reason the Better Auth
  // scripts exit explicitly.
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

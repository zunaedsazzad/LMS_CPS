/**
 * Raw lesson rows — **staff only, reads included**.
 *
 * Learners never touch this collection. They get their curriculum from
 * `GET /courses/:documentId/curriculum`, which runs the per-item access ladder,
 * strips hidden items and nulls the URL of anything locked. Leaving reads open
 * here would hand a student the unshaped tree and make all of that decorative.
 *
 * Writes are additionally gated per course on `curriculum.manage` inside the
 * controller — this policy only establishes that the caller manages content
 * *somewhere*, which says nothing about the course they are pointing at.
 */
import { factories } from '@strapi/strapi';

const policies = ['global::can-author-content'];

export default factories.createCoreRouter('api::lesson.lesson', {
  config: {
    find: { policies },
    findOne: { policies },
    create: { policies },
    update: { policies },
    delete: { policies },
  },
});

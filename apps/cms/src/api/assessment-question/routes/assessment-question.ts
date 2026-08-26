/**
 * Question authoring. Authors only — `scoringKey` lives on these rows, so a
 * taker must never be able to read one directly. The attempt endpoints serve
 * the taker-safe projection instead.
 */
import { factories } from '@strapi/strapi';

const policies = ['global::can-author-content'];

export default factories.createCoreRouter('api::assessment-question.assessment-question', {
  config: {
    find: { policies },
    findOne: { policies },
    create: { policies },
    update: { policies },
    delete: { policies },
  },
});

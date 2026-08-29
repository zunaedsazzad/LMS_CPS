/** Question routes — authoring only; a learner meets questions through an attempt. */
import { factories } from '@strapi/strapi';

const policies = ['global::can-author-content'];

export default factories.createCoreRouter(
  'api::assessment-question.assessment-question',
  {
    config: {
      find: { policies },
      findOne: { policies },
      create: { policies },
      update: { policies },
      delete: { policies },
    },
  }
);

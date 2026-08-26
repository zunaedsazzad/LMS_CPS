export default {
  routes: [
    {
      method: 'PUT',
      path: '/lesson-items/reorder',
      handler: 'lesson-item.reorder',
      config: { policies: ['global::can-author-content'] },
    },
  ],
};

export default {
  routes: [
    {
      method: 'PUT',
      path: '/lessons/reorder',
      handler: 'lesson.reorder',
      config: { policies: ['global::can-author-content'] },
    },
  ],
};

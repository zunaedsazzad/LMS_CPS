/**
 * What a lesson item can be.
 *
 * Its own module, and not part of `curriculum.ts`, because `item-access.ts`
 * needs it too and `curriculum.ts` already imports *from* `item-access.ts` —
 * putting it there would close a cycle.
 *
 * ⚠️ **Validate against this, never coerce to a default.** Both create paths
 * used to read `body.itemType === 'assessment' ? 'assessment' : 'file'`, which
 * silently turned an unrecognised value into a file and then rejected it for
 * having no file attached. A closed set plus a guard means a new type is either
 * handled or refused by name.
 *
 * The mirror is `apps/web/src/lib/types.ts`, which must widen in step.
 */
export const LESSON_ITEM_TYPES = ['file', 'assessment', 'text'] as const;

export type LessonItemType = (typeof LESSON_ITEM_TYPES)[number];

export function isLessonItemType(value: unknown): value is LessonItemType {
  return typeof value === 'string' && (LESSON_ITEM_TYPES as readonly string[]).includes(value);
}

/**
 * Where a lesson item's content came from, for the browser.
 *
 * ⚠️ Load-bearing for security, not presentation. `upload` means the bytes sit
 * in our own storage and the content proxy may stream them; `external` means an
 * author pasted an address and the server must **never** fetch it — doing so
 * would make the proxy a server-side request forgery primitive. The consumer is
 * `apps/web/src/app/api/courses/[courseId]/items/[itemId]/content/route.ts`.
 */
export type ItemUrlSource = 'upload' | 'external';

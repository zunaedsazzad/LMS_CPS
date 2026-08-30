import type { LessonItemType } from './lesson-items';
import type { CoursePermissions, CourseAccessRow } from './permissions';

/**
 * Why an item is or is not reachable.
 *
 * Every outcome carries one of these so the UI can explain the lock instead of
 * silently hiding the row. "Locked" with no cause is the failure this
 * vocabulary exists to prevent.
 */
export type AccessReason =
  | 'admin'
  | 'content_manager'
  | 'instructor'
  | 'enrolled'
  | 'free_preview'
  | 'hidden'
  | 'not_enrolled'
  | 'course_not_started'
  | 'course_ended'
  | 'scheduled_future'
  | 'sequential_locked';

export interface ItemAccessResult {
  canAccess: boolean;
  reason: AccessReason;
}

export interface ItemAccessInput {
  documentId?: string;
  itemType: LessonItemType;
  freePreview: boolean;
  isHidden: boolean;
  scheduledDate: string | Date | null;
}

export interface ProgressContext {
  /** Every non-hidden item, flattened in lesson order then item order. */
  orderedItemIds: string[];
  completed: Set<string>;
  /** Placements a learner may skip; they never gate what follows. */
  optionalItemIds: Set<string>;
}

function isPast(value: string | Date | null | undefined, now: number): boolean {
  if (!value) return false;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return !Number.isNaN(time) && time < now;
}

function isFuture(value: string | Date | null | undefined, now: number): boolean {
  if (!value) return false;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return !Number.isNaN(time) && time > now;
}

/**
 * The index of the first unfinished REQUIRED item. Everything up to and
 * including it is reachable; everything after is locked.
 */
export function unlockFrontierIndex(context: ProgressContext): number {
  const { orderedItemIds, completed, optionalItemIds } = context;
  for (let index = 0; index < orderedItemIds.length; index += 1) {
    const id = orderedItemIds[index];
    if (optionalItemIds.has(id)) continue;
    if (!completed.has(id)) return index;
  }
  return orderedItemIds.length;
}

export function isSequentiallyUnlocked(itemId: string, context: ProgressContext): boolean {
  // An already-completed item stays open regardless of the frontier — a learner
  // must be able to go back over what they have done.
  if (context.completed.has(itemId)) return true;
  const index = context.orderedItemIds.indexOf(itemId);
  if (index === -1) return true;
  return index <= unlockFrontierIndex(context);
}

/**
 * Decides whether one viewer may open one lesson item.
 *
 * THE ORDER IS THE RULE. Two placements in particular are load-bearing:
 *
 *  - **Hidden is checked first**, before anything else, so a staff-only item
 *    cannot leak through a later rule that happens to say yes.
 *
 *  - **Free preview sits AFTER the staff checks and BEFORE the schedule
 *    checks.** It is a teaser for outsiders. Managers and enrolled learners
 *    reach content by their own rights, so they stay subject to scheduling and
 *    sequential gating — the flag can never be used to bypass those. It also
 *    never applies to an assessment: a preview is something to look at, not a
 *    graded attempt to sit.
 */
export function canAccessLessonItem(
  permissions: CoursePermissions,
  item: ItemAccessInput,
  course: Pick<CourseAccessRow, 'startDate' | 'endDate' | 'accessAfterEnd' | 'progressStyle'>,
  progress?: ProgressContext,
  now = Date.now()
): ItemAccessResult {
  // 1. Hidden — staff only.
  if (item.isHidden) {
    if (permissions.isAdmin) return { canAccess: true, reason: 'admin' };
    if (permissions.isContentManager) return { canAccess: true, reason: 'content_manager' };
    if (permissions.isAssignedInstructor) return { canAccess: true, reason: 'instructor' };
    return { canAccess: false, reason: 'hidden' };
  }

  // 2-4. Staff reach everything else outright.
  if (permissions.isAdmin) return { canAccess: true, reason: 'admin' };
  if (permissions.isContentManager) return { canAccess: true, reason: 'content_manager' };
  if (permissions.isAssignedInstructor) return { canAccess: true, reason: 'instructor' };

  const enrolledWithAccess = permissions.isEnrolled && permissions.hasValidAccess;

  // 5. Free preview — outsiders only, files only.
  if (!enrolledWithAccess && item.freePreview && item.itemType !== 'assessment') {
    return { canAccess: true, reason: 'free_preview' };
  }

  // 6. The course has not opened yet.
  if (isFuture(course.startDate, now)) {
    return { canAccess: false, reason: 'course_not_started' };
  }

  // 7. The course is over and did not keep access open.
  if (isPast(course.endDate, now) && !course.accessAfterEnd) {
    return { canAccess: false, reason: 'course_ended' };
  }

  // 8. Not on the roster.
  if (!enrolledWithAccess) {
    return { canAccess: false, reason: 'not_enrolled' };
  }

  // 9. Scheduled for later.
  if (isFuture(item.scheduledDate, now)) {
    return { canAccess: false, reason: 'scheduled_future' };
  }

  // 10. Sequential gating.
  if (
    course.progressStyle === 'sequential' &&
    progress &&
    item.documentId &&
    !isSequentiallyUnlocked(item.documentId, progress)
  ) {
    return { canAccess: false, reason: 'sequential_locked' };
  }

  return { canAccess: true, reason: 'enrolled' };
}

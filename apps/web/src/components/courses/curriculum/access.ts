import type { AccessReason } from "@/lib/types";

/**
 * Why an item is locked, in words.
 *
 * A lock with no cause is the failure the reason codes exist to prevent —
 * "you're not enrolled" and "this unlocks on Tuesday" call for completely
 * different responses, and a grey row says neither.
 *
 * The positive reasons (`admin`, `instructor`, `enrolled`, `free_preview`) have
 * no message: they never reach a locked state, and `free_preview` shows as a
 * badge on the row instead.
 */
export const LOCK_MESSAGE: Partial<Record<AccessReason, string>> = {
  hidden: "This item is hidden from learners.",
  not_enrolled: "Enrol in this course to open it.",
  course_not_started: "This course hasn't started yet.",
  course_ended: "This course has ended and its content is closed.",
  scheduled_future: "This unlocks on its scheduled date.",
  sequential_locked: "Finish the item before this one to unlock it.",
};

export function lockMessage(reason: AccessReason): string {
  return LOCK_MESSAGE[reason] ?? "You don't have access to this item.";
}

/** A short label for the row itself, where there is no room for a sentence. */
export const LOCK_LABEL: Partial<Record<AccessReason, string>> = {
  hidden: "Hidden",
  not_enrolled: "Locked",
  course_not_started: "Not started",
  course_ended: "Closed",
  scheduled_future: "Scheduled",
  sequential_locked: "Locked",
};
